/**
 * Player.js — the controllable survivor: movement, stamina, attack,
 * sleeping for income, hiding under the bed, and room claiming.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildSurvivor } from '../core/Assets.js';
import { ModelLibrary } from '../core/ModelLibrary.js';
import { MaterialLibrary } from '../core/MaterialLibrary.js';
import { clamp, damp } from '../core/utils.js';
import { WAYNE, SHAWN, TIFF, JESS, MELEE_WEAPONS, ALL_PLAYER_WEAPONS, armorReductionFor, MAX_ARMOR_REDUCTION, tierMods } from '../data/content.js';
import { academyBonuses, FIRE_RATE_MIN_FACTOR, FIRE_RATE_MIN_SECONDS } from '../data/academy.js';
import { prestigeCharMult, prestigeShopMult, prestigeMoneyMult, prestigeDamageMult } from '../core/Prestige.js';
import { characterCurrencyMult, doublerMult } from '../core/Multipliers.js';
import { modsForGame, masteryPerkCount, characterBuildDef, selectedCharacterCosmetic, applyCharacterCosmetic, getExp, expansionEvent } from '../core/Expansion.js';
import { astraMods } from '../core/Astra.js';

/** Imported CC0 weapon models (Mint and Quaternius). Missing keys use the code-built model. */
export const IMPORTED_WEAPON_KEYS = {
  fireAxe: 'mw:weapon_fireAxe', sledge: 'mw:weapon_sledge', runeBlade: 'mw:weapon_runeBlade',
  hatchet: 'mw:weapon_hatchet', katana: 'mw:weapon_katana', boneSaw: 'mw:weapon_boneSaw',
  rebarSpear: 'mw:weapon_rebarSpear', warHammer: 'mw:weapon_warHammer', cleaver: 'mw:weapon_cleaver',
  pitchfork: 'mw:weapon_pitchfork', combatKnife: 'mw:weapon_combatKnife', shovel: 'mw:weapon_shovel',
  barbedBat: 'mw:weapon_barbedBat', boneAxe: 'mw:weapon_boneAxe', plasmaBlade: 'mw:weapon_plasmaBlade',
  voidScythe: 'mw:weapon_voidScythe', dragonMaul: 'mw:weapon_dragonMaul', googolBlade: 'mw:weapon_googolBlade'
};

// Original generated arsenal pack: one dedicated node per non-CC0 melee weapon and per gun.
const ARSENAL_KEY = 'ars:gothic_arsenal';

// Scratch values for placing the weapon in the hand each frame.
const _palmV = new THREE.Vector3();
const _limbV = new THREE.Vector3();
const _gripV = new THREE.Vector3();
const _weaponEuler = new THREE.Euler();
const _weaponQuat = new THREE.Quaternion();

// PBR surface sets applied to the generated weapon materials (by GLB material name).
const WEAPON_SURFACES = {
  W_BlackenedSteel: { set: 'metal', color: '#5d636c', roughness: 0.64, metalness: 0.34, normalScale: 0.75, repeatX: 1.8, repeatY: 1.8 },
  W_WeatheredSteel: { set: 'metal', color: '#c4c8cc', roughness: 0.6, metalness: 0.34, normalScale: 0.75, repeatX: 1.8, repeatY: 1.8 },
  W_AgedSilver: { set: 'metal', color: '#d9dde0', roughness: 0.56, metalness: 0.34, normalScale: 0.65, repeatX: 1.8, repeatY: 1.8 },
  W_AntiqueGold: { set: 'metal', color: '#d0a553', roughness: 0.55, metalness: 0.34, normalScale: 0.65, repeatX: 1.8, repeatY: 1.8 },
  W_Copper: { set: 'metal', color: '#bd7a45', roughness: 0.58, metalness: 0.34, normalScale: 0.65, repeatX: 1.8, repeatY: 1.8 },
  W_IronDark: { set: 'metal', color: '#666c75', roughness: 0.66, metalness: 0.34, normalScale: 0.7, repeatX: 1.8, repeatY: 1.8 },
  W_RustySteel: { set: 'rust', color: '#c39b7c', roughness: 0.86, metalness: 0.22, normalScale: 0.9, repeatX: 1.6, repeatY: 1.6 },
  W_CrimsonMetal: { set: 'metal', color: '#8e2a34', roughness: 0.62, metalness: 0.32, normalScale: 0.7, repeatX: 1.8, repeatY: 1.8 },
  W_DarkWood: { set: 'wood_rotted', color: '#b08a68', roughness: 0.86, metalness: 0.02, normalScale: 0.9, repeatX: 1.2, repeatY: 2.4 }
};
const weaponSurfaceCache = new Map();

/** Merge a generated weapon into one static mesh per material (fewer draw calls on Android). */
function mergeStaticByMaterial(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  let count = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || Array.isArray(o.material)) return;
    let g = o.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(o.matrixWorld);
    g.morphAttributes = {};
    let b = buckets.get(o.material.uuid);
    if (!b) { b = { mat: o.material, geos: [] }; buckets.set(o.material.uuid, b); }
    b.geos.push(g);
    count++;
  });
  if (!count) return root;
  const out = new THREE.Group();
  out.name = root.name || 'weapon';
  for (const b of buckets.values()) {
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!merged) return root;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.name = b.mat.name || 'part';
    out.add(mesh);
  }
  out.userData = { ...root.userData };
  return out;
}

/** Swap generated GLB materials for shared textured PBR materials where a set exists. */
function enhanceWeaponSurface(root) {
  const pick = (m) => {
    if (!m || !m.name) return m;
    const spec = WEAPON_SURFACES[m.name];
    if (!spec || !MaterialLibrary.has(spec.set)) return m;
    let cached = weaponSurfaceCache.get(m.name);
    if (!cached) {
      cached = MaterialLibrary.material(spec.set, spec);
      if (!cached) return m;
      cached.name = m.name;
      weaponSurfaceCache.set(m.name, cached);
    }
    return cached;
  };
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    if (Array.isArray(o.material)) o.material = o.material.map(pick);
    else o.material = pick(o.material);
  });
  return root;
}

/** Hold a melee node upright, fit it to the shared hand size and tag its source. */
function fitMeleeNode(node, tag) {
  const holder = new THREE.Group();
  holder.add(node);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3());
  if (size.x >= size.y && size.x >= size.z) node.rotation.z = Math.PI / 2;
  else if (size.z > size.y) node.rotation.x = -Math.PI / 2;
  if (!ModelLibrary.fit(holder, { w: 1.0, h: 1.22, d: 0.55 })) return null;
  holder.userData.importedKey = tag;
  holder.userData.arsenal = tag.startsWith('ars:') ? 'gothic' : 'cc0';
  return holder;
}

