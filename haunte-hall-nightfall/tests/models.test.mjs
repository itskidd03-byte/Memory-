import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ModelLibrary } from '../src/core/ModelLibrary.js';
import { buildSurvivor } from '../src/core/Assets.js';
import { Player } from '../src/entities/Player.js';
import { CoopGuest } from '../src/net/CoopGuest.js';
import { SURVIVORS, MELEE_WEAPONS, GUNS } from '../src/data/content.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const NEW_MODELS = { shawn: 24, tiff: 25, jess: 24, wayne: 26 };
const PRIMARY = {
  shawn: { key: 'char:broker', file: 'survivor_broker.glb', size: [0.98, 1.03, 0.98] },
  tiff: { key: 'char:bruiser', file: 'survivor_bruiser.glb', size: [1.0, 1.01, 0.98] },
  jess: { key: 'char:sable', file: 'survivor_sable.glb', size: [1.0, 1.0, 1.0] },
  wayne: { key: 'char:cursed', file: 'survivor_cursed.glb', size: [0.97, 1.01, 0.97] }
};
const FALLBACK = {
  shawn: { key: 'char:shawn', file: 'survivor_shawn.glb', size: [0.92, 0.92, 0.92] },
  tiff: { key: 'char:tiff', file: 'survivor_tiff.glb', size: [0.96, 0.96, 0.96] },
  jess: { key: 'char:jess', file: 'survivor_jess.glb', size: [0.95, 0.95, 0.95] },
  wayne: { key: 'char:wayne', file: 'survivor_wayne.glb', size: [0.94, 0.94, 0.94] }
};

async function loadGlb(id) {
  const file = new URL(`../public/assets/models/characters/survivor_${id}.glb`, import.meta.url);
  const buf = readFileSync(file);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new Promise((resolve, reject) => loader.parse(ab, '', resolve, reject));
}

// Node has no image decoder, so strip textures from the GLB JSON chunk; the test only needs the rig and clips.
async function loadStripped(file) {
  const buf = readFileSync(new URL(`../public/assets/models/characters/${file}`, import.meta.url));
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  delete json.images; delete json.textures; delete json.samplers;
  for (const m of json.materials || []) {
    const pbr = m.pbrMetallicRoughness;
    if (pbr) { delete pbr.baseColorTexture; delete pbr.metallicRoughnessTexture; }
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
  }
  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  const pad = (4 - (jsonBuf.length % 4)) % 4;
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(pad, 0x20)]);
  const rest = buf.slice(20 + jsonLen);
  const header = Buffer.alloc(20);
  header.write('glTF', 0); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuf.length + rest.length, 8);
  header.writeUInt32LE(jsonBuf.length, 12); header.writeUInt32LE(0x4E4F534A, 16);
  const glb = Buffer.concat([header, jsonBuf, rest]);
  const ab = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
  return new Promise((resolve, reject) => loader.parse(ab, '', resolve, reject));
}

test('Shawn, Tiff, Jess and Wayne have original skinned GLBs with unique rigs and clips', async () => {
  const boneSets = new Map();
  const primKeys = new Map();
  for (const [id, jointCount] of Object.entries(NEW_MODELS)) {
    const file = new URL(`../public/assets/models/characters/survivor_${id}.glb`, import.meta.url);
    assert.ok(existsSync(file), `missing ${file.pathname}`);
    const gltf = await loadGlb(id);
    assert.deepEqual(gltf.animations.map((a) => a.name).sort(), ['grasp', 'idle', 'run', 'walk']);
    const bones = new Set();
    let skinned = 0;
    let vertexColors = false;
    gltf.scene.traverse((o) => {
      if (o.isSkinnedMesh) {
        skinned++;
        if (o.material.vertexColors) vertexColors = true;
      }
      if (o.isBone) bones.add(o.name);
    });
    assert.ok(skinned >= 1, `${id} has no skinned mesh`);
    assert.ok(vertexColors, `${id} has no vertex colours`);
    assert.equal(bones.size, jointCount, `${id} joint count`);
    const prefix = id[0].toUpperCase() + id.slice(1) + '_';
    for (const name of bones) assert.ok(name.startsWith(prefix), `${id} shared bone ${name}`);
    boneSets.set(id, bones);
    primKeys.set(id, [...bones].sort().join('|'));

    const entry = ModelLibrary.entry('char:' + id);
    assert.ok(entry, `ModelLibrary has no key char:${id}`);
    assert.equal(entry.path, `characters/survivor_${id}.glb`);
    assert.equal(entry.core, true);
  }
  const ids = Object.keys(NEW_MODELS);
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      assert.notEqual(primKeys.get(ids[i]), primKeys.get(ids[j]), `${ids[i]} and ${ids[j]} share a rig`);
      for (const name of boneSets.get(ids[i])) assert.ok(!boneSets.get(ids[j]).has(name));
    }
  }
});

