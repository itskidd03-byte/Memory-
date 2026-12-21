/**
 * Assets.js — enhanced low-poly art built from shared geometry.
 * Characters and monsters are multi-part rigs (not cubes), animated
 * procedurally so there are no skeletal animation downloads to fetch.
 * Optional GLB packs can replace these builders later (see ASSETS.md).
 */
import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/utils.js';
import { ModelLibrary } from './ModelLibrary.js';
import { armoryGunFor, HELPER_ARMOR_MODEL, helperModelKey, ARMORY_GUN_LEVEL } from './Shop.js';
import { STRUCTURES } from '../data/content.js';
import { lookFor } from '../data/gothicLooks.js';
import { CharacterAnimator, POSES, ANIM_STATES, stateRig, hitRigTilt, resolveAnimName } from './AnimationSystem.js';

/** Bone names used by the procedural pose layer (all GLB survivors share this rig). */
const POSE_BONE_NAMES = [
  'Spine', 'Spine01', 'Spine02', 'neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'
];
// Two survivor rigs exist: the first survivors use LeftArm / LeftUpLeg names,
// the newer survivors (Mara, Ellis, Tiff, Wayne...) use UpperArm_L / UpperLeg_L.
// Map each canonical pose bone to the names it can have, in order of preference.
const POSE_BONE_ALIASES = {
  Spine01: ['Spine01', 'Chest', 'Spine02'],
  neck: ['neck', 'Neck'],
  LeftArm: ['LeftArm', 'UpperArm_L'],
  LeftForeArm: ['LeftForeArm', 'LowerArm_L'],
  LeftHand: ['LeftHand', 'Hand_L'],
  RightArm: ['RightArm', 'UpperArm_R'],
  RightForeArm: ['RightForeArm', 'LowerArm_R'],
  RightHand: ['RightHand', 'Hand_R'],
  LeftUpLeg: ['LeftUpLeg', 'UpperLeg_L'],
  LeftLeg: ['LeftLeg', 'LowerLeg_L'],
  LeftFoot: ['LeftFoot', 'Foot_L'],
  RightUpLeg: ['RightUpLeg', 'UpperLeg_R'],
  RightLeg: ['RightLeg', 'LowerLeg_R'],
  RightFoot: ['RightFoot', 'Foot_R']
};

/** Old animation names used across the game, mapped to animator states. */
const LEGACY_ANIM = {
  idle: 'idle', walk: 'walk', run: 'run', attack: 'swing_light', dead: 'death', death: 'death',
  sleep: 'sleep', hide: 'hide', build: 'repair', repair: 'repair', collect: 'work', injured: 'idle_injured'
};
const _tmpPoseQ = new THREE.Quaternion();
/** Locomotion base states that drive the walk / run clips. */
const MOVE_CLIP_STATES = new Set(['walk_slow', 'walk', 'walk_fast', 'run', 'sprint', 'limp', 'injured_run', 'backpedal', 'sneak', 'drag', 'drag_injured', 'drag_resist']);
const RUN_CLIP_STATES = new Set(['run', 'sprint', 'injured_run']);
const geoCache = new Map();
const matCache = new Map();

export const TILE = 2;

export function mat(color, opts = {}) {
  const key = `${color}|${opts.emissive || ''}|${opts.emissiveIntensity ?? 1}|${opts.opacity ?? 1}|${opts.flat === false ? 's' : 'f'}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshLambertMaterial({
    color: new THREE.Color(color),
    flatShading: opts.flat !== false,
    emissive: new THREE.Color(opts.emissive || '#000000'),
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: (opts.opacity ?? 1) < 1,
    opacity: opts.opacity ?? 1,
    side: opts.side || THREE.FrontSide,
    depthWrite: (opts.opacity ?? 1) >= 0.92
  });
  matCache.set(key, m);
  return m;
}

function geo(key, build) {
  if (!geoCache.has(key)) geoCache.set(key, build());
  return geoCache.get(key);
}

export const BOX = (w = 1, h = 1, d = 1) => geo(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const CYL = (rt = 0.5, rb = 0.5, h = 1, seg = 6) => geo(`cyl${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
export const CONE = (r = 0.5, h = 1, seg = 5) => geo(`cone${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg));
export const SPH = (r = 0.5, w = 8, h = 6) => geo(`sph${r},${w},${h}`, () => new THREE.IcosahedronGeometry(r, 1));
export const ICO = (r = 0.5) => geo(`ico${r}`, () => new THREE.IcosahedronGeometry(r, 0));
export const PLANE = (w = 1, h = 1) => geo(`plane${w},${h}`, () => new THREE.PlaneGeometry(w, h));
export const TORUS = (r = 0.5, t = 0.06, seg = 8) => geo(`torus${r},${t},${seg}`, () => new THREE.TorusGeometry(r, t, 4, seg));

export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

/* =========================================================================
 * Textures
 * ========================================================================= */
function canvasTexture(size, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

export function floorTexture(palette, tilesX, tilesZ) {
  const tex = canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = palette.floor;
    ctx.fillRect(0, 0, s, s);
    const t = s / 2;
    ctx.fillStyle = palette.floor2;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        if ((x + y) % 2 === 0) ctx.fillRect(x * t, y * t, t, t);
      }
    }
    // grout lines
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(t, 0); ctx.lineTo(t, s);
    ctx.moveTo(0, t); ctx.lineTo(s, t);
    ctx.stroke();
    // grime
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.07})`;
      const r = 1 + Math.random() * 9;
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, Math.max(1, Math.round(tilesX / 2)), Math.max(1, Math.round(tilesZ / 2)));
  return tex;
}

/* ---------------- cached surface textures (detail layer) ---------------- */
const surfaceTexCache = new Map();
const texMatCache = new Map();

/** Repeatable pseudo-random in [0,1): every surface pattern is identical on each load. */
function surfRand(i) {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Small tiling surface texture, cached per kind and repeat.
 * Kinds: metal (brushed steel), rust (pitted iron), wood (grain), cloth (weave),
 * leather (grain), stone (mottled), hazard (yellow/black stripes), grate (vent slots).
 * The maps are painted in light neutral tones so the material colour tints them.
 * Returns null when there is no DOM canvas (Node tests), so builders still work.
 */
export function surfaceTexture(kind = 'metal', rx = 1, ry = 1) {
  if (typeof document === 'undefined') return null;
  const key = `${kind}|${rx}|${ry}`;
  if (surfaceTexCache.has(key)) return surfaceTexCache.get(key);
  let tex = null;
  if (kind === 'metal') {
    tex = canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = '#f1f1f1'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 52; i++) {
        const y = Math.floor(surfRand(i) * s), w = 8 + Math.floor(surfRand(i + 40) * 28), x = Math.floor(surfRand(i + 80) * s);
        ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.22)';
        ctx.fillRect(x, y, w, 1); ctx.fillRect(x - s, y, w, 1);
      }
      for (let i = 0; i < 30; i++) {
        ctx.fillStyle = `rgba(0,0,0,${(0.05 + surfRand(i + 130) * 0.10).toFixed(3)})`;
        ctx.fillRect(Math.floor(surfRand(i + 170) * s), Math.floor(surfRand(i + 210) * s), 1 + Math.floor(surfRand(i + 250) * 5), 1);
      }
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(Math.floor(surfRand(i + 310) * s), Math.floor(surfRand(i + 350) * s), 1, 1);
      }
    }, rx, ry);
  } else if (kind === 'rust') {
    tex = canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = '#efe7df'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 34; i++) {
        const x = surfRand(i) * s, y = surfRand(i + 50) * s, r = 2 + surfRand(i + 90) * 7;
        ctx.fillStyle = `rgba(122,72,36,${(0.12 + surfRand(i + 130) * 0.22).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(60,34,18,${(0.10 + surfRand(i + 200) * 0.15).toFixed(3)})`;
        ctx.fillRect(surfRand(i + 230) * s, surfRand(i + 260) * s, 1 + surfRand(i + 290) * 3, 1 + surfRand(i + 330) * 2);
      }
      ctx.fillStyle = 'rgba(150,90,45,0.16)';
      for (let i = 0; i < 7; i++) ctx.fillRect(0, Math.floor(surfRand(i + 400) * s), s, 1);
    }, rx, ry);
  } else if (kind === 'wood') {
    tex = canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = '#f3ecdf'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 30; i++) {
        const y = Math.floor(surfRand(i) * s);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.20)' : `rgba(74,48,22,${(0.10 + surfRand(i + 40) * 0.20).toFixed(3)})`;
        ctx.fillRect(0, y, s, 1);
      }
      for (let i = 0; i < 6; i++) {
        const x = surfRand(i + 90) * s, y = surfRand(i + 110) * s;
        ctx.strokeStyle = 'rgba(70,44,20,0.32)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(x, y, 4 + surfRand(i + 130) * 3, 1.6, 0, 0, Math.PI * 2); ctx.stroke();
      }
      for (let i = 0; i < 10; i++) { // plank seams
        ctx.fillStyle = 'rgba(40,26,12,0.28)';
        ctx.fillRect(Math.floor(surfRand(i + 160) * s), 0, 1, s);
      }
    }, rx, ry);
  } else if (kind === 'cloth') {
    tex = canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = '#f2f2f2'; ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) { ctx.fillStyle = 'rgba(0,0,0,0.085)'; ctx.fillRect(0, y, s, 1); }
      for (let x = 0; x < s; x += 4) { ctx.fillStyle = 'rgba(0,0,0,0.060)'; ctx.fillRect(x, 0, 1, s); }
      for (let i = 0; i < 70; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.20)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(Math.floor(surfRand(i) * s), Math.floor(surfRand(i + 70) * s), 2, 2);
      }
      // stitched hem line near the top edge
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      for (let x = 0; x < s; x += 6) ctx.fillRect(x, 3, 3, 1);
    }, rx, ry);
  } else if (kind === 'leather') {
    tex = canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = '#f0f0f0'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = `rgba(0,0,0,${(0.05 + surfRand(i) * 0.12).toFixed(3)})`;
        ctx.fillRect(Math.floor(surfRand(i + 100) * s), Math.floor(surfRand(i + 200) * s), 1 + Math.floor(surfRand(i + 300) * 2), 1 + Math.floor(surfRand(i + 400) * 2));
      }
      for (let i = 0; i < 14; i++) { // creases
        const x = surfRand(i + 500) * s, y = surfRand(i + 540) * s;
        ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 5 + surfRand(i + 580) * 7, y + surfRand(i + 620) * 4 - 2); ctx.stroke();
      }
      for (let i = 0; i < 4; i++) { // larger soft patches
        ctx.fillStyle = 'rgba(0,0,0,0.07)';
        ctx.fillRect(surfRand(i + 660) * s, surfRand(i + 680) * s, 10 + surfRand(i + 700) * 14, 8 + surfRand(i + 720) * 10);
      }
    }, rx, ry);
  } else if (kind === 'stone') {
    tex = canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = '#f0f0f0'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.18)';
        ctx.fillRect(surfRand(i) * s, surfRand(i + 30) * s, 6 + surfRand(i + 60) * 16, 4 + surfRand(i + 90) * 12);
      }
      for (let i = 0; i < 7; i++) { // cracks
        let x = surfRand(i + 120) * s, y = surfRand(i + 150) * s;
        ctx.strokeStyle = 'rgba(0,0,0,0.30)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += surfRand(i * 9 + k + 180) * 8 - 4; y += surfRand(i * 9 + k + 220) * 8 - 1; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    }, rx, ry);
  } else if (kind === 'grate') {
    tex = canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = '#e9e9e9'; ctx.fillRect(0, 0, s, s);
      for (let y = 5; y < s; y += 10) {
        ctx.fillStyle = 'rgba(0,0,0,0.68)'; ctx.fillRect(5, y, s - 10, 5);
        ctx.fillStyle = 'rgba(255,255,255,0.30)'; ctx.fillRect(5, y + 5, s - 10, 1);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, 3, s); ctx.fillRect(s - 3, 0, 3, s);
    }, rx, ry);
  } else if (kind === 'hazard') {
    tex = canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = '#d9a51f'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#17151a'; ctx.lineWidth = 12;
      for (let x = -s; x < s * 2; x += 28) { ctx.beginPath(); ctx.moveTo(x, s); ctx.lineTo(x + s, 0); ctx.stroke(); }
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, s, 4); ctx.fillRect(0, s - 4, s, 4);
      for (let i = 0; i < 24; i++) { // chips and wear
        ctx.fillStyle = `rgba(40,30,20,${(0.15 + surfRand(i) * 0.25).toFixed(3)})`;
        ctx.fillRect(Math.floor(surfRand(i + 30) * s), Math.floor(surfRand(i + 60) * s), 1 + Math.floor(surfRand(i + 90) * 4), 1 + Math.floor(surfRand(i + 120) * 2));
      }
    }, rx, ry);
  }
  surfaceTexCache.set(key, tex);
  return tex;
}

/** Cached Lambert material with a surface texture. The texture multiplies with color. */
export function texturedMat(color, kind = 'metal', opts = {}) {
  const repeat = opts.repeat ?? 1;
  const repeatY = opts.repeatY ?? repeat;
  const key = `${color}|${kind}|${opts.emissive || ''}|${opts.emissiveIntensity ?? 1}|${repeat}|${repeatY}|${opts.opacity ?? 1}|${opts.side || 0}`;
  if (texMatCache.has(key)) return texMatCache.get(key);
  const map = surfaceTexture(kind, repeat, repeatY);
  const m = new THREE.MeshLambertMaterial({
    color: new THREE.Color(color),
    flatShading: opts.flat !== false,
    emissive: new THREE.Color(opts.emissive || '#000000'),
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: (opts.opacity ?? 1) < 1,
    opacity: opts.opacity ?? 1,
    side: opts.side || THREE.FrontSide,
    depthWrite: (opts.opacity ?? 1) >= 0.92,
    map
  });
  // The tiling surface canvas also acts as a height map, so cloth, leather and metal show real relief.
  if (map) { m.bumpMap = map; m.bumpScale = 0.02; }
  texMatCache.set(key, m);
  return m;
}

export function posterTexture(kind) {
  return canvasTexture(128, (ctx, s) => {
    if (kind === 'map') {
      ctx.fillStyle = '#b8a98a'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#7a3b32'; ctx.fillRect(8, 8, s - 16, 22);
      ctx.strokeStyle = '#5a5142'; ctx.lineWidth = 2;
      ctx.strokeRect(14, 44, 44, 34);
      ctx.strokeRect(68, 44, 44, 34);
      ctx.beginPath(); ctx.moveTo(14, 100); ctx.lineTo(100, 100); ctx.stroke();
      ctx.fillStyle = '#6c6353';
      ctx.fillRect(18, 60, 30, 4); ctx.fillRect(18, 70, 26, 4);
    } else if (kind === 'warning') {
      ctx.fillStyle = '#d8c060'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#171410';
      ctx.beginPath();
      ctx.moveTo(s / 2, 18); ctx.lineTo(s - 18, s - 26); ctx.lineTo(18, s - 26); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d8c060';
      ctx.fillRect(s / 2 - 6, 52, 12, 34);
      ctx.fillRect(s / 2 - 6, 94, 12, 10);
    } else {
      ctx.fillStyle = '#2b2a30'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#8a6b4a'; ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, 12 + i * 8, i * 0.8, i * 0.8 + 2.4);
        ctx.stroke();
      }
      ctx.fillStyle = '#c8382f';
      ctx.beginPath(); ctx.arc(s / 2, s / 2, 8, 0, Math.PI * 2); ctx.fill();
    }
  });
}

function shade(hex, factor = 0.8) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * factor))).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

/* =========================================================================
 * Character rig
 * ========================================================================= */

/** Find the right and left hand bones in a survivor model. Handles both rig styles. */
export function findHandBones(root) {
  const hands = { R: null, L: null };
  root.traverse((o) => {
    if (!o.isBone || !o.name) return;
    const n = o.name.toLowerCase();
    if (!hands.R && /^(?:.+[_:])?(?:righthand|handr|hand_r|r_hand)$/.test(n)) hands.R = o;
    else if (!hands.L && /^(?:.+[_:])?(?:lefthand|handl|hand_l|l_hand)$/.test(n)) hands.L = o;
  });
  return hands;
}

export class Character {
  constructor(opts) {
    this.opts = opts;
    this.group = new THREE.Group();
    this.parts = {};
    this.phase = Math.random() * 6;
    this.anim = 'idle';
    this.speed = 0;
    this.attackT = 0;
    this.hitFlash = 0;
    this.deadT = 0;
    this.scaleY = opts.scale || 1;
    this.group.scale.setScalar(opts.scale || 1);
    this._build();
    this.hands = { R: this.parts.armR.hand, L: this.parts.armL.hand };
  }