/* ------------------------- mythic weapon models ------------------------- */
function mythicPart(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

/** Dedicated custom melee models for the three prestige mythic swords. */
function buildMythicMeleeMesh(id, color = '#8fe8ff') {
  const g = new THREE.Group();
  const glow = new THREE.MeshBasicMaterial({ color });
  const dark = new THREE.MeshLambertMaterial({ color: '#12151d' });
  const steel = new THREE.MeshLambertMaterial({ color: '#8e98a8' });
  const gold = new THREE.MeshLambertMaterial({ color: '#d8b25a' });
  const ember = new THREE.MeshBasicMaterial({ color: '#ff8a3d' });
  if (id === 'mythicSoulReaver') {
    g.add(mythicPart(new THREE.CylinderGeometry(0.04, 0.055, 1.15, 6), dark, 0, 0.58, 0));
    g.add(mythicPart(new THREE.BoxGeometry(0.46, 0.08, 0.1), steel, 0, 1.18, 0));
    g.add(mythicPart(new THREE.TorusGeometry(0.3, 0.035, 6, 14, Math.PI * 1.35), glow, 0, 1.55, 0, 0, 0, 0.35));
    g.add(mythicPart(new THREE.ConeGeometry(0.17, 0.92, 4), glow, 0, 1.72, 0, 0, 0, 0.42));
    for (const side of [-1, 1]) {
      g.add(mythicPart(new THREE.ConeGeometry(0.07, 0.42, 4), steel, side * 0.3, 1.42, 0, 0, 0, side * 0.9));
    }
    g.add(mythicPart(new THREE.TorusGeometry(0.13, 0.03, 6, 12), glow, 0, 1.18, 0, Math.PI / 2, 0, 0));
    g.add(mythicPart(new THREE.IcosahedronGeometry(0.11, 0), glow, 0, 0.98, 0.06));
  } else if (id === 'mythicDragonfall') {
    g.add(mythicPart(new THREE.CylinderGeometry(0.055, 0.075, 0.7, 6), dark, 0, 0.36, 0));
    g.add(mythicPart(new THREE.BoxGeometry(0.74, 0.14, 0.16), ember, 0, 0.78, 0));
    g.add(mythicPart(new THREE.BoxGeometry(0.26, 1.5, 0.09), steel, 0, 1.55, 0));
    g.add(mythicPart(new THREE.ConeGeometry(0.18, 0.58, 4), ember, 0, 2.55, 0));
    for (let i = 0; i < 5; i++) {
      const side = i % 2 ? 1 : -1;
      g.add(mythicPart(new THREE.ConeGeometry(0.075, 0.32, 4), ember, side * 0.19, 1.06 + i * 0.26, 0, 0, 0, -side * 0.95));
    }
    for (const side of [-1, 1]) {
      g.add(mythicPart(new THREE.ConeGeometry(0.1, 0.62, 4), dark, side * 0.42, 0.98, 0, 0, 0, side * 0.72));
      g.add(mythicPart(new THREE.ConeGeometry(0.055, 0.34, 4), ember, side * 0.64, 1.26, 0, 0, 0, side * 0.55));
    }
    g.add(mythicPart(new THREE.SphereGeometry(0.14, 8, 6), ember, 0, 1.02, 0.09));
  } else {
    g.add(mythicPart(new THREE.CylinderGeometry(0.045, 0.06, 0.86, 6), gold, 0, 0.44, 0));
    g.add(mythicPart(new THREE.CylinderGeometry(0.34, 0.34, 0.055, 12), gold, 0, 0.9, 0, Math.PI / 2, 0, 0));
    g.add(mythicPart(new THREE.BoxGeometry(0.26, 1.7, 0.07), new THREE.MeshBasicMaterial({ color: '#fff4c8' }), 0, 1.72, 0));
    g.add(mythicPart(new THREE.BoxGeometry(0.07, 1.62, 0.1), glow, 0, 1.72, 0));
    g.add(mythicPart(new THREE.ConeGeometry(0.16, 0.72, 4), glow, 0, 2.82, 0));
    for (const side of [-1, 1]) {
      g.add(mythicPart(new THREE.ConeGeometry(0.09, 0.56, 4), gold, side * 0.36, 1.16, 0, 0, 0, side * 0.8));
      g.add(mythicPart(new THREE.BoxGeometry(0.07, 0.42, 0.08), gold, side * 0.2, 1.1, 0, 0, 0, side * 0.22));
    }
    g.add(mythicPart(new THREE.TorusGeometry(0.19, 0.035, 6, 16), glow, 0, 1.15, 0, Math.PI / 2, 0, 0));
  }
  return g;
}

/** Dedicated custom gun models for the two prestige mythic guns. */
function buildMythicGunMesh(id, color = '#b8a0ff') {
  const g = new THREE.Group();
  const glow = new THREE.MeshBasicMaterial({ color });
  const dark = new THREE.MeshLambertMaterial({ color: '#14131c' });
  const steel = new THREE.MeshLambertMaterial({ color: '#778096' });
  const pale = new THREE.MeshLambertMaterial({ color: '#d8d4e8' });
  if (id === 'waynesRevengePistol') {
    // Wayne's Revenge Pistol: gothic demonic hand cannon with a red burning core.
    const red = new THREE.MeshBasicMaterial({ color: '#ff2a2a' });
    const ember = new THREE.MeshLambertMaterial({ color: '#5a0e12', emissive: '#ff2a2a', emissiveIntensity: 1.2 });
    const obsidian = new THREE.MeshLambertMaterial({ color: '#0d0a10' });
    const iron = new THREE.MeshLambertMaterial({ color: '#3a3340' });
    const bone = new THREE.MeshLambertMaterial({ color: '#d8c9b0' });
    g.add(mythicPart(new THREE.BoxGeometry(0.22, 0.2, 0.52), obsidian, 0, 0.26, 0.12));
    g.add(mythicPart(new THREE.CylinderGeometry(0.085, 0.1, 0.5, 8), iron, 0, 0.27, 0.56, Math.PI / 2, 0, 0));
    g.add(mythicPart(new THREE.TorusGeometry(0.1, 0.03, 6, 14), red, 0, 0.27, 0.82));
    g.add(mythicPart(new THREE.OctahedronGeometry(0.085, 0), red, 0, 0.42, 0.1));
    for (const side of [-1, 1]) {
      g.add(mythicPart(new THREE.ConeGeometry(0.055, 0.36, 4), bone, side * 0.17, 0.5, 0.06, 0.25, 0, side * 0.55));
      g.add(mythicPart(new THREE.ConeGeometry(0.035, 0.2, 4), iron, side * 0.12, 0.36, 0.66, 0.5, 0, side * 0.4));
    }
    g.add(mythicPart(new THREE.BoxGeometry(0.1, 0.32, 0.14), obsidian, 0, 0.0, -0.14, -0.32, 0, 0));
    g.add(mythicPart(new THREE.TorusGeometry(0.15, 0.028, 6, 12), red, 0, 0.26, 0.02, Math.PI / 2, 0, 0));
    g.add(mythicPart(new THREE.BoxGeometry(0.05, 0.07, 0.24), ember, 0, 0.4, 0.3));
    return g;
  }
  if (id === 'mythicNebulaRepeater') {
    g.add(mythicPart(new THREE.BoxGeometry(0.2, 0.2, 0.56), dark, 0, 0.22, 0.08));
    for (const x of [-0.085, 0, 0.085]) {
      g.add(mythicPart(new THREE.CylinderGeometry(0.032, 0.04, 0.66, 8), steel, x, 0.25, 0.56, Math.PI / 2, 0, 0));
      g.add(mythicPart(new THREE.SphereGeometry(0.045, 6, 4), glow, x, 0.25, 0.9));
    }
    g.add(mythicPart(new THREE.TorusGeometry(0.19, 0.032, 6, 16), glow, 0, 0.25, 0.3, 0, 0, 0));
    g.add(mythicPart(new THREE.TorusGeometry(0.15, 0.024, 6, 14), pale, 0, 0.25, 0.42, Math.PI / 2, 0, 0));
    g.add(mythicPart(new THREE.OctahedronGeometry(0.11, 0), glow, 0, 0.43, 0.08));
    g.add(mythicPart(new THREE.BoxGeometry(0.09, 0.28, 0.12), dark, 0, 0.02, -0.12, -0.25, 0, 0));
    g.add(mythicPart(new THREE.BoxGeometry(0.05, 0.07, 0.28), pale, 0, 0.34, 0.24));
  } else {
    g.add(mythicPart(new THREE.BoxGeometry(0.27, 0.24, 0.62), dark, 0, 0.24, 0.1));
    g.add(mythicPart(new THREE.CylinderGeometry(0.09, 0.13, 0.62, 8), steel, 0, 0.25, 0.68, Math.PI / 2, 0, 0));
    g.add(mythicPart(new THREE.TorusGeometry(0.14, 0.035, 6, 14), glow, 0, 0.25, 0.94, 0, 0, 0));
    for (const side of [-1, 1]) {
      g.add(mythicPart(new THREE.ConeGeometry(0.075, 0.52, 4), steel, side * 0.2, 0.42, 0.38, 0.35, 0, side * 0.42));
      g.add(mythicPart(new THREE.BoxGeometry(0.06, 0.3, 0.3), dark, side * 0.17, 0.08, -0.02));
    }
    g.add(mythicPart(new THREE.OctahedronGeometry(0.12, 0), glow, 0, 0.46, 0.02));
    g.add(mythicPart(new THREE.BoxGeometry(0.11, 0.3, 0.14), dark, 0, 0.02, -0.2, -0.28, 0, 0));
    g.add(mythicPart(new THREE.TorusGeometry(0.17, 0.028, 6, 12), glow, 0, 0.24, 0.12, Math.PI / 2, 0, 0));
  }
  return g;
}

/* ---- Procedural detail textures for the code-built fallback weapons (no files, cached once) ---- */
const weaponTexCache = {};
function weaponDetailTexture(kind) {
  if (typeof document === 'undefined') return null;
  if (weaponTexCache[kind] !== undefined) return weaponTexCache[kind];
  let c;
  try { c = document.createElement('canvas'); } catch { weaponTexCache[kind] = null; return null; }
  c.width = 64; c.height = 64;
  const ctx = c.getContext && c.getContext('2d');
  if (!ctx) { weaponTexCache[kind] = null; return null; }
  // Near-white base: the map only adds grain, bands and scratches, so material colours stay the same.
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(0, 0, 64, 64);
  if (kind === 'wood') {
    for (let i = 0; i < 22; i++) {
      const x = (i * 11) % 64;
      ctx.strokeStyle = `rgba(60, 36, 16, ${0.16 + (i % 3) * 0.05})`;
      ctx.lineWidth = 1 + (i % 2);
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.bezierCurveTo(x + 4, 20, x - 3, 42, x + 2, 64);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(40, 22, 8, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(20, 18, 3, 5, 0.3, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(47, 46, 2.5, 4, -0.2, 0, Math.PI * 2); ctx.stroke();
  } else if (kind === 'leather') {
    // Diagonal leather wrap bands with stitch dots.
    for (let i = -64; i < 128; i += 9) {
      ctx.strokeStyle = 'rgba(30, 18, 10, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 64, 64); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    for (let i = 4; i < 64; i += 8) for (let j = 3; j < 64; j += 8) ctx.fillRect(i, j, 1.4, 1.4);
  } else {
    // Brushed steel: long streaks, small scratches and a soft hammered mottle.
    for (let i = 0; i < 44; i++) {
      const y = (i * 7 + (i % 3) * 2) % 64;
      ctx.strokeStyle = `rgba(${i % 2 ? '0,0,0' : '255,255,255'}, ${0.05 + (i % 4) * 0.02})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(64, y + 0.5); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 7; i++) {
      const x = (i * 17 + 5) % 64, y = (i * 23) % 64;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 7, y + 10); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.07)';
    for (let i = 0; i < 64; i += 6) for (let j = 0; j < 64; j += 6) if ((i + j) / 6 % 2 === 0) ctx.fillRect(i, j, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  weaponTexCache[kind] = tex;
  return tex;
}
function weaponMapped(material, kind) {
  const map = weaponDetailTexture(kind);
  if (map && material) { material.map = map; material.needsUpdate = true; }
  return material;
}

/** Build the visible melee weapon for a weapon definition. Each id has its own silhouette. */
export function buildMeleeWeaponMesh(w = MELEE_WEAPONS[0]) {
  const g = new THREE.Group();
  if (w.rarity === 'mythic') return buildMythicMeleeMesh(w.id, w.color);
  const importedKey = IMPORTED_WEAPON_KEYS[w.id];
  // Melee weapons without a CC0 import use their own generated gothic-arsenal node.
  if (!importedKey && ModelLibrary.has(ARSENAL_KEY)) {
    const raw = ModelLibrary.extract(ARSENAL_KEY, `w_${w.id}`);
    if (raw) {
      const gm = mergeStaticByMaterial(raw);
      enhanceWeaponSurface(gm);
      const holder = fitMeleeNode(gm, `ars:w_${w.id}`);
      if (holder) return holder;
    }
  }
  if (importedKey && ModelLibrary.has(importedKey)) {
    const gm = ModelLibrary.get(importedKey);
    if (gm) {
      const holder = new THREE.Group();
      holder.add(gm);
      holder.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(holder);
      const size = box.getSize(new THREE.Vector3());
      // Hold the weapon upright: turn the longest axis onto Y when it lies flat.
      if (size.x >= size.y && size.x >= size.z) gm.rotation.z = Math.PI / 2;
      else if (size.z > size.y) gm.rotation.x = -Math.PI / 2;
      if (ModelLibrary.fit(holder, { w: 1.0, h: 1.22, d: 0.55 })) {
        holder.userData.importedKey = importedKey;
        return holder;
      }
    }
  }
  const metal = weaponMapped(new THREE.MeshLambertMaterial({ color: w.color || '#c9c2b4' }), 'steel');
  const dark = weaponMapped(new THREE.MeshLambertMaterial({ color: '#2a2420' }), 'leather');
  const wood = weaponMapped(new THREE.MeshLambertMaterial({ color: '#5a4028' }), 'wood');
  const glow = new THREE.MeshBasicMaterial({ color: w.color || '#9fe8ff' });
  const white = weaponMapped(new THREE.MeshLambertMaterial({ color: '#f2ede3' }), 'steel');
  const grip = weaponMapped(new THREE.MeshLambertMaterial({ color: '#3a2a1e' }), 'leather');
  const steelDark = weaponMapped(new THREE.MeshLambertMaterial({ color: '#6a6f78' }), 'steel');
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };
  switch (w.id) {
    case 'fireAxe':
    case 'sledge': {
      const heavy = w.id === 'sledge';
      add(new THREE.CylinderGeometry(0.035, 0.045, heavy ? 1.15 : 0.9, 6), dark, 0, 0.35, 0);
      add(new THREE.BoxGeometry(heavy ? 0.4 : 0.34, heavy ? 0.26 : 0.22, 0.1), metal, 0.09, heavy ? 0.95 : 0.78, 0);
      break;
    }
    case 'runeBlade': {
      add(new THREE.CylinderGeometry(0.032, 0.038, 0.28, 6), dark, 0, 0.1, 0);
      add(new THREE.BoxGeometry(0.1, 0.9, 0.035), metal, 0, 0.66, 0, 0, 0, -0.05);
      add(new THREE.BoxGeometry(0.04, 0.6, 0.045), new THREE.MeshBasicMaterial({ color: '#9fe8ff' }), 0, 0.66, 0, 0, 0, -0.05);
      // Sharpened edge bevel and two guard pins.
      add(new THREE.BoxGeometry(0.016, 0.86, 0.04), white, 0.05, 0.66, 0, 0, 0, -0.05);
      add(new THREE.BoxGeometry(0.17, 0.035, 0.055), steelDark, 0, 0.225, 0);
      for (const sx of [-0.06, 0.06]) add(new THREE.SphereGeometry(0.013, 5, 4), white, sx, 0.225, 0.03);
      break;
    }
    case 'machete': {
      add(new THREE.CylinderGeometry(0.035, 0.04, 0.26, 6), dark, 0, 0.1, 0);
      add(new THREE.BoxGeometry(0.1, 0.62, 0.035), metal, 0, 0.52, 0, 0, 0, -0.06);
      // Edge bevel, fuller groove and cross pins.
      add(new THREE.BoxGeometry(0.014, 0.56, 0.04), white, 0.049, 0.52, 0, 0, 0, -0.06);
      add(new THREE.BoxGeometry(0.016, 0.44, 0.038), dark, -0.014, 0.52, 0, 0, 0, -0.06);
      for (const yy of [0.265, 0.315]) add(new THREE.CylinderGeometry(0.011, 0.011, 0.055, 6), white, -0.02, yy, 0, 0, 0, Math.PI / 2);
      add(new THREE.BoxGeometry(0.14, 0.032, 0.05), steelDark, 0, 0.215, 0);
      break;
    }
    case 'pipe': {
      add(new THREE.CylinderGeometry(0.045, 0.05, 0.85, 6), metal, 0, 0.34, 0);
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 6), dark, 0, 0.7, 0);
      break;
    }
    case 'crowbar': {
      add(new THREE.CylinderGeometry(0.028, 0.034, 0.92, 6), metal, 0, 0.44, 0);
      add(new THREE.TorusGeometry(0.12, 0.028, 6, 10, Math.PI), metal, 0.1, 0.9, 0, 0, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 6), dark, 0, 0.08, 0);
      add(new THREE.BoxGeometry(0.14, 0.035, 0.04), metal, 0.19, 0.78, 0);
      break;
    }
    case 'hatchet': {
      add(new THREE.CylinderGeometry(0.032, 0.042, 0.76, 6), wood, 0, 0.34, 0);
      add(new THREE.BoxGeometry(0.24, 0.2, 0.05), metal, 0.13, 0.72, 0);
      add(new THREE.ConeGeometry(0.11, 0.17, 4), white, 0.29, 0.72, 0, 0, 0, -Math.PI / 2);
      add(new THREE.ConeGeometry(0.045, 0.12, 4), metal, -0.06, 0.72, 0, 0, 0, Math.PI / 2);
      break;
    }
    case 'katana': {
      add(new THREE.CylinderGeometry(0.026, 0.03, 0.34, 6), dark, 0, 0.12, 0);
      add(new THREE.CylinderGeometry(0.095, 0.095, 0.025, 12), metal, 0, 0.31, 0);
      add(new THREE.BoxGeometry(0.055, 1.05, 0.028), metal, 0.02, 0.85, 0, 0, 0, -0.05);
      add(new THREE.BoxGeometry(0.018, 0.98, 0.032), white, 0.052, 0.85, 0, 0, 0, -0.05);
      // Habaki blade collar, fuller groove and two bamboo grip pins.
      add(new THREE.BoxGeometry(0.062, 0.07, 0.042), steelDark, 0.02, 0.345, 0);
      add(new THREE.BoxGeometry(0.01, 0.92, 0.032), dark, -0.008, 0.85, 0, 0, 0, -0.05);
      for (const yy of [0.075, 0.165]) add(new THREE.CylinderGeometry(0.008, 0.008, 0.064, 5), white, 0, yy, 0.005, 0, 0, Math.PI / 2);
      break;
    }
    case 'boneSaw': {
      add(new THREE.BoxGeometry(0.09, 0.22, 0.08), dark, 0, 0.06, 0);
      add(new THREE.SphereGeometry(0.065, 6, 5), metal, 0, 0.19, 0);
      add(new THREE.BoxGeometry(0.075, 0.74, 0.03), metal, 0.02, 0.53, 0);
      for (let i = 0; i < 7; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        add(new THREE.ConeGeometry(0.04, 0.09, 3), white, side * 0.07, 0.25 + i * 0.09, 0, 0, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2);
      }
      break;
    }
    case 'stopSign': {
      add(new THREE.CylinderGeometry(0.03, 0.032, 1.02, 6), dark, 0, 0.45, 0);
      add(new THREE.CylinderGeometry(0.3, 0.3, 0.035, 8), metal, 0, 1.02, 0, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.235, 0.235, 0.045, 8), white, 0, 1.02, 0, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 8), metal, 0, 1.02, 0, Math.PI / 2, 0, 0);
      add(new THREE.BoxGeometry(0.32, 0.08, 0.055), white, 0, 1.02, 0);
      break;
    }
    case 'rebarSpear': {
      add(new THREE.CylinderGeometry(0.025, 0.03, 1.28, 5), metal, 0, 0.5, 0);
      add(new THREE.BoxGeometry(0.15, 0.03, 0.03), dark, 0, 0.42, 0);
      add(new THREE.BoxGeometry(0.15, 0.03, 0.03), dark, 0, 0.72, 0);
      add(new THREE.ConeGeometry(0.065, 0.26, 4), metal, 0, 1.26, 0);
      add(new THREE.TorusGeometry(0.07, 0.02, 5, 8, Math.PI), metal, -0.05, 1.1, 0, 0, 0, Math.PI / 2);
      break;
    }
    case 'chainsaw': {
      add(new THREE.BoxGeometry(0.24, 0.24, 0.16), metal, 0, 0.24, 0);
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 8), dark, 0.12, 0.3, 0, 0, 0, Math.PI / 2);
      add(new THREE.TorusGeometry(0.11, 0.028, 6, 10), dark, 0, 0.46, 0, Math.PI / 2, 0, 0);
      add(new THREE.BoxGeometry(0.1, 0.72, 0.045), metal, 0.04, 0.68, 0);
      for (let i = 0; i < 6; i++) {
        add(new THREE.BoxGeometry(0.035, 0.05, 0.055), dark, 0.04 + (i % 2 ? 0.055 : -0.055), 0.4 + i * 0.1, 0);
      }
      add(new THREE.ConeGeometry(0.08, 0.16, 4), metal, 0.04, 1.08, 0);
      break;
    }
    case 'warHammer': {
      add(new THREE.CylinderGeometry(0.032, 0.042, 1.02, 6), dark, 0, 0.44, 0);
      add(new THREE.BoxGeometry(0.34, 0.28, 0.26), metal, 0, 0.98, 0);
      add(new THREE.BoxGeometry(0.12, 0.33, 0.3), dark, 0.23, 0.98, 0);
      add(new THREE.BoxGeometry(0.12, 0.33, 0.3), dark, -0.23, 0.98, 0);
      add(new THREE.ConeGeometry(0.06, 0.2, 4), metal, 0, 1.2, 0);
      add(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 6), white, 0, 0.12, 0);
      break;
    }
    case 'cleaver': {
      add(new THREE.CylinderGeometry(0.036, 0.042, 0.24, 6), dark, 0, 0.09, 0);
      add(new THREE.BoxGeometry(0.27, 0.62, 0.035), metal, 0.08, 0.55, 0);
      add(new THREE.BoxGeometry(0.3, 0.06, 0.045), white, 0.09, 0.85, 0);
      add(new THREE.TorusGeometry(0.04, 0.014, 6, 10), dark, 0.18, 0.76, 0, 0, 0, 0);
      add(new THREE.BoxGeometry(0.05, 0.14, 0.045), metal, -0.05, 0.33, 0);
      // Honed edge strip, spine bevel and rivet row.
      add(new THREE.BoxGeometry(0.02, 0.56, 0.04), white, 0.218, 0.55, 0);
      add(new THREE.BoxGeometry(0.24, 0.022, 0.04), dark, 0.085, 0.855, 0);
      for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.015, 5, 4), dark, -0.02, 0.4 + i * 0.12, 0.022);
      break;
    }
    case 'pitchfork': {
      add(new THREE.CylinderGeometry(0.03, 0.036, 1.08, 6), wood, 0, 0.46, 0);
      add(new THREE.BoxGeometry(0.34, 0.07, 0.055), metal, 0, 0.98, 0);
      for (const x of [-0.15, 0, 0.15]) add(new THREE.ConeGeometry(0.032, 0.34, 4), metal, x, 1.16, 0);
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 6), dark, 0, 0.92, 0);
      break;
    }
    case 'golfClub': {
      add(new THREE.CylinderGeometry(0.022, 0.03, 0.95, 6), metal, 0, 0.4, 0);
      add(new THREE.CylinderGeometry(0.035, 0.04, 0.26, 6), dark, 0, 0.08, 0);
      add(new THREE.BoxGeometry(0.22, 0.13, 0.16), metal, 0.13, 0.89, 0.03, 0, 0, 0.35);
      add(new THREE.BoxGeometry(0.04, 0.11, 0.17), white, 0.24, 0.91, 0.03, 0, 0, 0.35);
      add(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 8), white, 0, 0.94, 0);
      break;
    }
    case 'wrench': {
      add(new THREE.BoxGeometry(0.08, 0.86, 0.055), metal, 0, 0.4, 0);
      add(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 6), dark, 0, 0.1, 0);
      add(new THREE.BoxGeometry(0.24, 0.12, 0.065), metal, 0, 0.86, 0);
      add(new THREE.BoxGeometry(0.06, 0.2, 0.065), metal, 0.095, 1.0, 0);
      add(new THREE.BoxGeometry(0.06, 0.2, 0.065), metal, -0.095, 1.0, 0);
      add(new THREE.TorusGeometry(0.07, 0.022, 6, 10), dark, 0, 0.7, 0.01, Math.PI / 2, 0, 0);
      break;
    }
    case 'combatKnife': {
      add(new THREE.CylinderGeometry(0.03, 0.034, 0.22, 6), dark, 0, 0.08, 0);
      add(new THREE.BoxGeometry(0.17, 0.035, 0.065), metal, 0, 0.2, 0);
      add(new THREE.BoxGeometry(0.055, 0.48, 0.026), metal, 0.02, 0.46, 0);
      add(new THREE.BoxGeometry(0.045, 0.14, 0.026), white, 0.035, 0.75, 0, 0, 0, -0.3);
      for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.02, 0.035, 0.03), dark, -0.035, 0.3 + i * 0.07, 0);
      break;
    }
    case 'shovel': {
      add(new THREE.CylinderGeometry(0.028, 0.034, 0.92, 6), wood, 0, 0.38, 0);
      add(new THREE.TorusGeometry(0.09, 0.024, 6, 10), metal, 0, 0.88, 0);
      add(new THREE.CylinderGeometry(0.045, 0.035, 0.16, 6), metal, 0, 0.82, 0);
      add(new THREE.BoxGeometry(0.26, 0.38, 0.035), metal, 0, 1.02, 0);
      add(new THREE.ConeGeometry(0.13, 0.2, 4), metal, 0, 1.3, 0);
      add(new THREE.BoxGeometry(0.05, 0.34, 0.045), dark, 0, 1.02, 0);
      break;
    }
    case 'barbedBat': {
      add(new THREE.CylinderGeometry(0.08, 0.042, 0.96, 6), metal, 0, 0.44, 0);
      add(new THREE.SphereGeometry(0.06, 6, 5), dark, 0, 0.02, 0);
      add(new THREE.CylinderGeometry(0.047, 0.047, 0.2, 6), dark, 0, 0.14, 0);
      for (let i = 0; i < 7; i++) {
        const a = i * 1.7;
        add(new THREE.ConeGeometry(0.032, 0.12, 4), white, Math.cos(a) * 0.085, 0.5 + i * 0.065, Math.sin(a) * 0.085, Math.cos(a) * Math.PI / 2, 0, -Math.sin(a) * Math.PI / 2);
      }
      break;
    }
    case 'boneAxe': {
      add(new THREE.CylinderGeometry(0.034, 0.04, 0.98, 6), dark, 0, 0.42, 0);
      add(new THREE.SphereGeometry(0.12, 6, 5), metal, 0, 1.02, 0);
      add(new THREE.BoxGeometry(0.32, 0.24, 0.045), white, 0.22, 1.0, 0, 0, 0, 0.18);
      add(new THREE.BoxGeometry(0.32, 0.24, 0.045), white, -0.22, 1.0, 0, 0, 0, -0.18);
      add(new THREE.ConeGeometry(0.045, 0.22, 4), metal, 0.11, 1.16, 0, 0, 0, -0.5);
      add(new THREE.ConeGeometry(0.045, 0.22, 4), metal, -0.11, 1.16, 0, 0, 0, 0.5);
      break;
    }
    case 'plasmaBlade': {
      add(new THREE.CylinderGeometry(0.035, 0.042, 0.26, 6), dark, 0, 0.1, 0);
      add(new THREE.BoxGeometry(0.15, 0.07, 0.09), metal, 0, 0.25, 0);
      add(new THREE.BoxGeometry(0.07, 0.92, 0.045), glow, 0, 0.74, 0);
      add(new THREE.BoxGeometry(0.025, 0.8, 0.06), white, 0, 0.74, 0);
      add(new THREE.TorusGeometry(0.1, 0.024, 6, 12), glow, 0, 0.3, 0, Math.PI / 2, 0, 0);
      break;
    }
    case 'voidScythe': {
      add(new THREE.CylinderGeometry(0.03, 0.036, 1.3, 6), dark, 0, 0.56, 0);
      add(new THREE.TorusGeometry(0.44, 0.055, 6, 14, Math.PI * 0.9), metal, 0.3, 1.15, 0, 0, 0, -Math.PI / 2);
      add(new THREE.ConeGeometry(0.07, 0.32, 4), metal, 0.7, 1.02, 0, 0, 0, -0.9);
      add(new THREE.SphereGeometry(0.1, 7, 5), glow, 0, 1.02, 0.09);
      add(new THREE.TorusGeometry(0.15, 0.022, 6, 12), glow, 0, 1.02, 0.09, Math.PI / 2, 0, 0);
      break;
    }
    case 'dragonMaul': {
      add(new THREE.CylinderGeometry(0.04, 0.05, 1.04, 6), dark, 0, 0.42, 0);
      add(new THREE.BoxGeometry(0.36, 0.34, 0.3), metal, 0, 0.98, 0);
      add(new THREE.BoxGeometry(0.25, 0.19, 0.2), metal, 0, 1.0, 0.22);
      add(new THREE.ConeGeometry(0.055, 0.24, 4), dark, 0.15, 1.22, 0, 0, 0, -0.35);
      add(new THREE.ConeGeometry(0.055, 0.24, 4), dark, -0.15, 1.22, 0, 0, 0, 0.35);
      add(new THREE.BoxGeometry(0.045, 0.05, 0.045), glow, 0.09, 1.08, 0.33);
      add(new THREE.BoxGeometry(0.045, 0.05, 0.045), glow, -0.09, 1.08, 0.33);
      for (const x of [-0.09, 0, 0.09]) add(new THREE.ConeGeometry(0.03, 0.1, 4), white, x, 0.88, 0.24, Math.PI, 0, 0);
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 6), white, 0, 0.1, 0);
      break;
    }
    case 'googolBlade': {
      add(new THREE.CylinderGeometry(0.035, 0.042, 0.3, 6), dark, 0, 0.1, 0);
      add(new THREE.BoxGeometry(0.12, 1.04, 0.045), metal, 0, 0.86, 0);
      add(new THREE.BoxGeometry(0.03, 0.9, 0.06), glow, 0, 0.86, 0);
      add(new THREE.ConeGeometry(0.08, 0.24, 4), metal, 0, 1.44, 0);
      add(new THREE.SphereGeometry(0.11, 7, 5), glow, 0, 0.34, 0);
      add(new THREE.BoxGeometry(0.24, 0.07, 0.06), metal, 0.19, 0.4, 0, 0, 0, 0.5);
      add(new THREE.BoxGeometry(0.24, 0.07, 0.06), metal, -0.19, 0.4, 0, 0, 0, -0.5);
      add(new THREE.BoxGeometry(0.16, 0.05, 0.055), white, 0, 0.55, 0);
      add(new THREE.BoxGeometry(0.09, 0.38, 0.03), metal, 0.13, 1.0, 0, 0, 0, 0.12);
      add(new THREE.BoxGeometry(0.09, 0.38, 0.03), metal, -0.13, 1.0, 0, 0, 0, -0.12);
      break;
    }
    case 'obsidianCleaver': {
      add(new THREE.CylinderGeometry(0.04, 0.045, 0.3, 6), dark, 0, 0.12, 0);
      add(new THREE.BoxGeometry(0.34, 0.82, 0.05), new THREE.MeshLambertMaterial({ color: '#1c1a22' }), 0.1, 0.7, 0);
      add(new THREE.BoxGeometry(0.06, 0.86, 0.06), glow, 0.27, 0.7, 0);
      add(new THREE.ConeGeometry(0.09, 0.26, 4), glow, 0.1, 1.22, 0);
      break;
    }
    case 'sunFireAxe': {
      add(new THREE.CylinderGeometry(0.036, 0.046, 1.08, 6), dark, 0, 0.42, 0);
      add(new THREE.BoxGeometry(0.42, 0.3, 0.07), metal, 0.17, 0.92, 0);
      add(new THREE.BoxGeometry(0.12, 0.36, 0.09), glow, 0.38, 0.92, 0);
      add(new THREE.ConeGeometry(0.08, 0.2, 4), glow, -0.14, 0.92, 0, 0, 0, Math.PI / 2);
      add(new THREE.SphereGeometry(0.08, 6, 5), glow, 0, 0.15, 0);
      break;
    }
    case 'voidReaper': {
      add(new THREE.CylinderGeometry(0.03, 0.036, 1.42, 6), dark, 0, 0.6, 0);
      add(new THREE.TorusGeometry(0.5, 0.05, 6, 16, Math.PI * 1.15), metal, -0.3, 1.28, 0, 0, 0, Math.PI / 2);
      add(new THREE.ConeGeometry(0.08, 0.42, 4), glow, -0.8, 1.08, 0, 0, 0, 0.9);
      add(new THREE.OctahedronGeometry(0.12, 0), glow, 0, 1.08, 0);
      add(new THREE.TorusGeometry(0.18, 0.025, 6, 12), glow, 0, 1.08, 0, Math.PI / 2, 0, 0);
      break;
    }
    case 'titanBreaker': {
      add(new THREE.CylinderGeometry(0.05, 0.06, 1.12, 6), dark, 0, 0.46, 0);
      add(new THREE.BoxGeometry(0.52, 0.44, 0.38), metal, 0, 1.06, 0);
      add(new THREE.BoxGeometry(0.18, 0.5, 0.42), goldMat(), 0, 1.06, 0);
      for (const x of [-0.3, 0.3]) add(new THREE.ConeGeometry(0.08, 0.24, 5), glow, x, 1.06, 0, 0, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2);
      add(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 6), glow, 0, 0.1, 0);
      break;
    }
    case 'heavenSplitter': {
      add(new THREE.CylinderGeometry(0.035, 0.045, 0.34, 6), dark, 0, 0.12, 0);
      add(new THREE.BoxGeometry(0.15, 1.18, 0.05), metal, 0, 0.94, 0);
      add(new THREE.BoxGeometry(0.035, 1.1, 0.075), glow, 0, 0.94, 0);
      add(new THREE.ConeGeometry(0.1, 0.3, 4), glow, 0, 1.62, 0);
      add(new THREE.BoxGeometry(0.46, 0.08, 0.07), white, 0.3, 0.52, 0, 0, 0, 0.45);
      add(new THREE.BoxGeometry(0.46, 0.08, 0.07), white, -0.3, 0.52, 0, 0, 0, -0.45);
      add(new THREE.TorusGeometry(0.16, 0.03, 6, 14), glow, 0, 0.38, 0, Math.PI / 2, 0, 0);
      break;
    }
    default: {
      // Parametric weapon model for shop weapons without a hand-built case.
      // A hash of the id gives each weapon its own shape, length and fittings.
      let h = 2166136261;
      for (let i = 0; i < String(w.id).length; i++) h = Math.imul(h ^ String(w.id).charCodeAt(i), 16777619) >>> 0;
      const r = (n, min, max) => min + (((h >>> (n % 20)) % 997) / 997) * (max - min);
      const id = String(w.id);
      const shaft = r(1, 0.72, 1.12);
      const isAxe = /axe|hatchet|cleaver/i.test(id);
      const isHammer = /hammer|maul|breaker/i.test(id);
      const isBlade = /knife|blade|saw|reaver|sword|slayer/i.test(id);
      const isClub = /club|baton|pipe|iron/i.test(id);
      add(new THREE.CylinderGeometry(r(2, 0.026, 0.042), r(3, 0.034, 0.052), shaft, 6), isClub ? metal : wood, 0, shaft / 2, 0);
      const top = shaft + r(4, -0.04, 0.06);
      const wide = r(5, 0.2, 0.44);
      const tall = r(6, 0.18, 0.5);
      if (isAxe) {
        add(new THREE.BoxGeometry(wide, tall, 0.06), metal, wide / 2 - 0.02, top, 0);
        add(new THREE.ConeGeometry(tall * 0.45, wide * 0.55, 4), glow, wide + 0.05, top, 0, 0, 0, -Math.PI / 2);
      } else if (isHammer) {
        add(new THREE.BoxGeometry(wide, tall, r(7, 0.22, 0.38)), metal, 0, top, 0);
        add(new THREE.BoxGeometry(wide * 0.36, tall * 1.08, r(8, 0.24, 0.4)), glow, 0, top, 0);
      } else if (isBlade) {
        add(new THREE.BoxGeometry(r(9, 0.08, 0.16), r(10, 0.62, 1.1), 0.035), metal, 0, top + 0.16, 0, 0, 0, r(11, -0.12, 0.02));
        add(new THREE.BoxGeometry(r(12, 0.02, 0.045), r(13, 0.5, 0.94), 0.05), glow, 0.025, top + 0.16, 0, 0, 0, r(14, -0.12, 0.02));
        add(new THREE.BoxGeometry(r(15, 0.18, 0.36), 0.06, 0.08), dark, 0, shaft * 0.86, 0);
      } else {
        add(new THREE.SphereGeometry(r(16, 0.1, 0.19), 7, 5), isClub ? metal : glow, 0, top, 0);
        for (let i = 0; i < 2 + (h % 3); i++) {
          const a = (i / (2 + (h % 3))) * Math.PI * 2 + r(17 + i, 0, 1);
          add(new THREE.ConeGeometry(r(18 + i, 0.035, 0.06), 0.2, 4), metal, Math.cos(a) * r(19, 0.14, 0.22), top + Math.sin(a) * 0.08, Math.sin(a) * r(19, 0.14, 0.22), Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9);
        }
        add(new THREE.ConeGeometry(r(20, 0.05, 0.09), r(21, 0.14, 0.3), 4), glow, 0, top + r(22, 0.14, 0.26), 0);
      }
      add(new THREE.TorusGeometry(r(23, 0.055, 0.085), 0.022, 6, 10), glow, 0, r(24, 0.08, 0.2), 0, Math.PI / 2, 0, 0);
      if (h % 2 === 0) add(new THREE.BoxGeometry(r(25, 0.05, 0.1), r(26, 0.16, 0.36), 0.04), white, r(27, -0.1, 0.1), top - r(28, 0.2, 0.38), 0, 0, 0, r(29, -0.5, 0.5));
    }
  }
  // Shared hand-built details: leather-wrapped grip, steel collar with pins and a pommel cap.
  for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.05, 0.052, 0.03, 8), grip, 0, 0.046 + i * 0.06, 0);
  add(new THREE.CylinderGeometry(0.058, 0.058, 0.034, 8), steelDark, 0, 0.3, 0);
  for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.016, 5, 4), metal, sx * 0.06, 0.3, 0);
  add(new THREE.CylinderGeometry(0.042, 0.046, 0.03, 8), metal, 0, 0.013, 0);
  return g;
}

function goldMat() { return new THREE.MeshLambertMaterial({ color: '#e8cf8d' }); }

/** Imported CC0 gun models for player guns. Missing keys or unfinished loads use the code-built gun. */
export const IMPORTED_GUN_KEYS = {
  pistol: 'mw:gun_pistol', derringer: 'mw:gun_pistol',
  revolver: 'lib:service_pistol',
  shotgun: 'lib:scrap_rifle', doubleBarrel: 'lib:scrap_rifle', tacticalShotgun: 'lib:scrap_rifle',
  smg: 'mw:gun_p90', plasmaRifle: 'mw:gun_p90', teslaGun: 'mw:gun_p90',
  assaultRifle: 'mw:gun_rifle', carbine: 'mw:gun_rifle', huntingRifle: 'lib:bolt_action_rifle_762',
  sniper: 'lib:bolt_action_sniper', marksmanRifle: 'lib:marksman_rifle', voidRifle: 'lib:marksman_rifle',
  godslayer: 'lib:lmg_tactical', dragonCannon: 'lib:rotary_machine_gun', apocalypse: 'lib:rotary_machine_gun',
  starCannon: 'lib:light_machine_gun', worldBreaker: 'lib:light_machine_gun'
};

/** Turn a gun model so its barrel points forward (+Z), fitted to the survivor's hand. */
function fitGunNode(gm, tag, length) {
  if (!gm) return null;
  const holder = new THREE.Group();
  holder.add(gm);
  const box = ModelLibrary.bounds(holder, true);
  if (!box) return null;
  const size = box.getSize(new THREE.Vector3());
  if (size.z >= size.x && size.z >= size.y) gm.rotation.y = Math.PI / 2;
  else if (size.y > size.x && size.y > size.z) gm.rotation.z = -Math.PI / 2;
  if (!ModelLibrary.fit(holder, { w: length, h: 0.36, d: 0.22 }, { tight: true })) return null;
  holder.rotation.y = -Math.PI / 2;
  const outer = new THREE.Group();
  outer.add(holder);
  outer.userData.importedKey = tag;
  outer.userData.arsenal = tag.startsWith('ars:') ? 'gothic' : 'cc0';
  return outer;
}

function buildImportedGun(key, length) {
  return fitGunNode(ModelLibrary.get(key), key, length);
}

/** Visible gun for player guns. Each gun id gets its own gun-shaped model. */
export function buildGunMesh(w = {}) {
  if (w.rarity === 'mythic') return buildMythicGunMesh(String(w.id), w.color);
  const id = String(w.id || 'pistol');
  const length = /^(pistol|derringer|revolver)$/.test(id) ? 0.4 : /^(smg|plasmaRifle|teslaGun)$/.test(id) ? 0.64 : 0.92;
  // Every gun has a dedicated generated node with its own silhouette and PBR surfaces.
  if (ModelLibrary.has(ARSENAL_KEY)) {
    const raw = ModelLibrary.extract(ARSENAL_KEY, `w_gun_${id}`);
    if (raw) {
      const node = mergeStaticByMaterial(raw);
      enhanceWeaponSurface(node);
      const built = fitGunNode(node, `ars:w_gun_${id}`, length);
      if (built) return built;
    }
  }
  const importedKey = IMPORTED_GUN_KEYS[id];
  if (importedKey && ModelLibrary.has(importedKey)) {
    const imported = buildImportedGun(importedKey, length);
    if (imported) return imported;
  }
  const g = new THREE.Group();
  const body = weaponMapped(new THREE.MeshLambertMaterial({ color: '#2a2c33' }), 'steel');
  const accent = new THREE.MeshBasicMaterial({ color: w.color || '#ffd27a' });
  const dark = weaponMapped(new THREE.MeshLambertMaterial({ color: '#15151a' }), 'steel');
  const wood = weaponMapped(new THREE.MeshLambertMaterial({ color: '#5a4028' }), 'wood');
  const grip = weaponMapped(new THREE.MeshLambertMaterial({ color: '#3a2a1e' }), 'leather');
  const steel = weaponMapped(new THREE.MeshLambertMaterial({ color: '#626873' }), 'steel');
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); g.add(m); return m; };
  // Leather wrap bands around a grip or stock, tilted to match it.
  const band = (x, y, z, tilt, len = 0.12, radius = 0.07) => {
    for (let i = 0; i < 3; i++) {
      const off = -len / 2 + (len / 3) * i;
      const m = add(new THREE.CylinderGeometry(radius, radius + 0.004, len / 3.4, 8), grip, x, y + Math.cos(tilt) * off, z + Math.sin(tilt) * off);
      m.rotation.x = tilt;
    }
  };
  // Trigger guard: two thin steel bars under the body and a dark trigger inside.
  const trigger = (y, z, len = 0.11) => {
    add(new THREE.BoxGeometry(0.018, 0.014, len), steel, 0, y, z);
    add(new THREE.BoxGeometry(0.018, 0.06, 0.014), steel, 0, y + 0.027, z + len / 2 - 0.008);
    add(new THREE.BoxGeometry(0.012, 0.04, 0.012), dark, 0, y + 0.022, z - 0.012, 0.3);
  };
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  const r = (n, min, max) => min + (((h >>> (n % 24)) % 997) / 997) * (max - min);
  const kind = /pistol|derringer|revolver/i.test(id) ? 'pistol'
    : /shotgun|doubleBarrel/i.test(id) ? 'shotgun'
      : /smg|teslaGun|plasmaRifle/i.test(id) ? 'smg'
        : /sniper|marksman/i.test(id) ? 'sniper'
          : /cannon|apocalypse|breaker|godslayer/i.test(id) ? 'cannon' : 'rifle';
  const bodyH = r(2, 0.12, 0.17);
  if (kind === 'pistol') {
    const len = r(1, 0.26, 0.4);
    add(new THREE.BoxGeometry(0.15, bodyH, len), body, 0, 0.16, 0.04);
    if (/derringer/i.test(id)) {
      for (const x of [-0.04, 0.04]) add(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 6), dark, x, 0.2, len / 2 + 0.16, Math.PI / 2);
    } else if (/revolver/i.test(id)) {
      add(new THREE.CylinderGeometry(r(3, 0.085, 0.1), r(3, 0.085, 0.1), 0.16, 8), dark, 0, 0.17, 0.08, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.035, 0.04, r(4, 0.26, 0.36), 8), dark, 0, 0.19, len / 2 + 0.2, Math.PI / 2);
    } else {
      add(new THREE.CylinderGeometry(0.035, 0.04, r(4, 0.22, 0.32), 8), dark, 0, 0.18, len / 2 + 0.14, Math.PI / 2);
      add(new THREE.BoxGeometry(r(6, 0.05, 0.08), 0.045, r(8, 0.12, 0.2)), accent, 0, 0.16 + bodyH / 2 + 0.02, r(9, 0.06, 0.14));
    }
    add(new THREE.BoxGeometry(0.085, 0.24, 0.12), wood, 0, 0.0, -0.1, -0.25);
    // Front and rear sights, wrapped grip, trigger guard and side pins.
    add(new THREE.BoxGeometry(0.022, 0.03, 0.022), steel, 0, 0.16 + bodyH / 2 + 0.012, len / 2 - 0.035);
    add(new THREE.BoxGeometry(0.056, 0.026, 0.024), steel, 0, 0.16 + bodyH / 2 + 0.01, -len / 2 + 0.03);
    band(0, 0.0, -0.08, -0.25, 0.14, 0.066);
    trigger(0.045, 0.02, 0.11);
    for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.012, 5, 4), steel, sx * 0.077, 0.16, 0.06);
  } else if (kind === 'shotgun') {
    const bl = r(3, 0.48, 0.72);
    add(new THREE.BoxGeometry(r(3, 0.14, 0.2), bodyH, r(4, 0.6, 0.86)), body, 0, 0.2, 0.06);
    if (/doubleBarrel/i.test(id)) {
      for (const x of [-0.05, 0.05]) add(new THREE.CylinderGeometry(0.04, 0.04, bl, 8), dark, x, 0.25, 0.2 + bl / 2, Math.PI / 2);
    } else {
      add(new THREE.CylinderGeometry(0.05, 0.055, bl, 8), dark, 0, 0.25, 0.2 + bl / 2, Math.PI / 2);
      add(new THREE.BoxGeometry(r(6, 0.12, 0.18), r(7, 0.08, 0.12), 0.22), wood, 0, 0.13, 0.36);
    }
    add(new THREE.BoxGeometry(0.13, 0.2, r(8, 0.34, 0.5)), wood, 0, 0.08, -0.32, -0.12);
    add(new THREE.BoxGeometry(0.07, 0.05, 0.06), accent, 0, 0.2 + bodyH / 2, 0.2);
    // Front bead sight, side ejector plate, stock wrap and trigger guard.
    add(new THREE.SphereGeometry(0.02, 6, 4), steel, 0, 0.305, 0.2 + bl + 0.004);
    add(new THREE.BoxGeometry(0.016, 0.04, 0.17), steel, 0.086, 0.2, 0.05);
    add(new THREE.BoxGeometry(0.02, 0.026, 0.1), dark, 0, 0.2 + bodyH / 2 + 0.01, 0.02);
    band(0, 0.09, -0.36, -0.12, 0.17, 0.118);
    trigger(0.085, 0.14, 0.12);
  } else if (kind === 'smg') {
    const bl = r(3, 0.26, 0.4);
    add(new THREE.BoxGeometry(r(4, 0.13, 0.17), bodyH, r(5, 0.42, 0.56)), body, 0, 0.22, 0.06);
    add(new THREE.CylinderGeometry(0.032, 0.036, bl, 8), dark, 0, 0.24, 0.06 + r(6, 0.2, 0.28) + bl / 2, Math.PI / 2);
    add(new THREE.BoxGeometry(0.08, r(7, 0.24, 0.36), 0.1), dark, 0, 0.02, 0.14, 0.12);
    add(new THREE.BoxGeometry(0.08, 0.1, r(8, 0.2, 0.34)), body, 0, 0.2, -0.34);
    add(new THREE.BoxGeometry(0.05, 0.05, r(9, 0.2, 0.36)), accent, 0, 0.22 + bodyH / 2, 0.08);
    add(new THREE.BoxGeometry(0.09, 0.22, 0.11), dark, 0, 0.0, -0.1, -0.22);
    // Top rail with notches, front post, grip wrap and trigger guard.
    add(new THREE.BoxGeometry(0.05, 0.03, r(5, 0.42, 0.56) * 0.82), steel, 0, 0.22 + bodyH / 2 + 0.014, 0.04);
    for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.056, 0.012, 0.022), dark, 0, 0.22 + bodyH / 2 + 0.03, -0.12 + i * 0.09);
    add(new THREE.BoxGeometry(0.02, 0.04, 0.02), dark, 0, 0.22 + bodyH / 2 + 0.032, 0.06 + r(5, 0.42, 0.56) * 0.38);
    band(0, 0.0, -0.09, -0.22, 0.13, 0.076);
    trigger(0.1, 0.16, 0.11);
  } else if (kind === 'sniper') {
    const bl = r(3, 0.7, 0.95);
    add(new THREE.BoxGeometry(r(4, 0.11, 0.15), bodyH, r(5, 0.52, 0.7)), body, 0, 0.22, 0.04);
    add(new THREE.CylinderGeometry(0.025, 0.03, bl, 8), dark, 0, 0.25, 0.04 + r(6, 0.32, 0.42) + bl / 2, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.055, 0.05, r(7, 0.3, 0.46), 10), dark, 0, 0.22 + bodyH / 2 + 0.09, 0.08, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), accent, 0, 0.22 + bodyH / 2 + 0.09, 0.08 + r(8, 0.16, 0.24), Math.PI / 2);
    add(new THREE.BoxGeometry(0.12, r(9, 0.18, 0.26), r(10, 0.34, 0.5)), body, 0, 0.12, -0.38, -0.12);
    add(new THREE.BoxGeometry(0.085, 0.22, 0.11), dark, 0, 0.02, -0.1, -0.22);
    // Scope rail, bolt handle with knob, stock wrap and trigger guard.
    add(new THREE.BoxGeometry(0.05, 0.026, r(5, 0.52, 0.7) * 0.86), steel, 0, 0.22 + bodyH / 2 + 0.012, 0.04);
    add(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 6), steel, 0.11, 0.2 + bodyH / 2 - 0.02, -0.08, 0, Math.PI / 2);
    add(new THREE.SphereGeometry(0.026, 6, 4), steel, 0.165, 0.2 + bodyH / 2 - 0.02, -0.08);
    band(0, 0.13, -0.4, -0.12, 0.17, 0.106);
    trigger(0.1, 0.03, 0.11);
  } else if (kind === 'cannon') {
    const bl = r(3, 0.5, 0.72);
    const rad = r(4, 0.08, 0.11);
    add(new THREE.CylinderGeometry(rad, rad * 1.1, bl, 10), body, 0, 0.26, 0.12 + bl / 2, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.12, 0.12, r(5, 0.24, 0.38), 10), dark, 0, 0.26, 0.14, Math.PI / 2);
    add(new THREE.TorusGeometry(rad + 0.025, 0.025, 6, 12), accent, 0, 0.26, 0.12 + bl * 0.8);
    add(new THREE.BoxGeometry(0.16, r(7, 0.16, 0.22), r(8, 0.3, 0.44)), body, 0, 0.16, -0.18);
    add(new THREE.BoxGeometry(0.1, 0.24, 0.13), wood, 0, 0.0, -0.1, -0.22);
    add(new THREE.BoxGeometry(0.06, 0.05, 0.06), accent, 0, 0.26 + rad + 0.04, 0.28);
    // Barrel bands, side carry rail, grip wrap and trigger guard.
    for (const bz of [0.12 + bl * 0.3, 0.12 + bl * 0.58]) add(new THREE.TorusGeometry(rad + 0.012, 0.014, 6, 12), steel, 0, 0.26, bz);
    add(new THREE.BoxGeometry(0.036, 0.03, r(5, 0.24, 0.38) + 0.28), steel, 0.095, 0.26, 0.06);
    band(0, 0.0, -0.09, -0.22, 0.13, 0.072);
    trigger(0.07, 0.02, 0.11);
  } else {
    const bl = r(3, 0.42, 0.62);
    add(new THREE.BoxGeometry(r(4, 0.12, 0.16), bodyH, r(5, 0.5, 0.68)), body, 0, 0.22, 0.05);
    add(new THREE.CylinderGeometry(0.03, 0.034, bl, 8), dark, 0, 0.25, 0.05 + r(6, 0.28, 0.38) + bl / 2, Math.PI / 2);
    add(new THREE.BoxGeometry(0.085, r(7, 0.2, 0.3), 0.12), dark, 0, 0.06, 0.16, 0.1);
    add(new THREE.BoxGeometry(0.12, r(8, 0.16, 0.22), r(9, 0.3, 0.46)), wood, 0, 0.13, -0.34, -0.14);
    add(new THREE.BoxGeometry(0.05, 0.06, r(10, 0.16, 0.3)), accent, 0, 0.22 + bodyH / 2, 0.1);
    add(new THREE.BoxGeometry(0.08, 0.05, 0.05), dark, 0, 0.24 + bodyH / 2, 0.32);
    // Top rail with notches, front sight post, stock wrap and trigger guard.
    add(new THREE.BoxGeometry(0.05, 0.026, r(5, 0.5, 0.68) * 0.7), steel, 0, 0.22 + bodyH / 2 + 0.013, 0.05);
    add(new THREE.BoxGeometry(0.02, 0.05, 0.02), dark, 0, 0.25 + 0.03 + 0.02, 0.05 + r(6, 0.28, 0.38) + bl - 0.02);
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.056, 0.012, 0.024), dark, 0, 0.22 + bodyH / 2 + 0.03, -0.06 + i * 0.1);
    band(0, 0.14, -0.36, -0.14, 0.15, 0.102);
    trigger(0.105, 0.12, 0.11);
  }
  return g;
}

/** Local point on a weapon mesh where the hand holds it. */
function measureWeaponGrip(g, isGun) {
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  if (box.isEmpty()) return new THREE.Vector3();
  const size = box.getSize(new THREE.Vector3());
  if (isGun) {
    // Low on the gun and behind the barrel, where a trigger grip sits.
    return new THREE.Vector3(0, box.min.y + size.y * 0.22, box.min.z + size.z * 0.32);
  }
  // Just above the pommel on the handle.
  return new THREE.Vector3(0, box.min.y + size.y * 0.12, 0);
}

export class Player {
  constructor(game, def, spawn) {
    this.game = game;
    this.def = def;
    const saveRef = game?.save;
    const buildDef = saveRef ? characterBuildDef(saveRef, def) : def;
    // Appearance variant (Gothic Expansion look). Visual only; stats stay the same.
    const look = saveRef?.getLook ? saveRef.getLook('survivor', def.id) : null;
    this.char = buildSurvivor(buildDef, { flashlight: true, look });
    this.mesh = this.char.group;
    this.mesh.position.set(spawn.x, 0, spawn.z);
    game.scene.add(this.mesh);
    // Cosmetic skin and mastery aura on the real character model. Never changes stats.
    if (saveRef) {
      try {
        const cos = selectedCharacterCosmetic(saveRef, def.id);
        const aura = Boolean(getExp(saveRef)?.mastery?.aura?.[def.id]);
        if (cos) applyCharacterCosmetic(this.mesh, def.id, cos, { aura, rig: this.char.rig });
      } catch { /* cosmetics must not block a match */ }
    }

    this.x = spawn.x;
    this.z = spawn.z;
    this.y = 0;
    this.radius = 0.42;
    this.facing = 0;
    this._isWayne = def.id === 'wayne';
    const save = game?.save;
    // Prestige: every character gets +10% stats and perks per level; Wayne loses 10%.
    // Prestige 6+ adds +10% base damage per level, and +10% cash/gold/electric/scrap gain to everyone.
    // Story difficulty rewards: +20% (Novice) or +1000% (Hell, or Bram's Computer) to all stats.
    const storyMult = Math.max(1, Number(save?.storyStatMult?.() ?? 1) || 1);
    this.storyMult = storyMult;
    // Prestige and mastery raise stats. Movement speed ignores prestige; mastery perks still apply.
    const masteryMult = save ? 1 + 0.05 * masteryPerkCount(save, def.id) : 1;
    this.baseCharMult = prestigeCharMult(save, def.id) * masteryMult;
    this.charMult = this.baseCharMult * storyMult;
    this.shopStatMult = prestigeShopMult(save) * storyMult;
    const expMods = modsForGame(game);
    this.expRevive = (expMods.revive || 0) > 0 ? 1 : 0;
    this.resourceMult = characterCurrencyMult(def.id, 'cash', save) * doublerMult(save) * this.charMult * prestigeMoneyMult(save);
    this.damageMult = (def.id === 'tiff' ? TIFF.damageMult : 1) * this.charMult * prestigeDamageMult(save, def.id);
    this.doorShield = (def.id === 'jess' ? JESS.shieldHp : 0) * this.charMult;
    const skill = (id) => save?.skillLevel?.(id) || 0;
    const buff = (key) => save?.achievementBuff?.(key) || 0;
    // Academy run bonuses reset each run; at Prestige 3+ the permanent base also applies.
    this.academy = academyBonuses({ academyLevels: game?.academyLevels || {}, academyBase: game?.academyBase || {} });
    this.armor = Math.min(MAX_ARMOR_REDUCTION, armorReductionFor((id) => save?.shopOwned?.(id)) * this.shopStatMult + skill('armor') * 0.02 + this.academy.armorBonus);
    this.secondWindUses = skill('secondWind');
    this.adrenalineUntil = 0;
    this.invisibleUntil = 0;
    this.invincibleUntil = 0;
    this.berserkUntil = 0;
    const wayneSpeed = this._isWayne ? WAYNE.speedMult : 1;
    const agility = (1 + skill('agility') * 0.03) * (1 + buff('speed'));
    // Foot speed never uses prestige. Mastery perks still apply, capped at 2.4x.
    const footMult = Math.max(0.4, Math.min(2.4, masteryMult));
    this.footBaseMult = footMult;
    this.moveSpeed = 3.4 * wayneSpeed * agility * footMult;
    this.sprintSpeed = 5.6 * wayneSpeed * agility * footMult;
    // Original base speeds: no skills, mastery, Astra or buff bonuses. The
    // Toggle Switch uses these while it is ON (Diamond Doors + base speed).
    this.baseMoveSpeed = 3.4 * wayneSpeed;
    this.baseSprintSpeed = 5.6 * wayneSpeed;
    this.speed = 0;
    this.maxHp = this._isWayne ? Math.max(WAYNE.hp, Math.round(WAYNE.hp * storyMult)) : Math.max(1, Math.round((100 + skill('vitality') * 10 + Math.floor(buff('hp')) + this.academy.maxHpBonus) * this.charMult));
    this.hp = this.maxHp;
    // Astra permanent endgame abilities apply at once to the real character stats.
    const astra = astraMods(save);
    this.astraFireRateMult = Math.max(1, Math.min(1000, astra.fireRateMult || 1));
    this.astraLifesteal = astra.lifesteal || 0;
    this.astraImmuneNormal = Boolean(astra.immuneNormal);
    this.astraImmuneAllNormal = Boolean(astra.immuneAllNormal);
    this.astraAutoRevive = Boolean(astra.autoRevive);
    this.astraDamageTakenMult = Number.isFinite(astra.damageTakenMult) ? astra.damageTakenMult : 1;
    this.astraStatusImmune = Boolean(astra.statusImmune);
    this.astraRegenFrac = astra.regenFrac || 0;
    this.moveSpeed = Math.min(1e6, this.moveSpeed * Math.max(1, astra.speedMult || 1));
    this.sprintSpeed = Math.min(1e6, this.sprintSpeed * Math.max(1, astra.speedMult || 1));
    this.damageMult = Math.min(1e100, this.damageMult * Math.max(1, astra.damageMult || 1));
    this.maxHp = Math.max(1, Math.round(Math.min(1e300, this.maxHp * Math.max(1, astra.hpMult || 1))));
    this.hp = this.maxHp;
    this.armor = Math.min(MAX_ARMOR_REDUCTION, this.armor + Math.max(0, astra.armorAdd || 0));
    this.resourceMult = Math.min(1e100, this.resourceMult * Math.max(1, astra.resourceMult || 1));
    this.maxStamina = Math.max(1, Math.round((100 + skill('endurance') * 10 + Math.floor(buff('stamina'))) * this.charMult));
    this.stamina = this.maxStamina;
    const chosenWeapon = save?.data?.selected?.weapon;
    this.weaponDef = ALL_PLAYER_WEAPONS.find((w) => w.id === chosenWeapon) || ALL_PLAYER_WEAPONS[0];
    this.attackHitAt = (this.weaponDef.swing || 0.42) * 0.52;
    this.hunger = 100;
    this.alive = true;
    this.sleeping = false;
    this.hidden = false;
    this.attacking = 0;
    this.attackCd = 0;
    this.attackDone = false;
    this.invuln = 0;
    this.footTimer = 0;
    this.limpT = 0;
    this.frozen = false;      // Chapter 6: timed interactions / cutscenes
    this.lockAnim = false;    // Chapter 6: keep the current posed animation
    this.dragSlow = 1;        // Chapter 6: dragging speed multiplier
    this.room = null;
    this.bed = null;
    this.noiseMod = def.role === 'The Quiet One' ? 0.7 / this.charMult : this._isWayne ? WAYNE.noiseMult : 1;
    this.damageTakenThisNight = 0;
    this.kills = 0;
    this.torch = new THREE.PointLight('#ffdda8', 2.2, 13, 2);
    this.torch.position.set(0, 1.5, 0.4);
    this.mesh.add(this.torch);
    this._buildWeaponMesh();
    this._loadImportedWeapon();
    this.char.setAnim('idle');
  }

  /** Lazy-load the imported CC0 model for the equipped weapon, then rebuild it. */
  _loadImportedWeapon() {
    const w = this.weaponDef || MELEE_WEAPONS[0];
    const rebuild = () => {
      if (!this.mesh?.parent) return;
      if ((this.weaponDef || MELEE_WEAPONS[0]).id !== w.id) return;
      this._buildWeaponMesh();
    };
    // The generated gothic arsenal normally preloads at boot. If the loading
    // screen timed out, load it here and rebuild with the dedicated model.
    if (!ModelLibrary.has(ARSENAL_KEY)) {
      ModelLibrary.load(ARSENAL_KEY).then((pack) => { if (pack) rebuild(); }).catch(() => {});
    }
    const key = w.kind === 'gun' ? IMPORTED_GUN_KEYS[w.id] : IMPORTED_WEAPON_KEYS[w.id];
    if (!key || ModelLibrary.has(key)) return;
    ModelLibrary.load(key).then((model) => { if (model) rebuild(); }).catch(() => {});
  }

  /** A visible weapon carried by the survivor. Melee weapons and guns each have their own model. */
  _buildWeaponMesh() {
    const w = this.weaponDef || MELEE_WEAPONS[0];
    const old = this.weaponMesh;
    if (old) {
      old.removeFromParent();
      old.traverse((o) => { if (o.isMesh) { o.geometry?.dispose?.(); } });
    }
    const isGun = w.kind === 'gun';
    const g = isGun ? buildGunMesh(w) : buildMeleeWeaponMesh(w);
    g.userData.isGun = isGun;
    g.userData.gripPoint = measureWeaponGrip(g, isGun);
    this.weaponMesh = g;
    this.mesh.add(g);
    this._placeWeapon();
  }

  /** Local position in the player mesh of one palm. Null when the rig has no hands. */
  _handPalm(side = 'R', out = new THREE.Vector3()) {
    const hand = this.char?.hands?.[side];
    if (!hand) return null;
    this.mesh.updateMatrixWorld(true);
    hand.getWorldPosition(out);
    if (hand.isBone && hand.parent) {
      // The hand bone sits at the wrist. Move a little toward the fingers.
      hand.parent.getWorldPosition(_limbV);
      _limbV.subVectors(out, _limbV);
      const len = _limbV.length();
      if (len > 1e-6) out.addScaledVector(_limbV, 0.055 / len);
    }
    return this.mesh.worldToLocal(out);
  }

  /** Hold the weapon in the hand. It follows the arm on walk, run and attack. */
  _placeWeapon() {
    const w = this.weaponMesh;
    if (!w) return;
    const def = this.weaponDef || MELEE_WEAPONS[0];
    const gun = def.kind === 'gun';
    const swing = def.swing || 0.42;
    const k = this.attacking > 0
      ? Math.sin(Math.min(1, (1 - this.attacking / swing) * 1.15) * Math.PI)
      : 0;
    // Guns level toward the target when firing and kick back. Melee weapons swing.
    const rx = gun ? 0.16 - k * 0.22 : 1.15 - k * 1.4;
    const rz = gun ? 0 : -0.25;
    _weaponEuler.set(rx, 0, rz);
    _weaponQuat.setFromEuler(_weaponEuler);
    const grip = w.userData.gripPoint || _gripV.set(0, 0, 0);
    _gripV.copy(grip).applyQuaternion(_weaponQuat);
    const palm = this._handPalm('R', _palmV);
    if (palm) {
      w.position.set(
        palm.x - _gripV.x,
        palm.y - _gripV.y + (gun ? k * 0.03 : 0),
        palm.z - _gripV.z - (gun ? k * 0.09 : 0)
      );
    } else if (gun) {
      w.position.set(0.34, 0.8, 0.16 - k * 0.09);
    } else {
      w.position.set(0.36, 0.72, 0.2);
    }
    w.rotation.set(rx, 0, rz);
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
      if (!this.attackDone && this.attacking < (this.attackHitAt ?? 0.22)) {
        this.attackDone = true;
        this.game.resolvePlayerAttack(this);
      }
    }
    this.limpT = Math.max(0, (this.limpT || 0) - dt);

    if (this.sleeping) {
      this.char.setAnim('sleep');
      this.char.speed = 0;
      this.char.update(dt);
      this._playAnimEvents(this.char.consumeEvents());
      this.stamina = Math.min(this.maxStamina, this.stamina + 18 * dt);
      this._syncMesh(dt);
      return;
    }

    if (this.hidden) {
      this.char.setAnim('hide');
      this.char.speed = 0;
      this.char.update(dt);
      this._playAnimEvents(this.char.consumeEvents());
      this.stamina = Math.min(this.maxStamina, this.stamina + 16 * dt);
      this.hp = Math.min(this.maxHp, this.hp + 0.6 * dt);
      this._syncMesh(dt);
      return;
    }

    if (this.frozen || this.lockAnim) {
      // Timed interaction or cutscene pose: no walking, no idle override.
      this.speed += (0 - this.speed) * damp(14, dt);
      this.char.speed = 0;
      this.char.update(dt);
      this._playAnimEvents(this.char.consumeEvents());
      this._syncMesh(dt);
      return;
    }

    let dx = input.x;
    let dz = input.z;
    const mag = Math.hypot(dx, dz);
    if (mag > 1) { dx /= mag; dz /= mag; }
    const moving = mag > 0.08;
    const dragging = (this.dragSlow || 1) < 1;
    const sprinting = input.sprint && moving && this.stamina > 2 && !dragging;
    const boost = this.game?.time < (this.adrenalineUntil || 0) ? 1.4 : 1;
    // Toggle Switch ON: Diamond Doors stay active and movement goes back to
    // the original base speed (walk 3.4, sprint 5.6; Wayne keeps his 2x trait).
    const baseSpeedOnly = Boolean(this.game?.hasActiveDiamondSwitch?.());
    const targetSpeed = baseSpeedOnly
      ? (sprinting ? (this.baseSprintSpeed ?? 5.6) : (this.baseMoveSpeed ?? 3.4))
      : (sprinting ? this.sprintSpeed : this.moveSpeed) * boost;
    const slow = !baseSpeedOnly && this.def.role === 'Runner' ? 1 + 0.15 * (this.footBaseMult || 1) : 1;
    const desired = moving ? targetSpeed * slow * (this.dragSlow || 1) : 0;
    this.speed += (desired - this.speed) * damp(12, dt);
    if (this.speed < 0.02) this.speed = 0;

    // Injured: low health or a recent leg hit switches to the limp / injured run.
    const injured = this.hp > 0 && (this.hp <= this.maxHp * 0.35 || this.limpT > 0);
    this.char.setInjured(injured);
    if (this.attacking <= 0) this.char.setAnim(this.speed > 0.2 ? (sprinting ? 'run' : 'walk') : 'idle');

    if (moving) {
      const step = this.speed * dt;
      const res = this.game.world.moveWithCollision(this.x, this.z, dx * step, dz * step, this.radius, false);
      this.x = res.x;
      this.z = res.z;
      const wantFacing = Math.atan2(dx, dz);
      let diff = ((wantFacing - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      this.facing += diff * damp(14, dt);
    }

    const baseDrain = 20, baseRegen = moving ? 8 : 15;
    const regenMult = this.curseStaminaRegen || 1;
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - baseDrain * dt);
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + baseRegen * regenMult * dt);
    }
    if (!this.game.coopGuest) {
      this.hunger = Math.max(0, this.hunger - dt * 0.12);
      if (this.hunger < 20 && !this._isWayne) this.hp = Math.max(0, this.hp - dt * 0.4);
    }

    this.char.speed = this.speed;
    this.char.update(dt);
    // Footsteps and weapon sounds come from animator events, so they stay on the beat of the clip.
    const evs = this.char.consumeEvents();
    if (evs.includes('footstep')) {
      this.game.audio.footstep(false);
      this.game.emitNoise(this.x, this.z, (sprinting ? 11 : 6.5) * this.noiseMod, 'footstep');
    }
    this._playAnimEvents(evs);
    this._syncMesh(dt);
  }

  /** Weapon and action sounds fired by animation events (swing, fire, impact, reload). */
  _playAnimEvents(evs = []) {
    const gun = (this.weaponDef || MELEE_WEAPONS[0]).kind === 'gun';
    for (const ev of evs) {
      if (ev === 'fire') this.game.audio.play('gunshot', { volume: gun ? 0.8 : 0.5 });
      else if (ev === 'swing') this.game.audio.play('swing', { volume: 0.6 });
      else if (ev === 'impact') this.game.audio.play('meleeHit', { volume: 0.5 });
      else if (ev === 'reload') this.game.audio.play('reloadClick', { volume: 0.7 });
      else if (ev === 'use') this.game.audio.play('click', { volume: 0.5 });
    }
  }

  _syncMesh(dt) {
    const lerpK = damp(18, dt);
    this.mesh.position.x += (this.x - this.mesh.position.x) * lerpK;
    this.mesh.position.z += (this.z - this.mesh.position.z) * lerpK;
    this.mesh.position.y = 0;
    let diff = ((this.facing - this.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.mesh.rotation.y += diff * damp(14, dt);
    this.mesh.updateMatrixWorld(true);
    this._placeWeapon();
  }

  attack() {
    if (this.frozen || this.lockAnim) return false;
    if (this.attacking > 0 || this.attackCd > 0 || this.sleeping || this.hidden || !this.alive) return false;
    const w = this.weaponDef || MELEE_WEAPONS[0];
    const tierSpeed = tierMods('weapons', w.tier || 'common').speed || 1;
    const academyRate = this.academy?.fireRateMult || 1;
    const rawSwing = w.swing || 0.42;
    const rawCd = w.cooldown || 0.55;
    // Academy fire rate speeds attacks up to a weapon-specific floor.
    const astraRate = Math.max(1, Math.min(1000, this.astraFireRateMult || 1));
    const swing = Math.max(0.015, Math.max(rawSwing * FIRE_RATE_MIN_FACTOR, rawSwing / (tierSpeed * academyRate)) / astraRate);
    const cooldown = Math.max(0.04, Math.max(Math.max(FIRE_RATE_MIN_SECONDS, rawCd * FIRE_RATE_MIN_FACTOR), rawCd / (tierSpeed * academyRate)) / astraRate);
    this.attacking = swing;
    this.attackHitAt = swing * 0.52;
    this.attackCd = cooldown * (this.attackCdMult || 1);
    this.attackDone = false;
    this.char.attackT = 0;
    // Pick the animation that fits the weapon: gun type or melee weight class.
    const anim = w.kind === 'gun'
      ? (w.pellets > 1 ? 'fire_shotgun' : (w.damage >= 4 ? 'fire_precision' : (rawSwing <= 0.14 ? 'fire_rifle' : 'fire_pistol')))
      : (rawSwing >= 0.5 ? 'swing_heavy' : (rawSwing <= 0.28 ? 'swing_fast' : 'swing_light'));
    this.char.trigger(anim, { force: true });
    this.game.emitNoise(this.x, this.z, 10, 'combat');
    return true;
  }

  takeDamage(amount, source = 'monster', from = null) {
    if (!this.alive || this.invuln > 0) return;
    // Wayne's story: his life is stored in his cursed nodes. Direct damage never hurts him.
    if (this.game?.story?.isWayne) {
      this.game.effects?.spawnBurst?.(this.x, 1.2, this.z, '#8fe8ff', 5, 1.2);
      return;
    }
    if (this.game && (this.game.time || 0) < (this.invincibleUntil || 0)) return;
    // Astra: permanent immunity to ordinary enemies (bosses can still hurt divine forms).
    if (this.astraImmuneAllNormal || this.astraImmuneNormal) {
      const bossAtt = Boolean(from && (from.isBoss || from.isMini || from.isSecretBoss || from.isStoryBoss));
      const ordinary = !source || source === 'monster' || source === 'trap' || source === 'zombie' || source === 'explosion' || source === 'status';
      if (ordinary && !bossAtt) return;
    }
    const mult = (this.def.role === 'Medic' ? 0.92 : 1) / (this.charMult || 1);
    const armor = Math.min(MAX_ARMOR_REDUCTION, this.armor || 0);
    const resist = clamp(modsForGame(this.game).playerResist || 0, 0, 0.75);
    const astraTaken = Number.isFinite(this.astraDamageTakenMult) ? this.astraDamageTakenMult : 1;
    const dmg = amount * mult * (1 - armor) * (1 - resist) * astraTaken;
    this.hp -= dmg;
    this.damageTakenThisNight += dmg;
    this.invuln = 0.45;
    this.sleeping = false;
    // Directional hit reaction: the part and side come from where the blow landed.
    const fx = from && Number.isFinite(from.x) ? from.x : null;
    const fz = from && Number.isFinite(from.z) ? from.z : null;
    const dir = fx != null && fz != null ? Math.atan2(fx - this.x, fz - this.z) - this.facing : (Math.random() * 2 - 1) * Math.PI;
    const part = from?.part || (dmg >= 22 ? 'torso' : ['torso', 'arm', 'leg', 'shoulder'][Math.floor(Math.random() * 4)]);
    this.char.hurt(dir, part);
    if (part === 'leg' && !this.astraStatusImmune) this.limpT = 3.5;
    this.game.audio.play('hurt', { volume: 0.9 });
    this.game.effects.spawnBurst(this.x, 1.1, this.z, '#c8382f', 7, 1.8);
    this.game.effects.blood?.(this.x, 1.0, this.z, 10, null);
    this.game.ui.flashDamage();
    this.game.shake(0.32);
    this.game._damageFlash = 1;
    this.game.camFx && (this.game.camFx.kick = Math.max(this.game.camFx.kick || 0, 0.9));
    this.game.floatText?.(`-${Math.max(1, Math.round(dmg))}`, this.x, this.z, 'danger', { y: 2.1, maxLife: 0.95, rise: 1.15 });
    if (this.hp <= 0) {
      // Divine Resurrection: permanent automatic revival at full health, battles continue.
      if (this.astraAutoRevive) {
        this.hp = this.maxHp;
        this.invuln = 2.5;
        this.limpT = 0;
        this.game.ui?.toast?.('Divine Resurrection: you rise again at full health!', 'good');
        this.game.effects?.spawnBurst?.(this.x, 1.2, this.z, '#ffe6a0', 26, 3.4);
        this.game.audio?.play?.('ability', { volume: 0.4 });
        return;
      }
      if (this.secondWindUses > 0) {
        this.secondWindUses--;
        this.hp = Math.max(1, Math.round(this.maxHp * 0.25));
        this.invuln = 2;
        this.game.ui?.toast?.('Second Wind saved you!', 'good');
        this.game.effects?.spawnBurst?.(this.x, 1.2, this.z, '#8fe8ff', 16, 2.6);
        return;
      }
      // Legendary equipment revive: one fatal blow per match.
      if ((this.expRevive || 0) > 0) {
        this.expRevive--;
        this.hp = Math.max(1, Math.round(this.maxHp * 0.35));
        this.invuln = 2.5;
        this.game.ui?.toast?.('Legendary revive: you survive one fatal blow!', 'good');
        this.game.effects?.spawnBurst?.(this.x, 1.2, this.z, '#ffd76a', 22, 3);
        return;
      }
      this.hp = 0;
      this.die();
    }
  }

  heal(amount) {
    if (!this.alive) return;
    const mult = (this.def.role === 'Medic' ? 1.25 : 1) * (this.charMult || 1);
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount * mult);
    if (amount >= 5 && this.game?.save && this.game.state === 'playing' && this.hp - before >= 1) {
      expansionEvent(this.game.save, 'heal', { amount: 1 }, this.game, { character: this.def.id });
    }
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