test('human survivor GLBs are primary for Shawn, Tiff, Jess and Wayne and the original rigs stay as fallback', async () => {
  for (const id of Object.keys(NEW_MODELS)) {
    const def = SURVIVORS.find((s) => s.id === id);
    const primaryEntry = ModelLibrary.entry(PRIMARY[id].key);
    const fallbackEntry = ModelLibrary.entry(FALLBACK[id].key);
    assert.ok(primaryEntry && fallbackEntry);
    const old = [primaryEntry.scene, primaryEntry.clips, fallbackEntry.scene, fallbackEntry.clips];
    try {
    const primary = await loadStripped(PRIMARY[id].file);
    assert.ok(existsSync(new URL(`../public/assets/models/characters/${FALLBACK[id].file}`, import.meta.url)));
    primaryEntry.scene = primary.scene;
    primaryEntry.clips = primary.animations;
    const chPrimary = buildSurvivor(def, {});
    assert.equal(chPrimary.modelKey, PRIMARY[id].key);
    assert.equal(chPrimary.group.userData.kind, 'survivor');
    assert.ok(Math.abs(chPrimary.group.scale.x - PRIMARY[id].size[0]) < 1e-6);
    assert.ok(chPrimary.clips.some((c) => c.name === 'walk'));
    chPrimary.dispose();

    // Hide the human model: the original low-poly rig must take over with its own key and scale.
    primaryEntry.scene = null;
    primaryEntry.clips = [];
    const original = await loadGlb(id);
    fallbackEntry.scene = original.scene;
    fallbackEntry.clips = original.animations;
    const chFallback = buildSurvivor(def, {});
    assert.equal(chFallback.modelKey, FALLBACK[id].key);
    assert.equal(chFallback.group.userData.kind, 'survivor');
    assert.ok(Math.abs(chFallback.group.scale.y - FALLBACK[id].size[1]) < 1e-6);
    assert.ok(chFallback.clips.some((c) => c.name === 'walk'));
    chFallback.dispose();
    } finally {
      [primaryEntry.scene, primaryEntry.clips, fallbackEntry.scene, fallbackEntry.clips] = old;
    }
  }
});

test('Kestrel Vane has her own lab-coat figure and Wayne keeps his techwear figure', async () => {
  const kestrelEntry = ModelLibrary.entry('char:kestrel');
  const wayneEntry = ModelLibrary.entry('char:cursed');
  assert.ok(kestrelEntry && wayneEntry, 'ModelLibrary has char:kestrel and char:cursed');
  assert.notEqual(kestrelEntry.path, wayneEntry.path, 'Kestrel and Wayne use different model files');
  const kestrel = await loadStripped(kestrelEntry.path.split('/').pop());
  const wayne = await loadStripped(wayneEntry.path.split('/').pop());
  assert.deepEqual(kestrel.animations.map((a) => a.name).sort(), ['grasp', 'idle', 'run', 'walk']);
  assert.deepEqual(wayne.animations.map((a) => a.name).sort(), ['grasp', 'idle', 'run', 'walk']);
  const old = [kestrelEntry.scene, kestrelEntry.clips, wayneEntry.scene, wayneEntry.clips];
  try {
    kestrelEntry.scene = kestrel.scene;
    kestrelEntry.clips = kestrel.animations;
    wayneEntry.scene = wayne.scene;
    wayneEntry.clips = wayne.animations;
    const chK = buildSurvivor(SURVIVORS.find((s) => s.id === 'kestrel'), {});
    assert.equal(chK.modelKey, 'char:kestrel');
    assert.ok(chK.clips.some((c) => c.name === 'walk'));
    chK.dispose();
    const chW = buildSurvivor(SURVIVORS.find((s) => s.id === 'wayne'), {});
    assert.equal(chW.modelKey, 'char:cursed');
    assert.ok(chW.clips.some((c) => c.name === 'walk'));
    chW.dispose();
  } finally {
    [kestrelEntry.scene, kestrelEntry.clips, wayneEntry.scene, wayneEntry.clips] = old;
  }
});