  _build() {
    const o = this.opts;
    const skin = mat(o.skin);
    const shirt = texturedMat(o.shirt, 'cloth');
    const shirtDark = texturedMat(shade(o.shirt, 0.8), 'cloth');
    const pants = texturedMat(o.pants, 'cloth');
    const hair = mat(o.hair);
    const leather = texturedMat('#3a2a1c', 'leather');
    const metal = texturedMat('#70777e', 'metal');
    const straw = texturedMat('#c9a45c', 'wood');
    const cream = mat('#e4dcc8');
    const accent = mat(o.accent || '#e8a743', { emissive: o.accentGlow ? o.accent : '#000000', emissiveIntensity: 0.5 });
    const dark = mat('#15141a');

    const root = new THREE.Group();
    this.group.add(root);
    this.parts.root = root;

    // Hips, tunic, waistcoat and belt: chunky low-poly villager body.
    const hips = mesh(BOX(0.36, 0.2, 0.24), pants, 0, 0.92, 0);
    root.add(hips);
    const spine = new THREE.Group();
    spine.position.y = 1.02;
    root.add(spine);
    this.parts.spine = spine;
    const torso = mesh(CYL(0.235, 0.28, 0.5, 6), shirt, 0, 0.25, 0);
    torso.scale.z = 0.78;
    spine.add(torso);
    const tunic = mesh(CYL(0.275, 0.34, 0.3, 6), shirt, 0, -0.15, 0);
    tunic.scale.z = 0.78;
    spine.add(tunic);
    const vestL = mesh(BOX(0.17, 0.36, 0.035), shirtDark, -0.105, 0.26, 0.2);
    const vestR = mesh(BOX(0.17, 0.36, 0.035), shirtDark, 0.105, 0.26, 0.2);
    spine.add(vestL, vestR);
    const belt = mesh(CYL(0.288, 0.288, 0.075, 6), leather, 0, 0.0, 0);
    belt.scale.z = 0.8;
    spine.add(belt);
    const buckle = mesh(BOX(0.09, 0.09, 0.035), accent, 0, 0.0, 0.235);
    spine.add(buckle);
    // Shoulder cape and neck scarf.
    const cape = mesh(CONE(0.3, 0.25, 6), shirtDark, 0, 0.45, 0);
    cape.scale.z = 0.78;
    spine.add(cape);
    const collar = mesh(CYL(0.17, 0.2, 0.07, 6), shirt, 0, 0.55, 0);
    collar.scale.z = 0.82;
    spine.add(collar);
    const scarf = mesh(TORUS(0.145, 0.042, 8), accent, 0, 0.58, 0);
    scarf.rotation.x = Math.PI / 2;
    scarf.scale.set(1, 0.82, 1);
    spine.add(scarf);

    // Head: big faceted villager head with nose, ears, eyes and brows.
    const headPivot = new THREE.Group();
    headPivot.position.y = 0.64;
    spine.add(headPivot);
    this.parts.head = headPivot;
    const neck = mesh(CYL(0.06, 0.075, 0.1, 5), skin, 0, 0, 0);
    headPivot.add(neck);
    const head = mesh(SPH(0.17, 7, 5), skin, 0, 0.16, 0.01);
    head.scale.set(0.95, 1.05, 0.95);
    headPivot.add(head);
    const jaw = mesh(BOX(0.2, 0.09, 0.17), skin, 0, 0.075, 0.07);
    headPivot.add(jaw);
    const nose = mesh(BOX(0.05, 0.075, 0.07), skin, 0, 0.145, 0.17);
    headPivot.add(nose);
    const earL = mesh(BOX(0.045, 0.09, 0.06), skin, -0.165, 0.15, 0.01);
    const earR = mesh(BOX(0.045, 0.09, 0.06), skin, 0.165, 0.15, 0.01);
    headPivot.add(earL, earR);
    const eyeL = mesh(BOX(0.052, 0.034, 0.02), cream, -0.06, 0.19, 0.15);
    const eyeR = mesh(BOX(0.052, 0.034, 0.02), cream, 0.06, 0.19, 0.15);
    headPivot.add(eyeL, eyeR);
    const pupilL = mesh(BOX(0.024, 0.03, 0.02), dark, -0.055, 0.19, 0.163);
    const pupilR = mesh(BOX(0.024, 0.03, 0.02), dark, 0.055, 0.19, 0.163);
    headPivot.add(pupilL, pupilR);
    const browL = mesh(BOX(0.075, 0.024, 0.03), hair, -0.06, 0.235, 0.153);
    const browR = mesh(BOX(0.075, 0.024, 0.03), hair, 0.06, 0.235, 0.153);
    browL.rotation.z = -0.16; browR.rotation.z = 0.16;
    headPivot.add(browL, browR);
    const mouth = mesh(BOX(0.095, 0.02, 0.025), mat('#4a2a22'), 0, 0.092, 0.158);
    headPivot.add(mouth);
    if (o.beard) {
      const beard = mesh(BOX(0.19, 0.13, 0.08), hair, 0, 0.055, 0.115);
      const stache = mesh(BOX(0.14, 0.035, 0.04), hair, 0, 0.105, 0.165);
      headPivot.add(beard, stache);
    }
    const hairMesh = mesh(SPH(0.18, 7, 4), hair, 0, 0.2, -0.035);
    hairMesh.scale.set(0.98, 0.76, 0.95);
    headPivot.add(hairMesh);
    const fringe = mesh(BOX(0.26, 0.06, 0.06), hair, 0, 0.29, 0.125);
    headPivot.add(fringe);

    // Villager headwear per role.
    const role = o.role;
    const hat = new THREE.Group();
    hat.position.y = 0.3;
    headPivot.add(hat);
    if (role === 'Builder' || role === 'Leader') {
      const brim = mesh(CYL(0.31, 0.33, 0.035, 8), straw, 0, 0.02, 0);
      const crown = mesh(CYL(0.16, 0.2, 0.17, 7), straw, 0, 0.12, 0);
      const band = mesh(CYL(0.205, 0.205, 0.05, 7), accent, 0, 0.065, 0);
      hat.add(brim, crown, band);
    } else if (role === 'Scavenger') {
      const hood = mesh(CONE(0.23, 0.36, 6), shirtDark, 0, 0.12, -0.07);
      hood.rotation.x = -0.2;
      hat.add(hood);
    } else if (role === 'Medic') {
      const coif = mesh(CYL(0.18, 0.2, 0.12, 7), cream, 0, 0.06, -0.01);
      const band = mesh(CYL(0.205, 0.205, 0.045, 7), accent, 0, 0.015, -0.01);
      const veil = mesh(BOX(0.3, 0.26, 0.06), cream, 0, -0.1, -0.16);
      hat.add(coif, band, veil);
    } else if (role === 'Fighter') {
      const helm = mesh(SPH(0.19, 7, 4), metal, 0, 0.05, -0.005);
      helm.scale.set(0.98, 0.66, 1.0);
      const brim = mesh(CYL(0.25, 0.27, 0.035, 8), metal, 0, 0.02, 0);
      const crest = mesh(BOX(0.05, 0.1, 0.26), accent, 0, 0.15, -0.01);
      hat.add(helm, brim, crest);
    } else if (role === 'Engineer') {
      const cap = mesh(CYL(0.185, 0.2, 0.09, 7), shirtDark, 0, 0.05, 0);
      const peak = mesh(BOX(0.24, 0.03, 0.14), shirtDark, 0, 0.012, 0.18);
      const rivet = mesh(SPH(0.03, 4, 3), accent, 0, 0.095, 0.02);
      hat.add(cap, peak, rivet);
    } else if (role === 'The Quiet One') {
      const hood = mesh(SPH(0.215, 7, 4), shirtDark, 0, 0.02, -0.055);
      hood.scale.set(1.02, 1.08, 0.9);
      const peak = mesh(CONE(0.15, 0.26, 5), shirtDark, 0, 0.2, -0.1);
      peak.rotation.x = -0.35;
      hat.add(hood, peak);
    } else if (role === 'Runner') {
      const scarfTie = mesh(SPH(0.185, 7, 4), accent, 0, 0.02, -0.03);
      scarfTie.scale.set(0.99, 0.74, 0.98);
      const tail = mesh(BOX(0.06, 0.24, 0.04), accent, 0, -0.06, -0.2);
      tail.rotation.x = 0.5;
      hat.add(scarfTie, tail);
    } else if (role === 'Researcher') {
      const brim = mesh(CYL(0.3, 0.31, 0.04, 8), shirtDark, 0, 0.02, 0);
      const crown = mesh(CYL(0.15, 0.17, 0.1, 7), shirtDark, 0, 0.09, 0);
      const feather = mesh(CONE(0.035, 0.24, 4), accent, 0.14, 0.16, -0.06);
      feather.rotation.z = -0.5;
      hat.add(brim, crown, feather);
    } else if (role === 'Night Porter') {
      const cap = mesh(CYL(0.18, 0.195, 0.15, 7), shirtDark, 0, 0.05, 0);
      const fold = mesh(CYL(0.2, 0.2, 0.05, 7), accent, 0, 0.0, 0);
      const pom = mesh(SPH(0.045, 5, 4), accent, 0, 0.14, 0);
      hat.add(cap, fold, pom);
    } else if (role === 'Cursed') {
      // Wayne: dark hood with a pale diamond shard on the brow.
      const hood = mesh(SPH(0.218, 7, 4), shirtDark, 0, 0.02, -0.05);
      hood.scale.set(1.02, 1.08, 0.92);
      const brow = mesh(BOX(0.34, 0.07, 0.1), shirtDark, 0, 0.04, 0.14);
      const gem = mesh(BOX(0.1, 0.1, 0.06), mat('#dff8ff', { emissive: '#8fe8ff', emissiveIntensity: 1.8 }), 0, 0.035, 0.2);
      gem.rotation.z = Math.PI / 4;
      hat.add(hood, brow, gem);
    }

    // Arms: rolled sleeves and wrist wraps.
    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.27, 0.43, 0);
      spine.add(shoulder);
      const upper = mesh(CYL(0.07, 0.088, 0.28, 5), shirt, 0, -0.14, 0);
      shoulder.add(upper);
      const cuff = mesh(CYL(0.092, 0.092, 0.055, 5), shirtDark, 0, -0.265, 0);
      shoulder.add(cuff);
      const elbow = new THREE.Group();
      elbow.position.y = -0.29;
      shoulder.add(elbow);
      const fore = mesh(CYL(0.052, 0.065, 0.26, 5), skin, 0, -0.13, 0);
      elbow.add(fore);
      const wrap = mesh(CYL(0.07, 0.07, 0.055, 5), leather, 0, -0.225, 0);
      elbow.add(wrap);
      const hand = mesh(BOX(0.09, 0.11, 0.09), skin, 0, -0.31, 0);
      elbow.add(hand);
      return { shoulder, elbow, hand };
    };
    this.parts.armL = makeArm(-1);
    this.parts.armR = makeArm(1);

    // Legs: breeches and tall boots.
    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, 0.9, 0);
      root.add(hip);
      const thigh = mesh(CYL(0.085, 0.1, 0.36, 5), pants, 0, -0.18, 0);
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.y = -0.36;
      hip.add(knee);
      const shin = mesh(CYL(0.065, 0.085, 0.3, 5), pants, 0, -0.15, 0);
      knee.add(shin);
      const boot = mesh(CYL(0.088, 0.098, 0.2, 5), leather, 0, -0.2, 0.005);
      knee.add(boot);
      const foot = mesh(BOX(0.13, 0.09, 0.25), leather, 0, -0.415, 0.055);
      knee.add(foot);
      const strap = mesh(CYL(0.1, 0.1, 0.035, 5), accent, 0, -0.115, 0.005);
      knee.add(strap);
      return { hip, knee };
    };
    this.parts.legL = makeLeg(-1);
    this.parts.legR = makeLeg(1);

    // Villager role extras.
    if (role === 'Scavenger') {
      const basket = mesh(CYL(0.18, 0.15, 0.32, 6), mat('#6a5434'), 0, 1.3, -0.24);
      root.add(basket);
      const roll = mesh(CYL(0.075, 0.075, 0.32, 5), accent, 0, 1.49, -0.24);
      roll.rotation.z = Math.PI / 2;
      root.add(roll);
    }
    if (role === 'Medic') {
      const bag = mesh(BOX(0.22, 0.19, 0.11), cream, -0.27, 1.0, 0.02);
      root.add(bag);
      const crossMat = mat('#2f8a6a', { emissive: '#2f8a6a', emissiveIntensity: 0.5 });
      const crossV = mesh(BOX(0.035, 0.1, 0.03), crossMat, -0.27, 1.0, 0.08);
      const crossH = mesh(BOX(0.1, 0.035, 0.03), crossMat, -0.27, 1.0, 0.08);
      root.add(crossV, crossH);
    }
    if (role === 'Engineer' || role === 'Builder') {
      const hammer = new THREE.Group();
      hammer.position.set(0.29, 0.98, 0.08);
      const handle = mesh(BOX(0.035, 0.26, 0.035), mat('#8a6a42'), 0, -0.1, 0);
      const head = mesh(BOX(0.11, 0.06, 0.06), metal, 0, 0.02, 0);
      hammer.add(handle, head);
      hammer.rotation.z = -0.12;
      root.add(hammer);
    }
    if (role === 'Fighter') {
      const shield = mesh(CYL(0.25, 0.25, 0.05, 8), shirtDark, 0, 1.3, -0.24);
      shield.rotation.x = Math.PI / 2;
      const boss = mesh(SPH(0.07, 5, 4), metal, 0, 1.3, -0.28);
      root.add(shield, boss);
    }
    if (role === 'Researcher') {
      root.add(mesh(BOX(0.07, 0.22, 0.16), accent, -0.24, 0.96, 0.06));
    }
    if (role === 'Cursed') {
      const gem = mesh(BOX(0.09, 0.09, 0.04), mat('#dff8ff', { emissive: '#8fe8ff', emissiveIntensity: 1.8 }), 0, 1.36, 0.215);
      gem.rotation.z = Math.PI / 4;
      root.add(gem);
    }
    if (o.flashlight) {
      const lensMat = mat('#fff4d0', { emissive: '#ffe9a8', emissiveIntensity: 2.4 });
      const flash = new THREE.Group();
      flash.position.set(0, -0.31, 0.06);
      const body = mesh(CYL(0.03, 0.035, 0.16, 6), mat('#2c2c30'), 0, 0, 0);
      body.rotation.x = Math.PI / 2;
      flash.add(body);
      const lens = mesh(CYL(0.04, 0.04, 0.02, 6), lensMat, 0, 0, 0.09);
      lens.rotation.x = Math.PI / 2;
      flash.add(lens);
      this.parts.armR.elbow.add(flash);
      this.parts.flash = flash;
      this.parts.lens = lens;
    }
  }

  setAnim(name) { this.anim = name; }
  // Animation state machine compatibility for the low-poly fallback figure.
  setState(name) { this.setAnim(name === 'walk' || name === 'run' ? name : 'idle'); return true; }
  setBase(name) { this.setAnim(name === 'walk' || name === 'run' ? name : 'idle'); return true; }
  releaseBase() {}
  trigger() { return false; }
  clearOverlay() { return false; }
  setInjured() { return false; }
  hurt() { return null; }
  resetDeath() {}
  consumeEvents() { return []; }

  update(dt) {
    this.phase += dt * (2.6 + this.speed * 2.4);
    const p = this.phase;
    const { spine, head, armL, armR, legL, legR, root } = this.parts;
    const walking = this.speed > 0.1;
    const moving = walking && (this.anim === 'walk' || this.anim === 'run');
    const swing = moving ? Math.min(1, this.speed / 3.2) : 0;
    const t = this.anim;
    let rootY = 0, rootRotX = 0, spineRotX = 0.04, headRotX = 0;
    let armLx = 0.06, armRx = 0.06, armLz = 0.1, armRz = -0.1;
    let legLx = 0, legRx = 0;
    let elbowL = -0.18, elbowR = -0.18;

    if (t === 'sleep') {
      rootRotX = -Math.PI / 2;
      rootY = 0.62;
      armLx = 0.3; armRx = 0.5; armLz = 0.5; armRz = -0.35;
      legLx = 0.05; legRx = -0.05;
      spineRotX = 0.02;
    } else if (t === 'dead') {
      this.deadT = Math.min(1, this.deadT + dt * 2.2);
      rootRotX = -Math.PI / 2 * this.deadT;
      rootY = 0.18 * this.deadT;
      armLz = 0.9; armRz = -1.1;
    } else if (t === 'hide') {
      rootY = -0.62;
      spineRotX = 0.5; headRotX = -0.3;
      armLx = -0.4; armRx = -0.4; elbowL = -1.4; elbowR = -1.4;
      legLx = 1.1; legRx = 1.1;
    } else if (t === 'attack') {
      this.attackT = Math.min(1, this.attackT + dt * 4.2);
      const a = Math.sin(this.attackT * Math.PI);
      armRx = -2.3 * a; elbowR = -0.4 - 0.5 * a;
      armLx = 0.5 * a; armLz = 0.5;
      spineRotX = 0.12 + 0.2 * a;
      rootY = -0.03 * a;
      if (this.attackT >= 1) { this.attackT = 0; this.anim = 'idle'; }
    } else if (t === 'build' || t === 'repair') {
      const a = Math.sin(this.phase * 2.2) * 0.5 + 0.5;
      armRx = -1.6 - a * 0.5; armRz = -0.3;
      elbowR = -1.0 + a * 0.5;
      armLx = -1.1 - a * 0.3; elbowL = -0.9;
      spineRotX = 0.2 + a * 0.1;
      rootY = -0.02 * a;
    } else if (t === 'collect') {
      const a = Math.sin(this.phase * 3.4) * 0.5 + 0.5;
      armRx = -1.3 - a * 0.4; armLx = -1.2 - a * 0.4;
      elbowR = -0.9; elbowL = -0.9;
      spineRotX = 0.42;
      rootY = -0.16;
    } else if (t === 'injured') {
      spineRotX = 0.26; headRotX = 0.15;
      armLx = 0.2; armRx = 1.0; elbowR = -0.6;
      rootY = -0.06;
    } else if (moving) {
      armLx = Math.sin(p) * 0.85 * swing;
      armRx = -Math.sin(p) * 0.85 * swing;
      legLx = -Math.sin(p) * 1.05 * swing;
      legRx = Math.sin(p) * 1.05 * swing;
      spineRotX = 0.05 + 0.12 * swing;
      rootY = Math.abs(Math.sin(p)) * 0.055 * swing;
      elbowL = -0.25 - 0.2 * swing;
      elbowR = -0.25 - 0.2 * swing;
      if (this.anim === 'run') { spineRotX += 0.14; armLx *= 1.2; armRx *= 1.2; }
    } else {
      // idle breathing
      const b = Math.sin(this.phase * 0.6) * 0.5 + 0.5;
      rootY = b * 0.012;
      armLx = 0.08 + b * 0.04; armRx = 0.08 + b * 0.04;
      spineRotX = 0.03 + b * 0.02;
      headRotX = Math.sin(this.phase * 0.35) * 0.08;
    }

    const k = damp(14, dt);
    root.position.y = lerp(root.position.y, rootY, k);
    root.rotation.x = lerp(root.rotation.x, rootRotX, damp(8, dt));
    spine.rotation.x = lerp(spine.rotation.x, spineRotX, k);
    head.rotation.x = lerp(head.rotation.x, headRotX, k);
    armL.shoulder.rotation.x = lerp(armL.shoulder.rotation.x, armLx, k);
    armR.shoulder.rotation.x = lerp(armR.shoulder.rotation.x, armRx, k);
    armL.shoulder.rotation.z = lerp(armL.shoulder.rotation.z, armLz, k);
    armR.shoulder.rotation.z = lerp(armR.shoulder.rotation.z, armRz, k);
    armL.elbow.rotation.x = lerp(armL.elbow.rotation.x, elbowL, k);
    armR.elbow.rotation.x = lerp(armR.elbow.rotation.x, elbowR, k);
    legL.hip.rotation.x = lerp(legL.hip.rotation.x, legLx, k);
    legR.hip.rotation.x = lerp(legR.hip.rotation.x, legRx, k);
    legL.knee.rotation.x = lerp(legL.knee.rotation.x, Math.max(0, -legLx) * 0.9, k);
    legR.knee.rotation.x = lerp(legR.knee.rotation.x, Math.max(0, -legRx) * 0.9, k);

    if (this.parts.lens) {
      this.parts.lens.material.emissiveIntensity = 2 + Math.sin(performance.now() * 0.004) * 0.4;
    }
  }

  dispose() {
    this.group.removeFromParent();
  }
}

/* =========================================================================
 * Survivor and monster factories
 * ========================================================================= */
/* ---------- survivor clothing and gear detail ---------- */
function measureGroupBox(group, obj) {
  group.updateMatrixWorld(true);
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const m4 = new THREE.Matrix4();
  const tmp = new THREE.Box3();
  const out = new THREE.Box3();
  // Skinned meshes ignore their raw geometry bounds (bones move and scale them),
  // so use the skinned bounds or the whole figure measures as a tiny dot.
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (o.isSkinnedMesh && typeof o.computeBoundingBox === 'function') {
      o.computeBoundingBox();
      if (!o.boundingBox || o.boundingBox.isEmpty()) return;
      tmp.copy(o.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
      out.union(tmp);
      return;
    }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    tmp.copy(o.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
    out.union(tmp);
  });
  if (!out.isEmpty()) return out;
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return null;
  const v = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(inv);
    out.expandByPoint(v);
  }
  return out;
}

/**
 * Layer cloth, leather and metal clothing detail over a GLB survivor:
 * belt with buckle and pouches, shoulder strap, back loop and one role accessory.
 * Every size comes from the fitted model box, so each figure keeps its proportions
 * and the pieces travel with the character group.
 */
function attachBodyDetail(ch, def) {
  const box = measureGroupBox(ch.group, ch.rig);
  if (!box || box.max.y - box.min.y < 0.6) return;
  const H = box.max.y - box.min.y;
  const b = box.min.y;
  const ww = 0.108 * H;   // waist half width
  const tb = 0.074 * H;   // torso half depth
  const beltY = b + 0.545 * H;
  const chestY = b + 0.69 * H;
  const gear = new THREE.Group();
  gear.name = 'bodyDetail';
  const leather = texturedMat('#4a3626', 'leather');
  const leatherDark = texturedMat('#2b2018', 'leather');
  const accentCloth = texturedMat(def.accent || '#b8934a', 'cloth');
  const steel = texturedMat('#8d949c', 'metal');
  const darkSteel = texturedMat('#4c525a', 'metal');
  const brass = texturedMat('#c9a45a', 'metal');
  const paper = mat('#e6dcc4');
  const add = (geo, material, x, y, z) => { const m = mesh(geo, material, x, y, z); gear.add(m); return m; };
  // Belt band, brass buckle and prong.
  const belt = add(CYL(ww * 1.07, ww * 1.11, H * 0.05, 10), leather, 0, beltY, 0);
  belt.scale.z = (tb / ww) * 0.96;
  add(BOX(H * 0.05, H * 0.042, H * 0.016), brass, 0, beltY, tb * 1.02);
  add(BOX(H * 0.022, H * 0.022, H * 0.018), leatherDark, 0, beltY, tb * 1.03);
  // Side pouches with flaps and brass studs.
  for (const side of [-1, 1]) {
    const px = side * ww * 0.8, pz = tb * 0.66;
    add(BOX(H * 0.064, H * 0.075, H * 0.045), leather, px, beltY - H * 0.05, pz).rotation.y = side * 0.5;
    add(BOX(H * 0.068, H * 0.03, H * 0.049), leatherDark, px, beltY - H * 0.024, pz).rotation.y = side * 0.5;
    add(BOX(H * 0.014, H * 0.014, H * 0.012), brass, px + side * 0.012, beltY - H * 0.036, pz + H * 0.03);
  }
  // Shoulder strap from the left shoulder to the right hip, front and back.
  for (const zs of [1, -1]) {
    add(BOX(H * 0.032, H * 0.3, H * 0.012), leather, 0, beltY + H * 0.105, zs * tb).rotation.z = zs > 0 ? 0.62 : -0.62;
  }
  add(BOX(H * 0.04, H * 0.03, H * 0.016), brass, H * 0.035, chestY - H * 0.02, tb * 1.03).rotation.z = 0.62;
  // Back belt loop common to every survivor.
  add(BOX(H * 0.05, H * 0.06, H * 0.03), leatherDark, ww * 0.4, beltY - H * 0.02, -tb).rotation.y = 0.3;
  // Role accessory.
  const role = def.role || '';
  if (role === 'Medic' || role === 'Guardian' || role === 'Researcher' || role === 'Broker' || role === 'Cursed') {
    // Hip satchel with a flap, buckle and a role patch.
    const sx = -ww * 1.14, sz = tb * 0.12;
    add(BOX(H * 0.085, H * 0.105, H * 0.058), leather, sx, beltY - H * 0.066, sz).rotation.y = -0.22;
    add(BOX(H * 0.09, H * 0.045, H * 0.064), leatherDark, sx, beltY - H * 0.026, sz).rotation.y = -0.22;
    add(BOX(H * 0.02, H * 0.02, H * 0.018), brass, sx - H * 0.004, beltY - H * 0.054, sz + H * 0.042);
    if (role === 'Medic' || role === 'Guardian') {
      add(BOX(H * 0.05, H * 0.016, H * 0.012), mat('#c8382f'), sx - H * 0.007, beltY - H * 0.07, sz + H * 0.036).rotation.y = -0.22;
      add(BOX(H * 0.016, H * 0.05, H * 0.012), mat('#c8382f'), sx - H * 0.007, beltY - H * 0.07, sz + H * 0.036).rotation.y = -0.22;
    } else if (role === 'Researcher' || role === 'Broker') {
      for (const k of [-1, 1]) {
        add(CYL(H * 0.014, H * 0.014, H * 0.11, 6), paper, sx - H * 0.006 + k * H * 0.022, beltY + H * 0.012, sz - H * 0.024).rotation.x = 0.22;
      }
    }
  } else if (role === 'Builder' || role === 'Engineer') {
    // Tool loop: hammer and wrench hanging from the belt.
    const hx = ww * 0.9, hz = -tb * 0.55;
    add(CYL(H * 0.011, H * 0.013, H * 0.13, 6), texturedMat('#7a5a34', 'wood'), hx, beltY - H * 0.08, hz);
    add(BOX(H * 0.062, H * 0.03, H * 0.03), steel, hx, beltY - H * 0.016, hz);
    add(BOX(H * 0.022, H * 0.12, H * 0.014), darkSteel, -hx * 0.9, beltY - H * 0.075, -tb * 0.3).rotation.z = 0.16;
    add(BOX(H * 0.045, H * 0.028, H * 0.018), darkSteel, -hx * 0.9 - H * 0.01, beltY - H * 0.016, -tb * 0.3).rotation.z = 0.16;
    if (role === 'Builder') add(BOX(H * 0.04, H * 0.05, H * 0.03), texturedMat('#d9a51f', 'metal'), ww * 0.55, beltY - H * 0.036, tb * 0.82).rotation.y = 0.4;
  } else if (role === 'Scavenger') {
    // Bedroll backpack: pack, rolled blanket and two leather straps.
    add(BOX(H * 0.16, H * 0.17, H * 0.075), texturedMat('#5a4a32', 'cloth'), 0, chestY + H * 0.02, -tb * 1.22);
    add(CYL(H * 0.038, H * 0.038, H * 0.19, 8), accentCloth, 0, chestY + H * 0.118, -tb * 1.22).rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) add(BOX(H * 0.03, H * 0.19, H * 0.02), leatherDark, side * H * 0.05, chestY + H * 0.01, -tb * 1.28);
  } else if (role === 'Fighter' || role === 'Bruiser') {
    // Shoulder guard on the left shoulder with a strap and brass boss.
    add(SPH(H * 0.058, 7, 4), darkSteel, -H * 0.125, chestY + H * 0.118, 0).scale.set(1.15, 0.8, 1.05);
    add(BOX(H * 0.045, H * 0.022, H * 0.09), steel, -H * 0.14, chestY + H * 0.086, 0);
    add(BOX(H * 0.05, H * 0.03, H * 0.018), brass, -H * 0.12, chestY + H * 0.134, tb * 0.66);
  } else if (role === 'Runner' || role === 'Nighter Porter') {
    // Light runner pouch, steel flask and (for the porter) a brass key ring.
    add(BOX(H * 0.07, H * 0.06, H * 0.04), leather, ww * 0.7, beltY - H * 0.042, -tb * 0.55).rotation.y = -0.5;
    add(CYL(H * 0.028, H * 0.028, H * 0.085, 8), steel, -ww * 0.95, beltY - H * 0.048, -tb * 0.3).scale.z = 0.72;
    add(CYL(H * 0.012, H * 0.012, H * 0.03, 6), brass, -ww * 0.95, beltY + H * 0.012, -tb * 0.3);
    if (role === 'Nighter Porter') add(TORUS(H * 0.024, H * 0.006, 8), brass, ww * 0.55, beltY - H * 0.034, tb * 0.84).rotation.y = 0.5;
  } else if (role === 'Leader') {
    // Command sash across the chest with a short fringe.
    add(BOX(H * 0.055, H * 0.36, H * 0.014), accentCloth, 0, chestY, tb * 1.02).rotation.z = -0.62;
    for (let k = 0; k < 3; k++) add(BOX(H * 0.012, H * 0.07, H * 0.012), accentCloth, H * 0.1 + k * H * 0.012, beltY - H * 0.02, tb * 0.96 - k * H * 0.012).rotation.z = -0.2;
  } else if (role === 'The Quiet One') {
    // Hidden dagger sheath at the back with a brass collar.
    add(BOX(H * 0.025, H * 0.13, H * 0.02), darkSteel, -ww * 1.12, beltY - H * 0.065, -tb * 0.2).rotation.z = 0.25;
    add(BOX(H * 0.04, H * 0.02, H * 0.03), brass, -ww * 1.02, beltY + H * 0.008, -tb * 0.2);
  }
  // Real kit every survivor carries into the hall: a muted neck scarf, cartridge
  // loops, canteen and a bedroll. Sizes stay close to the body so nothing looks bulky.
  const scarfC = new THREE.Color(def.accent || '#b8934a').multiplyScalar(0.62);
  const scarfMat = texturedMat('#' + scarfC.getHexString(), 'cloth');
  const scarf = add(TORUS(H * 0.054, H * 0.017, 12, 5), scarfMat, 0, chestY + H * 0.195, 0);
  scarf.rotation.x = Math.PI / 2; scarf.scale.z = 0.92;
  add(SPH(H * 0.022, 6, 4), scarfMat, H * 0.034, chestY + H * 0.175, tb * 0.95);
  add(BOX(H * 0.026, H * 0.11, H * 0.014), scarfMat, H * 0.046, chestY + H * 0.095, tb * 0.98).rotation.z = 0.14;
  add(BOX(H * 0.022, H * 0.085, H * 0.012), scarfMat, H * 0.016, chestY + H * 0.105, tb * 0.99).rotation.z = -0.1;
  // Brass cartridge loops along the shoulder strap.
  for (let k = 0; k < 5; k++) {
    const t = k / 4;
    add(CYL(H * 0.007, H * 0.008, H * 0.032, 6), brass, H * (0.03 - t * 0.07), chestY + H * (0.07 + t * 0.09), tb * 1.05).rotation.x = 0.4;
    add(CYL(H * 0.005, H * 0.005, H * 0.016, 6), steel, H * (0.03 - t * 0.07), chestY + H * (0.092 + t * 0.09), tb * 1.062).rotation.x = 0.4;
  }
  // Covered canteen on the right hip and a small leather chest pocket.
  add(CYL(H * 0.032, H * 0.032, H * 0.06, 8), darkSteel, ww * 1.0, beltY - H * 0.058, -tb * 0.5).scale.z = 0.62;
  add(CYL(H * 0.016, H * 0.016, H * 0.024, 6), brass, ww * 1.0, beltY - H * 0.018, -tb * 0.5);
  add(BOX(H * 0.05, H * 0.045, H * 0.012), leather, -ww * 0.6, chestY + H * 0.01, tb * 0.99).rotation.y = -0.12;
  add(BOX(H * 0.056, H * 0.012, H * 0.014), leatherDark, -ww * 0.6, chestY + H * 0.034, tb * 1.0).rotation.y = -0.12;
  // Rolled bedroll strapped across the back for every role except the scavenger (who has a full pack).
  if (role !== 'Scavenger') {
    const roll = add(CYL(H * 0.042, H * 0.042, H * 0.24, 10), texturedMat('#6a6248', 'cloth'), 0, chestY + H * 0.1, -tb * 1.16);
    roll.rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      add(TORUS(H * 0.045, H * 0.012, 10), leatherDark, side * H * 0.07, chestY + H * 0.1, -tb * 1.16).rotation.y = Math.PI / 2;
      add(BOX(H * 0.026, H * 0.16, H * 0.02), leather, side * H * 0.055, chestY + H * 0.02, -tb * 1.09);
    }
  }
  // Belt keeper loops keep the belt and pouches seated on the waist.
  for (let k = -2; k <= 2; k++) {
    if (k === 0) continue;
    add(BOX(H * 0.018, H * 0.062, H * 0.014), leatherDark, k * ww * 0.34, beltY, tb * 1.02);
  }
  ch.group.add(gear);
}

export function buildSurvivor(def, opts = {}) {
  // Appearance variant from the Gothic Expansion (Vinish.Dev rig). Visual only.
  const look = lookFor(opts.look);
  if (look) {
    const model = ModelLibrary.get(look.key, { lod: false });
    if (model) {
      const ch = new GLBCharacter(def, model, look.key, opts);
      const baseY = SURVIVOR_MODEL[def.id]?.size?.[1] || 1;
      const tall = look.kind === 'werewolf' ? 1.12 : 1;
      ch.group.scale.setScalar((1.76 * baseY * tall) / Math.max(0.5, look.height));
      ch.group.userData.kind = 'survivor';
      attachBodyDetail(ch, def);
      ch.modelKey = look.key;
      ch.lookId = look.id;
      return ch;
    }
  }
  for (const table of [SURVIVOR_MODEL, SURVIVOR_MODEL_FALLBACK]) {
    const spec = table[def.id];
    if (!spec) continue;
    const model = ModelLibrary.get(spec.key, { lod: true });
    if (!model) continue;
    if (spec.tint) applyColorShift(model, spec.tint);
    const ch = new GLBCharacter(def, model, spec.key, opts);
    if (spec.size) ch.group.scale.set(spec.size[0], spec.size[1], spec.size[2]);
    ch.group.userData.kind = 'survivor';
    attachBodyDetail(ch, def);
    ch.modelKey = spec.key;
    return ch;
  }
  const ch = new Character({
    skin: def.skin, hair: def.hair, shirt: def.shirt, pants: def.pants,
    accent: def.accent, role: def.role, flashlight: opts.flashlight,
    beard: def.role === 'Builder' || def.role === 'Leader' || def.role === 'Scavenger',
    accentGlow: Boolean(opts.flashlight)
  });
  ch.group.userData.kind = 'survivor';
  return ch;
}

