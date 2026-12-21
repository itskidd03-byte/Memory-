#!/usr/bin/env node
/**
 * build-grab3d-survivors.mjs — builds the human survivor figures from Grab3D
 * CC0 rigged models (https://grab3d.com, CC0 1.0 Universal, AI-assisted).
 *
 * For each entry the 2048 px normal / metal-rough maps are dropped, the base
 * colour map is resized to 448 px JPEG, the mesh is welded and simplified to
 * about 8000 triangles, and the rig is kept intact (24 joints). The source
 * `walk` and `run` clips are kept with their scale channels and head helper
 * bones removed; `idle` (2.4 s) and `grasp` (1.2 s, arms reaching forward) are
 * synthesized on top of the walk start pose, like the other survivor GLBs.
 *
 * Usage: node scripts/build-grab3d-survivors.mjs [id ...]
 *   ids: broker | bruiser | kestrel | cursed   (default: all)
 * Source GLBs are downloaded once into the OS temp folder.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, prune, quantize, simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public/assets/models/characters');
const CACHE_DIR = path.join(os.tmpdir(), 'haunte-grab3d');

const MODELS = [
  { id: 'broker', slug: 'businessman' },        // Shawn: navy pinstripe three-piece suit, dark slick hair, beard
  { id: 'bruiser', slug: 'kunoichi' },          // Tiff: black ponytail, indigo shinobi outfit, red sash
  { id: 'kestrel', slug: 'scientist' },         // Kestrel Vane: curly grey hair, glasses, teal shirt, white lab coat
  { id: 'cursed', slug: 'cyberpunk-character' } // Wayne: bald, techwear, neck bars, eye piece
];

const TARGET_TRIS = 8000;
const TEX_SIZE = 448;

// Joints animated by the game (the 24-joint Grab3D rig minus the head helpers).
const CLIP_BONES = [
  'Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase',
  'Spine02', 'Spine01', 'Spine',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'neck', 'Head',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand'
];
const DROP_BONES = new Set(['head_end', 'headfront']);
const UP = new THREE.Vector3(0, 1, 0);

async function fetchSource(slug) {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, `${slug}-rigged.glb`);
  try {
    const stat = await fs.stat(file);
    if (stat.size > 1e6) return file;
  } catch { /* not cached yet */ }
  const url = `https://grab3d.com/dl/${slug}-rigged/${slug}-rigged.glb`;
  console.log(`  downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed (${res.status}): ${url}`);
  await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

/** Flatten one animation into a lookup by "Bone.path". */
function readTracks(anim) {
  const tracks = new Map();
  for (const ch of anim.listChannels()) {
    const node = ch.getTargetNode();
    if (!node) continue;
    const sampler = ch.getSampler();
    const times = Array.from(sampler.getInput().getArray());
    const values = Array.from(sampler.getOutput().getArray());
    const pathName = ch.getTargetPath();
    const size = pathName === 'rotation' ? 4 : 3;
    tracks.set(`${node.getName()}.${pathName}`, { node, pathName, times, values, size, count: times.length });
  }
  return tracks;
}

/** Rotation part of a matrix, safe for uniformly scaled ancestors. */
function quatOf(m) {
  const e = m.elements;
  const x = new THREE.Vector3(e[0], e[1], e[2]).normalize();
  const y = new THREE.Vector3(e[4], e[5], e[6]).normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** World matrix of a node using the current local pose overrides (by bone name). */
function worldMatrix(node, locals) {
  const chain = [];
  for (let n = node; n; n = n.getParentNode()) chain.push(n);
  const m = new THREE.Matrix4();
  const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), l = new THREE.Matrix4();
  for (let i = chain.length - 1; i >= 0; i--) {
    const n = chain[i];
    const loc = locals.get(n.getName());
    t.fromArray(loc?.t ? loc.t.toArray() : n.getTranslation());
    q.fromArray(loc?.r ? loc.r.toArray() : n.getRotation());
    s.fromArray(n.getScale());
    l.compose(t, q, s);
    m.multiply(l);
  }
  return m;
}

function cloneLocals(base) {
  const out = new Map();
  for (const [bone, loc] of base) out.set(bone, { r: loc.r.clone(), t: loc.t.clone() });
  return out;
}

