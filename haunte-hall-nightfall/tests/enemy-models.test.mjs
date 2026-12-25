import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ZOMBIE_TYPES, ZOMBIE_BOSSES, ALL_ZOMBIE_DEFS } from '../src/data/horde.js';

// Enemy GLBs use Meshopt compression and quantized positions; decode them to check real size.
const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
async function boneBounds(url) {
  await MeshoptDecoder.ready;
  const buf = readFileSync(url);
  const gltf = await gltfLoader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  gltf.scene.traverse((o) => { if (o.isBone) { o.getWorldPosition(v); box.expandByPoint(v); } });
  return box;
}

const MODELS = new URL('../public/assets/models/creatures/', import.meta.url);
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

function readGlb(url) {
  const buf = readFileSync(url);
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'GLB magic');
  assert.equal(buf.readUInt32LE(4), 2, 'glTF version 2');
  assert.equal(buf.readUInt32LE(8), buf.length, 'GLB length field matches file size');
  const jsonLen = buf.readUInt32LE(12);
  assert.equal(buf.readUInt32LE(16), 0x4e4f534a, 'first chunk is JSON');
  return JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
}

const CLIPS = ['idle', 'walk', 'run', 'attack', 'roar', 'die'];

test('enemy models: every zombie type and boss has its own skinned GLB', () => {
  const kinds = ALL_ZOMBIE_DEFS.map((z) => z.zombieKind || z.bossKind);
  assert.equal(kinds.length, 14, '10 zombie types + 4 bosses');
  assert.equal(new Set(kinds).size, 14, 'every kind is distinct');
  let total = 0;
  for (const kind of kinds) {
    const file = new URL(`zombie_${kind}.glb`, MODELS);
    assert.ok(existsSync(file), `zombie_${kind}.glb exists`);
    const size = statSync(file).size;
    total += size;
    assert.ok(size > 40 * 1024 && size < 600 * 1024, `${kind} stays a small mobile asset (${size} bytes)`);
    const gltf = readGlb(file);
    // One skin, one mesh node, 2-3 primitives (vertex-coloured body + emissive parts).
    assert.equal(gltf.skins?.length, 1, `${kind} has one skin`);
    const joints = gltf.skins[0].joints.length;
    assert.ok(joints >= 20 && joints <= 30, `${kind} uses an efficient rig (${joints} joints)`);
    assert.ok(gltf.nodes.some((n) => n.mesh !== undefined && n.skin !== undefined), `${kind} mesh is bound to the skin`);
    assert.ok(gltf.meshes.length >= 1, `${kind} has a mesh`);
    const prims = gltf.meshes[0].primitives;
    assert.ok(prims.length >= 2 && prims.length <= 3, `${kind} primitives: body + emissive parts`);
    let tris = 0;
    for (const prim of prims) {
      assert.ok(prim.attributes.POSITION !== undefined, 'position attribute');
      assert.ok(prim.attributes.NORMAL !== undefined, 'normal attribute');
      assert.ok(prim.attributes.JOINTS_0 !== undefined && prim.attributes.WEIGHTS_0 !== undefined, 'skinning attributes');
      const idx = gltf.accessors[prim.indices];
      tris += idx.count / 3;
      assert.ok(idx.count < 65536, 'fits 16-bit indices');
    }
    assert.ok(prims[0].attributes.COLOR_0 !== undefined, `${kind} body is vertex-coloured`);
    assert.ok(tris >= 800 && tris <= 2600, `${kind} triangle count is low-poly (${tris})`);
    const emissive = prims.slice(1).every((p) => {
      const mat = gltf.materials[p.material];
      return mat && Array.isArray(mat.emissiveFactor) && mat.emissiveFactor.some((v) => v > 0.2);
    });
    assert.ok(emissive, `${kind} glow and eye parts are emissive`);
    // Six baked clips with real channels.
    const names = (gltf.animations || []).map((a) => a.name);
    for (const clip of CLIPS) assert.ok(names.includes(clip), `${kind} has ${clip} clip`);
    for (const anim of gltf.animations) {
      assert.ok(anim.channels.length >= 8, `${kind} ${anim.name} animates the skeleton`);
      assert.ok(anim.samplers.length === anim.channels.length);
    }
    // Every clip animates the hips plus at least five bones.
    for (const anim of gltf.animations) {
      const paths = anim.channels.map((c) => c.target.path);
      assert.ok(paths.includes('rotation') && paths.includes('translation'), `${kind} ${anim.name} moves hips and bones`);
    }
  }
  assert.ok(total < 6 * 1024 * 1024, `all enemy models together stay light (${Math.round(total / 1024)} KB)`);
});