export class MonsterRig {
  constructor(def) {
    this.def = def;
    this.group = new THREE.Group();
    this.parts = {};
    this.phase = Math.random() * 6;
    this.anim = 'idle';
    this.speed = 0;
    this.attackT = 0;
    this.hitFlash = 0;
    this.deadT = 0;
    this._build();
    this.group.scale.setScalar(def.stats.scale || 1);
  }

  _build() {
    const c = this.def.colors;
    const body = mat(c.body, { emissive: c.dark, emissiveIntensity: 0.55 });
    const dark = mat(c.dark);
    const bone = mat('#cfc3a8', { emissive: '#2a2418', emissiveIntensity: 0.4 });
    const cloth = mat('#17131b');
    const eyeMat = mat(c.eyes, { emissive: c.eyes, emissiveIntensity: 3.2 });
    const glowMat = mat(c.glow, { emissive: c.glow, emissiveIntensity: 2.0, opacity: 0.9 });
    this.eyeMat = eyeMat;
    this.bodyMat = body;

    const root = new THREE.Group();
    this.group.add(root);
    this.parts.root = root;

    const spine = new THREE.Group();
    spine.position.y = 1.05;
    spine.rotation.x = 0.32;
    root.add(spine);
    this.parts.spine = spine;

    const torso = mesh(CYL(0.26, 0.36, 0.86, 6), body, 0, 0.28, 0);
    torso.scale.z = 0.72;
    spine.add(torso);
    const ribs = mesh(CYL(0.3, 0.32, 0.12, 6), dark, 0, 0.5, 0);
    ribs.scale.z = 0.75;
    spine.add(ribs);
    const hips = mesh(BOX(0.4, 0.24, 0.3), dark, 0, -0.16, 0);
    spine.add(hips);
    // Tattered dark mantle and rags.
    const mantle = mesh(CYL(0.3, 0.41, 0.2, 7), cloth, 0, 0.58, 0);
    mantle.scale.z = 0.78;
    spine.add(mantle);
    const ragL = mesh(BOX(0.16, 0.36, 0.04), cloth, -0.15, -0.34, 0.15);
    ragL.rotation.z = 0.14;
    const ragR = mesh(BOX(0.16, 0.3, 0.04), cloth, 0.14, -0.32, -0.15);
    ragR.rotation.z = -0.16;
    spine.add(ragL, ragR);
    // Bone shoulder spikes.
    for (const side of [-1, 1]) {
      const spike = mesh(CONE(0.055, 0.24, 4), bone, side * 0.34, 0.66, -0.02);
      spike.rotation.z = -side * 0.55;
      spine.add(spike);
    }

    // head: dark socketed eyes, angry brows, jagged teeth and horns
    const headPivot = new THREE.Group();
    headPivot.position.y = 0.78;
    spine.add(headPivot);
    this.parts.head = headPivot;
    const head = mesh(SPH(0.23, 6, 5), body, 0, 0.06, 0.05);
    head.scale.set(0.85, 1.15, 0.95);
    headPivot.add(head);
    const jaw = mesh(BOX(0.2, 0.09, 0.16), dark, 0, -0.08, 0.12);
    headPivot.add(jaw);
    for (const side of [-1, 1]) {
      const brow = mesh(BOX(0.12, 0.045, 0.06), dark, side * 0.08, 0.14, 0.185);
      brow.rotation.z = side * 0.3;
      headPivot.add(brow);
      const socket = mesh(SPH(0.085, 5, 3), cloth, side * 0.075, 0.075, 0.165);
      socket.scale.set(1.1, 0.8, 0.5);
      headPivot.add(socket);
    }
    const eyeL = mesh(SPH(0.042, 4, 3), eyeMat, -0.075, 0.078, 0.2);
    const eyeR = mesh(SPH(0.042, 4, 3), eyeMat, 0.075, 0.078, 0.2);
    headPivot.add(eyeL, eyeR);
    for (const tx of [-0.085, -0.03, 0.03, 0.085]) {
      const tooth = mesh(CONE(0.022, 0.09, 4), bone, tx, 0.005, 0.19);
      tooth.rotation.x = Math.PI;
      headPivot.add(tooth);
    }
    if (this.def.id !== 'phantom' && this.def.id !== 'nightmare') {
      for (const side of [-1, 1]) {
        const horn = mesh(CONE(0.05, this.def.id === 'butcher' ? 0.34 : 0.24, 4), bone, side * 0.15, 0.23, 0.02);
        horn.rotation.z = -side * 0.62;
        horn.rotation.x = -0.12;
        headPivot.add(horn);
      }
    }
    this.parts.jaw = jaw;

    // arms: long, with bone claws
    const makeArm = (side, length = 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.3, 0.5, 0);
      spine.add(shoulder);
      const upper = mesh(CYL(0.065, 0.085, 0.5 * length, 5), body, 0, -0.25 * length, 0);
      shoulder.add(upper);
      const elbow = new THREE.Group();
      elbow.position.y = -0.5 * length;
      shoulder.add(elbow);
      const fore = mesh(CYL(0.05, 0.07, 0.55 * length, 5), body, 0, -0.27 * length, 0);
      elbow.add(fore);
      const cuff = mesh(CYL(0.075, 0.06, 0.08, 5), dark, 0, -0.53 * length, 0);
      elbow.add(cuff);
      const hand = new THREE.Group();
      hand.position.y = -0.58 * length;
      elbow.add(hand);
      const palm = mesh(BOX(0.09, 0.14, 0.06), dark, 0, 0, 0);
      hand.add(palm);
      for (let i = 0; i < 3; i++) {
        const claw = mesh(CONE(0.024, 0.2, 4), bone, (i - 1) * 0.04, -0.15, 0.02);
        claw.rotation.x = Math.PI;
        hand.add(claw);
      }
      return { shoulder, elbow, hand };
    };
    this.parts.armL = makeArm(-1);
    this.parts.armR = makeArm(1);

    // legs
    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.14, 0.92, 0);
      root.add(hip);
      const thigh = mesh(CYL(0.09, 0.12, 0.5, 5), body, 0, -0.25, 0);
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.y = -0.5;
      hip.add(knee);
      const shin = mesh(CYL(0.06, 0.09, 0.42, 5), dark, 0, -0.21, 0.03);
      knee.add(shin);
      const foot = mesh(BOX(0.14, 0.07, 0.28), dark, 0, -0.42, 0.08);
      knee.add(foot);
      return { hip, knee };
    };
    this.parts.legL = makeLeg(-1);
    this.parts.legR = makeLeg(1);

    // type extras
    const id = this.def.id;
    if (id === 'brute' || id === 'nightmare') {
      const plateL = mesh(BOX(0.2, 0.22, 0.3), dark, -0.32, 0.6, 0);
      const plateR = mesh(BOX(0.2, 0.22, 0.3), dark, 0.32, 0.6, 0);
      spine.add(plateL, plateR);
      for (const side of [-1, 1]) {
        const stud = mesh(CONE(0.05, 0.2, 4), bone, side * 0.36, 0.76, 0);
        stud.rotation.z = -side * 0.4;
        spine.add(stud);
      }
      const fistL = mesh(SPH(0.15, 5, 4), body, 0, -0.62, 0);
      const fistR = mesh(SPH(0.15, 5, 4), body, 0, -0.62, 0);
      this.parts.armL.hand.add(fistL);
      this.parts.armR.hand.add(fistR);
    }
    if (id === 'phantom') {
      body.transparent = true; body.opacity = 0.62; body.depthWrite = false;
      const cloak = mesh(CONE(0.45, 1.3, 6), mat(c.dark, { opacity: 0.5 }), 0, -0.15, 0);
      cloak.rotation.x = Math.PI;
      spine.add(cloak);
      const hood = mesh(CONE(0.32, 0.5, 6), cloth, 0, 0.14, -0.03);
      hood.rotation.x = -0.18;
      headPivot.add(hood);
      this.parts.cloak = cloak;
    }
    if (id === 'screamer') {
      const mouth = mesh(BOX(0.16, 0.2, 0.06), mat('#2b0c0c', { emissive: '#c81a1a', emissiveIntensity: 1.6 }), 0, -0.02, 0.19);
      headPivot.add(mouth);
      for (const tx of [-0.05, 0, 0.05]) {
        const fang = mesh(CONE(0.02, 0.08, 4), bone, tx, 0.05, 0.21);
        fang.rotation.x = Math.PI;
        headPivot.add(fang);
      }
      const neck = mesh(CYL(0.06, 0.1, 0.25, 5), body, 0, -0.12, 0);
      headPivot.add(neck);
      headPivot.position.y = 0.86;
    }
    if (id === 'butcher') {
      // The Hunter: black hood, bone necklace, blood-black apron and glowing cleaver.
      const hood = mesh(SPH(0.285, 6, 5), cloth, 0, 0.1, -0.09);
      hood.scale.set(1.05, 1.12, 0.86);
      headPivot.add(hood);
      const peak = mesh(CONE(0.16, 0.34, 5), cloth, 0, 0.34, -0.13);
      peak.rotation.x = -0.5;
      headPivot.add(peak);
      const apron = mesh(BOX(0.46, 0.8, 0.06), mat('#211012'), 0, 0.12, 0.27);
      spine.add(apron);
      const smear = mesh(BOX(0.34, 0.32, 0.02), mat('#5e1111', { emissive: '#3a0808', emissiveIntensity: 0.7 }), 0, -0.02, 0.305);
      spine.add(smear);
      for (let i = -1; i <= 1; i++) {
        const fang = mesh(CONE(0.03, 0.11, 4), bone, i * 0.09, 0.6 - Math.abs(i) * 0.02, 0.255);
        fang.rotation.x = Math.PI;
        spine.add(fang);
      }
      const cleaver = new THREE.Group();
      cleaver.position.set(0.05, -0.6, 0.36);
      cleaver.rotation.z = -0.18;
      const blade = mesh(BOX(0.34, 0.3, 0.03), mat('#474c55', { emissive: '#15171c', emissiveIntensity: 0.5 }), 0, 0, 0);
      cleaver.add(blade);
      const edge = mesh(BOX(0.35, 0.05, 0.045), mat(c.glow, { emissive: c.glow, emissiveIntensity: 2.4 }), 0, -0.16, 0);
      cleaver.add(edge);
      const handle = mesh(BOX(0.06, 0.22, 0.06), mat('#261812'), 0, -0.22, 0);
      cleaver.add(handle);
      this.parts.armR.hand.add(cleaver);
    }
    if (id === 'stalker') {
      const spineSpike = mesh(CONE(0.06, 0.32, 4), bone, 0, 0.52, -0.22);
      spineSpike.rotation.x = -0.7;
      spine.add(spineSpike);
      const spineSpike2 = mesh(CONE(0.045, 0.26, 4), bone, 0, 0.28, -0.24);
      spineSpike2.rotation.x = -0.8;
      spine.add(spineSpike2);
    }
    if (id === 'nightmare') {
      for (let i = 0; i < 4; i++) {
        const spike = mesh(CONE(0.07, 0.42 + i * 0.06, 4), bone, 0, 0.5 + i * 0.04, -0.22 - i * 0.02);
        spike.rotation.x = -0.5 - i * 0.1;
        spine.add(spike);
      }
      const crown = new THREE.Group();
      crown.position.y = 0.2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const horn = mesh(CONE(0.035, 0.3, 4), bone, Math.cos(a) * 0.17, 0.06, Math.sin(a) * 0.17);
        horn.rotation.z = Math.cos(a) * 0.35;
        horn.rotation.x = -Math.sin(a) * 0.35;
        crown.add(horn);
      }
      headPivot.add(crown);
      const core = mesh(SPH(0.12, 5, 4), glowMat, 0, 0.36, 0.19);
      spine.add(core);
      const extraArmL = makeArm(-1, 0.8);
      const extraArmR = makeArm(1, 0.8);
      extraArmL.shoulder.position.y = 0.22;
      extraArmR.shoulder.position.y = 0.22;
      extraArmL.shoulder.position.x = -0.4;
      extraArmR.shoulder.position.x = 0.4;
      this.parts.extraArms = [extraArmL, extraArmR];
    }

    // ambient glow under the creature
    const glow = new THREE.PointLight(c.glow, 1.5, 6.5, 2);
    glow.position.y = 1.4;
    this.group.add(glow);
    this.parts.glow = glow;
    const ring = mesh(TORUS(0.55, 0.06, 14), mat(c.glow, { emissive: c.glow, emissiveIntensity: 2.6, opacity: 0.8 }), 0, 0.06, 0);
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);
    this.parts.ring = ring;
  }

  setAnim(name) { this.anim = name; }

  update(dt) {
    this.phase += dt * (2.2 + this.speed * 1.9);
    const p = this.phase;
    const { root, spine, head, armL, armR, legL, legR } = this.parts;
    const moving = this.speed > 0.1 && (this.anim === 'walk' || this.anim === 'run');
    const swing = moving ? clamp(this.speed / 2.6, 0.35, 1.35) : 0;
    let spineX = 0.3, armLx = 0.25, armRx = 0.25, legLx = 0, legRx = 0;
    let elbowL = -0.35, elbowR = -0.35, rootY = 0, jawOpen = 0;
    let torsoTwist = 0;

    if (this.anim === 'attack') {
      this.attackT = Math.min(1, this.attackT + dt * 3.4);
      const a = Math.sin(this.attackT * Math.PI);
      armRx = -2.0 * a; armLx = -0.6 * a;
      spineX = 0.3 + 0.4 * a;
      jawOpen = a;
      if (this.attackT >= 1) { this.attackT = 0; this.anim = 'walk'; }
    } else if (this.anim === 'dead') {
      this.deadT = Math.min(1, this.deadT + dt * 1.8);
      root.rotation.z = this.deadT * 1.4;
      root.position.y = -0.1 * this.deadT;
      spineX = 0.6;
    } else if (this.anim === 'roar') {
      jawOpen = 1;
      spineX = 0.05;
      armLx = -0.9; armRx = -0.9;
      head.rotation.x = -0.4;
    } else if (moving) {
      armLx = Math.sin(p) * 0.5 * swing + 0.15;
      armRx = -Math.sin(p) * 0.5 * swing + 0.15;
      legLx = -Math.sin(p) * 0.8 * swing;
      legRx = Math.sin(p) * 0.8 * swing;
      spineX = 0.32 + Math.abs(Math.sin(p)) * 0.05;
      rootY = Math.abs(Math.sin(p)) * 0.04;
      torsoTwist = Math.sin(p) * 0.06;
    } else {
      const b = Math.sin(this.phase * 0.55);
      rootY = b * 0.015;
      spineX = 0.3 + b * 0.03;
      head.rotation.y = b * 0.2;
    }

    const k = damp(10, dt);
    root.position.y = lerp(root.position.y, rootY, k);
    spine.rotation.x = lerp(spine.rotation.x, spineX, k);
    spine.rotation.z = lerp(spine.rotation.z, torsoTwist, k);
    armL.shoulder.rotation.x = lerp(armL.shoulder.rotation.x, armLx, k);
    armR.shoulder.rotation.x = lerp(armR.shoulder.rotation.x, armRx, k);
    armL.shoulder.rotation.z = lerp(armL.shoulder.rotation.z, 0.28, k);
    armR.shoulder.rotation.z = lerp(armR.shoulder.rotation.z, -0.28, k);
    armL.elbow.rotation.x = lerp(armL.elbow.rotation.x, elbowL, k);
    armR.elbow.rotation.x = lerp(armR.elbow.rotation.x, elbowR, k);
    legL.hip.rotation.x = lerp(legL.hip.rotation.x, legLx, k);
    legR.hip.rotation.x = lerp(legR.hip.rotation.x, legRx, k);
    legL.knee.rotation.x = lerp(legL.knee.rotation.x, Math.max(0, -legLx) * 1.2, k);
    legR.knee.rotation.x = lerp(legR.knee.rotation.x, Math.max(0, -legRx) * 1.2, k);
    this.parts.jaw.position.y = lerp(this.parts.jaw.position.y, -0.08 - jawOpen * 0.12, k);
    this.parts.jaw.rotation.x = lerp(this.parts.jaw.rotation.x, jawOpen * 0.5, k);
    if (this.parts.extraArms) {
      this.parts.extraArms[0].shoulder.rotation.x = lerp(this.parts.extraArms[0].shoulder.rotation.x, -armRx * 0.8, k);
      this.parts.extraArms[1].shoulder.rotation.x = lerp(this.parts.extraArms[1].shoulder.rotation.x, -armLx * 0.8, k);
    }
  }

  dispose() { this.group.removeFromParent(); }
}

export function buildMonster(def, opts = {}) {
  // Appearance variant from the Gothic Expansion (Vinish.Dev rig). Visual only;
  // the glow ring, colours and every stat still come from the monster def.
  const look = lookFor(opts.look);
  if (look) {
    const model = ModelLibrary.get(look.key, { lod: false });
    if (model) {
      const targetH = { stalker: 2.05, brute: 2.35, phantom: 2.05, screamer: 1.95, butcher: 2.3, nightmare: 2.75, warden: 2.2 }[def.id] || 2.2;
      const outer = def.stats?.scale || 1;
      model.scale.setScalar(targetH / Math.max(0.5, look.height) / outer);
      const rig = new GLBMonsterRig(def, model, look.key, { ghost: look.kind === 'ghost' || def.id === 'phantom', look: look.id });
      rig.group.userData.kind = 'monster';
      rig.lookId = look.id;
      return rig;
    }
  }
  const spec = MONSTER_MODEL[def.id];
  if (spec) {
    const model = ModelLibrary.get(spec.key, { lod: false });
    if (model) {
      ModelLibrary.tint(model, (m) => {
        const n = (m.name || '').toLowerCase();
        if (spec.ghost) {
          if (/iron|eye/.test(n)) {
            m.color.set(def.colors.eyes);
            m.emissive.set(def.colors.glow);
            m.emissiveIntensity = 2.2;
          } else {
            m.color.lerp(new THREE.Color('#8f7fc0'), 0.6);
            m.emissive.set(def.colors.glow);
            m.emissiveIntensity = 0.35;
            m.transparent = true;
            m.opacity = 0.8;
            m.depthWrite = false;
            m.needsUpdate = true;
          }
          return;
        }
        tintMonsterMaterial(m, def);
      });
      if (spec.size) ModelLibrary.fit(model, { w: spec.size[0], h: spec.size[1], d: spec.size[2] });
      if (!spec.ghost) mottleMonster(model);
      const rig = new GLBMonsterRig(def, model, spec.key, spec);
      rig.group.userData.kind = 'monster';
      return rig;
    }
  }
  const rig = new MonsterRig(def);
  rig.group.userData.kind = 'monster';
  return rig;
}

/* =========================================================================
 * Structure models
 * ========================================================================= */
const LEVEL_TINT = ['#9b958a', '#c2b49a', '#a9bcc4', '#e8cf8d', '#b8a0ff'];
const STRUCTURE_MODEL_KIND = {
  heavyTurret: 'turret', longshotTurret: 'railTurret', arcTrap: 'electricTrap',
  plasmaTrap: 'flameTrap', thermalCamera: 'camera', radarSensor: 'motionSensor',
  // Shop-only turrets reuse the existing turret model families.
  sentryGun: 'turret', pulseTurret: 'turret', gatlingTurret: 'turret', cannonTurret: 'turret', twinCannon: 'turret',
  mortarTurret: 'missile', rocketNest: 'missile', seekerBattery: 'missile', flakTurret: 'missile', doomCannon: 'missile',
  cryoTurret: 'frostTurret', iceSpire: 'frostTurret', acidTurret: 'frostTurret',
  railCannon: 'railTurret', arcRailgun: 'railTurret', longshotMk2: 'railTurret', sniperTurret: 'railTurret', teslaTurret: 'railTurret',
  starfireTurret: 'turret', heavyGatling: 'turret',
  // Shop-only traps reuse the existing trap model families.
  bearTrap: 'spikeTrap', caltropField: 'spikeTrap', cleaverTrap: 'spikeTrap', jawTrap: 'spikeTrap', shredderTrap: 'spikeTrap',
  emberVent: 'flameTrap', firePit: 'flameTrap', infernoTrap: 'flameTrap', napalmTrap: 'flameTrap', sunburstTrap: 'flameTrap',
  shockMat: 'electricTrap', teslaCoil: 'electricTrap', voltTrap: 'electricTrap', lightningPlate: 'electricTrap', stormTrap: 'electricTrap',
  tarPit: 'slowTrap', frostMat: 'slowTrap', mireTrap: 'slowTrap', quicksandTrap: 'slowTrap', gravityTrap: 'slowTrap',
  // Legendary shop turrets, traps and security reuse the existing model families.
  vulcanTurret: 'turret', plasmaCannon: 'missile', singularityTurret: 'missile', annihilatorTurret: 'longshotTurret', godTurret: 'railTurret',
  gravityWell: 'slowTrap', plasmaMine: 'flameTrap', voidTrap: 'electricTrap', solarFlareTrap: 'flameTrap', doomField: 'electricTrap',
  laserGrid: 'strobeLight', sentinelArray: 'motionSensor', omniRadar: 'motionSensor', aegisNetwork: 'strobeLight', godEye: 'camera'
};