/** Pose of the rig at frame 0 of the walk clip (local rotations + translations). */
function walkStart(tracks, nodes) {
  const base = new Map();
  for (const bone of CLIP_BONES) {
    const node = nodes.get(bone);
    if (!node) throw new Error(`missing joint ${bone}`);
    const rot = tracks.get(`${bone}.rotation`);
    const tr = tracks.get(`${bone}.translation`);
    const r = rot ? new THREE.Quaternion(rot.values[0], rot.values[1], rot.values[2], rot.values[3]).normalize()
      : new THREE.Quaternion().fromArray(node.getRotation());
    const t = tr ? new THREE.Vector3(tr.values[0], tr.values[1], tr.values[2])
      : new THREE.Vector3().fromArray(node.getTranslation());
    base.set(bone, { r, t });
  }
  return base;
}

/** Character facing frame from the feet: forward = heel to toe. */
function facingFrame(base, nodes) {
  const wp = (bone) => new THREE.Vector3().setFromMatrixPosition(worldMatrix(nodes.get(bone), base));
  const fwd = new THREE.Vector3()
    .add(new THREE.Vector3().subVectors(wp('LeftToeBase'), wp('LeftFoot')))
    .add(new THREE.Vector3().subVectors(wp('RightToeBase'), wp('RightFoot')));
  fwd.y = 0;
  fwd.normalize();
  if (fwd.lengthSq() < 0.5) fwd.set(0, 0, 1);
  const right = new THREE.Vector3().crossVectors(UP, fwd).normalize();
  return { fwd, right };
}

/** Idle: walk start pose with a light breathing sway of arms, spine and head. */
function idlePose(base, u) {
  const locals = cloneLocals(base);
  const w = Math.PI * 2 * u;
  const twist = (bone, x, y, z) => {
    const loc = locals.get(bone);
    if (!loc) return;
    loc.r.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'XYZ')));
  };
  twist('LeftArm', 0.014 * Math.sin(w), 0, 0);
  twist('RightArm', 0.014 * Math.sin(w + 0.6), 0, 0);
  twist('LeftForeArm', 0.016 * Math.sin(w - 0.2), 0, 0);
  twist('RightForeArm', 0.016 * Math.sin(w + 0.4), 0, 0);
  twist('Spine', 0.008 * Math.sin(w), 0, 0);
  twist('Spine01', 0.007 * Math.sin(w - 0.3), 0, 0);
  twist('Spine02', 0.010 * Math.sin(w - 0.15), 0, 0);
  twist('neck', 0.006 * Math.sin(w - 0.4), 0, 0);
  twist('Head', 0.012 * Math.sin(w - 0.5), 0.045 * Math.sin(Math.PI * u), 0.006 * Math.sin(w * 2));
  locals.get('Hips').t.y += 0.15 * Math.sin(Math.PI * u);
  return { locals, hips: locals.get('Hips').t };
}

/**
 * Grasp: lean in slightly and reach both arms forward, hands working up and
 * down. Solved in world space so every source rig (each with its own rest
 * orientation) ends up with the same readable pose.
 */
function graspPose(base, nodes, frame, u) {
  const locals = cloneLocals(base);
  const w = Math.PI * 2 * u;
  const wq = (bone) => quatOf(worldMatrix(nodes.get(bone), locals));
  const wp = (bone) => new THREE.Vector3().setFromMatrixPosition(worldMatrix(nodes.get(bone), locals));
  const localFromWorld = (bone, worldQ) => {
    const parent = nodes.get(bone).getParentNode();
    const pq = locals.has(parent?.getName?.()) ? wq(parent.getName()) : quatOf(worldMatrix(parent, locals));
    locals.get(bone).r.copy(pq.invert().multiply(worldQ));
  };
  const lean = (bone, angle) => {
    const cur = wq(bone);
    const delta = new THREE.Quaternion().setFromAxisAngle(frame.right, angle);
    localFromWorld(bone, delta.multiply(cur));
  };
  // Torso bends toward the work, head follows.
  lean('Spine', 0.08 + 0.008 * Math.sin(w));
  lean('Spine01', 0.055 + 0.006 * Math.sin(w));
  lean('Head', 0.07);
  for (const side of ['Left', 'Right']) {
    const arm = `${side}Arm`, fore = `${side}ForeArm`, hand = `${side}Hand`;
    const phase = side === 'Left' ? 0 : 0.9;
    const bob = Math.sin(w + phase);
    const pArm = wp(arm), pFore = wp(fore), pHand = wp(hand);
    const outSign = Math.sign(new THREE.Vector3().subVectors(pArm, wp('Spine02')).dot(frame.right)) || (side === 'Left' ? 1 : -1);
    const out = frame.right.clone().multiplyScalar(outSign);
    const upperTarget = new THREE.Vector3()
      .addScaledVector(frame.fwd, 0.88 + 0.05 * bob)
      .addScaledVector(UP, -0.36 + 0.05 * bob)
      .addScaledVector(out, 0.10).normalize();
    const foreTarget = new THREE.Vector3()
      .addScaledVector(frame.fwd, 0.93 + 0.03 * bob)
      .addScaledVector(UP, 0.08 + 0.12 * bob)
      .addScaledVector(out, -0.18).normalize();
    const curArmQ = wq(arm);
    const curForeQ = wq(fore);
    const curUpperDir = new THREE.Vector3().subVectors(pFore, pArm).normalize();
    const curForeDir = new THREE.Vector3().subVectors(pHand, pFore).normalize();
    const d1 = new THREE.Quaternion().setFromUnitVectors(curUpperDir, upperTarget);
    const newArmWorld = d1.clone().multiply(curArmQ);
    localFromWorld(arm, newArmWorld);
    const d2 = new THREE.Quaternion().setFromUnitVectors(curForeDir.clone().applyQuaternion(d1), foreTarget);
    const newForeWorld = d2.multiply(d1).multiply(curForeQ);
    locals.get(fore).r.copy(newArmWorld.clone().invert().multiply(newForeWorld));
  }
  const hips = locals.get('Hips').t;
  hips.y += -0.6 + 0.15 * Math.sin(w);
  return { locals, hips };
}