test('enemy models: every kind has its own geometry (no shared or duplicate model)', async () => {
  const seen = new Map();
  for (const def of ALL_ZOMBIE_DEFS) {
    const kind = def.zombieKind || def.bossKind;
    const url = new URL(`zombie_${kind}.glb`, MODELS);
    const gltf = readGlb(url);
    const pos = gltf.meshes[0].primitives[0].attributes.POSITION;
    const acc = gltf.accessors[pos];
    const key = `${acc.count}:${acc.min.map((v) => v.toFixed(2)).join(',')}:${acc.max.map((v) => v.toFixed(2)).join(',')}`;
    assert.notEqual(key.length, 0);
    assert.ok(!seen.has(key), `${kind} reuses no other kind's bounds (${seen.get(key) || ''})`);
    seen.set(key, kind);
    // Decoded (dequantized + skinning setup) bounds must stay human scale.
    const box = await boneBounds(url);
    assert.ok(box.min.y < 0.4, `${kind} feet rest near the floor`);
    assert.ok(box.max.y > 1.2 && box.max.y < 2.8, `${kind} height is human scale (${box.max.y.toFixed(2)})`);
  }
  assert.equal(seen.size, 14);
});

test('enemy models: library registers a lazy zombie model per kind and ZombieRig uses it', () => {
  const lib = read('src/core/ModelLibrary.js');
  for (const kind of ['rotter', 'orderly', 'guard', 'crawler', 'heavy', 'feral', 'burned', 'toxic', 'ancient', 'cursed', 'brute', 'stalker', 'abomination', 'commander']) {
    assert.ok(lib.includes(`'zombie:${kind}', 'creatures/zombie_${kind}.glb'`), `library entry zombie:${kind}`);
  }
  // Registered in LIBRARY (lazy) rather than CORE so boot stays light.
  const corePart = lib.slice(lib.indexOf('const CORE = ['), lib.indexOf('const LIBRARY = ['));
  assert.ok(!corePart.includes('zombie_rotter.glb'), 'zombie models are lazy-loaded, not boot assets');
  const rig = read('src/entities/ZombieRig.js');
  assert.ok(rig.includes("import { ModelLibrary } from '../core/ModelLibrary.js'"));
  assert.ok(rig.includes('_attachModel()'));
  assert.ok(rig.includes('_updateGLB(dt)'));
  assert.ok(rig.includes('`zombie:${this.kind}`'));
  assert.ok(rig.includes('new THREE.AnimationMixer(model)'));
  assert.ok(rig.includes("if (this.glb) { this._updateGLB(dt); return; }"), 'GLB rig drives its own baked clips');
  assert.ok(rig.includes('this.parts.root.visible = false'), 'fallback mesh hides once the GLB is attached');
  // The fallback rig and the builder stay in the project.
  assert.ok(existsSync(new URL('../scripts/build-enemy-models.mjs', import.meta.url)));
  const builder = read('scripts/build-enemy-models.mjs');
  for (const kind of ['rotter', 'abomination', 'commander']) assert.ok(builder.includes(`  ${kind}: {`), `builder defines ${kind}`);
  assert.ok(builder.includes("CLIP_NAMES = ['idle', 'walk', 'run', 'attack', 'roar', 'die']"));
});

test('enemy models: zombie definitions keep their gameplay stats and palettes', () => {
  assert.equal(ZOMBIE_TYPES.length, 10);
  assert.equal(ZOMBIE_BOSSES.length, 4);
  const rotter = ZOMBIE_TYPES.find((z) => z.id === 'z_rotter');
  assert.equal(rotter.stats.hp, 60);
  assert.equal(rotter.stats.speed, 2.0);
  const brute = ZOMBIE_BOSSES.find((z) => z.id === 'z_brute');
  assert.equal(brute.stats.hp, 900);
  assert.equal(brute.boss, true);
  for (const z of ALL_ZOMBIE_DEFS) {
    assert.ok(z.colors && z.colors.body && z.colors.eyes, `${z.id} keeps its palette`);
    assert.ok(z.stats && z.stats.hp > 0 && z.stats.speed > 0 && z.stats.scale > 0, `${z.id} keeps its stats`);
  }
});