export function buildStructure(kind, level = 1) {
  const modelKind = STRUCTURE_MODEL_KIND[kind] || STRUCTURES[kind]?.modelKind || kind;
  const g = new THREE.Group();
  // Models have five visual tiers. Higher levels keep the top-tier look.
  const visualLevel = clamp(level, 1, 5);
  const tint = LEVEL_TINT[visualLevel - 1];
  const KIND_GLOW = {
    electricTrap: '#8fe8ff', slowTrap: '#5ad6a8', generator: '#7fd0e8',
    medStation: '#8fd6b8', researchStation: '#b8a0ff', alarm: '#e86b5f',
    healthStation: '#8fd6b8', oreMiningStation: '#ffb347', academy: '#b8a0ff',
    camera: '#ff8a7a', turret: '#e8cf8d', missile: '#ff9a4a', impaler: '#8fe8ff', bed: '#ffd9a0',
    barricade: '#e8cf8d', repairStation: '#e8a743', diamondSwitch: '#8fe8ff', vent: '#7fe0d0', expand: '#8fd6ff',
    frostTurret: '#8fe8ff', railTurret: '#c8a0ff', spikeTrap: '#c9c2b4', flameTrap: '#ff8a3d',
    motionSensor: '#6fd6c3', strobeLight: '#dff8ff',
    copperOre: '#d9864a', silverOre: '#cfd8e3', goldOre: '#ffd76a', crystalOre: '#b8a0ff',
    guardHelper: '#8fb4ff', assaultHelper: '#ff8a5c', armory: '#e8cf8d', computerStation: '#8fe8ff', cursedStation: '#c98bff',
    waynesRevenge: '#ff2a2a'
  };
  const glowColor = KIND_GLOW[modelKind] || KIND_GLOW[kind] || tint;
  const wood = mat('#5a4432');
  const metal = mat('#6a7178');
  const dark = mat('#26262c');
  const glow = mat(glowColor, { emissive: glowColor, emissiveIntensity: 0.7 + visualLevel * 0.12 });
  const extras = { level, tint, animated: [] };

  // Real GLB models replace the code-built bed, turret, generator and ores.
  if (buildModelStructure(modelKind, visualLevel, g, extras, { glowColor, glow, wood, metal, dark, tint }, kind)) {
    g.userData.extras = extras;
    return g;
  }

  switch (modelKind) {
    /* ---------------- Hell Story mythic turret: Wayne's Revenge ---------------- */
    case 'waynesRevenge': {
      const obsidian = mat('#120e16');
      const iron = mat('#2e2632');
      const bone = mat('#d9c9ad');
      const redGlow = mat('#ff2a2a', { emissive: '#ff2a2a', emissiveIntensity: 2.4 });
      // Stepped obsidian plinth with a burning red rune ring.
      g.add(mesh(CYL(0.74, 0.9, 0.2, 8), obsidian, 0, 0.1, 0));
      g.add(mesh(CYL(0.5, 0.64, 0.3, 8), iron, 0, 0.34, 0));
      const runeRing = mesh(TORUS(0.62, 0.04, 20), redGlow, 0, 0.22, 0);
      runeRing.rotation.x = Math.PI / 2;
      g.add(runeRing);
      extras.animated.push(runeRing);
      // Four gothic buttresses with bone spires.
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const cx = Math.cos(a), cz = Math.sin(a);
        g.add(mesh(BOX(0.14, 0.55, 0.18), obsidian, cx * 0.62, 0.36, cz * 0.62));
        g.add(mesh(CONE(0.1, 0.34, 4), bone, cx * 0.62, 0.8, cz * 0.62));
        g.add(mesh(BOX(0.07, 0.07, 0.07), redGlow, cx * 0.62, 0.58, cz * 0.62));
      }
      // Demon skull on the front of the base.
      g.add(mesh(SPH(0.16, 8, 6), bone, 0, 0.52, 0.56));
      g.add(mesh(BOX(0.16, 0.08, 0.1), bone, 0, 0.42, 0.64));
      for (const side of [-1, 1]) {
        g.add(mesh(SPH(0.04, 5, 4), redGlow, side * 0.065, 0.54, 0.69));
        g.add(mesh(CONE(0.05, 0.26, 4), iron, side * 0.16, 0.72, 0.55, 0, 0, -side * 0.55));
      }
      // Rotating head: twin gothic laser barrels, red core eye and bone horns.
      const head = new THREE.Group();
      head.position.y = 0.86;
      g.add(head);
      head.add(mesh(CYL(0.26, 0.34, 0.2, 8), iron, 0, 0.04, 0));
      head.add(mesh(BOX(0.36, 0.3, 0.6), obsidian, 0, 0.26, 0.1));
      const core = mesh(SPH(0.12, 8, 6), redGlow, 0, 0.3, 0.38);
      head.add(core);
      extras.animated.push(core);
      const halo = mesh(TORUS(0.2, 0.03, 16), redGlow, 0, 0.3, 0.4);
      head.add(halo);
      extras.animated.push(halo);
      for (const side of [-1, 1]) {
        head.add(mesh(CYL(0.06, 0.075, 0.86, 6), iron, side * 0.14, 0.28, 0.72, Math.PI / 2, 0, 0));
        head.add(mesh(CYL(0.03, 0.03, 0.12, 6), redGlow, side * 0.14, 0.28, 1.15, Math.PI / 2, 0, 0));
        head.add(mesh(CONE(0.07, 0.42, 4), bone, side * 0.22, 0.5, 0.02, 0.35, 0, side * 0.6));
        head.add(mesh(CONE(0.05, 0.3, 4), iron, side * 0.28, 0.36, -0.1, -0.3, 0, side * 0.9));
      }
      const brow = mesh(BOX(0.4, 0.06, 0.2), bone, 0, 0.42, 0.34);
      brow.rotation.x = 0.25;
      head.add(brow);
      extras.head = head;
      extras.muzzle = new THREE.Vector3(0, 1.14, 1.2);
      break;
    }
    /* ---------------- prestige mythic turrets ---------------- */
    case 'mythicAetherSpire': {
      const crystal = mat('#8fe8ff', { emissive: '#4fc8e8', emissiveIntensity: 2.1 });
      const pale = mat('#dff8ff', { emissive: '#8fe8ff', emissiveIntensity: 1.8 });
      const obsidian = mat('#202a38');
      g.add(mesh(CYL(0.58, 0.78, 0.24, 8), obsidian, 0, 0.12, 0));
      g.add(mesh(CYL(0.36, 0.5, 0.2, 8), mat('#3b4f68'), 0, 0.34, 0));
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3 + 0.5;
        const pillar = mesh(BOX(0.12, 0.95, 0.12), mat('#4b6480'), Math.cos(a) * 0.46, 0.62, Math.sin(a) * 0.46);
        pillar.rotation.y = -a;
        pillar.rotation.z = Math.cos(a) * 0.18;
        g.add(pillar);
        g.add(mesh(SPH(0.09, 6, 4), crystal, Math.cos(a) * 0.46, 1.12, Math.sin(a) * 0.46));
      }
      const halo = mesh(TORUS(0.64, 0.03, 18), crystal, 0, 0.48, 0);
      halo.rotation.x = Math.PI / 2;
      g.add(halo);
      extras.animated.push(halo);
      const head = new THREE.Group();
      head.position.y = 1.16;
      g.add(head);
      head.add(mesh(CYL(0.2, 0.26, 0.16, 8), obsidian, 0, 0.02, 0));
      const core = mesh(ICO(0.24), pale, 0, 0.42, 0);
      head.add(core);
      extras.animated.push(core);
      for (const side of [-1, 1]) {
        const rail = mesh(BOX(0.07, 0.12, 1.25), pale, side * 0.17, 0.28, 0.56);
        head.add(rail);
        head.add(mesh(CONE(0.08, 0.28, 4), crystal, side * 0.17, 0.28, 1.3, Math.PI / 2, 0, 0));
      }
      const crown = mesh(TORUS(0.36, 0.035, 16), crystal, 0, 0.44, 0, Math.PI / 2, 0, 0);
      head.add(crown);
      extras.animated.push(crown);
      extras.head = head;
      extras.muzzle = new THREE.Vector3(0, 1.44, 1.36);
      break;
    }
    case 'mythicVoidBastion': {
      const violet = mat('#b8a0ff', { emissive: '#7a4aff', emissiveIntensity: 2.0 });
      const deep = mat('#171320');
      g.add(mesh(CYL(0.62, 0.82, 0.24, 6), deep, 0, 0.12, 0));
      g.add(mesh(CYL(0.46, 0.58, 0.18, 6), mat('#2c2440'), 0, 0.32, 0));
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3;
        g.add(mesh(BOX(0.16, 0.82, 0.18), mat('#342a4e'), Math.cos(a) * 0.42, 0.72, Math.sin(a) * 0.42));
      }
      const ring = mesh(TORUS(0.58, 0.04, 16), violet, 0, 0.4, 0, Math.PI / 2, 0, 0);
      g.add(ring);
      extras.animated.push(ring);
      const head = new THREE.Group();
      head.position.y = 1.12;
      g.add(head);
      head.add(mesh(SPH(0.3, 8, 6), mat('#231c33'), 0, 0.18, 0));
      head.add(mesh(SPH(0.16, 8, 6), violet, 0, 0.36, 0.05));
      for (const side of [-1, 1]) {
        head.add(mesh(BOX(0.3, 0.24, 0.7), mat('#2c2440'), side * 0.34, 0.2, 0.22));
        head.add(mesh(TORUS(0.13, 0.03, 10), violet, side * 0.34, 0.2, 0.58));
        head.add(mesh(CONE(0.09, 0.38, 4), violet, side * 0.34, 0.38, 0.5, -0.4, 0, 0));
      }
      const halo = mesh(TORUS(0.42, 0.03, 14), violet, 0, 0.3, 0, Math.PI / 2, 0, 0);
      head.add(halo);
      extras.animated.push(halo);
      extras.head = head;
      extras.muzzle = new THREE.Vector3(0, 1.4, 1.1);
      break;
    }
    case 'mythicSolarCrown': {
      const sun = mat('#ffe07a', { emissive: '#ff9a1e', emissiveIntensity: 2.2 });
      const gold = mat('#c9953a');
      g.add(mesh(CYL(0.58, 0.76, 0.24, 8), mat('#3a2a18'), 0, 0.12, 0));
      g.add(mesh(CYL(0.44, 0.58, 0.18, 8), gold, 0, 0.33, 0));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spike = mesh(CONE(0.09, i % 2 ? 0.4 : 0.62, 4), sun, Math.cos(a) * 0.5, 0.62, Math.sin(a) * 0.5);
        spike.rotation.z = Math.cos(a) * 0.35;
        spike.rotation.x = -Math.sin(a) * 0.35;
        g.add(spike);
      }
      const ring = mesh(TORUS(0.56, 0.04, 16), sun, 0, 0.42, 0, Math.PI / 2, 0, 0);
      g.add(ring);
      extras.animated.push(ring);
      const head = new THREE.Group();
      head.position.y = 1.06;
      g.add(head);
      head.add(mesh(CYL(0.24, 0.3, 0.2, 8), gold, 0, 0.04, 0));
      const disc = mesh(CYL(0.3, 0.3, 0.07, 14), sun, 0, 0.46, 0, Math.PI / 2, 0, 0);
      head.add(disc);
      extras.animated.push(disc);
      for (const side of [-1, 1]) {
        head.add(mesh(BOX(0.16, 0.16, 0.82), gold, side * 0.24, 0.26, 0.42));
        head.add(mesh(CYL(0.055, 0.07, 0.5, 6), mat('#ffe9a8'), side * 0.24, 0.26, 0.96, Math.PI / 2, 0, 0));
        head.add(mesh(CONE(0.065, 0.18, 4), sun, side * 0.24, 0.26, 1.26, Math.PI / 2, 0, 0));
      }
      extras.head = head;
      extras.muzzle = new THREE.Vector3(0, 1.32, 1.3);
      break;
    }
    case 'mythicAbyssObelisk': {
      const abyss = mat('#7a5aff', { emissive: '#4a2aff', emissiveIntensity: 2.1 });
      const obsidian = mat('#14111c');
      g.add(mesh(CYL(0.66, 0.86, 0.24, 6), mat('#211d2c'), 0, 0.12, 0));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        g.add(mesh(CONE(0.12, 0.9, 4), obsidian, Math.cos(a) * 0.46, 0.58, Math.sin(a) * 0.46));
      }
      const shard = mesh(CONE(0.2, 1.1, 4), obsidian, 0, 0.86, 0);
      g.add(shard);
      const band = mesh(TORUS(0.34, 0.035, 14), abyss, 0, 0.62, 0, Math.PI / 2, 0, 0);
      g.add(band);
      extras.animated.push(band);
      const head = new THREE.Group();
      head.position.y = 1.28;
      g.add(head);
      const orb = mesh(ICO(0.24), abyss, 0, 0.24, 0);
      head.add(orb);
      extras.animated.push(orb);
      for (const side of [-1, 1]) {
        const prong = mesh(BOX(0.08, 0.72, 0.12), obsidian, side * 0.34, 0.12, 0.12, 0, 0, side * 0.28);
        head.add(prong);
        head.add(mesh(CONE(0.07, 0.26, 4), abyss, side * 0.46, 0.46, 0.16));
      }
      head.add(mesh(BOX(0.3, 0.1, 0.62), mat('#2a2038'), 0, 0.06, 0.34));
      extras.head = head;
      extras.muzzle = new THREE.Vector3(0, 1.52, 0.86);
      break;
    }
    case 'mythicGenesisNexus': {
      const genesis = mat('#ffe07a', { emissive: '#ffb347', emissiveIntensity: 2.2 });
      const white = mat('#f4f0e4', { emissive: '#ffe9b0', emissiveIntensity: 0.8 });
      const gold = mat('#d8b25a');
      g.add(mesh(CYL(0.64, 0.86, 0.24, 10), mat('#4a3d2a'), 0, 0.12, 0));
      g.add(mesh(CYL(0.46, 0.64, 0.2, 10), white, 0, 0.35, 0));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        g.add(mesh(BOX(0.12, 1.0, 0.12), gold, Math.cos(a) * 0.5, 0.74, Math.sin(a) * 0.5));
        g.add(mesh(CONE(0.12, 0.34, 4), white, Math.cos(a) * 0.5, 1.38, Math.sin(a) * 0.5));
      }
      const halo = mesh(TORUS(0.62, 0.04, 18), genesis, 0, 0.44, 0, Math.PI / 2, 0, 0);
      g.add(halo);
      extras.animated.push(halo);
      const head = new THREE.Group();
      head.position.y = 1.18;
      g.add(head);
      for (const side of [-1, 1]) {
        const wing = mesh(BOX(0.72, 0.1, 0.34), white, side * 0.46, 0.34, 0);
        wing.rotation.z = side * 0.42;
        head.add(wing);
        head.add(mesh(CONE(0.09, 0.4, 4), gold, side * 0.72, 0.6, 0));
      }
      const star = mesh(SPH(0.28, 8, 6), genesis, 0, 0.42, 0.08);
      head.add(star);
      extras.animated.push(star);
      const orbit = mesh(TORUS(0.38, 0.035, 16), genesis, 0, 0.42, 0.08, Math.PI / 2, 0, 0);
      head.add(orbit);
      extras.animated.push(orbit);
      head.add(mesh(BOX(0.2, 0.18, 0.86), gold, 0, 0.18, 0.38));
      head.add(mesh(CONE(0.11, 0.3, 4), genesis, 0, 0.18, 0.96, Math.PI / 2, 0, 0));
      extras.head = head;
      extras.muzzle = new THREE.Vector3(0, 1.36, 1.2);
      break;
    }
    case 'vent': {
      const frame = mat('#3c4652');
      const grate = mat('#0c0f14');
      g.add(mesh(BOX(1.2, 0.12, 1.2), frame, 0, 0.06, 0));
      g.add(mesh(BOX(0.96, 0.05, 0.96), grate, 0, 0.125, 0));
      for (let i = 0; i < 5; i++) g.add(mesh(BOX(0.88, 0.04, 0.07), metal, 0, 0.16, -0.32 + i * 0.16));
      g.add(mesh(BOX(1.26, 0.1, 0.1), mat('#55606e'), 0, 0.08, -0.6));
      g.add(mesh(BOX(1.26, 0.1, 0.1), mat('#55606e'), 0, 0.08, 0.6));
      g.add(mesh(BOX(0.1, 0.1, 1.2), mat('#55606e'), -0.6, 0.08, 0));
      g.add(mesh(BOX(0.1, 0.1, 1.2), mat('#55606e'), 0.6, 0.08, 0));
      g.add(mesh(BOX(0.9, 0.025, 0.055), glow, 0, 0.165, 0.49));
      extras.vent = true;
      break;
    }
    case 'bed': {
      // Rustic low-poly villager bed: timber frame, straw mattress, patchwork quilt.
      const bedWood = mat(['#6a4a2c', '#5e4126', '#6f5230', '#54391f', '#7a5a34'][visualLevel - 1]);
      const bedWoodDark = mat('#3f2b18');
      const strawMat = mat(['#d6c283', '#dccb92', '#cfba78', '#e2d29c', '#d8c58a'][visualLevel - 1]);
      g.add(mesh(BOX(1.12, 0.22, 1.9), bedWoodDark, 0, 0.14, 0));
      g.add(mesh(BOX(1.02, 0.2, 1.72), strawMat, 0, 0.4, 0));
      for (const z of [-0.78, -0.26, 0.26, 0.78]) {
        g.add(mesh(BOX(1.04, 0.035, 0.05), mat('#b59f60'), 0, 0.512, z));
      }
      for (const [x, z] of [[-0.54, -0.92], [0.54, -0.92], [-0.54, 0.92], [0.54, 0.92]]) {
        g.add(mesh(CYL(0.06, 0.07, 0.74, 5), bedWoodDark, x, 0.37, z));
        g.add(mesh(SPH(0.075, 5, 4), bedWood, x, 0.78, z));
      }
      g.add(mesh(BOX(1.14, 0.52, 0.08), bedWood, 0, 0.66, -0.95));
      g.add(mesh(BOX(1.2, 0.08, 0.11), bedWoodDark, 0, 0.94, -0.95));
      g.add(mesh(BOX(1.14, 0.3, 0.08), bedWood, 0, 0.54, 0.95));
      g.add(mesh(BOX(1.2, 0.07, 0.11), bedWoodDark, 0, 0.72, 0.95));
      // Patchwork quilt.
      const quiltBase = mat(['#7d4a3a', '#8a5530', '#3f5a5c', '#8a6a30', '#553f70'][visualLevel - 1]);
      g.add(mesh(BOX(1.04, 0.1, 1.02), quiltBase, 0, 0.55, 0.35));
      const patchCols = ['#c9a45c', '#8a4f3a', '#5b6f5a', '#e0d2b0', '#7a5a80'];
      for (let i = 0; i < 6; i++) {
        const px = i % 2 === 0 ? -0.25 : 0.25;
        const pz = -0.06 + (i % 3) * 0.33;
        g.add(mesh(BOX(0.46, 0.02, 0.28), mat(patchCols[(i + visualLevel) % patchCols.length]), px, 0.61, pz));
      }
      g.add(mesh(BOX(1.06, 0.04, 0.1), mat(patchCols[visualLevel % patchCols.length]), 0, 0.6, -0.16));
      // Straw pillow.
      g.add(mesh(BOX(0.72, 0.15, 0.36), mat('#e4dcc8'), 0, 0.56, -0.66));
      g.add(mesh(BOX(0.78, 0.03, 0.42), mat('#c9bfa6'), 0, 0.505, -0.66));
      if (visualLevel >= 3) {
        g.add(mesh(CYL(0.035, 0.04, 0.14, 5), mat('#e4dcc8'), 0.46, 1.02, -0.95));
        const flame = mesh(SPH(0.05, 5, 4), mat('#ffcf7a', { emissive: '#ffb347', emissiveIntensity: 2.2 }), 0.46, 1.13, -0.95);
        g.add(flame);
        extras.animated.push(flame);
      }
      if (visualLevel >= 4) {
        g.add(mesh(BOX(1.06, 0.04, 0.24), mat(['#e8a743', '#d8c27a', '#b8a0ff'][visualLevel - 4]), 0, 0.62, 0.76));
      }
      if (visualLevel >= 5) {
        g.add(mesh(CONE(0.09, 0.16, 4), mat('#e8cf8d', { emissive: '#6a4f14', emissiveIntensity: 0.5 }), 0, 1.06, -0.95));
        g.add(mesh(BOX(1.03, 0.03, 0.08), glow, 0, 0.69, 0.66));
      }
      extras.bedTop = { x: 0, y: 0.55, z: 0 };
      break;
    }
    case 'barricade': {
      const plankA = texturedMat('#6a4a30', 'wood');
      const plankB = texturedMat('#573b25', 'wood');
      const ironB = texturedMat('#4a4f56', 'metal');
      const nailMat = mat('#8a9199');
      for (let i = 0; i < 4; i++) {
        const y = 0.24 + i * 0.25;
        const plank = mesh(BOX(1.5, 0.22, 0.1), i % 2 ? plankA : plankB, 0, y, 0);
        plank.rotation.z = (i - 1.5) * 0.03;
        g.add(plank);
        for (const nx of [-0.6, 0.6]) {
          const nail = mesh(CYL(0.022, 0.022, 0.045, 6), nailMat, nx, y, 0.06);
          nail.rotation.x = Math.PI / 2;
          g.add(nail);
        }
      }
      // Diagonal brace nailed across the planks.
      const brace = mesh(BOX(1.5, 0.11, 0.07), texturedMat('#4a3320', 'wood'), 0, 0.61, 0.075);
      brace.rotation.z = 0.42;
      g.add(brace);
      // Iron side brackets with rivets.
      for (const sx of [-0.68, 0.68]) {
        g.add(mesh(BOX(0.14, 1.04, 0.05), ironB, sx, 0.62, 0.08));
        for (const by of [0.2, 0.62, 1.04]) g.add(mesh(SPH(0.028, 4, 3), nailMat, sx, by, 0.11));
      }
      if (level >= 2) g.add(mesh(BOX(1.56, 0.1, 0.12), texturedMat('#5a6068', 'metal'), 0, 0.5, 0.1));
      if (level >= 3) g.add(mesh(BOX(1.58, 0.1, 0.12), texturedMat('#5a6068', 'metal'), 0, 0.86, 0.1));
      if (level >= 4) g.add(mesh(BOX(1.2, 0.03, 0.02), glow, 0, 0.66, 0.15));
      break;
    }
    case 'turret': {
      // Villager watchtower: stone footing, timber post and a heavy ballista.
      const stone = texturedMat(['#6b665e', '#716b62', '#666058', '#777168', '#6e6860'][visualLevel - 1], 'stone');
      const timber = texturedMat('#6a4a2e', 'wood');
      const timberDark = texturedMat('#432c1a', 'wood');
      const rope = texturedMat('#b59a6a', 'cloth');
      const iron = texturedMat(['#4a5058', '#5b626a', '#4c535b', '#606871', '#525a64'][visualLevel - 1], 'metal');
      const accentColor = ['#7fae6a', '#e8a743', '#8fd6b8', '#e8cf8d', '#b8a0ff'][visualLevel - 1];
      const accentMat = mat(accentColor, { emissive: accentColor, emissiveIntensity: 0.35 });
      const runeMat = mat(glowColor, { emissive: glowColor, emissiveIntensity: 2.2 });
      g.add(mesh(CYL(0.42, 0.56, 0.26, 7), stone, 0, 0.13, 0));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        g.add(mesh(BOX(0.24, 0.2, 0.22), texturedMat('#5a554e', 'stone'), Math.cos(a) * 0.42, 0.1, Math.sin(a) * 0.42));
      }
      // Foundation bolts and an iron strap around the stone footing.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.2;
        g.add(mesh(CYL(0.03, 0.03, 0.05, 6), texturedMat('#34383e', 'metal'), Math.cos(a) * 0.36, 0.27, Math.sin(a) * 0.36));
      }
      const strap = mesh(TORUS(0.46, 0.04, 8), iron, 0, 0.14, 0);
      strap.rotation.x = Math.PI / 2;
      g.add(strap);
      g.add(mesh(CYL(0.13, 0.19, 0.72, 6), timber, 0, 0.62, 0));
      for (const [y, r] of [[0.42, 0.178], [0.56, 0.168]]) {
        const lash = mesh(TORUS(r, 0.028, 8), rope, 0, y, 0);
        lash.rotation.x = Math.PI / 2;
        g.add(lash);
      }
      if (visualLevel >= 2) {
        const brace = mesh(TORUS(0.165, 0.035, 8), iron, 0, 0.88, 0);
        brace.rotation.x = Math.PI / 2;
        g.add(brace);
      }
      if (visualLevel >= 3) {
        const pole = mesh(CYL(0.022, 0.022, 0.5, 5), timberDark, 0.22, 0.72, -0.06);
        g.add(pole);
        g.add(mesh(BOX(0.04, 0.4, 0.24), accentMat, 0.22, 0.64, 0.09));
      }
      const head = new THREE.Group();
      head.position.y = 1.0;
      g.add(head);
      head.add(mesh(CYL(0.36, 0.3, 0.1, 7), timber, 0, 0.03, 0.02));
      head.add(mesh(BOX(0.16, 0.14, 0.78), timberDark, 0, 0.13, 0.12));
      for (const side of [-1, 1]) {
        const limb = mesh(BOX(0.54, 0.07, 0.09), timber, side * 0.29, 0.16, 0.38);
        limb.rotation.y = side * 0.34;
        head.add(limb);
        head.add(mesh(BOX(0.07, 0.08, 0.1), iron, side * 0.54, 0.16, 0.3));
      }
      const stringL = mesh(BOX(0.36, 0.016, 0.016), rope, -0.25, 0.17, 0.26);
      stringL.rotation.y = -0.22;
      const stringR = mesh(BOX(0.36, 0.016, 0.016), rope, 0.25, 0.17, 0.26);
      stringR.rotation.y = 0.22;
      head.add(stringL, stringR);
      const shaft = mesh(CYL(0.035, 0.045, 0.78, 5), mat('#2e2620'), 0, 0.21, 0.44);
      shaft.rotation.x = Math.PI / 2;
      head.add(shaft);
      const boltHead = mesh(CONE(0.075, 0.2, 4), iron, 0, 0.21, 0.93);
      boltHead.rotation.x = Math.PI / 2;
      head.add(boltHead);
      head.add(mesh(BOX(0.14, 0.12, 0.14), accentMat, 0, 0.21, 0.06));
      // Glowing rune crystal powers the ballista.
      const core = mesh(SPH(0.085, 6, 4), runeMat, 0, 0.3, 0.0);
      head.add(core);
      extras.animated.push(core);
      if (visualLevel >= 4) {
        head.add(mesh(BOX(0.2, 0.03, 0.62), runeMat, 0, 0.205, 0.22));
        head.add(mesh(BOX(0.24, 0.035, 0.56), runeMat, 0, 0.085, 0.16));
      }
      if (visualLevel >= 5) {
        const ring = mesh(TORUS(0.38, 0.035, 12), runeMat, 0, 0.085, 0.02);
        ring.rotation.x = Math.PI / 2;
        head.add(ring);
        extras.animated.push(ring);
      }
      // Iron cheek plates, loading winch with crank and a spare bolt rack.
      for (const side of [-1, 1]) {
        g.add(mesh(BOX(0.03, 0.2, 0.46), iron, side * 0.2, 0.1, 0.1));
        g.add(mesh(SPH(0.024, 4, 3), accentMat, side * 0.2, 0.15, 0.26));
      }
      const winch = mesh(CYL(0.095, 0.095, 0.07, 8), iron, 0.27, 0.03, -0.12);
      winch.rotation.z = Math.PI / 2;
      head.add(winch);
      head.add(mesh(BOX(0.035, 0.035, 0.22), timberDark, 0.31, 0.03, -0.2));
      for (const bx of [-0.12, 0, 0.12]) {
        const spare = mesh(CYL(0.02, 0.02, 0.42, 5), mat('#2e2620'), bx, 0.07, -0.3);
        head.add(spare);
      }
      extras.head = head;
      extras.muzzle = new THREE.Vector3(0, 1.22, 0.96);
      break;
    }
    case 'impaler': {
      // Wayne's Impaler: a harpoon ballista with an ice-blue diamond core.
      const ice = mat('#8fe8ff', { emissive: '#4fc8e8', emissiveIntensity: 1.4 });
      const gemMat = mat('#dff8ff', { emissive: '#8fe8ff', emissiveIntensity: 2.0 });
      const steel = texturedMat('#7c8894', 'metal');
      const timber = texturedMat('#3e4a52', 'wood');
      g.add(mesh(CYL(0.42, 0.58, 0.28, 7), texturedMat('#56646e', 'stone'), 0, 0.14, 0));
      g.add(mesh(CYL(0.3, 0.38, 0.22, 7), timber, 0, 0.38, 0));
      // Frost-rimed rivets, cable coil and a lifting eye on the turntable.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(mesh(CYL(0.028, 0.028, 0.05, 6), steel, Math.cos(a) * 0.36, 0.285, Math.sin(a) * 0.36));
      }
      const coil = mesh(TORUS(0.16, 0.03, 10), texturedMat('#2a3a44', 'leather'), 0.22, 0.2, -0.26);
      coil.rotation.x = Math.PI / 2;
      g.add(coil);
      g.add(mesh(SPH(0.045, 5, 4), ice, 0, 0.5, 0));
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3 + 0.5;
        const leg = mesh(BOX(0.1, 0.62, 0.12), steel, Math.cos(a) * 0.3, 0.34, Math.sin(a) * 0.3);
        leg.rotation.y = -a;
        leg.rotation.z = Math.cos(a) * 0.3;
        leg.rotation.x = -Math.sin(a) * 0.3;
        g.add(leg);
      }
      const ring = mesh(TORUS(0.46, 0.035, 16), ice, 0, 0.16, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      extras.animated.push(ring);
      const head = new THREE.Group();
      head.position.y = 0.84;
      g.add(head);
      head.add(mesh(BOX(0.16, 0.14, 0.9), timber, 0, 0.08, 0.16));
      for (const side of [-1, 1]) {
        const arm = mesh(BOX(0.58, 0.07, 0.08), steel, side * 0.27, 0.16, 0.44);
        arm.rotation.y = side * 0.3;
        head.add(arm);
        head.add(mesh(SPH(0.06, 5, 4), ice, side * 0.5, 0.16, 0.52));
      }
      const shaft = mesh(CYL(0.032, 0.042, 1.0, 5), mat('#a9bcc8'), 0, 0.18, 0.56);
      shaft.rotation.x = Math.PI / 2;
      head.add(shaft);
      const tip = mesh(CONE(0.09, 0.28, 4), gemMat, 0, 0.18, 1.17);
      tip.rotation.x = Math.PI / 2;
      head.add(tip);
      const spool = mesh(CYL(0.12, 0.12, 0.09, 8), ice, -0.24, 0.14, 0.02);
      spool.rotation.z = Math.PI / 2;
      head.add(spool);
      const core = mesh(BOX(0.17, 0.17, 0.17), gemMat, 0, 0.34, 0.0);
      core.rotation.set(Math.PI / 4, 0, Math.PI / 4);
      head.add(core);
      extras.animated.push(core);
      // Rope spool, grip straps and rivets on the bow arms.
      for (const side of [-1, 1]) {
        for (const rz of [0.3, 0.52]) head.add(mesh(CYL(0.03, 0.03, 0.1, 5), ice, side * 0.25, 0.22, rz));
        head.add(mesh(BOX(0.05, 0.16, 0.12), texturedMat('#2a3038', 'leather'), side * 0.2, 0.16, 0.12));
      }
      const grip = mesh(CYL(0.05, 0.05, 0.26, 6), texturedMat('#2a3038', 'leather'), 0, 0.04, 0.3);
      grip.rotation.x = Math.PI / 2;
      head.add(grip);
      extras.head = head;
      extras.muzzle = new THREE.Vector3(0, 1.15, 1.1);
      break;
    }
    case 'electricTrap': {
      const plateMat = texturedMat('#33363c', 'metal');
      const rimMat = texturedMat('#5a5f66', 'metal');
      const copper = texturedMat('#c07a3a', 'metal');
      const haz = texturedMat('#ffffff', 'hazard');
      g.add(mesh(CYL(1.1, 1.14, 0.04, 10), haz, 0, 0.02, 0));
      g.add(mesh(CYL(1.05, 1.05, 0.05, 8), plateMat, 0, 0.045, 0));
      const ring = mesh(TORUS(1.0, 0.04, 12), glow, 0, 0.075, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      // Four ceramic insulator posts with copper coils and live tips.
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const px = Math.cos(a) * 0.8, pz = Math.sin(a) * 0.8;
        g.add(mesh(CYL(0.06, 0.08, 0.14, 6), mat('#d8d2c4'), px, 0.13, pz));
        const coil = mesh(TORUS(0.065, 0.02, 8), copper, px, 0.15, pz);
        coil.rotation.x = Math.PI / 2;
        g.add(coil);
        g.add(mesh(SPH(0.04, 5, 3), glow, px, 0.23, pz));
      }
      // Central emitter hub with a copper cap and eight rim bolts.
      g.add(mesh(CYL(0.18, 0.22, 0.04, 8), rimMat, 0, 0.085, 0));
      g.add(mesh(CYL(0.05, 0.075, 0.1, 6), copper, 0, 0.14, 0));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        g.add(mesh(CYL(0.025, 0.025, 0.035, 6), rimMat, Math.cos(a) * 0.93, 0.08, Math.sin(a) * 0.93));
      }
      for (let i = 0; i < 4; i++) {
        const bolt = mesh(BOX(0.06, 0.02, 0.64), glow, 0, 0.1, 0);
        bolt.rotation.y = (i / 4) * Math.PI;
        g.add(bolt);
        extras.animated.push(bolt);
      }
      extras.animated.push(ring);
      break;
    }
    case 'slowTrap': {
      const pool = mesh(CYL(1.05, 1.05, 0.03, 12), mat('#2d3b3a', { opacity: 0.86 }), 0, 0.02, 0);
      g.add(pool);
      // Riveted, rusted iron rim that keeps the tar pool in place.
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const seg = mesh(BOX(0.34, 0.07, 0.1), texturedMat('#454b50', 'rust'), Math.cos(a) * 1.0, 0.035, Math.sin(a) * 1.0);
        seg.rotation.y = -a + Math.PI / 2;
        g.add(seg);
        g.add(mesh(CYL(0.022, 0.022, 0.03, 6), mat('#7a8088'), Math.cos(a + 0.25) * 1.0, 0.075, Math.sin(a + 0.25) * 1.0));
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const bubble = mesh(SPH(0.1 + i * 0.015, 5, 3), mat('#4a6a63', { emissive: '#31554e', emissiveIntensity: 0.5 }), Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5);
        g.add(bubble);
        extras.animated.push(bubble);
      }
      // Mud and muck lumps breaking the surface.
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + 0.4;
        g.add(mesh(SPH(0.09, 4, 3), texturedMat('#3d3a2e', 'rust'), Math.cos(a) * 0.66, 0.055, Math.sin(a) * 0.66));
      }
      break;
    }
    case 'generator': {
      const hull = texturedMat('#4a4f4a', 'metal');
      const hullDark = texturedMat('#33373a', 'rust');
      const steel = texturedMat('#6a7178', 'metal');
      const body = mesh(BOX(0.9, 0.72, 1.3), hull, 0, 0.4, 0);
      g.add(body);
      const top = mesh(BOX(0.96, 0.1, 1.36), steel, 0, 0.8, 0);
      g.add(top);
      // Skid frame with lifting handles, vents and rivets.
      for (const sx of [-0.4, 0.4]) g.add(mesh(BOX(0.12, 0.08, 1.44), hullDark, sx, 0.04, 0));
      for (const sz of [-0.62, 0.62]) g.add(mesh(BOX(1.0, 0.08, 0.1), hullDark, 0, 0.04, sz));
      for (let i = 0; i < 4; i++) {
        g.add(mesh(BOX(0.7, 0.05, 0.03), dark, -0.04, 0.22 + i * 0.13, 0.665));
        g.add(mesh(SPH(0.02, 4, 3), mat('#8a9199'), 0.4, 0.22 + i * 0.13, 0.66));
      }
      g.add(mesh(BOX(0.5, 0.3, 0.03), texturedMat('#ffffff', 'grate'), -0.14, 0.5, 0.665));
      g.add(mesh(BOX(0.24, 0.12, 0.025), texturedMat('#d9a51f', 'metal'), 0.26, 0.48, 0.665));
      // Fuel cap and a brass gauge on the top cover.
      g.add(mesh(CYL(0.075, 0.085, 0.09, 8), texturedMat('#c08a3a', 'metal'), 0.3, 0.89, 0.42));
      const gauge = mesh(CYL(0.075, 0.075, 0.05, 10), steel, -0.26, 0.88, 0.4);
      gauge.rotation.x = Math.PI / 2;
      g.add(gauge);
      const face = mesh(CYL(0.058, 0.058, 0.02, 10), mat('#e8e2d2'), -0.26, 0.88, 0.43);
      face.rotation.x = Math.PI / 2;
      g.add(face);
      const fan = mesh(CYL(0.2, 0.2, 0.06, 6), texturedMat('#26262c', 'grate'), 0.28, 0.46, -0.67);
      fan.rotation.x = Math.PI / 2;
      g.add(fan);
      extras.animated.push(fan);
      const pipe = mesh(CYL(0.07, 0.08, 0.55, 6), steel, -0.32, 1.0, -0.42);
      g.add(pipe);
      const muffler = mesh(CYL(0.11, 0.11, 0.3, 8), texturedMat('#3a3532', 'rust'), -0.32, 1.24, -0.42);
      g.add(muffler);
      // Heavy cable looping from the generator to the front box.
      const cable = mesh(TORUS(0.2, 0.03, 10), texturedMat('#1e1c20', 'leather'), 0.3, 0.3, 0.62);
      cable.rotation.y = Math.PI / 2;
      g.add(cable);
      const light = mesh(SPH(0.055, 5, 3), mat('#7fd0e8', { emissive: '#7fd0e8', emissiveIntensity: 2 }), 0.3, 0.66, 0.66);
      g.add(light);
      extras.animated.push(light);
      extras.fan = fan;
      break;
    }
    case 'camera': {
      const bracket = mesh(BOX(0.1, 0.1, 0.34), dark, 0, 0.2, 0);
      g.add(bracket);
      const mount = mesh(BOX(0.12, 0.34, 0.12), texturedMat('#5a6068', 'metal'), 0, 0.02, 0);
      g.add(mount);
      const camBody = mesh(BOX(0.24, 0.2, 0.4), texturedMat('#3c4048', 'metal'), 0, 0.22, 0.2);
      g.add(camBody);
      // Sun hood, lens bezel, status LEDs, rear connector and an antenna.
      const hood = mesh(BOX(0.3, 0.03, 0.16), texturedMat('#2c3038', 'metal'), 0, 0.33, 0.38);
      g.add(hood);
      const bezel = mesh(CYL(0.095, 0.095, 0.05, 10), texturedMat('#20242a', 'metal'), 0, 0.22, 0.41);
      bezel.rotation.x = Math.PI / 2;
      g.add(bezel);
      const lens = mesh(CYL(0.07, 0.08, 0.07, 8), mat('#c8382f', { emissive: '#c8382f', emissiveIntensity: 1.6 }), 0, 0.22, 0.44);
      lens.rotation.x = Math.PI / 2;
      g.add(lens);
      const ring = mesh(TORUS(0.075, 0.014, 10), mat('#9aa2ac'), 0, 0.22, 0.47);
      g.add(ring);
      g.add(mesh(CYL(0.04, 0.05, 0.06, 6), texturedMat('#2c3038', 'metal'), 0.3, 0.26, 0.45));
      const antenna = mesh(CYL(0.012, 0.016, 0.44, 5), mat('#2a2e34'), -0.2, 0.2, -0.36);
      antenna.rotation.x = -0.5;
      g.add(antenna);
      for (const sy of [0.16, 0.28]) g.add(mesh(SPH(0.016, 4, 3), mat('#8a9199'), 0.12, sy, -0.02));
      const led = mesh(SPH(0.022, 4, 3), mat('#7fffc8', { emissive: '#7fffc8', emissiveIntensity: 2 }), 0.08, 0.3, 0.36);
      g.add(led);
      extras.animated.push(led);
      break;
    }
    case 'diamondSwitch': {
      // Diamond Door lever console: pedestal, lever arm and faceted gem light.
      g.add(mesh(BOX(1.02, 0.12, 0.82), dark, 0, 0.06, 0));
      g.add(mesh(BOX(0.62, 0.7, 0.46), mat('#3a4048'), 0, 0.47, 0));
      g.add(mesh(BOX(0.52, 0.34, 0.04), mat('#1f2a33'), 0, 0.62, 0.24));
      g.add(mesh(BOX(0.44, 0.06, 0.05), mat('#c8d4dc'), 0, 0.48, 0.25));
      const gem = mesh(ICO(0.16), mat('#8fe8ff', { emissive: '#4fc8e8', emissiveIntensity: 0.4 }), 0, 1.0, 0.04);
      gem.scale.set(0.85, 1.15, 0.85);
      g.add(gem);
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.7, 0.2);
      const lever = mesh(CYL(0.03, 0.045, 0.4, 6), metal, 0, 0.2, 0);
      pivot.add(lever);
      pivot.add(mesh(SPH(0.075, 6, 4), mat('#e8a743', { emissive: '#e8a743', emissiveIntensity: 1.2 }), 0, 0.42, 0));
      pivot.rotation.x = -0.55;
      g.add(pivot);
      extras.lever = pivot;
      extras.gem = gem;
      extras.animated.push(gem);
      break;
    }
    case 'repairStation': {
      const bench = mesh(BOX(1.3, 0.1, 0.6), wood, 0, 0.62, 0);
      g.add(bench);
      for (const [x, z] of [[-0.55, -0.2], [0.55, -0.2], [-0.55, 0.2], [0.55, 0.2]]) {
        g.add(mesh(BOX(0.08, 0.62, 0.08), metal, x, 0.31, z));
      }
      const box = mesh(BOX(0.4, 0.2, 0.24), mat('#a8352c'), 0, 0.77, 0);
      g.add(box);
      const wrench = mesh(BOX(0.06, 0.04, 0.34), metal, 0.4, 0.7, 0.1);
      g.add(wrench);
      const lamp = mesh(SPH(0.06, 5, 3), mat('#e8a743', { emissive: '#e8a743', emissiveIntensity: 1.6 }), 0, 1.0, 0);
      g.add(lamp);
      extras.animated.push(lamp);
      break;
    }
    case 'medStation': {
      const cabinet = mesh(BOX(0.9, 1.35, 0.34), mat('#d6d2c8'), 0, 0.7, 0);
      g.add(cabinet);
      const doorLine = mesh(BOX(0.86, 0.88, 0.02), mat('#c2bdb2'), 0, 0.75, 0.18);
      g.add(doorLine);
      const crossV = mesh(BOX(0.1, 0.4, 0.03), mat('#3f9a7a', { emissive: '#2f8a6a', emissiveIntensity: 0.8 }), 0, 0.82, 0.2);
      const crossH = mesh(BOX(0.34, 0.1, 0.03), mat('#3f9a7a', { emissive: '#2f8a6a', emissiveIntensity: 0.8 }), 0, 0.82, 0.2);
      g.add(crossV, crossH);
      const light = mesh(SPH(0.05, 5, 3), mat('#8fd6b8', { emissive: '#8fd6b8', emissiveIntensity: 2 }), 0.32, 1.25, 0.2);
      g.add(light);
      extras.animated.push(light);
      break;
    }
    case 'researchStation': {
      const desk = mesh(BOX(1.3, 0.1, 0.7), wood, 0, 0.72, 0);
      g.add(desk);
      for (const [x, z] of [[-0.58, -0.28], [0.58, -0.28], [-0.58, 0.28], [0.58, 0.28]]) {
        g.add(mesh(BOX(0.07, 0.72, 0.07), metal, x, 0.36, z));
      }
      const monitor = mesh(BOX(0.62, 0.4, 0.05), dark, 0, 1.0, -0.14);
      g.add(monitor);
      const screen = mesh(BOX(0.52, 0.3, 0.02), mat('#7fd0e8', { emissive: '#5fa8c8', emissiveIntensity: 1.1 }), 0, 1.0, -0.11);
      g.add(screen);
      const stand = mesh(BOX(0.1, 0.2, 0.08), metal, 0, 0.87, -0.14);
      g.add(stand);
      for (let i = 0; i < 3; i++) g.add(mesh(BOX(0.22, 0.02, 0.3), mat('#d8d2c4'), -0.4 + i * 0.4, 0.79, 0.24));
      extras.animated.push(screen);
      break;
    }
    case 'healthStation': {
      // White-and-jade recovery pod with a glowing cross and charge tank.
      g.add(mesh(BOX(1.05, 0.14, 0.78), mat('#3b4248'), 0, 0.07, 0));
      g.add(mesh(BOX(0.84, 1.1, 0.62), mat('#cfd6d2'), 0, 0.68, 0));
      g.add(mesh(BOX(0.72, 0.42, 0.06), mat('#1f3a34'), 0, 0.95, 0.34));
      g.add(mesh(BOX(0.12, 0.42, 0.05), mat('#7fffc8', { emissive: '#4fd6a0', emissiveIntensity: 1.5 }), 0, 1.05, 0.38));
      g.add(mesh(BOX(0.36, 0.12, 0.05), mat('#7fffc8', { emissive: '#4fd6a0', emissiveIntensity: 1.5 }), 0, 1.05, 0.38));
      const tank = mesh(CYL(0.16, 0.16, 0.6, 8), mat('#8fd6b8', { emissive: '#4fb890', emissiveIntensity: 0.8, transparent: true, opacity: 0.86 }), 0.58, 0.55, 0.1);
      g.add(tank);
      g.add(mesh(CYL(0.2, 0.2, 0.08, 8), metal, 0.58, 0.88, 0.1));
      const light = mesh(SPH(0.07, 5, 3), mat('#b8ffe0', { emissive: '#8fd6b8', emissiveIntensity: 2 }), 0, 1.36, 0.2);
      g.add(light);
      extras.animated.push(light, tank);
      break;
    }
    case 'oreMiningStation': {
      // Iron drill rig with a rock hopper and amber ore glow.
      g.add(mesh(BOX(1.2, 0.18, 1.0), mat('#33373d'), 0, 0.09, 0));
      g.add(mesh(CYL(0.34, 0.42, 0.86, 8), mat('#5c4a3c'), 0, 0.55, 0));
      g.add(mesh(BOX(0.66, 0.22, 0.66), mat('#7a3a2a'), 0, 1.04, 0));
      const drill = mesh(CYL(0.16, 0.04, 0.8, 6), metal, 0, 1.55, 0);
      g.add(drill);
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3;
        g.add(mesh(BOX(0.08, 1.5, 0.08), mat('#4a4f56'), Math.cos(a) * 0.52, 0.8, Math.sin(a) * 0.52));
      }
      g.add(mesh(BOX(0.56, 0.18, 0.5), mat('#3a3d42'), 0.56, 0.3, 0.25));
      for (let i = 0; i < 4; i++) g.add(mesh(SPH(0.11, 5, 4), mat('#d9864a', { emissive: '#8a4a1a', emissiveIntensity: 0.7 }), 0.4 + (i % 2) * 0.28, 0.44 + Math.floor(i / 2) * 0.14, 0.25 + (i % 2) * 0.12));
      const oreGlow = mesh(SPH(0.09, 5, 4), mat('#ffb347', { emissive: '#ff9a2e', emissiveIntensity: 2 }), 0, 1.3, 0.3);
      g.add(oreGlow);
      extras.animated.push(drill, oreGlow);
      extras.drill = drill;
      break;
    }
    case 'academy': {
      // Gothic lecture hall: stone plinth, four pillars, an open tome and floating research crystal.
      g.add(mesh(CYL(0.92, 1.02, 0.14, 8), mat('#343038'), 0, 0.07, 0));
      g.add(mesh(CYL(0.72, 0.8, 0.16, 8), mat('#4a3a42'), 0, 0.22, 0));
      for (const [x, z] of [[-0.62, -0.42], [0.62, -0.42], [-0.62, 0.42], [0.62, 0.42]]) {
        g.add(mesh(BOX(0.14, 1.34, 0.14), mat('#5a5258'), x, 0.84, z));
        g.add(mesh(CONE(0.13, 0.28, 4), mat('#c9a24a', { emissive: '#6a4a12', emissiveIntensity: 0.4 }), x, 1.65, z));
      }
      g.add(mesh(BOX(1.42, 0.14, 1.0), mat('#3d3640'), 0, 1.52, 0));
      g.add(mesh(BOX(0.84, 0.08, 0.56), mat('#e0d6bd'), 0, 1.67, 0.04, 0, 0, 0));
      g.add(mesh(BOX(0.1, 0.05, 0.56), mat('#7a2a32'), 0, 1.72, 0.04));
      const crystal = mesh(SPH(0.17, 6, 4), mat('#b8a0ff', { emissive: '#8a6aff', emissiveIntensity: 2.1 }), 0, 2.08, 0);
      g.add(crystal);
      g.add(mesh(SPH(0.08, 4, 3), mat('#ffffff', { emissive: '#b8a0ff', emissiveIntensity: 2.4 }), 0, 2.38, 0));
      extras.animated.push(crystal);
      extras.crystal = crystal;
      break;
    }
    case 'alarm': {
      const box = mesh(BOX(0.26, 0.3, 0.14), mat('#8a2f26'), 0, 0.22, 0);
      g.add(box);
      const dome = mesh(SPH(0.13, 7, 5), mat('#e86b5f', { emissive: '#e8423a', emissiveIntensity: 1.6 }), 0, 0.42, 0);
      g.add(dome);
      extras.animated.push(dome);
      extras.dome = dome;
      break;
    }
    case 'frostTurret': {
      const iceMat = mat('#8fe8ff', { emissive: '#4fc8e8', emissiveIntensity: 1.5 });
      g.add(mesh(CYL(0.44, 0.58, 0.24, 7), mat('#2f3f4c'), 0, 0.12, 0));
      const ring = mesh(TORUS(0.5, 0.04, 14), iceMat, 0, 0.13, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      extras.animated.push(ring);
      const head = new THREE.Group();
      head.position.y = 0.78;
      g.add(head);
      head.add(mesh(BOX(0.32, 0.26, 0.5), mat('#3b5668'), 0, 0.12, 0.08));
      for (const side of [-1, 1]) {
        const barrel = mesh(CYL(0.055, 0.07, 0.85, 6), mat('#9fc4d8'), side * 0.11, 0.2, 0.5);
        barrel.rotation.x = Math.PI / 2;
        head.add(barrel);
      }
      const core = mesh(SPH(0.13, 6, 4), iceMat, 0, 0.38, -0.02);
      head.add(core);
      extras.animated.push(core);
      extras.head = head;
      break;
    }
    case 'railTurret': {
      const coilMat = mat('#c8a0ff', { emissive: '#9a6cff', emissiveIntensity: 1.6 });
      g.add(mesh(CYL(0.46, 0.62, 0.26, 8), mat('#343a44'), 0, 0.13, 0));
      const ring = mesh(TORUS(0.54, 0.04, 16), coilMat, 0, 0.14, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      extras.animated.push(ring);
      const head = new THREE.Group();
      head.position.y = 0.82;
      g.add(head);
      head.add(mesh(BOX(0.38, 0.26, 0.62), mat('#4a5058'), 0, 0.1, 0.12));
      for (const side of [-1, 1]) {
        head.add(mesh(BOX(0.07, 0.1, 1.15), mat('#aab4c0'), side * 0.14, 0.2, 0.72));
        head.add(mesh(TORUS(0.12, 0.025, 10), coilMat, side * 0.14, 0.2, 0.42));
      }
      const core = mesh(SPH(0.11, 6, 4), coilMat, 0, 0.34, 0.1);
      head.add(core);
      extras.animated.push(core);
      extras.head = head;
      break;
    }
    case 'spikeTrap': {
      const iron = texturedMat('#3a3d42', 'metal');
      const rimMat = texturedMat('#6c6f76', 'metal');
      const nailMat = mat('#8a9199');
      g.add(mesh(CYL(1.03, 1.06, 0.035, 10), texturedMat('#ffffff', 'hazard'), 0, 0.018, 0));
      g.add(mesh(CYL(0.98, 0.98, 0.05, 10), iron, 0, 0.04, 0));
      const rim = mesh(TORUS(0.92, 0.045, 12), rimMat, 0, 0.075, 0);
      rim.rotation.x = Math.PI / 2;
      g.add(rim);
      // Hinge bars, centre pivot block and rim bolts for the spring plate.
      g.add(mesh(BOX(1.5, 0.03, 0.08), rimMat, 0, 0.07, 0.42));
      g.add(mesh(BOX(1.5, 0.03, 0.08), rimMat, 0, 0.07, -0.42));
      g.add(mesh(BOX(0.16, 0.05, 0.16), iron, 0, 0.07, 0));
      for (const sx of [-0.7, 0.7]) for (const sz of [-0.42, 0.42]) g.add(mesh(CYL(0.05, 0.05, 0.09, 6), rimMat, sx, 0.075, sz));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        g.add(mesh(SPH(0.026, 4, 3), nailMat, Math.cos(a) * 0.86, 0.09, Math.sin(a) * 0.86));
      }
      const spikes = new THREE.Group();
      const spikeMat = texturedMat('#b7bcc4', 'metal');
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.5;
        const spike = mesh(CONE(0.07, 0.24, 4), spikeMat, Math.cos(a) * r, 0.15, Math.sin(a) * r);
        spikes.add(spike);
        spikes.add(mesh(CYL(0.04, 0.05, 0.04, 6), iron, Math.cos(a) * r, 0.085, Math.sin(a) * r));
      }
      g.add(spikes);
      extras.spikes = spikes;
      break;
    }
    case 'flameTrap': {
      const iron = texturedMat('#332c28', 'metal');
      const nozzle = texturedMat('#6a655c', 'metal');
      g.add(mesh(CYL(1.0, 1.03, 0.035, 10), texturedMat('#ffffff', 'hazard'), 0, 0.018, 0));
      g.add(mesh(CYL(0.95, 0.95, 0.06, 10), texturedMat('#2a2522', 'grate'), 0, 0.045, 0));
      const ring = mesh(TORUS(0.86, 0.05, 12), mat('#ff8a3d', { emissive: '#ff6a1e', emissiveIntensity: 1.2 }), 0, 0.08, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      // Fuel manifold ring with four brass burner nozzles and pressure cans.
      const manifold = mesh(TORUS(0.42, 0.03, 12), iron, 0, 0.11, 0);
      manifold.rotation.x = Math.PI / 2;
      g.add(manifold);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const px = Math.cos(a) * 0.42, pz = Math.sin(a) * 0.42;
        g.add(mesh(CYL(0.085, 0.11, 0.2, 8), nozzle, px, 0.14, pz));
        const collar = mesh(TORUS(0.085, 0.024, 8), texturedMat('#c08a3a', 'metal'), px, 0.24, pz);
        collar.rotation.x = Math.PI / 2;
        g.add(collar);
      }
      const core = mesh(SPH(0.2, 7, 5), mat('#ffb347', { emissive: '#ff7a1e', emissiveIntensity: 2.0 }), 0, 0.18, 0);
      g.add(core);
      extras.animated.push(core);
      extras.fireCore = core;
      break;
    }
    case 'motionSensor': {
      g.add(mesh(CYL(0.28, 0.34, 0.16, 8), mat('#3a4048'), 0, 0.08, 0));
      g.add(mesh(CYL(0.07, 0.08, 0.72, 6), mat('#5a626c'), 0, 0.46, 0));
      const head = new THREE.Group();
      head.position.y = 0.92;
      g.add(head);
      const dish = mesh(CYL(0.24, 0.2, 0.1, 10), mat('#6fd6c3', { emissive: '#3f9a8a', emissiveIntensity: 1.2 }), 0, 0.06, 0);
      dish.rotation.x = Math.PI / 2;
      head.add(dish);
      const lamp = mesh(SPH(0.085, 6, 4), mat('#dff8ff', { emissive: '#8fe8ff', emissiveIntensity: 2.0 }), 0, 0.18, 0.12);
      head.add(lamp);
      extras.animated.push(lamp);
      extras.head = head;
      extras.lamp = lamp;
      break;
    }
    case 'strobeLight': {
      g.add(mesh(CYL(0.24, 0.3, 0.14, 8), mat('#343a44'), 0, 0.07, 0));
      g.add(mesh(CYL(0.06, 0.07, 0.95, 6), mat('#5a626c'), 0, 0.56, 0));
      const lamp = mesh(SPH(0.17, 8, 6), mat('#e8fbff', { emissive: '#9fe8ff', emissiveIntensity: 1.8 }), 0, 1.08, 0);
      g.add(lamp);
      extras.animated.push(lamp);
      const spin = new THREE.Group();
      spin.position.y = 1.08;
      for (let i = 0; i < 3; i++) {
        const bar = mesh(BOX(0.5, 0.05, 0.05), mat('#c8d4dc'), 0, 0, 0);
        bar.rotation.y = (i / 3) * Math.PI;
        spin.add(bar);
      }
      g.add(spin);
      extras.lamp = lamp;
      extras.spin = spin;
      break;
    }
    case 'copperOre':
    case 'silverOre':
    case 'goldOre':
    case 'crystalOre': {
      const style = {
        copperOre: { color: '#d9864a', tier: 1, rocks: 3, shards: 3 },
        silverOre: { color: '#cfd8e3', tier: 2, rocks: 3, shards: 4 },
        goldOre: { color: '#ffd76a', tier: 3, rocks: 4, shards: 5 },
        crystalOre: { color: '#b8a0ff', tier: 4, rocks: 4, shards: 6 }
      }[kind];
      g.add(mesh(CYL(0.58, 0.7, 0.2, 7), mat('#2a2624'), 0, 0.1, 0));
      const rockMat = mat('#403a34');
      for (let i = 0; i < style.rocks; i++) {
        const a = (i / style.rocks) * Math.PI * 2 + 0.4;
        const rock = mesh(ICO(0.3 + (i % 2) * 0.05), rockMat, Math.cos(a) * 0.36, 0.3 + (i % 2) * 0.07, Math.sin(a) * 0.36);
        rock.rotation.set(i * 1.1, i * 1.7, i * 0.5);
        rock.scale.set(1, 0.8, 1);
        g.add(rock);
      }
      const crystalMat = mat(style.color, { emissive: style.color, emissiveIntensity: 0.55 + style.tier * 0.15 });
      for (let i = 0; i < style.shards; i++) {
        const a = (i / style.shards) * Math.PI * 2 + (i % 2) * 0.3;
        const r = i === 0 ? 0 : 0.18 + (i % 3) * 0.11;
        const h = 0.42 + style.tier * 0.08 + (i % 2) * 0.16;
        const shard = mesh(CONE(0.1 + (i % 2) * 0.035, h, 4), crystalMat, Math.cos(a) * r, 0.32 + h * 0.45, Math.sin(a) * r);
        shard.rotation.z = i === 0 ? 0 : Math.cos(a) * 0.32;
        shard.rotation.x = i === 0 ? 0 : Math.sin(a) * 0.32;
        g.add(shard);
      }
      extras.oreTier = style.tier;
      break;
    }
    case 'expand': {
      // Expansion Gear: a field projector with four pylons and a floating core.
      g.add(mesh(CYL(0.72, 0.84, 0.12, 8), mat('#3d434b'), 0, 0.06, 0));
      const ringMat = mat(glowColor, { emissive: glowColor, emissiveIntensity: 1.8 });
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const px = Math.cos(a) * 0.62, pz = Math.sin(a) * 0.62;
        g.add(mesh(BOX(0.12, 0.85, 0.12), metal, px, 0.48, pz));
        const cap = mesh(SPH(0.09, 6, 4), ringMat, px, 0.95, pz);
        g.add(cap);
        extras.animated.push(cap);
      }
      const r1 = mesh(TORUS(0.5, 0.035, 18), ringMat, 0, 0.62, 0);
      r1.rotation.x = Math.PI / 2;
      const r2 = mesh(TORUS(0.32, 0.03, 16), mat(glowColor), 0, 0.62, 0);
      r2.rotation.x = Math.PI / 2;
      g.add(r1, r2);
      extras.animated.push(r1, r2);
      const core = mesh(BOX(0.34, 0.34, 0.34), mat(glowColor, { emissive: glowColor, emissiveIntensity: 1.4, transparent: true, opacity: 0.85 }), 0, 1.05, 0);
      core.rotation.set(Math.PI / 4, Math.PI / 4, 0);
      g.add(core);
      extras.animated.push(core);
      break;
    }
    case 'guardHelper':
    case 'assaultHelper': {
      const helper = buildHelperModel(modelKind === 'guardHelper' ? 'guard' : 'assault', Math.max(1, Math.round(Number(level) || 1)));
      g.add(helper);
      if (helper.userData.helperRig) extras.helperRig = helper.userData.helperRig;
      break;
    }
    case 'armory': {
      // Armor stand and weapon rack. Every upgrade adds better gear and more light.
      const lvl = Math.max(1, Math.round(Number(level) || 1));
      const tier = Math.min(5, lvl);
      const plateCols = ['#6a4a32', '#8a6a3a', '#9aa4ae', '#c9a23a', '#b8a0ff'];
      g.add(mesh(CYL(0.78, 0.9, 0.12, 8), mat('#34383f'), 0, 0.06, 0));
      g.add(mesh(BOX(1.14, 0.16, 0.5), wood, 0, 0.86, -0.42));
      for (const x of [-0.52, 0.52]) g.add(mesh(BOX(0.1, 1.7, 0.1), wood, x, 0.86, -0.42));
      g.add(mesh(CYL(0.09, 0.11, 0.72, 6), wood, 0, 0.66, 0.25));
      g.add(mesh(BOX(0.52, 0.56, 0.3), mat(plateCols[tier - 1]), 0, 1.2, 0.25));
      g.add(mesh(BOX(0.32, 0.16, 0.3), mat('#d8dde0'), 0, 1.62, 0.25));
      for (const x of [-0.3, 0.3]) g.add(mesh(BOX(0.14, 0.38, 0.16), mat(plateCols[tier - 1]), x, 1.32, 0.25));
      for (let i = 0; i < tier; i++) {
        const w = mesh(BOX(0.07, 0.78 + i * 0.05, 0.14), mat(i === 4 ? '#9fe8ff' : '#aab4c0'), -0.36 + (i % 3) * 0.36, 1.06, -0.45 + Math.floor(i / 3) * 0.2);
        w.rotation.z = -0.16 + i * 0.09;
        g.add(w);
      }
      const lamp = mesh(SPH(0.09, 6, 4), mat('#ffd27a', { emissive: '#ffd27a', emissiveIntensity: 1.1 + tier * 0.28 }), 0, 1.98, -0.2);
      g.add(lamp);
      extras.animated.push(lamp);
      extras.lamp = lamp;
      break;
    }
    case 'computerStation': {
      // Hidden terminal: old desk, bulky monitor with glowing code, tower and cable.
      g.add(mesh(BOX(1.24, 0.1, 0.66), mat('#2c2a30'), 0, 0.76, 0));
      for (const [x, z] of [[-0.54, -0.26], [0.54, -0.26], [-0.54, 0.26], [0.54, 0.26]]) {
        g.add(mesh(BOX(0.08, 0.74, 0.08), mat('#4a464e'), x, 0.37, z));
      }
      const tower = mesh(BOX(0.26, 0.56, 0.42), mat('#3b3548'), 0.62, 0.32, 0.1);
      g.add(tower);
      g.add(mesh(BOX(0.2, 0.04, 0.02), mat('#8fe8ff', { emissive: '#4fc8e8', emissiveIntensity: 1.8 }), 0.62, 0.5, 0.32));
      g.add(mesh(BOX(0.6, 0.46, 0.12), mat('#1b1a22'), 0, 1.05, -0.12));
      const screen = mesh(BOX(0.5, 0.36, 0.03), mat('#7fffe0', { emissive: '#3fd6b8', emissiveIntensity: 1.6 }), 0, 1.05, -0.05);
      g.add(screen);
      g.add(mesh(BOX(0.12, 0.16, 0.1), mat('#2a2830'), 0, 0.88, -0.12));
      for (let i = 0; i < 3; i++) g.add(mesh(BOX(0.1, 0.015, 0.02), mat('#0f2a26'), -0.14 + i * 0.14, 1.1 - i * 0.06, -0.02));
      g.add(mesh(BOX(0.5, 0.03, 0.22), mat('#d8d2c4'), 0, 0.82, 0.26));
      g.add(mesh(BOX(0.04, 0.34, 0.6), mat('#3b3548'), -0.64, 0.28, 0.1, 0, 0, 0.2));
      extras.animated.push(screen);
      break;
    }
    case 'cursedStation': {
      // Wayne's cursed font: dark stone basin, blood bowl and a floating violet crystal.
      g.add(mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.22, 12), mat('#2c2338'), 0, 0.11, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.62, 10), mat('#3b2d4e'), 0, 0.52, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.5, 0.32, 0.3, 12), mat('#4a3a60'), 0, 0.98, 0));
      const blood = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 12), mat('#c8382f', { emissive: '#ff4a3a', emissiveIntensity: 1.5 }), 0, 1.15, 0);
      g.add(blood);
      const crystal = mesh(new THREE.OctahedronGeometry(0.3, 0), mat('#c98bff', { emissive: '#a45cff', emissiveIntensity: 2 }), 0, 1.62, 0);
      g.add(crystal);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        g.add(mesh(BOX(0.12, 0.34, 0.12), mat('#3b2d4e'), Math.sin(a) * 0.48, 0.28, Math.cos(a) * 0.48));
      }
      extras.crystal = crystal;
      extras.blood = blood;
      extras.animated.push(crystal);
      break;
    }
    default:
      g.add(mesh(BOX(0.8, 0.8, 0.8), metal, 0, 0.4, 0));
  }
  g.userData.extras = extras;
  return g;
}

