import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ModelLibrary } from '../src/core/ModelLibrary.js';
import { buildSurvivor } from '../src/core/Assets.js';
import { SURVIVORS } from '../src/data/content.js';

const loader = new GLTFLoader();
const NEW_MODELS = { shawn: 24, tiff: 25, jess: 24, wayne: 26 };
const FALLBACK = {
  shawn: { key: 'char:ivo', file: 'survivor_ivo.glb', size: [0.96, 1.0, 0.96] },
  tiff: { key: 'char:juno', file: 'survivor_juno.glb', size: [1.03, 1.0, 1.03] },
  jess: { key: 'char:sable', file: 'survivor_sable.glb', size: [1.0, 1.0, 1.0] },
  wayne: { key: 'char:kestrel', file: 'survivor_kestrel.glb', size: [0.97, 1.01, 0.97] }
};
const PRIMARY_SIZE = { shawn: 0.92, tiff: 0.96, jess: 0.95, wayne: 0.94 };

async function loadGlb(id) {
  const file = new URL(`../public/assets/models/characters/survivor_${id}.glb`, import.meta.url);
  const buf = readFileSync(file);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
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

test('new survivor GLBs are primary and the tinted/scaled reused rigs stay as fallback', async () => {
  for (const id of Object.keys(NEW_MODELS)) {
    const def = SURVIVORS.find((s) => s.id === id);
    const primaryEntry = ModelLibrary.entry('char:' + id);
    const fallbackEntry = ModelLibrary.entry(FALLBACK[id].key);
    assert.ok(primaryEntry && fallbackEntry);
    const primary = await loadGlb(id);
    assert.ok(existsSync(new URL(`../public/assets/models/characters/${FALLBACK[id].file}`, import.meta.url)));

    primaryEntry.scene = primary.scene;
    primaryEntry.clips = primary.animations;
    const chPrimary = buildSurvivor(def, {});
    assert.equal(chPrimary.modelKey, 'char:' + id);
    assert.equal(chPrimary.group.userData.kind, 'survivor');
    assert.ok(Math.abs(chPrimary.group.scale.x - PRIMARY_SIZE[id]) < 1e-6);
    assert.ok(chPrimary.clips.some((c) => c.name === 'walk'));
    chPrimary.dispose();

    // Hide the new model: the earlier reused rig must take over with its tint and scale.
    primaryEntry.scene = null;
    primaryEntry.clips = [];
    // Any skinned model stands in for the reused Grab3D entry here; the test
    // checks which model key and scale buildSurvivor selects on fallback.
    fallbackEntry.scene = primary.scene;
    fallbackEntry.clips = primary.animations;
    const chFallback = buildSurvivor(def, {});
    assert.equal(chFallback.modelKey, FALLBACK[id].key);
    assert.equal(chFallback.group.userData.kind, 'survivor');
    assert.ok(Math.abs(chFallback.group.scale.y - FALLBACK[id].size[1]) < 1e-6);
    assert.ok(chFallback.clips.some((c) => c.name === 'walk'));
    chFallback.dispose();
    primaryEntry.scene = primary.scene;
    primaryEntry.clips = primary.animations;
  }
});