/** Replace a source clip's channels with the cleaned set (no scales, no head helpers). */
function cleanClip(anim) {
  for (const ch of [...anim.listChannels()]) {
    const node = ch.getTargetNode();
    const bone = node?.getName();
    const pathName = ch.getTargetPath();
    const keep = node && (pathName === 'rotation' || pathName === 'translation') && CLIP_BONES.includes(bone) && !DROP_BONES.has(bone);
    if (!keep) ch.dispose();
  }
  const used = new Set(anim.listChannels().map((c) => c.getSampler()));
  for (const s of [...anim.listSamplers()]) if (!used.has(s)) s.dispose();
}

/** Add a synthesized clip: rotation tracks for every clip bone plus Hips translation. */
function addClip(doc, buffer, nodes, name, times, poses) {
  const anim = doc.createAnimation(name);
  const input = doc.createAccessor(`${name}_input`).setType('SCALAR')
    .setArray(Float32Array.from(times.map((t) => +t.toFixed(4)))).setBuffer(buffer);
  for (const bone of CLIP_BONES) {
    const values = new Float32Array(times.length * 4);
    poses.forEach((pose, i) => {
      const q = pose.locals.get(bone).r.normalize();
      values[i * 4] = q.x; values[i * 4 + 1] = q.y; values[i * 4 + 2] = q.z; values[i * 4 + 3] = q.w;
    });
    const out = doc.createAccessor(`${name}_${bone}`).setType('VEC4').setArray(values).setBuffer(buffer);
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(out).setInterpolation('LINEAR');
    anim.addSampler(sampler);
    anim.addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(bone)).setTargetPath('rotation').setSampler(sampler));
  }
  const hips = new Float32Array(times.length * 3);
  poses.forEach((pose, i) => {
    hips[i * 3] = pose.hips.x; hips[i * 3 + 1] = pose.hips.y; hips[i * 3 + 2] = pose.hips.z;
  });
  const hipsOut = doc.createAccessor(`${name}_Hips_t`).setType('VEC3').setArray(hips).setBuffer(buffer);
  const hipsSampler = doc.createAnimationSampler().setInput(input).setOutput(hipsOut).setInterpolation('LINEAR');
  anim.addSampler(hipsSampler);
  anim.addChannel(doc.createAnimationChannel().setTargetNode(nodes.get('Hips')).setTargetPath('translation').setSampler(hipsSampler));
  return anim;
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