const HELPER_GUN_LENGTHS = { pistol: 0.36, smg: 0.62, assaultRifle: 0.85, lmg: 0.95 };

/** Wrap a library gun so the barrel points along +Z and the grip sits near the hand. */
function buildHelperGunMount(gun) {
  if (!gun || !ModelLibrary.has(gun.model)) return null;
  const gm = ModelLibrary.get(gun.model);
  if (!gm) return null;
  const holder = new THREE.Group();
  holder.add(gm);
  const bounds = ModelLibrary.bounds(holder, true);
  if (!bounds) return null;
  const size = bounds.getSize(new THREE.Vector3());
  if (size.z >= size.x && size.z >= size.y) gm.rotation.y = Math.PI / 2;
  else if (size.y > size.x && size.y > size.z) gm.rotation.z = -Math.PI / 2;
  const len = HELPER_GUN_LENGTHS[gun.id] || 0.7;
  if (!ModelLibrary.fit(holder, { w: len, h: 0.3, d: 0.14 }, { tight: true })) return null;
  // Fit rests the gun on y = 0. Centre its body on the mount, then slide it
  // forward so the grip sits near the palm when the barrel points along +Z.
  const fitted = ModelLibrary.bounds(holder, true);
  const midY = fitted ? (fitted.min.y + fitted.max.y) / 2 : 0.15;
  holder.rotation.y = -Math.PI / 2;
  holder.position.set(0, -midY, len * 0.2);
  const mount = new THREE.Group();
  mount.name = 'helperGun';
  mount.add(holder);
  return mount;
}