test('co-op guest view keeps remote weapons in the hand while host and guests walk', async () => {
  const gltf = await loadGlb('shawn');
  const entry = ModelLibrary.entry('char:shawn');
  const oldScene = entry.scene;
  const oldClips = entry.clips;
  entry.scene = gltf.scene;
  entry.clips = gltf.animations;
  try {
    const def = SURVIVORS.find((s) => s.id === 'shawn');
    const game = {
      scene: { add() {} }, coopGuest: true, time: 0, timer: 30, tempObjects: [],
      cam: { yaw: 0, target: new THREE.Vector3() },
      input: { readMove: () => ({ x: 0, z: 0, sprint: false }) },
      online: { sendInput() {} }, effects: { update() {} },
      world: { update() {}, start: { x: 0, z: 0 } },
      ui: { prompt() {}, setHint() {}, warning() {}, closeBuild() {}, closeStructure() {}, updateHud() {} },
      updateHud() {}
    };
    const gap = (v) => {
      v.mesh.updateMatrixWorld(true);
      const hand = new THREE.Vector3();
      v.char.hands.R.getWorldPosition(hand);
      const grip = v.weaponMesh.userData.gripPoint.clone().applyMatrix4(v.weaponMesh.matrixWorld);
      return { gap: grip.distanceTo(hand), z: grip.z };
    };
    const hostView = new Player(game, def, { x: 0, z: 0 });
    const other = new Player(game, def, { x: 2, z: 0 });
    const guest = Object.create(CoopGuest.prototype);
    Object.assign(guest, {
      game, active: true, finished: false, avatar: null, hostView,
      host: { x: 0, z: 0, facing: 0, alive: true, sleeping: false, hidden: false },
      otherGuestViews: new Map([
        ['g2', { view: other, target: { x: 2, z: 0, facing: 0, alive: true, sleeping: false, hidden: false } }]
      ]),
      monsters: [], bots: [], world: game.world
    });
    const hostSpan = [];
    const otherSpan = [];
    for (let i = 0; i < 40; i++) {
      guest.host.z += 0.12;
      guest.otherGuestViews.get('g2').target.z += 0.12;
      guest.tick(0.05);
      const h = gap(hostView);
      const o = gap(other);
      assert.ok(h.gap < 0.13, `host view weapon stays in the hand (gap ${h.gap.toFixed(3)})`);
      assert.ok(o.gap < 0.13, `other guest weapon stays in the hand (gap ${o.gap.toFixed(3)})`);
      hostSpan.push(h.z);
      otherSpan.push(o.z);
    }
    assert.ok(Math.max(...hostSpan) - Math.min(...hostSpan) > 0.05, 'host view weapon moves with the walking arm');
    assert.ok(Math.max(...otherSpan) - Math.min(...otherSpan) > 0.05, 'other guest weapon moves with the walking arm');
  } finally {
    entry.scene = oldScene;
    entry.clips = oldClips;
  }
});