async function build(model) {
  const src = await fetchSource(model.slug);
  const doc = await io.read(src);
  const root = doc.getRoot();
  const buffer = root.listBuffers()[0];

  // --- texture: keep only the base colour map at 448 px JPEG ---
  const mat = root.listMaterials()[0];
  const baseTex = mat.getBaseColorTexture();
  if (!baseTex) throw new Error('source has no base colour texture');
  const jpg = await sharp(Buffer.from(baseTex.getImage()))
    .resize(TEX_SIZE, TEX_SIZE, { fit: 'cover' })
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
  baseTex.setImage(new Uint8Array(jpg)).setMimeType('image/jpeg').setName('basecolor');
  for (const m of root.listMaterials()) {
    m.setNormalTexture(null);
    m.setMetallicRoughnessTexture(null);
    m.setOcclusionTexture(null);
    m.setEmissiveTexture(null);
    m.setBaseColorFactor([1, 1, 1, 1]);
    m.setRoughnessFactor(0.86);
    m.setMetallicFactor(0);
    m.setDoubleSided(true);
  }

  // --- mesh: weld, simplify to about 8000 triangles ---
  await MeshoptSimplifier.ready;
  await doc.transform(weld());
  const primOf = () => root.listMeshes()[0].listPrimitives()[0];
  let prim = primOf();
  const srcTris = prim.getIndices().getCount() / 3;
  const targetIdx = TARGET_TRIS * 3;
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TARGET_TRIS / srcTris), error: 0.05, lockBorder: false }));
  prim = primOf();
  if (prim.getIndices().getCount() > targetIdx * 1.15) {
    // Some Grab3D rigs are cut into thousands of small UV islands, which blocks
    // seam-preserving collapses. Permissive mode collapses across the seams;
    // seam vertices are tagged (2) so they can still collapse along the seam.
    const pos = new Float32Array(prim.getAttribute('POSITION').getArray());
    const idx = new Uint32Array(prim.getIndices().getArray());
    const count = pos.length / 3;
    const byPos = new Map();
    const keyOf = (i) => `${Math.round(pos[i * 3] * 1e3)},${Math.round(pos[i * 3 + 1] * 1e3)},${Math.round(pos[i * 3 + 2] * 1e3)}`;
    for (let i = 0; i < count; i++) { const k = keyOf(i); byPos.set(k, (byPos.get(k) || 0) + 1); }
    const seamLock = new Uint8Array(count);
    for (let i = 0; i < count; i++) if (byPos.get(keyOf(i)) > 1) seamLock[i] = 2;
    const [out] = MeshoptSimplifier.simplify(idx, pos, 3, targetIdx, 0.05, ['Permissive'], seamLock);
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(out)).setBuffer(buffer));
    compactPrimitive(prim);
    prim = primOf();
  }
  const tris = prim.getIndices().getCount() / 3;
  console.log(`  mesh: ${tris} tris`);
  // Wrap texture coordinates into [0, 1) so they can be quantized (the sampler repeats).
  const uv = prim.getAttribute('TEXCOORD_0');
  if (uv) {
    const arr = uv.getArray();
    let wrapped = false;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] < 0 || arr[i] > 1) { arr[i] -= Math.floor(arr[i]); wrapped = true; }
    }
    if (wrapped) uv.setArray(arr);
  }

  // --- clips: keep walk/run, synthesize idle/grasp ---
  const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
  let walkTracks = null;
  for (const anim of root.listAnimations()) {
    const lower = (anim.getName() || '').toLowerCase();
    if (lower.includes('walk')) { anim.setName('walk'); cleanClip(anim); walkTracks = readTracks(anim); }
    else if (lower.includes('run')) { anim.setName('run'); cleanClip(anim); }
    else anim.dispose();
  }
  if (!walkTracks) throw new Error('source has no walk clip');
  const base = walkStart(walkTracks, nodes);
  const frame = facingFrame(base, nodes);
  const idleTimes = Array.from({ length: 10 }, (_, i) => (i / 9) * 2.4);
  addClip(doc, buffer, nodes, 'idle', idleTimes, idleTimes.map((t, i) => idlePose(base, i / 9)));
  const graspTimes = Array.from({ length: 10 }, (_, i) => (i / 9) * 1.2);
  addClip(doc, buffer, nodes, 'grasp', graspTimes, graspTimes.map((t, i) => graspPose(base, nodes, frame, i / 9)));

  // --- finish: drop unused data, quantize like the other survivor GLBs ---
  await doc.transform(dedup(), prune());
  await doc.transform(quantize(), prune());

  const outFile = path.join(OUT_DIR, `survivor_${model.id}.glb`);
  const glb = await io.writeBinary(doc);
  await fs.writeFile(outFile, glb);
  const outRoot = doc.getRoot();
  const outTris = Math.round(outRoot.listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3);
  console.log(`  -> ${path.relative(ROOT, outFile)}: ${outTris} tris, ${(glb.length / 1024).toFixed(0)} KB, clips ${outRoot.listAnimations().map((a) => a.getName()).join('/')}`);
}

const wanted = process.argv.slice(2);
const list = wanted.length ? MODELS.filter((m) => wanted.includes(m.id)) : MODELS;
if (!list.length) {
  console.error('unknown model id; use: ' + MODELS.map((m) => m.id).join(', '));
  process.exit(1);
}
for (const model of list) {
  console.log(`[${model.id}] Grab3D ${model.slug}`);
  await build(model);
}