const _helperHandV = new THREE.Vector3();

/** Realistic skinned helper: a human figure with walk, run, aim and idle animation. */
class HelperRig {
  constructor(type, tier = 1) {
    this.type = type;
    this.group = new THREE.Group();
    this.group.name = 'helperRig';
    this.attacking = false;
    this.phase = Math.random() * 6;
    const key = helperModelKey(type);
    const model = ModelLibrary.get(key, { lod: true });
    this.model = model;
    try { enhanceCharacterMaterials(model, { role: type === 'guard' ? 'Guardian' : 'Cursed' }); } catch { /* keep the model as loaded */ }
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      model.position.set(-c.x, -box.min.y, -c.z);
    }
    this.group.add(model);
    this.hands = findHandBones(model);
    this.clips = ModelLibrary.entry(key)?.clips || [];
    this.mixer = this.clips.length ? new THREE.AnimationMixer(model) : null;
    this.actions = {};
    this.current = null;
    if (this.mixer) {
      for (const clip of this.clips) {
        const name = String(clip.name || '').toLowerCase();
        if (name) this.actions[name] = this.mixer.clipAction(clip);
      }
    }
    this._loop('idle', 1);
    const gun = armoryGunFor(Math.max(0, tier - 1));
    const mount = buildHelperGunMount(gun);
    if (mount) { this.gunMount = mount; this.group.add(mount); }
  }

  _loop(name, timeScale = 1) {
    const a = this.actions[name];
    if (!a) return false;
    a.timeScale = timeScale;
    if (this.current === a) return true;
    a.setLoop(THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = false;
    a.reset().play();
    if (this.current) a.crossFadeFrom(this.current, 0.18, false);
    this.current = a;
    return true;
  }

  _placeGun() {
    const mount = this.gunMount;
    if (!mount) return;
    const hand = this.hands?.R;
    if (!hand) { mount.position.set(0.3, 1.0, 0.18); return; }
    this.group.updateMatrixWorld(true);
    hand.getWorldPosition(_helperHandV);
    this.group.worldToLocal(_helperHandV);
    // Keep the barrel forward (+Z) from the palm. The aim pose lifts the hand
    // to chest height, so the gun follows the arm during the attack.
    mount.position.set(_helperHandV.x + 0.02, _helperHandV.y - 0.03, _helperHandV.z + 0.01);
    mount.rotation.set(-0.04 - (this.attacking ? 0.05 : 0), 0, 0);
  }

  update(dt, state = {}) {
    const moving = Boolean(state.moving);
    const speed = Math.max(0, Number(state.speed) || 4);
    this.attacking = Boolean(state.attacking) && !moving;
    this.phase += dt;
    if (this.mixer) {
      if (this.attacking) this._loop('grasp', 1.5);
      else if (moving) {
        const rate = clamp(speed / 4.6, 0.55, 1.7);
        if (!this._loop('run', rate)) this._loop('walk', rate);
      } else this._loop('idle', 1);
      this.mixer.update(dt);
    }
    this._placeGun();
  }
}

/** Helper figure. Defenders and Assault Team use real human models; a blocky figure is the last fallback. */
function buildHelperModel(type, tier = 1) {
  const g = new THREE.Group();
  const t = Math.max(1, Math.round(Number(tier) || 1));
  const armoryLvl = Math.max(0, t - 1);
  const gun = armoryGunFor(armoryLvl);
  if (ModelLibrary.has(helperModelKey(type))) {
    const rig = new HelperRig(type, t);
    if (rig.model) {
      g.add(rig.group);
      g.userData.helperRig = rig;
      return g;
    }
  }
  const armorCols = ['#6a4a32', '#8a6a3a', '#9aa4ae', '#c9a23a', '#b8a0ff'];
  const trimCols = ['#3e2c1e', '#a8742c', '#d8dde4', '#f0c96a', '#9fe8ff'];
  const idx = Math.min(armorCols.length - 1, t - 1);
  const armorCol = armorCols[idx];
  const trimCol = trimCols[idx];
  const armor = mat(armorCol, { emissive: t >= 5 ? trimCol : '#000000', emissiveIntensity: t >= 5 ? 0.45 + (t - 5) * 0.2 : 0 });
  const trim = mat(trimCol, { emissive: trimCol, emissiveIntensity: 0.35 });
  const bladeMat = mat(trimCol, { emissive: trimCol, emissiveIntensity: t >= 5 ? 1.4 : 0.2 });
  const cloth = mat(type === 'guard' ? '#3a4a58' : '#5a3030');
  const skin = mat('#c99b76');
  const dark = mat('#1f1c1a');
  // Fallback figure: Armory LV 10+ adds the pack body armor and a library gun.
  const addLibraryGun = () => {
    const mount = buildHelperGunMount(gun);
    if (!mount) return false;
    mount.position.set(0.34, 1.0, 0.3);
    g.add(mount);
    return true;
  };
  if (armoryLvl >= ARMORY_GUN_LEVEL && ModelLibrary.has(HELPER_ARMOR_MODEL)) {
    const body = ModelLibrary.get(HELPER_ARMOR_MODEL);
    if (body && ModelLibrary.fit(body, { w: 0.78, h: 1.82, d: 1.08 }, { tight: true })) {
      g.add(body);
      addLibraryGun();
      return g;
    }
  }
  g.add(mesh(BOX(0.17, 0.5, 0.2), cloth, -0.14, 0.42, 0));
  g.add(mesh(BOX(0.17, 0.5, 0.2), cloth, 0.14, 0.42, 0));
  g.add(mesh(BOX(0.22, 0.12, 0.28), dark, -0.14, 0.06, 0.02));
  g.add(mesh(BOX(0.22, 0.12, 0.28), dark, 0.14, 0.06, 0.02));
  g.add(mesh(BOX(0.48, 0.52, 0.3), cloth, 0, 0.92, 0));
  g.add(mesh(BOX(0.54, 0.36, 0.36), armor, 0, 0.98, 0));
  g.add(mesh(BOX(0.58, 0.08, 0.38), trim, 0, 1.18, 0));
  if (t >= 2) g.add(mesh(BOX(0.42, 0.06, 0.4), trim, 0, 0.74, 0));
  if (t >= 3) {
    g.add(mesh(BOX(0.2, 0.18, 0.3), armor, -0.35, 1.16, 0));
    g.add(mesh(BOX(0.2, 0.18, 0.3), armor, 0.35, 1.16, 0));
  }
  if (t >= 4) {
    g.add(mesh(BOX(0.08, 0.5, 0.42), trim, 0, 0.6, 0));
    g.add(mesh(BOX(0.6, 0.06, 0.4), trim, 0, 0.88, 0));
  }
  g.add(mesh(BOX(0.26, 0.26, 0.26), skin, 0, 1.44, 0));
  g.add(mesh(BOX(0.32, 0.16, 0.32), armor, 0, 1.6, 0));
  g.add(mesh(BOX(0.34, 0.06, 0.34), trim, 0, 1.53, 0));
  if (t >= 3) g.add(mesh(BOX(0.1, 0.3, 0.12), trim, 0, 1.76, 0));
  if (t >= 5) {
    const core = mesh(SPH(0.1, 6, 4), bladeMat, 0, 1.08, 0.2);
    g.add(core);
    const ring = mesh(TORUS(0.48, 0.028, 12), trim, 0, 0.05, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    // Higher Armory levels add more armor spikes, so every upgrade changes the model.
    const spikes = Math.min(6, t - 4);
    for (let i = 0; i < spikes; i++) {
      const a = (i / Math.max(1, spikes)) * Math.PI * 2;
      g.add(mesh(CONE(0.055, 0.2, 4), trim, Math.cos(a) * 0.25, 1.34, Math.sin(a) * 0.25));
    }
  }
  g.add(mesh(BOX(0.13, 0.42, 0.15), cloth, -0.33, 0.94, 0));
  g.add(mesh(BOX(0.13, 0.42, 0.15), cloth, 0.33, 0.94, 0));
  g.add(mesh(BOX(0.18, 0.18, 0.22), armor, -0.34, 1.14, 0.02));
  g.add(mesh(BOX(0.18, 0.18, 0.22), armor, 0.34, 1.14, 0.02));
  const weapon = new THREE.Group();
  weapon.position.set(0.4, 0.9, 0.14);
  if (type === 'guard') {
    const shield = mesh(BOX(0.07, 0.52, 0.4), armor, -0.42, 0.96, 0.18);
    shield.rotation.z = 0.12;
    g.add(shield);
    g.add(mesh(BOX(0.035, 0.34, 0.09), trim, -0.47, 0.96, 0.2));
    if (t <= 1) {
      weapon.add(mesh(CYL(0.03, 0.05, 0.62, 5), mat('#6a4a2e'), 0, 0.26, 0));
      weapon.add(mesh(BOX(0.18, 0.18, 0.18), dark, 0, 0.6, 0));
    } else {
      weapon.add(mesh(CYL(0.025, 0.03, 0.2, 5), dark, 0, 0.06, 0));
      const len = 0.5 + (t - 2) * 0.13;
      weapon.add(mesh(BOX(0.07, len, 0.13 + (t >= 4 ? 0.07 : 0)), bladeMat, 0, 0.18 + len / 2, 0));
      if (t >= 3) weapon.add(mesh(BOX(0.28, 0.08, 0.08), trim, 0, 0.2, 0));
    }
  } else {
    weapon.add(mesh(CYL(0.03, 0.038, 0.85 + (t >= 3 ? 0.22 : 0), 5), dark, 0, 0.32, 0));
    if (t <= 2) {
      weapon.add(mesh(BOX(0.32, 0.22, 0.11), bladeMat, 0, 0.72, 0.02));
    } else {
      weapon.add(mesh(BOX(0.44 + (t - 3) * 0.08, 0.3, 0.11), bladeMat, 0.04, 0.76, 0.02));
      weapon.add(mesh(BOX(0.13, 0.4, 0.09), trim, 0.25, 0.76, 0.02));
    }
    if (t >= 4) weapon.add(mesh(SPH(0.08, 5, 3), trim, 0, 0.9, 0.05));
  }
  if (armoryLvl >= ARMORY_GUN_LEVEL && addLibraryGun()) return g;
  weapon.rotation.z = -0.25;
  g.add(weapon);
  return g;
}

/* =========================================================================
 * Props
 * ========================================================================= */
export function buildProp(kind, palette = {}) {
  const g = new THREE.Group();
  if (buildModelProp(kind, g, palette)) return g;
  const wood = mat('#4b3a2c');
  const metal = mat('#5c6268');
  const dark = mat('#212126');
  switch (kind) {
    case 'table':
      g.add(mesh(BOX(1.9, 0.1, 0.9), wood, 0, 0.76, 0));
      g.add(mesh(BOX(1.7, 0.06, 0.16), metal, 0, 0.3, 0));
      for (const [x, z] of [[-0.85, -0.36], [0.85, -0.36], [-0.85, 0.36], [0.85, 0.36]]) {
        g.add(mesh(BOX(0.09, 0.75, 0.09), metal, x, 0.38, z));
      }
      break;
    case 'chair':
      g.add(mesh(BOX(0.46, 0.08, 0.46), wood, 0, 0.44, 0));
      g.add(mesh(BOX(0.46, 0.5, 0.07), wood, 0, 0.7, -0.2));
      for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
        g.add(mesh(BOX(0.06, 0.44, 0.06), dark, x, 0.22, z));
      }
      break;
    case 'locker':
      g.add(mesh(BOX(0.9, 1.9, 0.5), mat('#3e4a4a'), 0, 0.95, 0));
      g.add(mesh(BOX(0.86, 0.03, 0.52), dark, 0, 1.38, 0));
      for (let i = 0; i < 3; i++) g.add(mesh(BOX(0.5, 0.02, 0.02), dark, 0, 0.6 + i * 0.2, 0.26));
      g.add(mesh(BOX(0.05, 0.2, 0.06), metal, 0.35, 0.95, 0.27));
      break;
    case 'barrel':
      g.add(mesh(CYL(0.32, 0.36, 0.95, 8), mat('#5d4a32'), 0, 0.48, 0));
      g.add(mesh(TORUS(0.34, 0.03, 10), dark, 0, 0.7, 0));
      g.add(mesh(TORUS(0.34, 0.03, 10), dark, 0, 0.28, 0));
      break;
    case 'crate':
      g.add(mesh(BOX(0.8, 0.8, 0.8), wood, 0, 0.4, 0));
      g.add(mesh(BOX(0.84, 0.06, 0.84), dark, 0, 0.77, 0));
      g.add(mesh(BOX(0.84, 0.06, 0.84), dark, 0, 0.03, 0));
      break;
    case 'plant':
      g.add(mesh(CYL(0.18, 0.24, 0.34, 7), mat('#6a4a38'), 0, 0.17, 0));
      for (let i = 0; i < 5; i++) {
        const leaf = mesh(CONE(0.1, 0.7, 4), mat('#3c5a3a'), Math.sin(i * 2.1) * 0.12, 0.62, Math.cos(i * 2.1) * 0.12);
        leaf.rotation.z = Math.sin(i * 2.1) * 0.5;
        leaf.rotation.x = Math.cos(i * 2.1) * 0.4;
        g.add(leaf);
      }
      break;
    case 'poster': {
      const tex = posterTexture(palette.variant || 'map');
      const m = new THREE.MeshLambertMaterial({ map: tex });
      const p = new THREE.Mesh(PLANE(0.9, 1.1), m);
      p.position.y = 1.7;
      g.add(p);
      break;
    }
    case 'lamp': {
      const box = mesh(BOX(0.5, 0.08, 0.16), dark, 0, 2.55, 0);
      g.add(box);
      const panel = mesh(BOX(0.44, 0.04, 0.13), mat(palette.light || '#ffe1a8', { emissive: palette.light || '#ffe1a8', emissiveIntensity: 1.6 }), 0, 2.5, 0);
      g.add(panel);
      g.userData.lightPanel = panel;
      break;
    }
    case 'sink':
      g.add(mesh(BOX(0.9, 0.18, 0.6), mat('#b9bdb8'), 0, 0.88, 0));
      g.add(mesh(BOX(0.1, 0.5, 0.1), metal, 0, 1.1, -0.22));
      g.add(mesh(CYL(0.24, 0.2, 0.9, 7), mat('#b9bdb8'), 0, 0.45, 0.08));
      break;
    case 'vending':
      g.add(mesh(BOX(1.0, 1.95, 0.6), mat('#3a4450'), 0, 0.98, 0));
      g.add(mesh(BOX(0.78, 1.2, 0.04), mat('#7fd0e8', { emissive: '#4a90a8', emissiveIntensity: 0.7 }), 0, 1.4, 0.32));
      for (let i = 0; i < 3; i++) g.add(mesh(BOX(0.7, 0.04, 0.02), dark, 0, 1.0 + i * 0.22, 0.35));
      break;
    case 'stairs': {
      for (let i = 0; i < 5; i++) {
        g.add(mesh(BOX(2.0, 0.16, 0.4), mat('#4a4640'), 0, 0.08 + i * 0.16, i * 0.4));
      }
      g.add(mesh(BOX(0.08, 0.9, 2.1), metal, -0.96, 0.6, 0.8));
      g.add(mesh(BOX(0.08, 0.9, 2.1), metal, 0.96, 0.6, 0.8));
      break;
    }
    case 'window': {
      const frame = mesh(BOX(1.6, 1.5, 0.12), dark, 0, 1.7, 0);
      g.add(frame);
      const glass = mesh(PLANE(1.36, 1.26), mat(palette.light || '#4a6a8a', { emissive: '#1e3348', emissiveIntensity: 0.6 }), 0, 1.7, 0.08);
      g.add(glass);
      g.add(mesh(BOX(0.06, 1.3, 0.05), dark, 0, 1.7, 0.1));
      break;
    }
    case 'scrap': {
      for (let i = 0; i < 4; i++) {
        const bit = mesh(BOX(0.3 - i * 0.04, 0.05, 0.22), metal, Math.sin(i * 2.3) * 0.18, 0.06 + i * 0.05, Math.cos(i * 1.7) * 0.18);
        bit.rotation.y = i * 1.2;
        bit.rotation.z = 0.2 * (i % 2 ? 1 : -1);
        g.add(bit);
      }
      const glint = mesh(SPH(0.05, 4, 3), mat('#e8d9a0', { emissive: '#e8c46a', emissiveIntensity: 1.4 }), 0.1, 0.28, 0.06);
      g.add(glint);
      g.userData.glint = glint;
      break;
    }
    case 'blood': {
      const p = new THREE.Mesh(new THREE.CircleGeometry(0.7, 7), new THREE.MeshBasicMaterial({ color: '#3d0f0c', transparent: true, opacity: 0.75, depthWrite: false }));
      p.rotation.x = -Math.PI / 2;
      p.position.y = 0.012;
      g.add(p);
      break;
    }
    case 'counter':
      g.add(mesh(BOX(2.4, 0.9, 0.7), mat('#4a4038'), 0, 0.45, 0));
      g.add(mesh(BOX(2.5, 0.08, 0.8), mat('#8a8378'), 0, 0.94, 0));
      break;
    default:
      g.add(mesh(BOX(0.5, 0.5, 0.5), wood, 0, 0.25, 0));
  }
  return g;
}