test('player weapons sit in the character hand and follow the arm on walk, run and attack', async () => {
  const gltf = await loadGlb('shawn');
  const entry = ModelLibrary.entry('char:shawn');
  const oldScene = entry.scene;
  const oldClips = entry.clips;
  entry.scene = gltf.scene;
  entry.clips = gltf.animations;
  try {
    const def = SURVIVORS.find((s) => s.id === 'shawn');
    const game = {
      scene: { add() {} }, coopGuest: true, time: 0,
      world: { moveWithCollision: (x, z, dx, dz) => ({ x: x + dx, z: z + dz }) },
      audio: { footstep() {} }, emitNoise() {}
    };
    const p = new Player(game, def, { x: 0, z: 0 });
    assert.ok(p.char.hands?.R?.isBone, 'GLB survivor exposes the right hand bone');
    const gripToHand = () => {
      p.mesh.updateMatrixWorld(true);
      const hand = new THREE.Vector3();
      p.char.hands.R.getWorldPosition(hand);
      const grip = p.weaponMesh.userData.gripPoint.clone().applyMatrix4(p.weaponMesh.matrixWorld);
      return { gap: grip.distanceTo(hand), z: grip.z, y: grip.y };
    };

    // Idle, walk and run: the grip stays at the wrist and rides the swinging arm.
    const positions = [];
    for (const [anim, input] of [
      ['idle', { x: 0, z: 0 }],
      ['walk', { x: 0, z: 0.4 }],
      ['run', { x: 0, z: 0.4, sprint: true }]
    ]) {
      for (let i = 0; i < 24; i++) {
        p.update(0.05, { ...input });
        positions.push(gripToHand());
      }
      const last = positions[positions.length - 1];
      assert.ok(last.gap < 0.13, `${anim}: grip stays in the hand (gap ${last.gap.toFixed(3)})`);
    }
    const span = Math.max(...positions.map((v) => v.z)) - Math.min(...positions.map((v) => v.z));
    assert.ok(span > 0.05, `weapon moves with the hand while walking and running (span ${span.toFixed(3)})`);

    // Gun: points forward slightly lowered at rest, levels to aim while firing and kicks back.
    p.weaponDef = GUNS[0];
    p._buildWeaponMesh();
    p.update(0.016, { x: 0, z: 0 });
    const restPitch = p.weaponMesh.rotation.x;
    assert.ok(restPitch > 0.05 && restPitch < 0.35, 'gun rests slightly lowered');
    assert.ok(gripToHand().gap < 0.13, 'gun sits in the hand');
    p.attacking = p.weaponDef.swing * 0.65;
    p.attackDone = true;
    p.update(0.001, { x: 0, z: 0 });
    assert.ok(p.weaponMesh.rotation.x < restPitch - 0.02, 'gun levels up to aim while firing');
    assert.ok(gripToHand().gap < 0.2, 'gun stays in the hand while aiming');

    // Melee: the blade swings from the hand and meets the palm again.
    p.attacking = 0;
    p.attackDone = false;
    p.weaponDef = MELEE_WEAPONS[0];
    p._buildWeaponMesh();
    p.update(0.016, { x: 0, z: 0 });
    const restSwing = p.weaponMesh.rotation.x;
    assert.ok(gripToHand().gap < 0.13, 'melee weapon sits in the hand');
    p.attacking = p.weaponDef.swing * 0.75;
    p.attackDone = true;
    p.update(0.001, { x: 0, z: 0 });
    assert.ok(Math.abs(p.weaponMesh.rotation.x - restSwing) > 0.2, 'melee weapon swings from the hand');
    assert.ok(gripToHand().gap < 0.2, 'melee weapon stays in the hand while swinging');

    // Fallback code-built survivor rig also exposes hands and holds the weapon.
    entry.scene = null;
    entry.clips = [];
    const fallback = new Player(game, def, { x: 0, z: 0 });
    assert.ok(fallback.char.hands?.R, 'fallback rig exposes the right hand');
    fallback.update(0.05, { x: 0, z: 0 });
    const handPos = new THREE.Vector3();
    fallback.char.hands.R.getWorldPosition(handPos);
    const grip = fallback.weaponMesh.userData.gripPoint.clone().applyMatrix4(fallback.weaponMesh.matrixWorld);
    assert.ok(grip.distanceTo(handPos) < 0.1, 'fallback rig holds the weapon in the hand');
  } finally {
    entry.scene = oldScene;
    entry.clips = oldClips;
  }
});