/* =========================================================================
 * Imported high-detail models (GLB)
 * These wrappers keep the same interface as Character / MonsterRig so the
 * player, survivor AI and monster AI code stays unchanged. Every builder
 * above only uses these when the matching model has loaded.
 * ========================================================================= */
// One real figure per role: Grab3D humans (CC0, rigged walk/run, decimated +
// painted scars/tattoos) plus the Gorgehold Scout for Ellis. `size` shapes the
// body: [width, height, depth] — fit, lean or hulking.
const SURVIVOR_MODEL = {
  mara: { key: 'char:mara', size: [0.97, 0.98, 0.97] },      // knit sweater, jeans, 1.62 m
  ellis: { key: 'char:ellis', size: [1.03, 1.0, 1.03] },      // hard hat, hi-vis vest, builder 1.82 m
  ivo: { key: 'char:ivo', size: [0.94, 1.0, 0.94] },          // long dark hair, leather, lean 1.80 m
  sable: { key: 'char:sable', size: [1.0, 1.0, 1.0] },        // combat medic, fit 1.70 m
  juno: { key: 'char:juno', size: [1.03, 1.0, 1.03] },        // black tank, tool belt, fit 1.70 m
  theo: { key: 'char:theo', size: [1.13, 1.03, 1.13] },       // grey moustache, overalls, hulking 1.85 m
  vera: { key: 'char:vera', size: [0.95, 1.0, 0.95] },        // flight jacket, lean 1.72 m
  bram: { key: 'char:bram', size: [1.09, 1.01, 1.09] },       // white beard, rain jacket, stocky 1.78 m
  nia: { key: 'char:nia', size: [0.94, 0.95, 0.94] },         // athlete, light 1.63 m
  kestrel: { key: 'char:kestrel', size: [1.0, 1.04, 1.0] },    // researcher: grey curls, glasses, teal knit, white lab coat 1.72 m
  // Shawn, Tiff, Jess and Wayne use real human figures with faces and clothes
  // (CC0 Grab3D rigs). Shawn and Tiff have their own figures, Wayne's cursed
  // techwear figure is its own model (char:cursed) so it is no longer shared
  // with Kestrel, and Jess keeps the tinted Sable figure. The earlier original
  // low-poly skinned models stay as fallback in SURVIVOR_MODEL_FALLBACK.
  shawn: { key: 'char:broker', size: [0.98, 1.03, 0.98] },     // broker: navy pinstripe three-piece suit, dark slick hair, beard 1.85 m
  tiff: { key: 'char:bruiser', size: [1.0, 1.01, 0.98] },      // bruiser: high ponytail, indigo shinobi gi, red sash 1.70 m
  jess: { key: 'char:sable', size: [1.0, 1.0, 1.0], tint: { hue: 0.47, sat: 0.45, light: 0.02 } },     // guardian: combat uniform, teal tone
  wayne: { key: 'char:cursed', size: [0.97, 1.01, 0.97], tint: { hue: 0.53, sat: 0.42, light: 0.03 } } // cursed: tall lean figure, cold cyan tone
};

// Fallback for the four newer survivors: the original low-poly skinned GLBs
// built for Haunte Hall, used only if the human GLB is missing or fails to load.
const SURVIVOR_MODEL_FALLBACK = {
  shawn: { key: 'char:shawn', size: [0.92, 0.92, 0.92] },
  tiff: { key: 'char:tiff', size: [0.96, 0.96, 0.96] },
  jess: { key: 'char:jess', size: [0.95, 0.95, 0.95] },
  wayne: { key: 'char:wayne', size: [0.94, 0.94, 0.94] }
};

const MONSTER_MODEL = {
  stalker: { key: 'mon:stalker' },
  brute: { key: 'mon:brute' },
  phantom: { key: 'mon:phantom', ghost: true },
  screamer: { key: 'mon:screamer' },
  butcher: { key: 'mon:butcher' },
  nightmare: { key: 'mon:nightmare', size: [1.6, 2.7, 1.6] }
};

function applyColorShift(root, tint) {
  const hue = ((Number(tint?.hue) || 0) % 1 + 1) % 1;
  const sat = Math.min(0.5, Math.abs(Number(tint?.sat) || 0) * 0.7);
  const light = Math.max(0.6, Math.min(0.85, 0.75 + (Number(tint?.light) || 0)));
  ModelLibrary.tint(root, (m) => {
    const n = (m.name || '').toLowerCase();
    if (/lamp|warn|ember|glow|eye/.test(n)) return;
    if (!m.color) return;
    if (m.map) {
      // Textured GLB figures have a white base colour. Multiply it with a
      // restrained HSL tint so the shared atlas takes the survivor's hue
      // without washing out the painted detail.
      m.color.multiply(new THREE.Color().setHSL(hue, sat, light));
    } else {
      m.color.offsetHSL(tint.hue || 0, tint.sat || 0, tint.light || 0);
    }
    m.needsUpdate = true;
  });
}

const mottledGeo = new WeakSet();

/** Add cheap per-vertex mottling so untextured monster skins are not flat. */
function mottleMonster(root) {
  root.traverse((o) => {
    if (!o.isMesh && !o.isSkinnedMesh) return;
    const geo = o.geometry;
    if (!geo || mottledGeo.has(geo)) return;
    mottledGeo.add(geo);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => m && m.map)) return; // textured skins keep their atlas
    const pos = geo.getAttribute('position');
    if (!pos) return;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
      const grain = h - Math.floor(h);
      const patch = Math.sin(x * 2.1 + 0.7) * Math.sin(y * 1.7 + 1.3) * Math.sin(z * 2.3 + 2.1);
      const v = 0.78 + grain * 0.3 + patch * 0.12;
      colors[i * 3] = v;
      colors[i * 3 + 1] = v * (0.93 + grain * 0.09);
      colors[i * 3 + 2] = v * (0.88 + grain * 0.12);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    for (const m of mats) if (m) { m.vertexColors = true; m.needsUpdate = true; }
  });
}

function tintMonsterMaterial(m, def) {
  // Textured models keep their own atlas colours and emissive map.
  if (m.map) return;
  const n = (m.name || '').toLowerCase();
  const glow = new THREE.Color(def.colors.glow);
  const eyes = new THREE.Color(def.colors.eyes);
  const body = new THREE.Color(def.colors.body);
  if (/lamp|warn|ember|glow|eye|bio/.test(n)) {
    if (m.color) m.color.copy(eyes);
    if (m.emissive) { m.emissive.copy(glow); m.emissiveIntensity = 2.0; }
    return;
  }
  if (m.color) {
    m.color.lerp(body, 0.6);
    if (/rubber|black|dark|sole/.test(n)) m.color.multiplyScalar(0.45);
  }
  if (m.emissive) { m.emissive.copy(new THREE.Color(def.colors.dark)); m.emissiveIntensity = 0.3; }
}

/* ---------- character surface detail (fabric weave, leather grain, skin pores, brushed metal) ---------- */
const charDetailCache = new Map();

function characterDetailTexture(kind) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  if (charDetailCache.has(kind)) return charDetailCache.get(kind);
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext && c.getContext('2d');
  if (!ctx) return null;
  const rnd = (i) => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  ctx.fillStyle = '#e6e6e6';
  ctx.fillRect(0, 0, size, size);
  if (kind === 'cloth') {
    for (let y = 0; y < size; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.12)';
      ctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 2) {
      ctx.fillStyle = x % 4 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.07)';
      ctx.fillRect(x, 0, 1, size);
    }
    for (let i = 0; i < 280; i++) {
      ctx.fillStyle = `rgba(0,0,0,${(0.04 + rnd(i) * 0.08).toFixed(3)})`;
      ctx.fillRect(rnd(i + 10) * size, rnd(i + 20) * size, 1, 2 + Math.floor(rnd(i + 30) * 2));
    }
  } else if (kind === 'leather') {
    for (let i = 0; i < 460; i++) {
      ctx.fillStyle = `rgba(0,0,0,${(0.05 + rnd(i) * 0.12).toFixed(3)})`;
      ctx.fillRect(rnd(i + 10) * size, rnd(i + 20) * size, 1 + Math.floor(rnd(i + 30) * 2), 1);
    }
    for (let i = 0; i < 34; i++) {
      let x = rnd(i + 50) * size, y = rnd(i + 60) * size;
      ctx.strokeStyle = `rgba(0,0,0,${(0.12 + rnd(i + 70) * 0.12).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rnd(i * 7 + k + 80) - 0.5) * 16; y += (rnd(i * 7 + k + 90) - 0.5) * 16; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const gx = rnd(i + 100) * size, gy = rnd(i + 110) * size;
      const g = ctx.createRadialGradient(gx, gy, 1, gx, gy, 22);
      g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    }
  } else if (kind === 'skin') {
    for (let i = 0; i < 1000; i++) {
      ctx.fillStyle = `rgba(0,0,0,${(0.025 + rnd(i) * 0.04).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(rnd(i + 10) * size, rnd(i + 20) * size, 0.6 + rnd(i + 30) * 0.9, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 26; i++) {
      const x = rnd(i + 40) * size, y = rnd(i + 50) * size;
      ctx.strokeStyle = 'rgba(0,0,0,0.07)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 12, y + (rnd(i + 60) - 0.5) * 10, x + 24, y + (rnd(i + 70) - 0.5) * 16);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = i % 3 ? 'rgba(0,0,0,0.11)' : 'rgba(255,255,255,0.20)';
      ctx.fillRect(rnd(i + 10) * size, rnd(i + 20) * size, 4 + rnd(i + 30) * 18, 1);
    }
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(0,0,0,${(0.05 + rnd(i + 40) * 0.1).toFixed(3)})`;
      ctx.fillRect(rnd(i + 50) * size, rnd(i + 60) * size, 1, 1 + rnd(i + 70) * 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(kind === 'skin' ? 2 : 3, kind === 'skin' ? 2 : 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  charDetailCache.set(kind, tex);
  return tex;
}

function characterSurfaceKind(name, def) {
  const n = `${name || ''} ${def?.role || ''}`.toLowerCase();
  if (/skin|face|head|hand|arm|leg/.test(n)) return 'skin';
  if (/hair|beard|brow|lash/.test(n)) return 'cloth';
  if (/boot|shoe|belt|leather|holster|strap|pouch|glove/.test(n)) return 'leather';
  if (/metal|armor|armour|helmet|hardhat|buckle|rivet|chain/.test(n)) return 'metal';
  return 'cloth';
}

/** Sharpen the playable figure: crisp atlas sampling, cloth/leather/skin/metal relief and a soft sheen. */
function enhanceCharacterMaterials(model, def) {
  const cache = new Map();
  model.traverse((o) => {
    if (!o.isMesh && !o.isSkinnedMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map((src) => {
      if (!src || !src.color) return src;
      let m = cache.get(src);
      if (m) return m;
      m = src.clone();
      const kind = characterSurfaceKind(src.name, def);
      if (m.map) {
        // Keep the painted atlas as the base colour and make it sample sharply at every distance.
        m.map.anisotropy = 8;
        m.map.colorSpace = THREE.SRGBColorSpace;
        m.map.magFilter = THREE.LinearFilter;
        m.map.minFilter = THREE.LinearMipmapLinearFilter;
        m.map.needsUpdate = true;
      }
      const detail = characterDetailTexture(kind);
      if (detail) {
        if (!m.map) m.map = detail;
        m.bumpMap = detail;
        m.bumpScale = kind === 'skin' ? 0.006 : kind === 'leather' ? 0.014 : kind === 'metal' ? 0.008 : 0.018;
      }
      if (m.isMeshStandardMaterial) {
        m.roughness = kind === 'metal' ? 0.5 : kind === 'leather' ? 0.62 : kind === 'skin' ? 0.68 : 0.86;
        m.metalness = Math.min(0.3, m.metalness ?? 0.05);
      }
      if ('shininess' in m) m.shininess = kind === 'skin' ? 22 : 10;
      m.needsUpdate = true;
      cache.set(src, m);
      return m;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
    o.castShadow = true;
    o.receiveShadow = true;
  });
}

/** Survivor driven by a GLB model (one-shot clips, walk/run, sleep and death). */
class GLBCharacter {
  constructor(def, model, key, opts = {}) {
    this.group = new THREE.Group();
    this.parts = {};
    this.anim = 'idle';
    this.speed = 0;
    this.attackT = 0;
    this.deadT = 0;
    this.phase = Math.random() * 6;
    this.opts = opts;
    this.rig = new THREE.Group();
    this.rig.add(model);
    this.group.add(this.rig);
    try { enhanceCharacterMaterials(model, def); } catch { /* material polish must never block a match */ }
    // Hand bones let the player hold the equipped weapon in the palm.
    this.hands = findHandBones(model);
    // Animation state machine + procedural pose layer (see AnimationSystem.js).
    this.animator = new CharacterAnimator();
    this.injured = false;
    this.poseBones = {};
    const boneByName = {};
    model.traverse((o) => { if (o.isBone) boneByName[o.name] = o; });
    for (const name of POSE_BONE_NAMES) {
      const bone = (POSE_BONE_ALIASES[name] || [name]).map((n) => boneByName[n]).find(Boolean);
      if (bone) this.poseBones[name] = bone;
    }
    this._poseBase = new Map();
    this._poseWeight = 0;
    this._poseName = null;
    this._poseEuler = new THREE.Euler();
    this._events = [];
    // Body length along the lying axis, so sleepers fit on a bed.
    const bodyBox = new THREE.Box3().setFromObject(model);
    const bodyH = bodyBox.isEmpty() ? 1.7 : bodyBox.getSize(new THREE.Vector3()).y;
    this.sleepZ = clamp(bodyH, 1.4, 2.0) * 0.5;
    const entry = ModelLibrary.entry(key);
    this.clips = entry?.clips || [];
    // A model with LOD levels needs one mixer per level so the simplified
    // mesh keeps animating when the camera is far away.
    this.lod = null;
    model.traverse((o) => { if (!this.lod && o.isLOD) this.lod = o; });
    this.tracks = [];
    this._mode = null;
    if (this.lod) for (const lvl of this.lod.levels) this._addTrack(lvl.object);
    else this._addTrack(model);
    this.mixer = this.tracks[0]?.mixer || null;
    this.actions = this.tracks[0]?.actions || {};
    this.hero = Boolean(this.actions.walk || this.actions.run);
    this._loop('idle', 1);
  }

  _addTrack(root) {
    if (!root || !this.clips.length) return null;
    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of this.clips) {
      const act = mixer.clipAction(clip);
      actions[clip.name] = act;
      // Canonical lowercase alias, so Idle/Walk/Run/Attack/Roar/Die packs work too.
      const canon = String(clip.name || '').toLowerCase();
      if (canon && !actions[canon]) actions[canon] = act;
    }
    const track = { root, mixer, actions, current: null };
    this.tracks.push(track);
    return track;
  }

  _startOn(track, name, timeScale, once, fade = 0.18) {
    const a = track.actions[name];
    if (!a) return false;
    a.timeScale = timeScale;
    if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    else { a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; }
    if (track.current === a && !once) return true;
    a.reset().play();
    if (track.current && track.current !== a) a.crossFadeFrom(track.current, fade, false);
    track.current = a;
    return true;
  }

  _loop(name, timeScale = 1) {
    if (!this.tracks.some((t) => t.actions[name])) return false;
    this._mode = { name, timeScale, once: false };
    for (const track of this.tracks) this._startOn(track, name, timeScale, false);
    return true;
  }

  _once(names, timeScale = 1) {
    let played = null;
    for (const track of this.tracks) {
      for (const name of names) {
        if (!track.actions[name]) continue;
        if (!played) played = name;
        this._startOn(track, name, timeScale, true, 0.1);
        break;
      }
    }
    if (played) this._mode = { name: played, timeScale, once: true };
    return Boolean(played);
  }

  _loopFor(state) {
    if (state === 'run') return this.hero ? this._loop('run', 1.1) : this._loop('arm-swing', 1.65);
    if (state === 'walk') return this.hero ? this._loop('walk', 1.05) : this._loop('arm-swing', 1.15);
    if (state === 'build' || state === 'repair' || state === 'collect') {
      return this.hero ? (this._loop('grasp', 1.3) || this._loop('attack', 0.9)) : this._loop('arm-swing', 1.35);
    }
    return this._loop('idle', 1);
  }

  /** New animation API: looping state by name (accepts the brief aliases). */
  setState(name, opts = {}) {
    const id = resolveAnimName(name);
    if (!id) return false;
    if (id === 'respawn' || (id === 'idle' && this.animator.dead)) this.resetDeath();
    const def = ANIM_STATES[id];
    if (def.upper && def.loop !== false) return this.animator.setOverlay(id, opts);
    return this.animator.setBase(id, opts);
  }

  /** One-shot animation state by name. */
  trigger(name, opts = {}) {
    const id = resolveAnimName(name);
    if (!id) return false;
    if (id === 'respawn' && this.animator.dead) this.resetDeath();
    return this.animator.trigger(id, opts);
  }

  /** Clear a looping upper-body overlay (aim, read, talk...). */
  clearOverlay(name = null) { return this.animator.clearOverlay(name); }

  /** Injured flag switches the locomotion set (limp / injured run). */
  setInjured(on) {
    this.injured = Boolean(on);
    this.animator.injured = this.injured;
    return this.injured;
  }

  /** Directional damage reaction. dir is the attacker angle relative to this character's facing. */
  hurt(dir = 0, part = 'torso', opts = {}) {
    this.resetSleepPose?.();
    return this.animator.hurt(dir, part, opts);
  }

  resetDeath() {
    this.animator.dead = false;
    this.deadT = 0;
    this.animator.releaseBase();
    if (this.animator.base === 'death') this.animator.base = 'idle';
  }

  resetSleepPose() { /* placeholder kept for subclasses */ }

  /** Events from the last update (footsteps, fire, impact, reload, use...). */
  consumeEvents() {
    const out = this._events;
    this._events = [];
    return out;
  }

  /**
   * Hold an explicit looping state (strapped, dragged, downed, victory_group...) or a one-shot.
   * Chapter 6 and cutscenes use this; setAnim() keeps the legacy AI names working.
   */
  setBase(name, opts = {}) {
    const id = resolveAnimName(name);
    if (!id) return false;
    const ok = this.animator.setBase(id, opts);
    if (ok) this.anim = id;
    return ok;
  }

  releaseBase() { this.animator.releaseBase(); }

  /** Legacy API used by AI and older modes. Maps to the animator. */
  setAnim(name) {
    const was = this.anim;
    this.anim = name;
    const id = LEGACY_ANIM[name] || resolveAnimName(name);
    if (!id) return;
    if (name === 'attack') {
      if (was !== 'attack') this.animator.trigger(id, { force: true });
      return;
    }
    if (name === 'dead' || id === 'death') {
      if (was !== 'dead') this.animator.setBase('death', { force: true });
      return;
    }
    if (name === 'sleep' || name === 'hide') { this.animator.setBase(id, { force: was !== name }); return; }
    if (name === 'build' || name === 'repair' || name === 'collect') { this.animator.setBase(id, { force: was !== name }); return; }
    if (was === 'attack' || was === 'dead') this.animator.clearOverlay();
    const def = ANIM_STATES[id];
    if (def?.upper && def.loop !== false) { this.animator.setOverlay(id); return; }
    // Walking / running / idle must not clear the Chapter 6 drag flag.
    const drag = this.animator.dragging;
    this.animator.setBase(id);
    if (drag) this.animator.dragging = true;
  }

  _capturePoseBase() {
    for (const name of POSE_BONE_NAMES) {
      const b = this.poseBones[name];
      if (b) this._poseBase.set(b, b.quaternion.clone());
    }
  }

  /** Blend the current state's bone offsets over the mixer result. */
  _applyPose(dt, effDef) {
    const target = effDef?.pose && POSES[effDef.pose] ? effDef.pose : null;
    if (target !== this._poseName) {
      if (target && this._poseWeight > 0.4) this._poseWeight = 0.4;
      this._poseName = target;
    }
    const k = damp(target ? 14 : 9, dt);
    this._poseWeight += ((target ? 1 : 0) - this._poseWeight) * k;
    const w = clamp(this._poseWeight, 0, 1);
    const pose = target ? POSES[target] : null;
    const wob = effDef?.wobble ? Math.sin(this.phase * 5.6) * 0.05 : 0;
    for (const name of POSE_BONE_NAMES) {
      const bone = this.poseBones[name];
      const base = bone ? this._poseBase.get(bone) : null;
      if (!bone || !base) continue;
      const off = pose?.[name];
      if (!off || w < 0.004) { bone.quaternion.copy(base); continue; }
      const wobX = wob && (name === 'Spine01' || name === 'Head' || name === 'RightArm' || name === 'LeftArm') ? wob : 0;
      this._poseEuler.set(
        ((off[0] + wobX * 40) * Math.PI) / 180,
        (off[1] * Math.PI) / 180,
        (off[2] * Math.PI) / 180
      );
      _tmpPoseQ.setFromEuler(this._poseEuler);
      _tmpPoseQ.premultiply(base); // offset is applied in the bone's local frame
      bone.quaternion.copy(base).slerp(_tmpPoseQ, w);
    }
  }

  update(dt) {
    const an = this.animator;
    this.phase += dt * (3.0 + Math.abs(this.speed) * 2.2);
    // A lazily loaded LOD1 arrives later: give it a mixer that copies the
    // clip that is playing now.
    if (this.clips.length && this.lod && this.lod.levels.length > this.tracks.length) {
      for (let i = this.tracks.length; i < this.lod.levels.length; i++) {
        const track = this._addTrack(this.lod.levels[i].object);
        if (track && this._mode) this._startOn(track, this._mode.name, this._mode.timeScale, this._mode.once, 0);
      }
    }
    for (const track of this.tracks) track.mixer.update(dt);
    this._capturePoseBase();
    const evs = an.update(dt, { speed: Math.abs(this.speed), sprinting: Math.abs(this.speed) > 4.2 });
    this._events = evs.filter((e) => typeof e === 'string');
    const base = an.base;
    const state = an.current();
    const effDef = an.effectiveDef();
    const bodyDef = ANIM_STATES[an.oneShot ? an.oneShot.name : base] || ANIM_STATES.idle;

    // ---- base clip ----
    const moving = !an.oneShot && !an.overlay && MOVE_CLIP_STATES.has(base) && Math.abs(this.speed) > 0.15;
    if (state === 'sleep') {
      this._loop('idle', 0.4);
    } else if (state === 'death') {
      this.deadT = Math.min(1, this.deadT + dt * 2.2);
      this._loop('idle', 0.4);
    } else if (base === 'hide' && !an.oneShot) {
      this._loop('idle', 0.5);
    } else if (base === 'crawl' || base === 'crawl_injured' || base === 'crawl_away' || base === 'crawl_downed') {
      this._loop('idle', 2.2);
    } else if (moving) {
      const clip = RUN_CLIP_STATES.has(base) ? 'run' : 'walk';
      let rate;
      if (clip === 'run') rate = clamp(Math.abs(this.speed) / 4.6, 0.55, 1.7);
      else if (base === 'sneak' || base === 'drag' || base === 'drag_injured' || base === 'drag_resist') rate = clamp(Math.abs(this.speed) / 1.25, 0.45, 1.5);
      else rate = clamp(Math.abs(this.speed) / 1.55, 0.45, 1.8);
      if (base === 'backpedal') rate = -Math.abs(rate);
      if (!this._loop(clip, rate)) this._loop('arm-swing', Math.abs(rate) * 1.2);
    } else if (!an.overlay) {
      this._loop('idle', 1);
    }

    // ---- rig offsets ----
    const rig = stateRig(bodyDef);
    let rigX = rig.x, rigY = rig.y, rigZ = rig.z, rigPosY = rig.py, rigPosZ = rig.pz;
    if (state === 'death') {
      rigX = -Math.PI / 2 * this.deadT; rigY = 0.2 * this.deadT; rigZ = 0; rigPosY = 0; rigPosZ = 0;
    } else if (state === 'sleep') {
      rigX = -Math.PI / 2; rigY = 0.7; rigPosY = 0; rigPosZ = this.sleepZ;
    } else {
      if (moving) {
        const swing = clamp(Math.abs(this.speed) / 3.2, 0.3, 1.2);
        const runClip = RUN_CLIP_STATES.has(base);
        if (!bodyDef.rig?.x) rigX += runClip ? 0.13 : 0.05;
        rigZ += Math.sin(this.phase) * 0.035 * swing;
        if (!this.hero) rigY += Math.abs(Math.sin(this.phase)) * 0.045 * swing;
      } else if (base === 'idle' && !an.oneShot) {
        const b = Math.sin(this.phase * 0.5) * 0.5 + 0.5;
        if (!this.hero) rigY += b * 0.012;
      }
      if (effDef?.wobble) rigZ += Math.sin(this.phase * 5.2) * 0.03;
      if (an.hitT < 0.42 && state.startsWith('hit_')) {
        const tilt = hitRigTilt(an.hitSide, an.hitPart);
        const f = 1 - an.hitT / 0.42;
        rigX += tilt.x * f; rigZ += tilt.z * f;
      }
    }
    const falling = state === 'death' || state === 'sleep';
    const k = damp(12, dt);
    this.rig.position.y = lerp(this.rig.position.y, rigPosY, falling ? damp(8, dt) : k);
    this.rig.position.z = lerp(this.rig.position.z, rigPosZ, falling ? damp(8, dt) : k);
    this.rig.rotation.x = lerp(this.rig.rotation.x, rigX, falling ? damp(8, dt) : damp(9, dt));
    this.rig.rotation.y = lerp(this.rig.rotation.y, rigY, k);
    this.rig.rotation.z = lerp(this.rig.rotation.z, rigZ, k);
    this._applyPose(dt, effDef);
  }

  dispose() { this.group.removeFromParent(); }
}

/** Monster driven by a GLB model (attack, roar, death, ghost float, glow ring). */
class GLBMonsterRig {
  constructor(def, model, key, spec = {}) {
    this.def = def;
    this.spec = spec;
    this.group = new THREE.Group();
    this.parts = {};
    this.anim = 'idle';
    this.speed = 0;
    this.attackT = 0;
    this.deadT = 0;
    this.phase = Math.random() * 6;
    this._lastAnim = 'idle';
    this.group.scale.setScalar(def.stats.scale || 1);
    const c = def.colors;
    this.rig = new THREE.Group();
    this.rig.add(model);
    this.group.add(this.rig);
    const ring = mesh(TORUS(0.55, 0.055, 14), mat(c.glow, { emissive: c.glow, emissiveIntensity: 2.2, opacity: 0.8 }), 0, 0.06, 0);
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);
    this.parts.ring = ring;
    const core = mesh(SPH(0.12, 6, 4), mat(c.glow, { emissive: c.glow, emissiveIntensity: 1.7, opacity: 0.4 }), 0, 1.05, 0);
    this.rig.add(core);
    this.parts.core = core;
    const entry = ModelLibrary.entry(key);
    const clips = entry?.clips || [];
    this.mixer = clips.length ? new THREE.AnimationMixer(model) : null;
    this.actions = {};
    this.current = null;
    if (this.mixer) {
      for (const clip of clips) {
        const act = this.mixer.clipAction(clip);
        this.actions[clip.name] = act;
        const canon = String(clip.name || '').toLowerCase();
        if (canon && !this.actions[canon]) this.actions[canon] = act;
      }
    }
    this._loop('idle', 1);
  }

  _loop(name, timeScale = 1) {
    const a = this.actions[name];
    if (!a) return false;
    a.timeScale = timeScale;
    if (this.current === a) return true;
    a.setLoop(THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = false;
    a.reset().play();
    if (this.current) a.crossFadeFrom(this.current, 0.18, false);
    this.current = a;
    return true;
  }

  _once(names, timeScale = 1) {
    for (const name of names) {
      const a = this.actions[name];
      if (!a) continue;
      a.timeScale = timeScale;
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      a.reset().play();
      if (this.current && this.current !== a) a.crossFadeFrom(this.current, 0.1, false);
      this.current = a;
      return true;
    }
    return false;
  }

  _animChanged(t) {
    if (t === 'attack') this._once(['attack', 'weapon-raise', 'arm-swing', 'grasp'], 2.4);
    else if (t === 'roar') this._once(['roar', 'weapon-raise', 'arm-swing', 'head-turn'], 1.2);
    else if (t === 'dead') { if (this.actions.die) this._once(['die', 'death'], 1.0); }
    else if (t === 'walk' || t === 'run') { /* set in update */ }
    else if (this.actions[t]) this._loop(t, 1);
  }

  setAnim(name) {
    if (name === 'attack' && this.anim !== 'attack') this.attackT = 0.001;
    this.anim = name;
  }

  update(dt) {
    const t = this.anim;
    if (t !== this._lastAnim) { this._lastAnim = t; this._animChanged(t); }
    this.phase += dt * (2.2 + this.speed * 2.0);
    if (this.mixer) this.mixer.update(dt);
    const moving = this.speed > 0.1 && (t === 'walk' || t === 'run');
    const p = this.phase;
    let rigX = 0, rigY = 0, rigZ = 0;
    if (t === 'dead') {
      this.deadT = Math.min(1, this.deadT + dt * 1.8);
      rigZ = this.deadT * 1.4; rigY = -0.1 * this.deadT; rigX = 0.3 * this.deadT;
      if (!this.actions.die) this._loop('idle', 0.4);
    } else if (t === 'attack') {
      this.attackT = Math.min(1, this.attackT + dt * 3.4);
      const a = Math.sin(this.attackT * Math.PI);
      rigX = 0.16 + 0.22 * a; rigY = 0.04 * a;
    } else if (t === 'roar') {
      rigX = -0.16; rigY = 0.05 * Math.abs(Math.sin(p * 5)); rigZ = Math.sin(p * 8) * 0.03;
    } else if (moving) {
      if (this.actions.run || this.actions.walk) this._loop(t === 'run' ? 'run' : 'walk', 1.05);
      else this._loop('arm-swing', t === 'run' ? 1.75 : 1.2);
      rigX = t === 'run' ? 0.18 : 0.11;
      rigZ = Math.sin(p) * 0.045;
      rigY = Math.abs(Math.sin(p)) * 0.055;
    } else {
      this._loop('idle', 1);
      rigX = 0.03; rigY = Math.sin(p * 0.55) * 0.015;
    }
    if (this.spec.ghost) {
      rigY += 0.25 + Math.sin(p * 0.9) * 0.12;
      rigX = Math.sin(p * 0.6) * 0.06;
      rigZ = Math.sin(p * 0.8) * 0.05;
    }
    const k = damp(10, dt);
    this.rig.position.y = lerp(this.rig.position.y, rigY, k);
    this.rig.rotation.x = lerp(this.rig.rotation.x, rigX, k);
    this.rig.rotation.z = lerp(this.rig.rotation.z, rigZ, k);
    if (this.parts.ring) this.parts.ring.scale.setScalar(1 + Math.sin(p * 1.4) * 0.06);
    if (this.parts.core) this.parts.core.material.emissiveIntensity = 1.4 + Math.sin(p * 2.4) * 0.5;
  }

  dispose() { this.group.removeFromParent(); }
}

/* --------------------- GLB-backed structures --------------------- */
const TIER_ACCENT = ['#7fae6a', '#e8a743', '#8fd6b8', '#e8cf8d', '#b8a0ff'];

function buildModelStructure(kind, v, g, extras, h, variant = kind) {
  const accent = TIER_ACCENT[v - 1];
  const accentMat = mat(accent, { emissive: accent, emissiveIntensity: 0.55 });
  const glowMat = mat(h.glowColor, { emissive: h.glowColor, emissiveIntensity: 2.0 });

  if (kind === 'bed') {
    const m = ModelLibrary.get('struct:bed', { lod: true });
    if (!m) return false;
    const info = ModelLibrary.fit(m, { w: 1.42, h: 1.5, d: 2.02 });
    if (!info) return false;
    g.add(m);
    const W = info.size.x, H = info.size.y, D = info.size.z;
    extras.bedTop = { x: 0, y: Math.min(0.72, H * 0.52), z: 0 };
    // Tier lanterns on the headboard posts (the pillow end, local +Z).
    for (const side of [-1, 1]) {
      g.add(mesh(BOX(0.07, 0.1, 0.07), accentMat, side * W * 0.44, H * 0.64, D * 0.465));
    }
    if (v >= 3) {
      const flame = mesh(SPH(0.055, 5, 4), mat('#ffcf7a', { emissive: '#ffb347', emissiveIntensity: 2.3 }), -W * 0.44, H * 0.72, D * 0.465);
      g.add(flame);
      extras.animated.push(flame);
    }
    if (v >= 4) g.add(mesh(BOX(W * 0.7, 0.06, 0.05), glowMat, 0, H * 0.3, D * 0.485));
    if (v >= 5) {
      const ring = mesh(TORUS(0.64, 0.035, 16), glowMat, 0, 0.035, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      extras.animated.push(ring);
    }
    return true;
  }

  if (kind === 'missile') {
    const gun = ModelLibrary.get('struct:missile', { lod: false });
    if (!gun) return false;
    const info = ModelLibrary.fit(gun, { w: 1.5, h: 1.35, d: 1.55 });
    if (!info) return false;
    // Missile emplacement: bolted deck plate, four outrigger legs, hazard plate,
    // ammo crate with spare rockets and a glowing ring under the turning launcher.
    const baseSteel = texturedMat(['#4a5058', '#5b626a', '#4c535b', '#606871', '#525a64'][v - 1], 'metal');
    const gunSteel = texturedMat('#34383e', 'metal');
    const hazMat = texturedMat('#ffffff', 'hazard');
    const boltMat = mat('#8a9199');
    g.add(mesh(CYL(0.66, 0.72, 0.07, 8), gunSteel, 0, 0.035, 0));
    g.add(mesh(CYL(0.42, 0.56, 0.26, 12), baseSteel, 0, 0.15, 0));
    g.add(mesh(CYL(0.5, 0.54, 0.05, 12), baseSteel, 0, 0.29, 0));
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const c = Math.cos(a), s = Math.sin(a);
      const leg = mesh(BOX(0.12, 0.09, 0.36), baseSteel, c * 0.66, 0.1, s * 0.66);
      leg.rotation.y = -a + Math.PI / 2;
      leg.rotation.x = 0.22;
      g.add(leg);
      g.add(mesh(CYL(0.1, 0.12, 0.05, 8), gunSteel, c * 0.82, 0.025, s * 0.82));
      g.add(mesh(CYL(0.028, 0.028, 0.05, 6), boltMat, c * 0.82, 0.06, s * 0.82));
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      g.add(mesh(SPH(0.024, 4, 3), boltMat, Math.cos(a) * 0.38, 0.3, Math.sin(a) * 0.38));
    }
    g.add(mesh(BOX(0.36, 0.09, 0.025), hazMat, 0, 0.12, 0.54));
    // Ammo crate beside the pedestal with two spare rockets.
    const crate = mesh(BOX(0.3, 0.22, 0.24), texturedMat('#4a4a32', 'wood'), 0.56, 0.11, -0.34);
    crate.rotation.y = 0.35;
    g.add(crate);
    for (const rx of [-0.06, 0.06]) {
      const rocket = mesh(CYL(0.035, 0.035, 0.2, 6), mat('#8a8f98'), 0.56 + rx, 0.25, -0.34);
      g.add(rocket);
      g.add(mesh(CONE(0.035, 0.09, 6), mat('#c8382f'), 0.56 + rx, 0.4, -0.34));
    }
    const cable = mesh(TORUS(0.14, 0.022, 8), texturedMat('#1e1c20', 'leather'), 0.34, 0.16, -0.2);
    cable.rotation.x = Math.PI / 2;
    g.add(cable);
    const ring = mesh(TORUS(0.63, 0.035, 20), glowMat, 0, 0.32, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    extras.animated.push(ring);
    const head = new THREE.Group();
    head.position.y = 0.3;
    head.add(gun);
    g.add(head);
    extras.head = head;
    extras.muzzle = new THREE.Vector3(0, 1.45, 1.2);
    return true;
  }

  if (kind === 'turret' || kind === 'railTurret' || kind === 'frostTurret') {
    // Imported CC0 turret guns (Quaternius Turret Pack) for each turret family.
    const TURRET_IMPORTED = {
      turret: 'mw:turret_gun', sentryGun: 'mw:turret_gun', pulseTurret: 'mw:turret_gun',
      heavyTurret: 'mw:turret_cannon', twinCannon: 'mw:turret_cannon', cannonTurret: 'mw:turret_cannon',
      gatlingTurret: 'mw:turret_cannon', heavyGatling: 'mw:turret_cannon', starfireTurret: 'mw:turret_cannon',
      longshotTurret: 'mw:turret_laser', railTurret: 'mw:turret_long', longshotMk2: 'mw:turret_long',
      railCannon: 'mw:turret_long', arcRailgun: 'mw:turret_long', sniperTurret: 'mw:turret_long',
      teslaTurret: 'mw:turret_laser', impaler: 'mw:turret_long',
      frostTurret: 'mw:turret_gear', cryoTurret: 'mw:turret_gear', iceSpire: 'mw:turret_gear', acidTurret: 'mw:turret_gear'
    };
    let gun = null;
    const importedKey = TURRET_IMPORTED[variant];
    if (importedKey && ModelLibrary.has(importedKey)) gun = ModelLibrary.get(importedKey);
    const imported = Boolean(gun);
    if (!gun) gun = ModelLibrary.get('struct:turret', { lod: false });
    if (!gun) return false;
    // Use an unrotated holder so fit() keeps the gun centred after the turn.
    const turretHolder = new THREE.Group();
    turretHolder.add(gun);
    turretHolder.updateMatrixWorld(true);
    const gunSize = new THREE.Box3().setFromObject(turretHolder).getSize(new THREE.Vector3());
    // Turn the barrel onto +Z when the model's long axis runs along X.
    if (imported && gunSize.x > gunSize.z) gun.rotation.y = Math.PI / 2;
    const fitted = ModelLibrary.fit(turretHolder, imported ? { w: 1.35, h: 1.42, d: 1.7 } : { w: 1.35, h: 1.0, d: 1.55 });
    if (!fitted) return false;
    // Static steel emplacement base; the real heavy machine gun sits on top and turns.
    // Deck plate, three outrigger legs with foot pads, bolts, hazard plate, ammo box and cable.
    const baseSteel = texturedMat(['#4a5058', '#5b626a', '#4c535b', '#606871', '#525a64'][v - 1], 'metal');
    const gunSteel = texturedMat('#34383e', 'metal');
    const hazMat = texturedMat('#ffffff', 'hazard');
    const boltMat = mat('#8a9199');
    g.add(mesh(CYL(0.6, 0.66, 0.07, 12), gunSteel, 0, 0.035, 0));
    g.add(mesh(CYL(0.46, 0.54, 0.12, 12), baseSteel, 0, 0.1, 0));
    g.add(mesh(CYL(0.34, 0.46, 0.26, 12), baseSteel, 0, 0.27, 0));
    g.add(mesh(CYL(0.42, 0.46, 0.05, 12), gunSteel, 0, 0.41, 0));
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + Math.PI / 6;
      const c = Math.cos(a), s = Math.sin(a);
      const leg = mesh(BOX(0.13, 0.1, 0.38), baseSteel, c * 0.62, 0.11, s * 0.62);
      leg.rotation.y = -a + Math.PI / 2;
      leg.rotation.x = 0.24;
      g.add(leg);
      g.add(mesh(CYL(0.11, 0.13, 0.05, 8), gunSteel, c * 0.8, 0.025, s * 0.8));
      g.add(mesh(CYL(0.03, 0.03, 0.05, 6), boltMat, c * 0.8, 0.06, s * 0.8));
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.15;
      g.add(mesh(SPH(0.024, 4, 3), boltMat, Math.cos(a) * 0.38, 0.43, Math.sin(a) * 0.38));
    }
    g.add(mesh(BOX(0.32, 0.085, 0.025), hazMat, 0, 0.2, 0.5));
    // Ammo box with a brass belt feeding up toward the gun.
    const ammo = mesh(BOX(0.24, 0.2, 0.3), texturedMat('#3e4a3a', 'metal'), 0.52, 0.11, 0.1);
    g.add(ammo);
    g.add(mesh(BOX(0.26, 0.035, 0.32), gunSteel, 0.52, 0.22, 0.1));
    for (let i = 0; i < 5; i++) {
      g.add(mesh(BOX(0.035, 0.055, 0.035), texturedMat('#c9a45a', 'metal'), 0.4 - i * 0.035, 0.26 + i * 0.035, 0.1));
    }
    const cable = mesh(TORUS(0.13, 0.022, 8), texturedMat('#1e1c20', 'leather'), -0.26, 0.2, -0.26);
    cable.rotation.x = Math.PI / 2;
    g.add(cable);
    const ring = mesh(TORUS(0.5, 0.035, 18), glowMat, 0, 0.44, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    extras.animated.push(ring);
    g.add(mesh(BOX(0.28, 0.08, 0.04), accentMat, 0, 0.44, 0.44));
    // The Turel model is centred on its bbox with the barrel pointing +Z. Its
    // base pivot sits 0.15 m behind that centre after fitting, so shift the
    // model forward to put the base pivot on the pedestal.
    const head = new THREE.Group();
    head.position.y = 0.3;
    turretHolder.position.set(0, 0.02, imported ? 0 : 0.15);
    head.add(turretHolder);
    g.add(head);
    extras.head = head;
    extras.muzzle = new THREE.Vector3(0, 0.9, 1.2);
    return true;
  }

  if (kind === 'generator') {
    const m = ModelLibrary.get('struct:generator', { lod: true });
    if (!m) return false;
    const info = ModelLibrary.fit(m, { w: 1.15, h: 0.95, d: 1.35 });
    if (!info) return false;
    g.add(m);
    const W = info.size.x, H = info.size.y, D = info.size.z;
    const lamp = mesh(SPH(0.06, 6, 4), mat(h.glowColor, { emissive: h.glowColor, emissiveIntensity: 2.2 }), W * 0.28, H * 0.72, D * 0.36);
    g.add(lamp);
    extras.animated.push(lamp);
    g.add(mesh(BOX(Math.max(0.2, W * 0.5), 0.05, 0.06), accentMat, 0, H + 0.025, D * 0.32));
    if (v >= 3) {
      const coil = mesh(TORUS(0.16, 0.03, 12), glowMat, -W * 0.22, H * 0.74, -D * 0.3);
      coil.rotation.x = Math.PI / 2;
      g.add(coil);
      extras.animated.push(coil);
    }
    if (v >= 5) g.add(mesh(CYL(0.05, 0.06, 0.34, 6), mat('#5a6068'), -W * 0.32, H + 0.12, -D * 0.32));
    return true;
  }

  if (kind === 'copperOre' || kind === 'silverOre' || kind === 'goldOre' || kind === 'crystalOre') {
    const style = {
      copperOre: { color: '#d9864a', tier: 1 },
      silverOre: { color: '#cfd8e3', tier: 2 },
      goldOre: { color: '#ffd76a', tier: 3 },
      crystalOre: { color: '#b8a0ff', tier: 4 }
    }[kind];
    const size = 0.86 + style.tier * 0.09;
    // Real ore models from the library when loaded (copper pile, gold bars,
    // crystal cluster); the shared ore chunk is the core fallback.
    const libKey = { copperOre: 'lib:ore_stone_pile', goldOre: 'lib:gold_bar', crystalOre: 'lib:crystal_cluster' }[kind];
    if (libKey && ModelLibrary.has(libKey)) {
      const lm = ModelLibrary.get(libKey);
      if (lm && ModelLibrary.fit(lm, { w: size, h: size * 0.9, d: size })) {
        g.add(lm);
        g.add(mesh(CYL(0.58, 0.7, 0.1, 8), mat('#2a2624'), 0, 0.05, 0));
        const ring = mesh(TORUS(0.6 + style.tier * 0.03, 0.035, 14), mat(style.color, { emissive: style.color, emissiveIntensity: 1.2 + style.tier * 0.2 }), 0, 0.1, 0);
        ring.rotation.x = Math.PI / 2;
        g.add(ring);
        extras.animated.push(ring);
        extras.oreTier = style.tier;
        return true;
      }
    }
    const m = ModelLibrary.get('struct:ore');
    if (!m) return false;
    ModelLibrary.tint(m, (mt) => {
      const n = (mt.name || '').toLowerCase();
      if (n === 'gem' || n === 'gold') {
        mt.color.set(style.color);
        if (mt.emissive) mt.emissive.set(style.color);
        mt.emissiveIntensity = 0.7 + style.tier * 0.25;
      } else if (mt.color) {
        mt.color.multiplyScalar(0.75);
      }
    });
    const info = ModelLibrary.fit(m, { w: size, h: size * 0.9, d: size });
    if (!info) return false;
    g.add(m);
    g.add(mesh(CYL(0.58, 0.7, 0.1, 8), mat('#2a2624'), 0, 0.05, 0));
    const ring = mesh(TORUS(0.6 + style.tier * 0.03, 0.035, 14), mat(style.color, { emissive: style.color, emissiveIntensity: 1.2 + style.tier * 0.2 }), 0, 0.1, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    extras.animated.push(ring);
    extras.oreTier = style.tier;
    return true;
  }

  if (kind === 'medStation' && ModelLibrary.has('lib:medical_box')) {
    const m = ModelLibrary.get('lib:medical_box');
    if (m) {
      const info = ModelLibrary.fit(m, { w: 0.95, h: 1.0, d: 0.62 });
      if (info) {
        g.add(m);
        const light = mesh(SPH(0.055, 5, 3), mat('#8fd6b8', { emissive: '#8fd6b8', emissiveIntensity: 2 }), 0.34, info.size.y + 0.06, 0.1);
        g.add(light);
        extras.animated.push(light);
        return true;
      }
    }
  }

  if (kind === 'repairStation' && ModelLibrary.has('lib:repair_bench')) {
    const m = ModelLibrary.get('lib:repair_bench');
    if (m) {
      const info = ModelLibrary.fit(m, { w: 1.4, h: 0.98, d: 0.7 });
      if (info) {
        g.add(m);
        const lamp = mesh(SPH(0.06, 5, 3), mat('#e8a743', { emissive: '#e8a743', emissiveIntensity: 1.8 }), 0.36, info.size.y + 0.08, 0.1);
        g.add(lamp);
        extras.animated.push(lamp);
        return true;
      }
    }
  }
  return false;
}

/* --------------------- GLB-backed props --------------------- */
function buildModelProp(kind, g, palette) {
  if (kind === 'table') {
    // Three real wooden tables in a row make a long refectory table.
    let any = false;
    for (const dx of [-0.6, 0, 0.6]) {
      const m = ModelLibrary.get('prop:table', { lod: true });
      if (!m) break;
      ModelLibrary.fit(m, { h: 0.76, d: 0.62 });
      m.position.x = dx;
      g.add(m);
      any = true;
    }
    if (any) return true;
  }
  const spec = {
    chair: ['prop:chair', { h: 0.95, w: 0.62, d: 0.68 }],
    locker: ['prop:locker', { w: 0.9, h: 1.9, d: 0.52 }],
    barrel: ['prop:barrel', { h: 0.95 }],
    crate: ['prop:crate', { w: 0.85, h: 0.8, d: 0.85 }, { nonUniform: true }],
    plant: ['prop:plant', { h: 0.85, w: 0.6, d: 0.6 }]
  }[kind];
  if (spec) {
    const m = ModelLibrary.get(spec[0], { lod: true });
    if (!m) return false;
    if (!ModelLibrary.fit(m, spec[1], spec[2])) return false;
    g.add(m);
    return true;
  }
  if (kind === 'scrap') {
    const m = ModelLibrary.get('prop:scrap');
    if (!m) return false;
    if (!ModelLibrary.fit(m, { w: 0.62, h: 0.36, d: 0.62 })) return false;
    g.add(m);
    const glint = mesh(SPH(0.055, 4, 3), mat('#e8d9a0', { emissive: '#e8c46a', emissiveIntensity: 1.4 }), 0.08, 0.28, 0.04);
    g.add(glint);
    g.userData.glint = glint;
    return true;
  }
  return false;
}
