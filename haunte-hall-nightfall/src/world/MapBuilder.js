/**
 * MapBuilder.js — procedural dormitory layouts built on a tile grid.
 * One layout generator, three configurations, plus a cafeteria, security
 * office, electrical room, bedrooms and corridors. Walls are instanced;
 * bedrooms carry doors, build slots and interactive structures.
 */
import * as THREE from 'three';
import { TILE, buildProp, mat, floorTexture, PLANE, BOX, CYL, SPH, TORUS, mesh } from '../core/Assets.js';
import { ModelLibrary } from '../core/ModelLibrary.js';
import { MaterialLibrary } from '../core/MaterialLibrary.js';
import { findPath, lineOfSight, solidTile } from './Nav.js';
import { makeRng, seedFromString, clamp, pick, damp, lerp } from '../core/utils.js';
import { ROOM_TRAITS, ROOM_SIZES } from '../data/content.js';
import { scheduleInteriorDressing, updateInteriorDressing, redressRoom } from './Dressing.js';
import { roomStyleFor, themeRoomStyle } from './RoomStyles.js';
import { mapThemeFor } from './MapThemes.js';
import { scheduleGothicProps } from './GothicProps.js';
import { scheduleImportedMaps, sceneryClear } from './ImportedMaps.js';
import { slotGridPositions, adjoiningWallTile, MAX_EXPANSIONS } from '../core/RoomLayout.js';

export const DOOR_BASE_HP = 240;

// Shared soft radial texture for light halos, light pools, god rays and mist.
let _glowTex = null;
function glowTexture() {
  if (_glowTex) return _glowTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 96);
  _glowTex = new THREE.CanvasTexture(c);
  _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}
const ROOM_GLOW_COLORS = { unclaimed: '#9aa0a8', claimed: '#2f8cff', dead: '#ff3333' };
const ROOM_GLOW_BASE = { unclaimed: 0.15, claimed: 0.23, dead: 0.28 };

// Every door level changes the door model and its colors. Levels past the
// fifth cycle the five styles with a new hue and add rank studs.
const DOOR_TIERS = [
  { frame: '#2e2118', panel: '#8a5a32', wood: '#6e4726', metal: '#6a6f75', trim: '#3a2a1c', glow: null, lamp: '#ffb35c' },
  { frame: '#2a221c', panel: '#6b4526', wood: '#583a20', metal: '#8a929a', trim: '#2f2b27', glow: null, lamp: '#ffa040' },
  { frame: '#2c333a', panel: '#7f8b94', wood: '#4a5058', metal: '#a9b3bb', trim: '#39424a', glow: null, lamp: '#ffe6b0' },
  { frame: '#1c2a38', panel: '#37536e', wood: '#2e4458', metal: '#8faac0', trim: '#22303f', glow: '#6fe0ff', lamp: '#6fe0ff' },
  { frame: '#1b2030', panel: '#2c3348', wood: '#232838', metal: '#6c7896', trim: '#161a26', glow: '#ff5d4a', lamp: '#ff5d4a' }
];
const DOOR_RANK_COLOR = '#f0cf7a';

// Imported door model per upgrade tier: model key, leaf node name (null = the
// whole model) and an optional turn for leaves modelled sideways.
const DOOR_MODEL = [
  { key: 'door:0', node: 'door' },
  { key: 'door:1', node: 'cell-door' },
  { key: 'door:2', node: 'door' },
  { key: 'door:3', node: 'bulkhead', rotY: Math.PI / 2 },
  { key: 'door:4', node: null }
];

// Library doors give each upgrade cycle past the fifth a new look. They load
// on demand, so the code-built or core door shows until the real file arrives.
const LIB_DOOR_MODEL = [
  { key: 'lib:carved_door', node: 'carved-entrance-door' },
  { key: 'lib:armory_door', node: 'armoury-door' },
  { key: 'lib:hotel_corridor_door', node: 'door' },
  { key: 'lib:portal_door', node: 'door-leaf-west' },
  { key: 'lib:cell_door_barred', node: 'cell-door' },
  { key: 'lib:large_castle_door', node: 'large_castle_door_left' },
  { key: 'lib:rollershutter_door', node: null },
  { key: 'lib:door_sheet_leaf', node: 'door-leaf' },
  { key: 'lib:door_barred_leaf', node: 'door-leaf' }
];

function libDoorFor(style) {
  if (style.cycle < 1) return null;
  const n = LIB_DOOR_MODEL.length;
  return LIB_DOOR_MODEL[((style.cycle - 1) * 5 + style.idx) % n];
}

function shiftHex(hex, hue = 0, light = 0, sat = 0) {
  const c = new THREE.Color(hex);
  c.offsetHSL(hue, sat, light);
  return `#${c.getHexString()}`;
}

export function doorStyle(level) {
  const lvl = Math.max(1, Math.floor(level) || 1);
  const idx = (lvl - 1) % DOOR_TIERS.length;
  const cycle = Math.floor((lvl - 1) / DOOR_TIERS.length);
  const t = DOOR_TIERS[idx];
  const hue = (cycle * 0.13) % 1;
  const light = (cycle % 2) * 0.025;
  return {
    level: lvl, idx, cycle, tier: t,
    frame: shiftHex(t.frame, hue, light, 0.04),
    panel: shiftHex(t.panel, hue, light),
    panelDark: shiftHex(t.panel, hue, -0.07 + light),
    panelLight: shiftHex(t.panel, hue, 0.08 + light),
    wood: shiftHex(t.wood, hue, light),
    metal: shiftHex(t.metal, hue, light),
    trim: shiftHex(t.trim, hue, light),
    glow: t.glow ? shiftHex(t.glow, hue, 0, 0.05) : '#ffd27a',
    lamp: t.lamp ? shiftHex(t.lamp, hue, 0, 0.03) : '#ffb35c'
  };
}

function addLeaf(leaf, geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = mesh(geometry, material, x, y, z);
  m.rotation.set(rx, ry, rz);
  leaf.add(m);
  return m;
}

/** Build the door leaf model for a door style from doorStyle(level). Returns
 *  true when an imported door model was used. cfgOverride picks a library door. */
export function buildDoorLeaf(leaf, style, cfgOverride = null) {
  while (leaf.children.length) leaf.remove(leaf.children[0]);
  const panel = mat(style.panel);
  const panelDark = mat(style.panelDark);
  const panelLight = mat(style.panelLight);
  const trim = mat(style.trim);
  const wood = mat(style.wood);
  const metal = mat(style.metal);
  const glow = mat(style.glow, { emissive: style.glow, emissiveIntensity: 2.2 });
  const dark = mat('#10131a');
  const CX = 0.91;
  const hinge = (y) => addLeaf(leaf, BOX(0.16, 0.09, 0.035), metal, 0.07, y, 0.085);

  // Real door leaf per tier, fitted into the opening; glow strips, hinges and
  // rank studs are added on top. Falls back to the code-built leaf below.
  const cfg = cfgOverride || DOOR_MODEL[style.idx % DOOR_MODEL.length];
  if (cfg && buildImportedDoor(leaf, style, cfg, CX)) {
    addImportedDoorDetails(leaf, style, { metal, trim, glow, dark, CX, hinge, panel, panelDark, panelLight, wood });
    return true;
  }

  if (style.idx === 0) {
    // Wooden Door: four rough planks with battens and an iron ring.
    [-0.68, -0.23, 0.23, 0.68].forEach((dx, i) => {
      addLeaf(leaf, BOX(0.43, 2.12, 0.12), i % 2 ? panelDark : panel, CX + dx, 1.14, 0);
    });
    addLeaf(leaf, BOX(1.76, 0.16, 0.05), wood, CX, 0.46, 0.086);
    addLeaf(leaf, BOX(1.76, 0.16, 0.05), wood, CX, 1.82, 0.086);
    addLeaf(leaf, BOX(0.12, 1.95, 0.05), trim, CX, 1.14, 0.086, 0, 0, 0.72);
    addLeaf(leaf, BOX(0.08, 0.16, 0.035), trim, CX + 0.66, 1.08, 0.095);
    addLeaf(leaf, TORUS(0.07, 0.02, 8), metal, CX + 0.66, 1.02, 0.12);
    hinge(0.4); hinge(1.88);
  } else if (style.idx === 1) {
    // Reinforced Wood: dark planks under iron bands and rivets.
    [-0.68, -0.23, 0.23, 0.68].forEach((dx, i) => {
      addLeaf(leaf, BOX(0.43, 2.12, 0.12), i % 2 ? panel : panelDark, CX + dx, 1.14, 0);
    });
    [-0.64, 0, 0.64].forEach((y) => {
      addLeaf(leaf, BOX(1.84, 0.14, 0.165), metal, CX, 1.14 + y, 0);
      for (const dx of [-0.66, 0.66]) addLeaf(leaf, SPH(0.032, 4, 3), trim, CX + dx, 1.14 + y, 0.09);
    });
    addLeaf(leaf, BOX(0.1, 1.8, 0.045), wood, CX, 1.14, 0.086, 0, 0, -0.65);
    addLeaf(leaf, CYL(0.07, 0.07, 0.045, 8), trim, CX, 1.76, 0.085, Math.PI / 2);
    addLeaf(leaf, SPH(0.045, 5, 4), metal, CX, 1.76, 0.1);
    addLeaf(leaf, BOX(0.09, 0.3, 0.04), trim, CX + 0.64, 1.0, 0.09);
    addLeaf(leaf, TORUS(0.075, 0.022, 8), metal, CX + 0.64, 0.98, 0.13);
    hinge(0.36); hinge(1.9);
  } else if (style.idx === 2) {
    // Steel Door: riveted plate, barred window and lever handle.
    addLeaf(leaf, BOX(1.82, 2.16, 0.13), panel, CX, 1.14, 0);
    addLeaf(leaf, BOX(1.5, 0.07, 0.035), trim, CX, 0.28, 0.075);
    addLeaf(leaf, BOX(1.5, 0.07, 0.035), trim, CX, 2.0, 0.075);
    addLeaf(leaf, BOX(0.07, 1.66, 0.035), trim, CX - 0.72, 1.14, 0.075);
    addLeaf(leaf, BOX(0.07, 1.66, 0.035), trim, CX + 0.72, 1.14, 0.075);
    for (const [dx, y] of [[-0.62, 0.42], [0.62, 0.42], [-0.62, 1.14], [0.62, 1.14], [-0.62, 1.86], [0.62, 1.86]]) {
      addLeaf(leaf, SPH(0.032, 4, 3), metal, CX + dx, y, 0.08);
    }
    addLeaf(leaf, BOX(0.56, 0.36, 0.05), trim, CX, 1.7, 0.08);
    addLeaf(leaf, BOX(0.44, 0.26, 0.03), dark, CX, 1.7, 0.095);
    for (const dx of [-0.13, 0, 0.13]) addLeaf(leaf, BOX(0.03, 0.28, 0.035), metal, CX + dx, 1.7, 0.1);
    addLeaf(leaf, BOX(1.7, 0.28, 0.045), metal, CX, 0.18, 0.08);
    addLeaf(leaf, BOX(0.1, 0.3, 0.04), trim, CX + 0.66, 1.08, 0.085);
    addLeaf(leaf, BOX(0.24, 0.055, 0.06), metal, CX + 0.56, 1.16, 0.14);
    addLeaf(leaf, SPH(0.045, 5, 4), trim, CX + 0.5, 1.16, 0.15);
    hinge(0.34); hinge(1.92);
  } else if (style.idx === 3) {
    // Electrified Steel: glowing coils, voltage marks and hazard stripes.
    addLeaf(leaf, BOX(1.82, 2.16, 0.13), panel, CX, 1.14, 0);
    addLeaf(leaf, BOX(0.11, 2.16, 0.17), trim, CX - 0.85, 1.14, 0);
    addLeaf(leaf, BOX(0.11, 2.16, 0.17), trim, CX + 0.85, 1.14, 0);
    for (const y of [0.34, 0.84, 1.44, 1.94]) addLeaf(leaf, BOX(1.5, 0.05, 0.055), glow, CX, y, 0.08);
    for (const dx of [-0.55, 0.55]) {
      addLeaf(leaf, CYL(0.1, 0.1, 0.08, 7), metal, CX + dx, 1.14, 0.08, Math.PI / 2);
      addLeaf(leaf, SPH(0.055, 5, 4), glow, CX + dx, 1.14, 0.125);
    }
    addLeaf(leaf, BOX(0.085, 0.42, 0.045), glow, CX - 0.06, 1.35, 0.085, 0, 0, 0.5);
    addLeaf(leaf, BOX(0.085, 0.42, 0.045), glow, CX + 0.06, 1.14, 0.085, 0, 0, -0.5);
    addLeaf(leaf, BOX(0.32, 0.08, 0.03), trim, CX - 0.42, 0.28, 0.08, 0, 0, 0.6);
    addLeaf(leaf, BOX(0.32, 0.08, 0.03), trim, CX + 0.42, 0.28, 0.08, 0, 0, -0.6);
    addLeaf(leaf, BOX(0.1, 0.3, 0.04), trim, CX + 0.68, 1.04, 0.085);
    addLeaf(leaf, BOX(0.24, 0.055, 0.08), trim, CX + 0.58, 1.14, 0.14);
    addLeaf(leaf, SPH(0.05, 5, 4), glow, CX + 0.66, 1.2, 0.105);
    hinge(0.3); hinge(1.94);
  } else {
    // Automated Security: sliding plates, scanner bar and control panel.
    addLeaf(leaf, BOX(0.86, 2.1, 0.1), panelLight, CX - 0.45, 1.14, 0);
    addLeaf(leaf, BOX(0.86, 2.1, 0.1), panel, CX + 0.45, 1.14, 0);
    addLeaf(leaf, BOX(1.84, 0.13, 0.19), metal, CX, 0.1, 0);
    addLeaf(leaf, BOX(1.84, 0.13, 0.19), metal, CX, 2.2, 0);
    addLeaf(leaf, BOX(0.04, 2.1, 0.14), trim, CX, 1.14, 0);
    addLeaf(leaf, BOX(1.5, 0.045, 0.05), glow, CX, 1.45, 0.08);
    for (const dx of [-0.75, 0.75]) addLeaf(leaf, BOX(0.055, 0.95, 0.05), glow, CX + dx, 1.0, 0.08);
    addLeaf(leaf, BOX(0.34, 0.5, 0.07), trim, CX + 0.48, 1.14, 0.075);
    addLeaf(leaf, BOX(0.24, 0.17, 0.025), glow, CX + 0.48, 1.25, 0.12);
    for (const dx of [-0.06, 0, 0.06]) addLeaf(leaf, BOX(0.04, 0.04, 0.03), dark, CX + 0.48 + dx, 1.06, 0.12);
    addLeaf(leaf, SPH(0.03, 4, 3), glow, CX + 0.48, 0.98, 0.12);
    addLeaf(leaf, BOX(0.3, 0.18, 0.045), trim, CX - 0.42, 1.18, 0.07);
    addLeaf(leaf, BOX(0.22, 0.1, 0.025), dark, CX - 0.42, 1.18, 0.1);
    hinge(0.3); hinge(1.94);
  }

  // Levels past the second colour cycle add rank studs.
  if (style.cycle > 0) addDoorRank(leaf, style, CX);
  return false;
}

function addDoorRank(leaf, style, CX) {
  const rankMat = mat(DOOR_RANK_COLOR, { emissive: '#7a5a12', emissiveIntensity: 0.6 });
  const n = Math.min(style.cycle, 4);
  for (let i = 0; i < n; i++) {
    const dx = n === 1 ? 0 : (i - (n - 1) / 2) * 0.16;
    addLeaf(leaf, SPH(0.04, 5, 4), rankMat, CX + dx, 2.12, 0.115);
  }
}

/**
 * Place the real door model in the opening. Single leaves are about 0.9 m
 * wide, so two mirrored leaves make a double door that fills the 1.84 m gap.
 */
function buildImportedDoor(leaf, style, cfg, CX) {
  const place = (m, x, sx) => {
    if (sx) m.scale.x *= sx;
    m.position.set(x, 0.09, 0);
    ModelLibrary.tint(m, (mt) => tintDoorMaterial(mt, style));
    leaf.add(m);
  };
  if (!cfg.node) {
    // Round vault door: fit it in the width and centre it in the opening.
    const m = ModelLibrary.extract(cfg.key, null, { rotationY: cfg.rotY || 0 });
    if (!m) return false;
    const info = ModelLibrary.fit(m, { w: 1.82, h: 2.3, d: 1 });
    if (!info) return false;
    m.position.set(CX, 0.09 + Math.max(0, (2.1 - info.size.y) / 2), 0);
    ModelLibrary.tint(m, (mt) => tintDoorMaterial(mt, style));
    leaf.add(m);
    return true;
  }
  const left = ModelLibrary.extract(cfg.key, cfg.node, { rotationY: cfg.rotY || 0 });
  if (!left) return false;
  const probe = ModelLibrary.fit(left, { h: 2.1 });
  if (!probe) return false;
  const w = probe.size.x;
  if (w >= 1.6) {
    // Wide leaf: squeeze it a little to fill the opening.
    place(left, CX, 1.8 / w);
    return true;
  }
  const half = 0.915;
  const sx = half / w;
  place(left, CX - half / 2, sx);
  const right = ModelLibrary.extract(cfg.key, cfg.node, { rotationY: cfg.rotY || 0 });
  if (right) {
    ModelLibrary.fit(right, { h: 2.1 });
    place(right, CX + half / 2, -sx);
  }
  return true;
}

/** Colour a real door model in the tier palette (keeps its textures). */
function tintDoorMaterial(m, style) {
  if (!m.color) return;
  const n = (m.name || '').toLowerCase();
  if (/amber|lamp|glow|light/.test(n)) {
    if (m.color) m.color.set(style.glow);
    if (m.emissive) { m.emissive.set(style.glow); m.emissiveIntensity = 2.0; }
  } else if (/brass|chrome|steelbright|stainless|galv|metal|steel$/.test(n)) {
    m.color.set(style.metal);
  } else if (/black|dark|rubber|trim|iron/.test(n)) {
    m.color.set(style.trim);
  } else {
    m.color.set(style.panel);
  }
  if (m.isMeshStandardMaterial) {
    if (m.metalness > 0.35) m.metalness = 0.35;
    if (m.roughness < 0.5) m.roughness = 0.5;
  }
}

/** Tier details drawn over an imported door leaf: hinges, glow strips and studs. */
function addImportedDoorDetails(leaf, style, refs) {
  const { metal, trim, glow, dark, CX, hinge, panel, panelLight } = refs;
  hinge(0.36);
  hinge(1.9);
  if (style.idx === 1) {
    // Reinforced Wood: iron bands with rivets and a diagonal brace.
    [-0.68, 0, 0.68].forEach((dy) => {
      addLeaf(leaf, BOX(1.82, 0.13, 0.05), metal, CX, 1.14 + dy, 0.085);
      for (const dx of [-0.7, 0.7]) addLeaf(leaf, SPH(0.032, 4, 3), trim, CX + dx, 1.14 + dy, 0.115);
    });
    addLeaf(leaf, BOX(0.09, 1.85, 0.05), trim, CX, 1.14, 0.085, 0, 0, -0.62);
    addLeaf(leaf, TORUS(0.075, 0.022, 8), metal, CX + 0.62, 0.98, 0.11);
  } else if (style.idx === 2) {
    // Steel Door: barred vision slit and riveted edge plates.
    addLeaf(leaf, BOX(0.6, 0.38, 0.045), trim, CX, 1.68, 0.085);
    addLeaf(leaf, BOX(0.48, 0.28, 0.03), dark, CX, 1.68, 0.11);
    for (const dx of [-0.15, 0, 0.15]) addLeaf(leaf, BOX(0.032, 0.3, 0.03), metal, CX + dx, 1.68, 0.125);
    for (const y of [0.34, 1.14, 1.94]) {
      addLeaf(leaf, BOX(0.1, 0.1, 0.03), trim, CX - 0.8, y, 0.085);
      addLeaf(leaf, SPH(0.03, 4, 3), metal, CX - 0.8, y, 0.105);
    }
  } else if (style.idx === 3) {
    // Electrified Steel: glowing coils, voltage marks and hazard stripes.
    for (const y of [0.34, 0.84, 1.44, 1.94]) addLeaf(leaf, BOX(1.54, 0.055, 0.05), glow, CX, y, 0.085);
    for (const dx of [-0.55, 0.55]) {
      addLeaf(leaf, CYL(0.1, 0.1, 0.06, 8), metal, CX + dx, 1.14, 0.085, Math.PI / 2);
      addLeaf(leaf, SPH(0.055, 5, 4), glow, CX + dx, 1.14, 0.12);
    }
    addLeaf(leaf, BOX(0.075, 0.4, 0.045), glow, CX - 0.06, 1.36, 0.09, 0, 0, 0.5);
    addLeaf(leaf, BOX(0.075, 0.4, 0.045), glow, CX + 0.06, 1.14, 0.09, 0, 0, -0.5);
    for (const dx of [-0.5, 0.5]) addLeaf(leaf, BOX(0.3, 0.07, 0.03), trim, CX + dx, 0.28, 0.085, 0, 0, dx < 0 ? 0.6 : -0.6);
    addLeaf(leaf, SPH(0.05, 5, 4), glow, CX + 0.68, 1.2, 0.11);
  } else if (style.idx === 4) {
    // Automated Security: sealed steel backing, scanner bar and a control pad.
    addLeaf(leaf, BOX(1.84, 2.12, 0.06), dark, CX, 1.13, 0.015);
    addLeaf(leaf, BOX(1.5, 0.045, 0.05), glow, CX, 1.46, 0.17);
    for (const dx of [-0.78, 0.78]) addLeaf(leaf, BOX(0.055, 1.0, 0.05), glow, CX + dx, 1.0, 0.085);
    addLeaf(leaf, BOX(0.36, 0.5, 0.06), mat('#2a2f3c'), CX + 0.46, 1.14, 0.08);
    addLeaf(leaf, BOX(0.25, 0.17, 0.03), glow, CX + 0.46, 1.26, 0.12);
    for (const dx of [-0.06, 0, 0.06]) addLeaf(leaf, BOX(0.04, 0.04, 0.03), dark, CX + 0.46 + dx, 1.06, 0.12);
    addLeaf(leaf, SPH(0.03, 4, 3), glow, CX + 0.46, 0.98, 0.12);
    addLeaf(leaf, BOX(0.5, 0.2, 0.05), panelLight, CX - 0.4, 1.2, 0.085);
  }
  if (style.cycle > 0) addDoorRank(leaf, style, CX);
}

/** Wayne's Diamond Door: bright faceted gems layered over the door face. */
function addDiamondDoor(leaf) {
  const CX = 0.91;
  const edge = mat('#7fc7e8', { emissive: '#3a9fd0', emissiveIntensity: 1.4 });
  const white = mat('#e8fbff', { emissive: '#9fe8ff', emissiveIntensity: 1.8 });
  const pale = mat('#b9ecff', { emissive: '#7fd8ff', emissiveIntensity: 1.2 });
  const gems = [
    [CX, 1.78, 0.46], [CX, 1.18, 0.66], [CX, 0.56, 0.42],
    [CX - 0.56, 1.32, 0.26], [CX + 0.56, 1.32, 0.26],
    [CX - 0.58, 0.78, 0.2], [CX + 0.58, 0.78, 0.2]
  ];
  gems.forEach(([x, y, s], i) => {
    addLeaf(leaf, BOX(s, s, 0.06), edge, x, y, 0.12, 0, 0, Math.PI / 4);
    addLeaf(leaf, BOX(s * 0.72, s * 0.72, 0.075), i % 2 ? pale : white, x, y, 0.14, 0, 0, Math.PI / 4);
    addLeaf(leaf, BOX(s * 0.34, s * 0.34, 0.09), i % 2 ? white : edge, x, y, 0.16, 0, 0, Math.PI / 4);
  });
}

export class World {
  constructor(def, quality, themeId = null) {
    this.def = def;
    this.quality = quality;
    // Optional visual theme (MapThemes.js). It changes looks only, never layout.
    this.themeId = themeId || null;
    this.theme = mapThemeFor(themeId);
    this.group = new THREE.Group();
    this.rooms = [];
    this.scrap = [];
    this.fixtures = [];
    this.lights = [];
    this.doors = [];
    this.adjoiningDoors = [];
    this.monsterSpawns = [];
    this.particles = [];
    this.time = 0;
    this.doorMap = new Map();
    this.rng = makeRng(seedFromString(def.id + 'v4'));
    this.dressing = null;
    this.dressingGroups = [];
    this.dressingZones = [];
    this.stairsProps = [];
    this.atmosphere = null;
    this.atmoRays = [];
    this.atmoMist = [];
    this.atmoPuddles = [];
    this.atmoRain = null;
    this.atmoLightning = null;
    this.propLights = [];
    this.lightning = 0;
    this.lightningTimer = 6 + Math.random() * 10;
    this._lightningEvent = false;
    this._doorShakes = [];

    const n = def.roomsPerSide;
    const topSizes = this._pickRoomSizes(n);
    const bottomSizes = this._pickRoomSizes(n);
    const layout = def.layout || {};
    const ring = Boolean(layout.ring);
    const banks = Math.max(1, Math.min(n, layout.banks || 1));
    this.ring = ring;
    this.banks = banks;
    this.spines = [];
    const topBanks = this._splitBanks(topSizes, banks);
    const bottomBanks = this._splitBanks(bottomSizes, banks);
    // Both sides share the bank starts, so the spine halls line up.
    const bankStart = [];
    let cursor = 10;
    for (let b = 0; b < banks; b++) {
      bankStart.push(cursor);
      const topW = topBanks[b].reduce((sum, s) => sum + s.w + 1, 0);
      const bottomW = bottomBanks[b].reduce((sum, s) => sum + s.w + 1, 0);
      cursor += Math.max(topW, bottomW) + (b < banks - 1 ? 3 : 0);
    }
    const utilX = cursor;
    const maxTopD = Math.max(...topSizes.map((s) => s.d));
    const maxBottomD = Math.max(...bottomSizes.map((s) => s.d));
    // Every room keeps hidden outer bays of its own depth. Each Expansion Gear
    // opens one more bay behind the room, repeating the depth and build spots.
    // Top rooms extend north; bottom rooms extend south.
    const northBase = ring ? 5 : 1;
    const bays = 1 + MAX_EXPANSIONS;
    const topWallZ = northBase + maxTopD * bays;
    this.corridorZ = topWallZ + 1;
    const bottomWallZ = this.corridorZ + 3;
    const bayMaxZ = bottomWallZ + maxBottomD * bays;
    // Ring maps add a 3-tile back hall behind the rooms on each side.
    this.H = bayMaxZ + (ring ? 7 : 2);
    // Gallery style (Hollowwick Crypt): the usual north row and upper hall,
    // then an inner row of chambers, a second 4-tile (8 m) gallery behind
    // them, and an outer row of bedrooms south of the gallery. The extra room
    // sizes are drawn only for this style so every existing map keeps the
    // exact same RNG sequence, room sizes and layout.
    const galleryStyle = layout.style === 'gallery';
    this.gallery = null;
    if (galleryStyle) {
      const outerSizes = this._pickRoomSizes(n);
      const maxInnerD = Math.max(...bottomSizes.map((s) => s.d));
      const maxOuterD = Math.max(...outerSizes.map((s) => s.d));
      const galleryZ0 = bottomWallZ + maxInnerD + 2;
      const galleryZ1 = galleryZ0 + 3;
      const outerWallZ = galleryZ1 + 1;
      this.gallery = { z0: galleryZ0, z1: galleryZ1, outerWallZ, outerSizes };
      this.H = outerWallZ + maxOuterD * bays + 2;
    }
    this.W = utilX + 8;
    this.utilX = utilX;
    this.grid = { w: this.W, h: this.H, solid: new Uint8Array(this.W * this.H).fill(1) };

    if (galleryStyle) this._layoutGallery(topSizes, bottomSizes, utilX);
    else this._layout(topBanks, bottomBanks, bankStart, utilX);
    this._buildMeshes();
    this._buildDoors();
    this._buildProps();
    this._buildScrap();
    this._buildLights();
    this._buildRoomGlow();
    this._buildScenery();
    this._buildAmbient();
    this._buildAtmosphere();
    // Real imported walls, floors, doorways and furniture are added on top of
    // the tile grid as soon as the interior models are loaded (lazy).
    scheduleInteriorDressing(this);
    scheduleGothicProps(this);
    // Imported scene and architecture models (visual only) for expanded maps.
    scheduleImportedMaps(this);
  }

  /* ----------------------------- layout ----------------------------- */
  _carve(x0, z0, x1, z1) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (x < 0 || z < 0 || x >= this.W || z >= this.H) continue;
        this.grid.solid[z * this.W + x] = 0;
      }
    }
  }

  /** One of each room size, then random extras, shuffled with the map seed. */
  _pickRoomSizes(n) {
    const pool = this.def.sizePool;
    let list;
    if (Array.isArray(pool) && pool.length) {
      // Weighted map pool: wards are small, academy classrooms are large.
      const byId = new Map(ROOM_SIZES.map((s) => [s.id, s]));
      list = Array.from({ length: n }, (_, i) => byId.get(pool[Math.floor(this.rng() * pool.length)]) || ROOM_SIZES[i % ROOM_SIZES.length]);
      // Never miss a size that the pool holds and the side has room for.
      if (n >= ROOM_SIZES.length) {
        for (const s of ROOM_SIZES) {
          if (!pool.includes(s.id) || list.some((x) => x.id === s.id)) continue;
          const j = Math.floor(this.rng() * list.length);
          if (list.filter((x) => x.id === list[j].id).length > 1) list[j] = s;
        }
      }
    } else {
      list = ROOM_SIZES.slice(0, Math.min(n, ROOM_SIZES.length));
      while (list.length < n) list.push(ROOM_SIZES[Math.floor(this.rng() * ROOM_SIZES.length)]);
    }
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /** Split the rooms of one side into banks for maps with spine halls. */
  _splitBanks(sizes, banks) {
    const out = [];
    const n = sizes.length;
    for (let b = 0; b < banks; b++) out.push(sizes.slice(Math.floor((b * n) / banks), Math.floor(((b + 1) * n) / banks)));
    return out;
  }

  _layout(topBanks, bottomBanks, bankStart, utilX) {
    const W = this.W, H = this.H;
    const cz = this.corridorZ;
    const ring = this.ring;

    // Every walkable hall is recorded for scrap piles and interior dressing.
    this.halls = [];
    const addHall = (x0, x1, z0, z1) => {
      this._carve(x0, z0, x1, z1);
      this.halls.push({ x0, x1, z0, z1 });
    };

    // Main corridor (3 tiles wide), runs past the cafeteria and utility wing.
    addHall(9, utilX - 1, cz, cz + 2);
    // Cafeteria at the west end.
    this._carve(1, 1, 8, H - 2);
    // Utility wing at the east end.
    this._carve(utilX, 1, W - 2, H - 2);
    // Ring maps: back halls behind the rooms on the north and south sides.
    if (ring) {
      addHall(9, utilX - 1, 1, 3);
      addHall(9, utilX - 1, H - 4, H - 2);
      // Spine halls between room banks (academy) join both back halls to the main corridor.
      for (let b = 1; b < bankStart.length; b++) {
        const sx = bankStart[b] - 3;
        if (sx < 9) continue;
        addHall(sx, sx + 2, 1, H - 2);
        this.spines.push({ x: sx });
      }
    }

    const topWallZ = cz - 1;
    const bottomWallZ = cz + 3;
    const roomNumberBase = [101, 201];
    // Room wallpaper and floor seed: one extra shuffle per map so no two maps match.
    const styleSeed = Math.floor(this.rng() * 6);
    for (let side = 0; side < 2; side++) {
      const banks = side === 0 ? topBanks : bottomBanks;
      let roomIdx = 0;
      for (let b = 0; b < banks.length; b++) {
        let cursor = bankStart[b];
        for (const size of banks[b]) {
          const x0 = cursor;
          const x1 = x0 + size.w - 1;
          cursor = x1 + 2;
          const z0 = side === 0 ? topWallZ - size.d : bottomWallZ + 1;
          const z1 = z0 + size.d - 1;
          this._carve(x0, z0, x1, z1);
          const doorX = x0 + Math.floor(size.w / 2);
          const doorZ = side === 0 ? topWallZ : bottomWallZ;
          this.grid.solid[doorZ * W + doorX] = 0;
          const room = {
            id: `${this.def.id}_r${side}${roomIdx}`,
            name: `Room ${roomNumberBase[side] + roomIdx}`,
          index: this.rooms.length,
          size: size.id, cols: size.cols, rows: size.rows, spots: size.cols * size.rows,
          depthTiles: size.d, geometryExpanded: false,
          x0, x1, z0, z1,
          minX: x0 * TILE, maxX: (x1 + 1) * TILE,
          minZ: z0 * TILE, maxZ: (z1 + 1) * TILE,
          center: { x: (x0 + x1 + 1) * TILE / 2, z: (z0 + z1 + 1) * TILE / 2 },
          doorTile: { tx: doorX, tz: doorZ },
          door: {
            tx: doorX, tz: doorZ,
            x: (doorX + 0.5) * TILE, z: (doorZ + 0.5) * TILE,
            approachX: (doorX + 0.5) * TILE,
            approachZ: (doorZ + 0.5) * TILE + (side === 0 ? 1.35 : -1.35),
            side: side === 0 ? 'south' : 'north',
            hp: DOOR_BASE_HP, maxHp: DOOR_BASE_HP, level: 1, broken: false, open: 0, hits: 0, locked: false
          },
          contains(x, z) { return x >= this.minX && x <= this.maxX && z >= this.minZ && z <= this.maxZ; },
          owner: null,
          ownerIsPlayer: false,
          structures: [],
          slots: [],
          secured: false,
          alarm: false
        };
        // Room traits add risk and reward without new art.
        const roll = this.rng();
        room.trait = roll < 0.16 ? 'rich' : roll < 0.28 ? 'quiet' : roll < 0.4 ? 'cursed' : 'normal';
        // Each bedroom gets its own wallpaper and floor finish (RoomStyles.js).
        // A map theme replaces the random cycle with the theme's own styles.
        room.style = themeRoomStyle(this.theme, room, styleSeed) || roomStyleFor(room, styleSeed);
        // The trait is part of doorMaxHp, so upgrades and restores keep it.
        this.refreshDoor(room);
        this._makeSlots(room);
          this.rooms.push(room);
          this.doorMap.set(doorZ * W + doorX, room);
          roomIdx++;
        }
      }
    }

    this.cafeteria = { minX: 2, maxX: 18, minZ: 2, maxZ: (H - 2) * TILE };
    this.utility = { minX: utilX * TILE, maxX: (W - 1) * TILE, minZ: 2, maxZ: (H - 2) * TILE };
    this.securityCenter = { x: (utilX + 2) * TILE, z: (this.corridorZ + 1) * TILE };
    this.start = { x: 12 * TILE, z: (this.corridorZ + 1.5) * TILE };

    // Monster entry points: cafeteria cellar stairs and the electrical room.
    this.monsterSpawns = [
      { x: 4 * TILE, z: (H - 3) * TILE },
      { x: 2.5 * TILE, z: 3 * TILE },
      { x: (this.W - 3) * TILE, z: (H - 3) * TILE }
    ].filter((p) => !this.solidAt(p.x, p.z));

    // AI survivor deployment: spaced along the main corridor and cafeteria so
    // a full roster of 8 AI survivors does not stack on a few tiles.
    this.survivorSpawns = [
      { x: 4 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 6 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 8 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 10 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 12 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 14 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 16 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: (utilX + 1) * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 8 * TILE, z: 4 * TILE }
    ].filter((p) => !this.solidAt(p.x, p.z));
  }

  /**
   * Twin-gallery layout: bedrooms north of the upper hall, an inner row of
   * chambers along the hall, and an outer row of bedrooms south of the lower
   * crypt gallery. Room, door and slot data match _layout so navigation, AI,
   * building and balance work the same way.
   */
  _layoutGallery(topSizes, bottomSizes, utilX) {
    const W = this.W, H = this.H, cz = this.corridorZ, g = this.gallery;
    const topWallZ = cz - 1, bottomWallZ = cz + 3;

    // Every walkable hall is recorded for scrap piles and interior dressing.
    this.halls = [];
    const addHall = (x0, x1, z0, z1, extra = {}) => {
      this._carve(x0, z0, x1, z1);
      this.halls.push({ x0, x1, z0, z1, ...extra });
    };
    // Upper hall (main corridor, 3 tiles wide) and the lower crypt gallery
    // (4 tiles wide, 8 m, so the 4 m imported cells snap cleanly). The gallery
    // is flagged so the procedural gothic hall kit leaves it to ImportedMaps.js.
    addHall(9, utilX - 1, cz, cz + 2);
    addHall(9, utilX - 1, g.z0, g.z1, { imported: true });
    // Cafeteria at the west end and utility wing at the east end join both halls.
    this._carve(1, 1, 8, H - 2);
    this._carve(utilX, 1, W - 2, H - 2);

    const styleSeed = Math.floor(this.rng() * 6);
    const makeRoom = (size, cursor, cfg) => {
      const x0 = cursor, x1 = x0 + size.w - 1;
      const z0 = cfg.top ? cfg.doorZ - size.d : cfg.z0;
      const z1 = z0 + size.d - 1;
      this._carve(x0, z0, x1, z1);
      const doorX = x0 + Math.floor(size.w / 2);
      const doorZ = cfg.doorZ;
      this.grid.solid[doorZ * W + doorX] = 0;
      const northDoor = cfg.side === 'north';
      const room = {
        id: `${this.def.id}_r${cfg.row}${cfg.idx}`,
        name: `Room ${cfg.base + cfg.idx}`,
        index: this.rooms.length,
        size: size.id, cols: size.cols, rows: size.rows, spots: size.cols * size.rows,
        depthTiles: size.d, geometryExpanded: false,
        x0, x1, z0, z1,
        minX: x0 * TILE, maxX: (x1 + 1) * TILE,
        minZ: z0 * TILE, maxZ: (z1 + 1) * TILE,
        center: { x: (x0 + x1 + 1) * TILE / 2, z: (z0 + z1 + 1) * TILE / 2 },
        doorTile: { tx: doorX, tz: doorZ },
        door: {
          tx: doorX, tz: doorZ,
          x: (doorX + 0.5) * TILE, z: (doorZ + 0.5) * TILE,
          approachX: (doorX + 0.5) * TILE,
          approachZ: (doorZ + 0.5) * TILE + (northDoor ? -1.35 : 1.35),
          side: northDoor ? 'north' : 'south',
          hp: DOOR_BASE_HP, maxHp: DOOR_BASE_HP, level: 1, broken: false, open: 0, hits: 0, locked: false
        },
        contains(x, z) { return x >= this.minX && x <= this.maxX && z >= this.minZ && z <= this.maxZ; },
        owner: null,
        ownerIsPlayer: false,
        structures: [],
        slots: [],
        secured: false,
        alarm: false,
        // Inner rooms have the lower gallery behind them: no expansion bays.
        noExpand: Boolean(cfg.noExpand)
      };
      const roll = this.rng();
      room.trait = roll < 0.16 ? 'rich' : roll < 0.28 ? 'quiet' : roll < 0.4 ? 'cursed' : 'normal';
      room.style = themeRoomStyle(this.theme, room, styleSeed) || roomStyleFor(room, styleSeed);
      this.refreshDoor(room);
      this._makeSlots(room);
      this.rooms.push(room);
      this.doorMap.set(doorZ * W + doorX, room);
      return x1 + 2;
    };

    // North row: doors open south into the upper hall.
    let cursor = 10;
    topSizes.forEach((size, i) => {
      cursor = makeRoom(size, cursor, { top: true, side: 'south', doorZ: topWallZ, row: 0, idx: i, base: 101 });
    });
    // Inner row: doors open north into the upper hall; the gallery sits behind them.
    cursor = 10;
    bottomSizes.forEach((size, i) => {
      cursor = makeRoom(size, cursor, { top: false, side: 'north', doorZ: bottomWallZ, z0: bottomWallZ + 1, row: 1, idx: i, base: 201, noExpand: true });
    });
    // Outer row: doors open north into the lower crypt gallery.
    cursor = 10;
    g.outerSizes.forEach((size, i) => {
      cursor = makeRoom(size, cursor, { top: false, side: 'north', doorZ: g.outerWallZ, z0: g.outerWallZ + 1, row: 2, idx: i, base: 301 });
    });

    this.cafeteria = { minX: 2, maxX: 18, minZ: 2, maxZ: (H - 2) * TILE };
    this.utility = { minX: utilX * TILE, maxX: (W - 1) * TILE, minZ: 2, maxZ: (H - 2) * TILE };
    this.securityCenter = { x: (utilX + 2) * TILE, z: (this.corridorZ + 1) * TILE };
    this.start = { x: 12 * TILE, z: (this.corridorZ + 1.5) * TILE };

    this.monsterSpawns = [
      { x: 4 * TILE, z: (H - 3) * TILE },
      { x: 2.5 * TILE, z: 3 * TILE },
      { x: (this.W - 3) * TILE, z: (H - 3) * TILE }
    ].filter((p) => !this.solidAt(p.x, p.z));

    this.survivorSpawns = [
      { x: 4 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 6 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 8 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 10 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 12 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 14 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 16 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: (utilX + 1) * TILE, z: (this.corridorZ + 1) * TILE },
      { x: 8 * TILE, z: 4 * TILE }
    ].filter((p) => !this.solidAt(p.x, p.z));
  }

  _makeSlots(room) {
    for (const p of slotGridPositions(room)) {
      room.slots.push({ x: p.x, z: p.z, structure: null });
    }
  }

  _buildMeshes() {
    const palette = this.def.palette;
    const W = this.W, H = this.H;
    // PBR surface sets per map (ambientCG). Painted canvas remains the fallback.
    const envCfg = {
      blackwood: { floor: 'wood_floor', floorTile: 5.0, wall: 'wallpaper', wallLift: 0.5, floorColor: '#cbc4b8', cornice: 'wood_panel' },
      hollowcreek: { floor: 'tiles_gothic', floorTile: 2.8, wall: 'plaster_cracked', wallLift: 0.58, floorColor: '#b8b6ae', cornice: 'wood_panel' },
      ashwood: { floor: 'blood_stone', floorTile: 4.2, wall: 'dungeon_brick', wallLift: 0.62, floorColor: '#c9bab4', cornice: 'wood_panel' },
      chapel: { floor: 'marble_black', floorTile: 3.0, wall: 'stone_carved', wallLift: 0.38, floorColor: '#8f95a2', cornice: 'stone_carved' },
      crypt: { floor: 'tiles_gothic', floorTile: 2.8, wall: 'nightmare_brick', wallLift: 0.56, floorColor: '#9aa3b4', cornice: 'stone_carved' }
    }[this.def.id] || { floor: 'wood_floor', floorTile: 5.0, wall: 'wallpaper', wallLift: 0.5, floorColor: '#cbc4b8', cornice: 'wood_panel' };

    // Ground: real grass texture around the building.
    const groundW = W * TILE + 100, groundH = H * TILE + 100;
    const grassMat = MaterialLibrary.material('grass', {
      repeatX: groundW / 7, repeatY: groundH / 7, color: '#8e9a80', roughness: 0.96, normalScale: 0.7
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(groundW, groundH), grassMat || mat('#0b0b0d'));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(W * TILE / 2, -0.07, H * TILE / 2);
    this.group.add(ground);

    // Floor: PBR wood or tiles; painted canvas texture when a set is missing.
    const floorMat = MaterialLibrary.material(envCfg.floor, {
      repeatX: (W * TILE) / envCfg.floorTile, repeatY: (H * TILE) / envCfg.floorTile,
      color: envCfg.floorColor, roughness: 0.8, metalness: 0.03, normalScale: 0.8
    }) || new THREE.MeshLambertMaterial({ map: floorTexture(palette, W * TILE, H * TILE) });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * TILE, H * TILE), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(W * TILE / 2, 0, H * TILE / 2);
    this.group.add(floor);

    this._envCfg = envCfg;
    this._buildWallMeshes();
  }

  /** Soft floor glow per room: grey unclaimed, blue claimed, red when the AI owner is dead. */
  _buildRoomGlow() {
    for (const room of this.rooms) {
      const w = Math.max(1, room.maxX - room.minX - 0.5);
      const d = Math.max(1, room.maxZ - room.minZ - 0.5);
      const material = new THREE.MeshBasicMaterial({
        color: ROOM_GLOW_COLORS.unclaimed, transparent: true, opacity: ROOM_GLOW_BASE.unclaimed,
        depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(room.center.x, 0.022, room.center.z);
      mesh.renderOrder = 1;
      this.group.add(mesh);
      room.glow = mesh;
      room._glowState = '';
    }
  }

  _fitRoomGlow(room) {
    if (!room?.glow) return;
    const w = Math.max(1, room.maxX - room.minX - 0.5);
    const d = Math.max(1, room.maxZ - room.minZ - 0.5);
    room.glow.geometry.dispose();
    room.glow.geometry = new THREE.PlaneGeometry(w, d);
    room.glow.position.set(room.center.x, 0.022, room.center.z);
  }

  /** Grey: unclaimed. Blue: claimed and alive. Red: the owner died. */
  roomGlowState(room) {
    if (!room?.owner) return 'unclaimed';
    if (room.ownerDead) return 'dead';
    if (room.owner === 'bot' && room.ai && room.ai.alive === false) return 'dead';
    return 'claimed';
  }

  /** Build or rebuild wall, cap and skirting meshes from the live solid grid. */
  _buildWallMeshes() {
    const palette = this.def.palette;
    const envCfg = this._envCfg || { wall: 'plaster', wallLift: 0.64 };
    const W = this.W, H = this.H;
    if (this._wallObjects) {
      for (const o of this._wallObjects) {
        this.group.remove(o);
        o.geometry?.dispose?.();
      }
    }
    // Only solid tiles that touch a walkable tile get meshes.
    const positions = [];
    for (let z = 0; z < H; z++) {
      for (let x = 0; x < W; x++) {
        if (this.grid.solid[z * W + x] !== 1) continue;
        let touching = false;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, nz = z + dz;
          if (nx >= 0 && nz >= 0 && nx < W && nz < H && this.grid.solid[nz * W + nx] === 0) { touching = true; break; }
        }
        if (touching) positions.push([x, z]);
      }
    }

    const wallGeo = new THREE.BoxGeometry(TILE, 2.7, TILE);
    const wallMat = MaterialLibrary.material(envCfg.wall, {
      repeatX: 1, repeatY: 1, color: '#ffffff', roughness: 0.95, normalScale: 0.85
    }) || new THREE.MeshLambertMaterial({ color: new THREE.Color('#ffffff'), flatShading: true });
    const walls = new THREE.InstancedMesh(wallGeo, wallMat, positions.length);
    const capGeo = new THREE.BoxGeometry(TILE + 0.02, 0.14, TILE + 0.02);
    const capMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(palette.wallTop), flatShading: true });
    const caps = new THREE.InstancedMesh(capGeo, capMat, positions.length);
    const dummy = new THREE.Object3D();
    const base = new THREE.Color(palette.wall).lerp(new THREE.Color('#ffffff'), envCfg.wallLift);
    const c2 = new THREE.Color();
    positions.forEach(([x, z], i) => {
      dummy.position.set((x + 0.5) * TILE, 1.35, (z + 0.5) * TILE);
      dummy.updateMatrix();
      walls.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 2.72;
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
      const v = 0.86 + this.rng() * 0.28;
      c2.copy(base).multiplyScalar(v);
      walls.setColorAt(i, c2);
    });
    walls.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    if (walls.instanceColor) walls.instanceColor.needsUpdate = true;

    // Skirting along walls for depth.
    const trimGeo = new THREE.BoxGeometry(TILE, 0.22, TILE + 0.04);
    const trimMat = new THREE.MeshLambertMaterial({ color: new THREE.Color('#151514'), flatShading: true });
    const trims = new THREE.InstancedMesh(trimGeo, trimMat, positions.length);
    positions.forEach(([x, z], i) => {
      dummy.position.set((x + 0.5) * TILE, 0.11, (z + 0.5) * TILE);
      dummy.updateMatrix();
      trims.setMatrixAt(i, dummy.matrix);
    });
    trims.instanceMatrix.needsUpdate = true;
    // Carved cornice band under the wall cap (instanced, one draw call).
    const corniceGeo = new THREE.BoxGeometry(TILE + 0.14, 0.16, TILE + 0.14);
    const corniceMat = MaterialLibrary.material(envCfg.cornice || 'wood_panel', {
      repeatX: 1, repeatY: 1, color: '#8e857b', roughness: 0.86, normalScale: 0.8
    }) || trimMat;
    const cornices = new THREE.InstancedMesh(corniceGeo, corniceMat, positions.length);
    positions.forEach(([x, z], i) => {
      dummy.position.set((x + 0.5) * TILE, 2.54, (z + 0.5) * TILE);
      dummy.updateMatrix();
      cornices.setMatrixAt(i, dummy.matrix);
    });
    cornices.instanceMatrix.needsUpdate = true;
    this._wallObjects = [walls, caps, trims, cornices];
    this.group.add(walls, caps, trims, cornices);
  }

  /** Open one more outer bay behind a room: add its depth, then refresh walls and dressing. */
  expandRoomGeometry(room) {
    if (!room || room.noExpand) return false;
    const ext = room.depthTiles || (room.z1 - room.z0 + 1);
    const topRoom = room.door.side === 'south';
    let nz0 = room.z0, nz1 = room.z1;
    if (topRoom) nz0 -= ext;
    else nz1 += ext;
    if (nz0 < 0 || nz1 >= this.H) return false;
    room.z0 = nz0;
    room.z1 = nz1;
    room.minZ = room.z0 * TILE;
    room.maxZ = (room.z1 + 1) * TILE;
    room.center.z = (room.z0 + room.z1 + 1) * TILE / 2;
    this._carve(room.x0, room.z0, room.x1, room.z1);
    room.geometryExpanded = true;
    this._buildWallMeshes();
    // Move the fallback props that are used before imported dressing loads.
    if (room.window) {
      room.window.position.set(room.center.x, 0, topRoom ? room.minZ + 0.03 : room.maxZ - 0.03);
      room.window.rotation.y = topRoom ? 0 : Math.PI;
    }
    if (room.poster) room.poster.position.z = room.center.z + (room.index % 2 === 0 ? -1.1 : 1.1);
    if (room.blood) room.blood.position.set(room.center.x + 0.6, 0, room.center.z - 0.4);
    this._fitRoomGlow(room);
    redressRoom(this, room);
    return true;
  }


  /** Build one door frame, leaf pivot, lamp and shield group at a tile centre. */
  _makeDoorAssembly(x, z, rotationY = 0) {
    const frameMat = mat('#2e2118');
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotationY;
    const post1 = new THREE.Mesh(BOX(0.16, 2.4, 1.0), frameMat);
    post1.position.set(-1.0, 1.2, 0);
    const post2 = post1.clone();
    post2.position.x = 1.0;
    const lintel = new THREE.Mesh(BOX(2.16, 0.22, 1.0), frameMat);
    lintel.position.y = 2.38;
    const bracket = new THREE.Mesh(BOX(0.14, 0.14, 0.1), frameMat);
    bracket.position.set(0, 2.56, 0.2);
    g.add(post1, post2, lintel, bracket);
    // leaf pivots from one side; the leaf model is rebuilt on each upgrade
    const leaf = new THREE.Group();
    leaf.position.set(-0.92, 0, 0);
    g.add(leaf);
    // lantern shows the door tier colour from a distance
    const lamp = new THREE.Mesh(SPH(0.085, 6, 4), mat('#ffb35c', { emissive: '#ffb35c', emissiveIntensity: 2.1 }));
    lamp.position.set(0, 2.68, 0.26);
    g.add(lamp);
    // Jess's door shield: a cyan barrier in front of the leaf.
    const shield = new THREE.Mesh(
      BOX(1.95, 2.3, 0.06),
      new THREE.MeshBasicMaterial({ color: '#6fd6e8', transparent: true, opacity: 0.3, depthWrite: false })
    );
    shield.position.set(0, 1.15, 0.22);
    shield.visible = false;
    g.add(shield);
    const lockMesh = new THREE.Mesh(
      BOX(0.34, 0.24, 0.08),
      new THREE.MeshBasicMaterial({ color: '#ffc552' })
    );
    lockMesh.position.set(0, 1.2, 0.26);
    lockMesh.visible = false;
    g.add(lockMesh);
    this.group.add(g);
    return { group: g, leaf, lamp, shieldMesh: shield, lockMesh, frameParts: [post1, post2, lintel, bracket] };
  }

  _buildDoors() {
    this.rooms.forEach((room) => {
      Object.assign(room.door, this._makeDoorAssembly(room.door.x, room.door.z));
      this.doors.push(room.door);
      this._doorVisual(room);
    });
  }

  /** Add a connecting doorway with a wooden door in the wall between two touching rooms. */
  addAdjoiningDoor(roomA, roomB) {
    if (!roomA || !roomB || roomA === roomB) return null;
    const existing = this.adjoiningDoors.find((d) => (d.a === roomA && d.b === roomB) || (d.a === roomB && d.b === roomA));
    if (existing) return existing;
    const wall = adjoiningWallTile(roomA, roomB);
    if (!wall) return null;
    const { tx, tz } = wall;
    if (tx < 0 || tz < 0 || tx >= this.W || tz >= this.H) return null;
    this.grid.solid[tz * this.W + tx] = 0;
    this._buildWallMeshes();
    const x = (tx + 0.5) * TILE, z = (tz + 0.5) * TILE;
    const assembly = this._makeDoorAssembly(x, z, Math.PI / 2);
    const d = {
      tx, tz, x, z, side: 'east', interior: true, a: roomA, b: roomB,
      level: 1, hp: DOOR_BASE_HP, maxHp: DOOR_BASE_HP, broken: false, open: 0, hits: 0,
      diamond: false, ...assembly
    };
    this.adjoiningDoors.push(d);
    this._doorVisual({ door: d });
    // Rebuild the imported room dressing without wall pieces across the doorway.
    redressRoom(this, roomA);
    redressRoom(this, roomB);
    return d;
  }

  _buildProps() {
    const add = (prop, x, z, ry = 0) => {
      prop.position.set(x, 0, z);
      prop.rotation.y = ry;
      this.group.add(prop);
      return prop;
    };
    const H = this.H;

    // ---- cafeteria ----
    const cafeZ = (this.corridorZ + 1) * TILE;
    add(buildProp('counter'), 5 * TILE, cafeZ - 4.2, 0);
    add(buildProp('counter'), 5 * TILE, cafeZ + 4.2, 0);
    for (let i = 0; i < 2; i++) {
      add(buildProp('table'), (3.1 + i * 2.9) * TILE, (this.corridorZ - 1.6) * TILE);
      add(buildProp('chair'), (3.1 + i * 2.9) * TILE - 1.3, (this.corridorZ - 1.6) * TILE, Math.PI / 2);
      add(buildProp('chair'), (3.1 + i * 2.9) * TILE + 1.3, (this.corridorZ - 1.6) * TILE, -Math.PI / 2);
    }
    for (let i = 0; i < 2; i++) {
      add(buildProp('table'), (3.2 + i * 4.2) * TILE, (this.corridorZ + 3.6) * TILE);
    }
    add(buildProp('vending'), 7.4 * TILE, 2.2 * TILE, Math.PI);
    add(buildProp('vending'), 7.4 * TILE, 3.4 * TILE, Math.PI);
    add(buildProp('barrel'), 1.6 * TILE, 1.8 * TILE);
    add(buildProp('barrel'), 2.2 * TILE, 1.6 * TILE);
    this.stairsProps.push(add(buildProp('stairs'), 1.8 * TILE, (H - 3) * TILE, Math.PI));
    add(buildProp('plant'), 1.4 * TILE, (this.corridorZ + 1) * TILE);
    add(buildProp('poster', { variant: 'warning' }), 1.08 * TILE, (this.corridorZ - 1) * TILE, Math.PI / 2);
    // emergency light
    const exitLight = add(buildProp('lamp', { light: '#e86b5f' }), 8.4 * TILE, (this.corridorZ + 1) * TILE);
    exitLight.position.y = 0;

    // ---- security office / electrical room ----
    const utilX = this.utility.minX;
    add(buildProp('counter'), utilX + 3.2, 3.6, 0);
    add(buildProp('chair'), utilX + 3.2, 4.6, Math.PI);
    for (let i = 0; i < 3; i++) add(buildProp('locker'), utilX + 0.9 + i * 1.3, 1.6);
    add(buildProp('poster', { variant: 'spiral' }), utilX + 0.1, 6, Math.PI / 2);
    add(buildProp('barrel'), utilX + 1.2, this.H * TILE - 3.2);
    add(buildProp('crate'), utilX + 2.6, this.H * TILE - 3.2);
    add(buildProp('crate'), utilX + 3.6, this.H * TILE - 3.2);
    this.stairsProps.push(add(buildProp('stairs'), utilX + 1.4, this.H * TILE - 5.4, Math.PI / 2));
    this.utilityProps = { counter: utilX + 3.2, lockersX: utilX + 0.9 };

    // ---- hallway clutter ----
    const inSpine = (x) => this.spines.some((sp) => x >= sp.x * TILE - 3 && x <= (sp.x + 3) * TILE + 3);
    for (let x = 13 * TILE; x < this.utility.minX - 3; x += 18) {
      if (inSpine(x)) continue;
      add(buildProp('plant'), x, this.corridorZ * TILE + 0.7);
      add(buildProp('barrel'), x + 1.6, this.corridorZ * TILE + 0.7);
    }

    // ---- rooms: windows, posters, furniture ----
    this.rooms.forEach((room) => {
      const isTop = room.door.side === 'south';
      // Rooms differ in depth, so each window sits on its own outer wall.
      const wallZ = isTop ? room.minZ + 0.03 : room.maxZ - 0.03;
      const ry = isTop ? 0 : Math.PI;
      const win = buildProp('window', { light: isTop ? '#4a6a8a' : '#3e5a74' });
      win.position.set(room.center.x, 0, wallZ);
      win.rotation.y = ry;
      this.group.add(win);
      const poster = buildProp('poster', { variant: room.index % 3 === 0 ? 'warning' : room.index % 3 === 1 ? 'map' : 'spiral' });
      poster.position.set(room.minX + 0.04, 0, room.center.z + (room.index % 2 === 0 ? -1.1 : 1.1));
      poster.rotation.y = Math.PI / 2;
      this.group.add(poster);
      // built-in nightstand near the door
      const stand = buildProp('crate');
      stand.position.set(room.door.x - 2.2, 0, room.door.z + (isTop ? -1.3 : 1.3));
      stand.scale.set(0.7, 0.7, 0.7);
      this.group.add(stand);
      // blood stain in some rooms
      if (room.index % 3 === 0) {
        const blood = buildProp('blood');
        blood.position.set(room.center.x + 0.6, 0, room.center.z - 0.4);
        this.group.add(blood);
        this.bloodProp = blood;
      }
      room.window = win;
      room.poster = poster;
      room.crate = stand;
      if (this.bloodProp) room.blood = this.bloodProp;
      this.bloodProp = null;
    });

    // corridor lamps
    const utilTileX = this.utility.minX / TILE;
    for (let x = 12; x < utilTileX; x += 5) {
      const lamp = buildProp('lamp', { light: this.def.palette.light });
      lamp.position.set(x * TILE, 0, (this.corridorZ + 1) * TILE);
      this.group.add(lamp);
      this.fixtures.push({ mesh: lamp, panel: lamp.userData.lightPanel, x: x * TILE, z: (this.corridorZ + 1) * TILE, phase: this.rng() * 10 });
    }
    // Gallery maps: lamps down the middle of the lower crypt gallery.
    if (this.gallery) {
      const gz = (this.gallery.z0 + 2) * TILE;
      for (let x = 12; x < utilTileX; x += 8) {
        const lamp = buildProp('lamp', { light: this.def.palette.light });
        lamp.position.set(x * TILE, 0, gz);
        this.group.add(lamp);
        this.fixtures.push({ mesh: lamp, panel: lamp.userData.lightPanel, x: x * TILE, z: gz, phase: this.rng() * 10 });
      }
    }
    // Ring maps: lamps in the back halls and spine halls.
    if (this.ring) {
      for (let x = 14; x < utilTileX; x += 11) {
        for (const tz of [2, this.H - 3]) {
          if (this.grid.solid[tz * this.W + x] !== 0) continue;
          const lamp = buildProp('lamp', { light: this.def.palette.light });
          lamp.position.set(x * TILE, 0, tz * TILE);
          this.group.add(lamp);
          this.fixtures.push({ mesh: lamp, panel: lamp.userData.lightPanel, x: x * TILE, z: tz * TILE, phase: this.rng() * 10 });
        }
      }
      for (const sp of this.spines) {
        for (const tz of [Math.max(3, this.corridorZ - 8), Math.min(this.H - 4, this.corridorZ + 10)]) {
          const lamp = buildProp('lamp', { light: this.def.palette.light });
          lamp.position.set((sp.x + 1) * TILE, 0, tz * TILE);
          this.group.add(lamp);
          this.fixtures.push({ mesh: lamp, panel: lamp.userData.lightPanel, x: (sp.x + 1) * TILE, z: tz * TILE, phase: this.rng() * 10 });
        }
      }
    }
    // cafeteria + utility lamps
    for (const p of [
      { x: 4.5 * TILE, z: (this.corridorZ - 1) * TILE },
      { x: 4.5 * TILE, z: (this.corridorZ + 3.5) * TILE },
      { x: 6 * TILE, z: (this.corridorZ + 1) * TILE },
      { x: utilX + 3, z: 3.4 },
      { x: utilX + 3, z: this.H * TILE - 4 }
    ]) {
      const lamp = buildProp('lamp', { light: this.def.palette.light });
      lamp.position.set(p.x, 0, p.z);
      this.group.add(lamp);
      this.fixtures.push({ mesh: lamp, panel: lamp.userData.lightPanel, x: p.x, z: p.z, phase: this.rng() * 10 });
    }
  }

  _buildScrap() {
    const candidates = [];
    const seen = new Set();
    // Every hall can hold a pile: main corridor, back halls and spine halls.
    for (const hall of this.halls || []) {
      for (let tz = hall.z0; tz <= hall.z1; tz++) {
        for (let tx = Math.max(10, hall.x0); tx <= Math.min(this.W - 4, hall.x1); tx++) {
          const key = tz * this.W + tx;
          if (seen.has(key) || this.grid.solid[key] !== 0) continue;
          seen.add(key);
          candidates.push({ x: (tx + 0.5) * TILE, z: (tz + 0.5) * TILE });
        }
      }
    }
    for (let i = 0; i < 12 && candidates.length; i++) {
      const idx = Math.floor(this.rng() * candidates.length);
      const pos = candidates.splice(idx, 1)[0];
      const node = buildProp('scrap');
      node.position.set(pos.x, 0, pos.z);
      this.group.add(node);
      this.scrap.push({ x: pos.x, z: pos.z, amount: 18 + Math.floor(this.rng() * 14), taken: false, mesh: node });
    }
    // extra piles in the cafeteria corners
    for (const p of [{ x: 6.2 * TILE, z: 3.2 * TILE }, { x: 3.4 * TILE, z: (this.H - 3) * TILE }]) {
      const node = buildProp('scrap');
      node.position.set(p.x, 0, p.z);
      this.group.add(node);
      this.scrap.push({ x: p.x, z: p.z, amount: 26, taken: false, mesh: node });
    }
  }

  /** Forest clearing around the dorm: real trees, plants, rocks and logs. */
  _buildScenery() {
    const sx = this.W * TILE, sz = this.H * TILE;
    const site = new THREE.Group();
    this.group.add(site);
    this.scenery = site;
    const rng = makeRng(seedFromString(this.def.id + 'env'));
    // Keep random foliage out of the footprints of imported landmarks.
    const clear = sceneryClear(this);
    const clearAt = (x, z) => clear.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
    const place = (key, x, z, target, opts = {}) => {
      if (clear.length && clearAt(x, z)) return null;
      const m = ModelLibrary.get(key, { lod: opts.lod !== false });
      if (!m) return null;
      const info = ModelLibrary.fit(m, target);
      if (!info) return null;
      m.position.set(x, opts.y ?? 0, z);
      m.rotation.y = opts.ry ?? rng() * Math.PI * 2;
      if (opts.tilt) { m.rotation.z = (rng() - 0.5) * opts.tilt; m.rotation.x = (rng() - 0.5) * opts.tilt; }
      site.add(m);
      return m;
    };
    const margin = 5.5;
    // Photoreal broadleaf trees (Poly Haven) with pines, a birch and dead trunks.
    const trees = ['env:island_tree', 'env:oak_old', 'env:pine', 'env:island_tree', 'env:birch', 'env:pine2'];
    // Tree line on the west, east and north sides; a lower row to the south.
    for (let i = 0; i < 3; i++) place(trees[i % trees.length], -margin - rng() * 9, 4 + rng() * (sz - 8), { h: 5.4 + rng() * 2.0 }, { tilt: 0.04 });
    for (let i = 0; i < 3; i++) place(trees[(i + 1) % trees.length], sx + margin + rng() * 9, 4 + rng() * (sz - 8), { h: 5.4 + rng() * 2.0 }, { tilt: 0.04 });
    for (let i = 0; i < 7; i++) {
      const key = i % 4 === 0 ? 'env:quiver_tree' : trees[(i + 2) % trees.length];
      place(key, 2 + rng() * (sx - 4), -margin - rng() * 10, { h: key === 'env:quiver_tree' ? 4.6 + rng() * 1.8 : key === 'env:island_tree' ? 5.6 + rng() * 2.0 : 4.4 + rng() * 2.2 }, { tilt: 0.04 });
    }
    for (let i = 0; i < 5; i++) place(i % 2 === 0 ? 'env:pine2' : 'env:pine', 4 + rng() * (sx - 8), sz + margin + 6 + rng() * 9, { h: 3.6 + rng() * 1.6 }, { tilt: 0.05 });
    // Shrubs and ferns close to the outer walls.
    for (let i = 0; i < 10; i++) {
      const side = i % 4;
      let x, z;
      if (side === 0) { x = -2.5 - rng() * 3; z = 2 + rng() * (sz - 4); }
      else if (side === 1) { x = sx + 2.5 + rng() * 3; z = 2 + rng() * (sz - 4); }
      else if (side === 2) { x = 2 + rng() * (sx - 4); z = -2.5 - rng() * 3; }
      else { x = 2 + rng() * (sx - 4); z = sz + 2.5 + rng() * 3; }
      const key = i % 3 === 0 ? 'env:shrub' : i % 3 === 1 ? 'env:fern' : 'env:lady_fern';
      place(key, x, z, { h: key === 'env:shrub' ? 0.9 + rng() * 0.5 : 0.45 + rng() * 0.3 }, { y: -0.02 });
    }
    // Grass tufts and undergrowth all around the site.
    const tufts = ['env:grass_tuft', 'env:grass_dune', 'env:undergrowth'];
    for (let i = 0; i < 20; i++) {
      const side = i % 4;
      let x, z;
      if (side === 0) { x = -1 - rng() * 8; z = rng() * sz; }
      else if (side === 1) { x = sx + 1 + rng() * 8; z = rng() * sz; }
      else if (side === 2) { x = rng() * sx; z = -1 - rng() * 8; }
      else { x = rng() * sx; z = sz + 1 + rng() * 8; }
      place(tufts[i % tufts.length], x, z, { h: 0.3 + rng() * 0.28 }, { y: -0.02 });
    }
    // Rocks, stumps, fallen wood and a few larger shrubs.
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? -1 : 1;
      const x = side < 0 ? -3 - rng() * 7 : sx + 3 + rng() * 7;
      place('env:rock', x, 4 + rng() * (sz - 8), { h: 0.45 + rng() * 0.7 }, { y: -0.06 });
    }
    place('env:tree_stump', -3.5, sz * 0.32, { h: 0.5 }, { y: -0.02 });
    place('env:tree_stump', sx + 4, sz * 0.72, { h: 0.55 }, { y: -0.02 });
    place('env:dead_trunk', -5.5, sz * 0.68, { w: 3.6, h: 0.5, d: 1.2 }, { y: 0.02 });
    place('env:dead_trunk', sx + 5, sz * 0.2, { w: 3.2, h: 0.5, d: 1.2 }, { y: 0.02 });
    place('env:mossy_log', sx * 0.3, -4.5, { w: 3.2, h: 0.5, d: 1.0 }, { y: 0.02 });
    place('env:shrub', sx * 0.75, -4.2, { h: 1.5 });
    place('env:shrub', 4, sz + 4.2, { h: 1.3 });
  }

  /** Atmosphere: a single Points layer of drifting embers or dust motes per map. */
  _buildAmbient() {
    const cfg = this.quality || {};
    const count = Math.max(12, Math.round(cfg.ambient || 56));
    const rng = makeRng(seedFromString(this.def.id + 'ambient'));
    const palettes = {
      blackwood: ['#ffb35c', '#ffd08a', '#c96a3c'],
      hollowcreek: ['#bfe8ea', '#d9f4f4', '#8fb9c4'],
      ashwood: ['#ff9a6a', '#ffc48a', '#d86a4a'],
      chapel: ['#f2e2b0', '#d9c99a', '#fff1c9'],
      crypt: ['#b8d4f2', '#8aa6c9', '#e6f0ff']
    };
    const colors = palettes[this.def.id] || ['#e8c79a', '#bfa27a', '#ffffff'];
    const sx = this.W * TILE, sz = this.H * TILE;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const speed = new Float32Array(count);
    const rise = new Float32Array(count);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const j = i * 3;
      base[j] = -6 + rng() * (sx + 12);
      base[j + 1] = 0.25 + rng() * 0.05;
      base[j + 2] = -6 + rng() * (sz + 12);
      pos[j] = base[j];
      pos[j + 1] = base[j + 1] + rng() * 3.8;
      pos[j + 2] = base[j + 2];
      c.set(colors[Math.floor(rng() * colors.length)]);
      col[j] = c.r; col[j + 1] = c.g; col[j + 2] = c.b;
      phase[i] = rng() * 10;
      speed[i] = 0.25 + rng() * 0.55;
      rise[i] = 0.16 + rng() * 0.3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.075, vertexColors: true, transparent: true, opacity: 0.72,
      depthWrite: false, sizeAttenuation: true, blending: THREE.AdditiveBlending
    });
    const points = new THREE.Points(geo, mat);
    points.name = 'ambient';
    points.frustumCulled = false;
    this.group.add(points);
    this.ambient = { points, count, base, phase, speed, rise, span: 4.0 };
  }

  _updateAmbient(t) {
    const a = this.ambient;
    if (!a) return;
    const attr = a.points.geometry.attributes.position;
    const arr = attr.array;
    for (let i = 0; i < a.count; i++) {
      const j = i * 3;
      arr[j] = a.base[j] + Math.sin(t * a.speed[i] + a.phase[i]) * 0.85;
      arr[j + 1] = a.base[j + 1] + ((t * a.rise[i] + a.phase[i] * 0.7) % a.span);
      arr[j + 2] = a.base[j + 2] + Math.cos(t * a.speed[i] * 0.8 + a.phase[i]) * 0.85;
    }
    attr.needsUpdate = true;
  }

  _buildLights() {
    const palette = this.def.palette;
    const count = clamp(this.quality.lights, 2, 8);
    const chosen = [];
    // spread lights down the corridor, then cafeteria and utility
    const step = Math.max(1, Math.floor(this.fixtures.length / count));
    for (let i = 0; i < this.fixtures.length && chosen.length < count - 2; i += step) chosen.push(this.fixtures[i]);
    chosen.push(this.fixtures[this.fixtures.length - 1]);
    while (chosen.length < count) chosen.push(pick(this.fixtures));

    // On High and Ultra a couple of room lamps cast real shadows so furniture and
    // characters block the warm light. Other tiers keep plain point lights.
    const lampShadowCount = clamp(Number(this.quality?.lampShadows) || 0, 0, 2);
    for (const f of chosen) {
      const light = new THREE.PointLight(palette.light, 1.9, 19, 2);
      light.position.set(f.x, 2.45, f.z);
      this.group.add(light);
      this.lights.push({ light, fixture: f, base: 1.25 + this.rng() * 0.45, flicker: this.rng() < 0.4 });
      if (this.lights.length <= lampShadowCount) this._enableLampShadow(light);
      f.linked = light;
      // Soft halo around the lamp and a pool of light on the floor beneath it.
      const glowCfg = this.quality?.glow || 0;
      if (glowCfg > 0) {
        const tex = glowTexture();
        if (tex) {
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({
            map: tex, color: palette.light, transparent: true, opacity: 0.3 * glowCfg,
            blending: THREE.AdditiveBlending, depthWrite: false
          }));
          halo.position.set(f.x, 2.3, f.z);
          halo.scale.setScalar(2.4 + glowCfg * 1.3);
          this.group.add(halo);
          f.halo = halo;
          const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), new THREE.MeshBasicMaterial({
            map: tex, color: palette.light, transparent: true, opacity: 0.14 * glowCfg,
            blending: THREE.AdditiveBlending, depthWrite: false
          }));
          pool.rotation.x = -Math.PI / 2;
          pool.position.set(f.x, 0.046, f.z);
          pool.renderOrder = 1;
          this.group.add(pool);
          f.pool = pool;
        }
      }
    }
    // Cool fill plus a low ambient so interiors read without light baking.
    // The theme accent warms the sky fill and the ground bounce follows the fog.
    const theme = this.theme || {};
    const hemi = new THREE.HemisphereLight(theme.accent || '#9aa4c2', '#2a221d', 1.35);
    hemi.position.set(0, 20, 0);
    this.group.add(hemi);
    this.hemi = hemi;
    const ambient = new THREE.AmbientLight(theme.fog ? new THREE.Color(theme.fog).offsetHSL(0, 0.05, 0.24) : '#7a7488', 0.55);
    this.group.add(ambient);
    this.ambientLight = ambient;
  }

  _enableLampShadow(light) {
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.camera.near = 0.5;
    light.shadow.camera.far = 19;
    light.shadow.bias = -0.003;
    light.shadow.normalBias = 0.05;
    light.shadow.radius = 2;
  }

  /** Performance fallback: turn lamp shadows off when frames stay low. */
  downgradeLampShadows() {
    for (const l of this.lights || []) {
      if (!l.light?.castShadow) continue;
      l.light.castShadow = false;
      l.light.shadow.map?.dispose?.();
      l.light.shadow.map = null;
    }
  }

  /** God rays, drifting mist, wet-floor puddles, perimeter rain and lightning. */
  _buildAtmosphere() {
    const cfg = this.quality || {};
    const atmo = new THREE.Group();
    atmo.name = 'atmosphere';
    this.group.add(atmo);
    this.atmosphere = atmo;
    const theme = this.theme || {};
    const accent = theme.accent || this.def.palette.light || '#ffcf8a';
    const fogColor = theme.fog || this.def.palette.fog || '#0a0a10';
    const sx = this.W * TILE, sz = this.H * TILE;
    const tex = glowTexture();
    const rng = this.rng;

    // Soft light shafts fanning across the floor from a few lamps (Medium and up).
    // They lie flat and stay faint, so walls never clip them into hard streaks.
    if (cfg.godRays && tex && this.fixtures.length) {
      const step = Math.max(1, Math.floor(this.fixtures.length / 5));
      const picks = [];
      for (let i = 0; i < this.fixtures.length && picks.length < 5; i += step) picks.push(this.fixtures[i]);
      for (const f of picks) {
        const mat = new THREE.MeshBasicMaterial({
          map: tex, color: accent, transparent: true, opacity: 0.032,
          blending: THREE.AdditiveBlending, depthWrite: false
        });
        const ray = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 7.5), mat);
        ray.position.set(f.x, 0.062, f.z);
        ray.rotation.set(-Math.PI / 2, 0, rng() * Math.PI);
        atmo.add(ray);
        this.atmoRays.push({ mesh: ray, base: 0.032, phase: rng() * 6 });
      }
    }

    // Low mist cards near the floor.
    const mistCount = Math.min(20, cfg.mist || 0);
    if (mistCount > 0 && tex) {
      const tint = new THREE.Color(fogColor).offsetHSL(0, 0.04, 0.3);
      const geo = new THREE.PlaneGeometry(10, 7);
      for (let i = 0; i < mistCount; i++) {
        const mat = new THREE.MeshBasicMaterial({
          map: tex, color: tint, transparent: true, opacity: 0.075, depthWrite: false
        });
        const m = new THREE.Mesh(geo, mat);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = rng() * Math.PI;
        const x = 4 + rng() * Math.max(4, sx - 8);
        const z = 4 + rng() * Math.max(4, sz - 8);
        m.position.set(x, 0.26 + rng() * 0.12, z);
        atmo.add(m);
        this.atmoMist.push({ mesh: m, baseX: x, phase: rng() * 8, base: 0.075 });
      }
    }

    // Wet-floor puddles (High and up): smooth, glossy water sheets that reflect
    // the environment map instead of flat additive glow cards.
    const puddleCount = Math.min(16, cfg.puddles || 0);
    if (puddleCount > 0 && tex) {
      for (let i = 0; i < puddleCount; i++) {
        const mat = new THREE.MeshStandardMaterial({
          map: tex, color: '#26313f', transparent: true, opacity: 0.5,
          roughness: 0.06, metalness: 0.05, envMapIntensity: 3.0,
          depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
        });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), mat);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = rng() * Math.PI;
        m.scale.setScalar(0.8 + rng() * 0.9);
        m.position.set(4 + rng() * Math.max(4, sx - 8), 0.036, 4 + rng() * Math.max(4, sz - 8));
        m.renderOrder = 1;
        atmo.add(m);
        this.atmoPuddles.push({ mesh: m, base: 0.5, phase: rng() * 9 });
      }
    }

    // Rain outside the building perimeter.
    if (cfg.rain && typeof THREE.LineSegments === 'function') {
      const drops = cfg.puddles > 0 ? 320 : 180;
      const arr = new Float32Array(drops * 6);
      const speeds = new Float32Array(drops);
      const margin = 9;
      for (let i = 0; i < drops; i++) {
        const side = Math.floor(rng() * 4);
        let x, z;
        if (side === 0) { x = -margin + rng() * (sx + margin * 2); z = -margin + rng() * 6; }
        else if (side === 1) { x = -margin + rng() * (sx + margin * 2); z = sz + rng() * margin; }
        else if (side === 2) { x = -margin + rng() * 6; z = -margin + rng() * (sz + margin * 2); }
        else { x = sx + rng() * margin; z = -margin + rng() * (sz + margin * 2); }
        const y = rng() * 13;
        const len = 0.45 + rng() * 0.45;
        arr[i * 6] = x; arr[i * 6 + 1] = y; arr[i * 6 + 2] = z;
        arr[i * 6 + 3] = x - 0.06; arr[i * 6 + 4] = y - len; arr[i * 6 + 5] = z;
        speeds[i] = 13 + rng() * 9;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#a8bfe0', transparent: true, opacity: 0.24, depthWrite: false }));
      rain.frustumCulled = false;
      atmo.add(rain);
      this.atmoRain = { mesh: rain, arr, speeds, drops };
    }

    // Lightning light (triggers thunder in Game).
    if (cfg.rain) {
      const light = new THREE.PointLight('#cfe0ff', 0, 70, 1.4);
      light.position.set(sx * 0.5, 16, sz * 0.5);
      atmo.add(light);
      this.atmoLightning = light;
      this.lightningTimer = 5 + Math.random() * 9;
    }
  }

  consumeLightning() {
    if (!this._lightningEvent) return false;
    this._lightningEvent = false;
    return true;
  }

  /** Kick a door leaf when it is struck. Power 0..2. */
  shakeDoor(room, power = 1) {
    const d = room?.door;
    if (!d || !d.leaf || d.broken) return;
    if (!this._doorShakes) this._doorShakes = [];
    let s = this._doorShakes.find((x) => x.room === room);
    if (!s) {
      s = { room, t: 0, dur: 0.3, power: 0, baseX: d.leaf.position.x || 0, baseZ: d.leaf.rotation.z || 0 };
      this._doorShakes.push(s);
    }
    s.t = 0;
    s.power = Math.min(2, Math.max(s.power * 0.5, power));
  }

  /* ----------------------------- queries ----------------------------- */
  solidAt(x, z) { return solidTile(this.grid, Math.floor(x / TILE), Math.floor(z / TILE)); }

  doorBlocked(tx, tz) {
    const room = this.doorMap.get(tz * this.W + tx);
    return Boolean(room) && !room.door.broken;
  }

  /** A locked hall door stops every survivor, NPC and player from crossing that tile. */
  doorLocked(tx, tz) {
    const room = this.doorMap.get(tz * this.W + tx);
    return Boolean(room) && room.door.locked && !room.door.broken;
  }

  blockedForMonster(tx, tz) {
    return solidTile(this.grid, tx, tz) || this.doorBlocked(tx, tz);
  }

  roomAt(x, z) {
    for (const r of this.rooms) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return r;
    }
    return null;
  }

  nearestOpen(x, z) {
    for (let r = 0; r <= 6; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const px = x + dx * TILE;
          const pz = z + dz * TILE;
          if (!this.solidAt(px, pz)) return { x: px, z: pz };
        }
      }
    }
    return { x: this.start.x, z: this.start.z };
  }

  lineOfSight(ax, az, bx, bz) { return lineOfSight(this.grid, ax, az, bx, bz); }

  /** Sight for defenses: closed doors block the line of fire. */
  lineOfSightBlockingDoors(ax, az, bx, bz) {
    return lineOfSight(this.grid, ax, az, bx, bz, (tx, tz) => this.doorBlocked(tx, tz));
  }

  path(from, to, forMonster = false) {
    const blocked = (tx, tz) => this.doorLocked(tx, tz) || (forMonster && this.doorBlocked(tx, tz));
    return findPath(this.grid, from, to, blocked);
  }

  collides(x, z, r, forMonster = false) {
    const minX = Math.floor((x - r) / TILE);
    const maxX = Math.floor((x + r) / TILE);
    const minZ = Math.floor((z - r) / TILE);
    const maxZ = Math.floor((z + r) / TILE);
    for (let tz = minZ; tz <= maxZ; tz++) {
      for (let tx = minX; tx <= maxX; tx++) {
        const blocked = solidTile(this.grid, tx, tz)
          || (forMonster ? this.doorBlocked(tx, tz) : this.doorLocked(tx, tz));
        if (!blocked) continue;
        const nx = clamp(x, tx * TILE, (tx + 1) * TILE);
        const nz = clamp(z, tz * TILE, (tz + 1) * TILE);
        const dx = x - nx, dz = z - nz;
        if (dx * dx + dz * dz < r * r) return true;
      }
    }
    return false;
  }

  /** Slide-along-wall movement. Returns the new position and whether a door blocked it. */
  moveWithCollision(x, z, dx, dz, r, forMonster = false) {
    let nx = x, nz = z, hitDoor = false;
    const len = Math.hypot(dx, dz);
    if (!Number.isFinite(len) || len === 0) return { x: nx, z: nz, hitDoor };
    // Long moves are split into short steps so fast figures never skip through a wall or a closed door.
    const rr = Number(r) || 0.42;
    const steps = Math.max(1, Math.ceil(len / Math.min(0.2, Math.max(0.08, rr * 0.5))));
    const sx = dx / steps, sz = dz / steps;
    for (let i = 0; i < steps; i++) {
      if (sx !== 0) {
        if (!this.collides(nx + sx, nz, r, forMonster)) nx += sx;
        else if (forMonster && this.collides(nx + sx, nz, r, true)) hitDoor = this._doorAtRadius(nx + sx, nz, r) || hitDoor;
      }
      if (sz !== 0) {
        if (!this.collides(nx, nz + sz, r, forMonster)) nz += sz;
        else if (forMonster && this.collides(nx, nz + sz, r, true)) hitDoor = hitDoor || this._doorAtRadius(nx, nz + sz, r);
      }
    }
    return { x: nx, z: nz, hitDoor };
  }

  _doorAtRadius(x, z, r) {
    for (let tz = Math.floor((z - r) / TILE); tz <= Math.floor((z + r) / TILE); tz++) {
      for (let tx = Math.floor((x - r) / TILE); tx <= Math.floor((x + r) / TILE); tx++) {
        if (this.doorMap.has(tz * this.W + tx)) return true;
      }
    }
    return false;
  }

  doorRoomNear(x, z, maxDist = 2.6) {
    let best = null, bd = maxDist * maxDist;
    for (const room of this.rooms) {
      if (room.door.broken) continue;
      const dx = x - room.door.x, dz = z - room.door.z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = room; }
    }
    return best;
  }

  /* ----------------------------- door state ----------------------------- */
  doorMaxHp(room) { return this.doorHealthFor(room, room.door.level); }

  /** Door health at a given upgrade level, including traits and armour. */
  doorHealthFor(room, level) {
    const traitMult = ROOM_TRAITS[room.trait]?.door || 1;
    let hp = (DOOR_BASE_HP + (level - 1) * 150) * (room.door.bonus || 1) * traitMult;
    for (const s of room.structures) {
      if (s.dead) continue;
      const def = s.def;
      if (def.doorArmor) hp += def.doorArmor * s.level;
    }
    return Math.round(hp);
  }

  refreshDoor(room) {
    const max = this.doorMaxHp(room);
    const ratio = room.door.maxHp > 0 ? room.door.hp / room.door.maxHp : 1;
    room.door.maxHp = max;
    if (room.door.diamond) {
      // Wayne's Diamond Door never breaks and always stays at full health.
      room.door.broken = false;
      room.door.hp = max;
      room.door.open = 0;
      if (room.door.leaf) {
        room.door.leaf.rotation.set(0, 0, 0);
        room.door.leaf.position.y = 0;
      }
    } else {
      room.door.hp = Math.min(max, Math.max(1, max * ratio));
    }
    this._doorVisual(room);
    this._doorShieldVisual(room);
  }

  _doorShieldVisual(room) {
    const d = room.door;
    if (!d.shieldMesh) return;
    const hp = Number(d.shieldHp) || 0;
    d.shieldMesh.visible = hp > 0;
    if (hp > 0) d.shieldMesh.material.opacity = 0.12 + 0.22 * Math.min(1, hp / (d.shieldMax || 1));
  }

  _doorVisual(room) {
    const d = room.door;
    if (!d.leaf) return;
    if (d.lockMesh) d.lockMesh.visible = Boolean(d.locked && !d.broken);
    const level = Math.max(1, Math.floor(d.level) || 1);
    const diamond = Boolean(d.diamond);
    if (d.visualLevel === level && d._diamondDrawn === diamond && d._lockedDrawn === Boolean(d.locked) && d.leaf.children.length) return;
    d._lockedDrawn = Boolean(d.locked);
    d.visualLevel = level;
    d._diamondDrawn = diamond;
    const style = diamond
      ? {
          ...doorStyle(level), idx: 4, cycle: 0,
          frame: '#dff5ff', panel: '#b9e8ff', panelDark: '#8cc9e8', panelLight: '#e8fbff',
          wood: '#9ed8f2', metal: '#eefaff', trim: '#5f9fc2', glow: '#9fe8ff', lamp: '#c8f7ff'
        }
      : doorStyle(level);
    if (d.frameParts) {
      const frameMat = mat(style.frame);
      for (const part of d.frameParts) part.material = frameMat;
    }
    if (d.lamp) d.lamp.material = mat(style.lamp, { emissive: style.lamp, emissiveIntensity: 2.1 });
    const paint = (cfg) => { buildDoorLeaf(d.leaf, style, cfg); if (diamond) addDiamondDoor(d.leaf); };
    if (diamond) { paint(null); return; }
    const libCfg = libDoorFor(style);
    if (!libCfg) { paint(null); return; }
    // Upgrade cycles past the fifth use real library doors. Show the code door
    // at once, then swap in the library door as soon as its file is loaded.
    if (ModelLibrary.has(libCfg.key)) { paint(libCfg); return; }
    paint(null);
    ModelLibrary.load(libCfg.key).then(() => {
      if (this.disposed || d.visualLevel !== level || d.diamond) return;
      paint(libCfg);
    }).catch(() => {});
  }

  attackDoor(room, amount) {
    const d = room.door;
    if (d.broken || d.diamond) return false;
    if (d.shieldHp > 0) {
      d.shieldHp = Math.max(0, d.shieldHp - amount);
      d.hits++;
      this._doorShieldVisual?.(room);
      return false;
    }
    d.hp -= amount;
    d.hits++;
    if (typeof this.shakeDoor === 'function') this.shakeDoor(room, Math.min(1.4, 0.45 + amount / 60));
    if (d.hp <= 0) {
      d.hp = 0;
      d.broken = true;
      d.locked = false;
      if (d.lockMesh) d.lockMesh.visible = false;
      d.leaf.rotation.y = -1.9;
      d.leaf.position.y = -0.35;
      d.leaf.rotation.z = 0.5;
      return true;
    }
    return false;
  }

  repairDoor(room, amount) {
    const d = room.door;
    if (d.broken) {
      // A broken door is replaced by a fresh base Wooden Door.
      d.level = 1;
      d.broken = false;
      d.locked = false;
      d.open = 0;
      if (d.leaf) {
        d.leaf.rotation.set(0, 0, 0);
        d.leaf.position.y = 0;
      }
      this.refreshDoor(room);
      d.hp = d.maxHp;
      return true;
    }
    if (d.hp >= d.maxHp) return false;
    d.hp = Math.min(d.maxHp, d.hp + amount);
    return true;
  }

  upgradeDoor(room) {
    room.door.level++;
    this.refreshDoor(room);
    room.door.hp = room.door.maxHp;
    return true;
  }

  /* ----------------------------- runtime ----------------------------- */
  update(dt, focus) {
    this.time += dt;
    const t = this.time;
    if (this.dressingZones.length) updateInteriorDressing(this, focus);
    this._updateAmbient(t);
    for (const room of this.rooms) {
      const mesh = room.glow;
      if (!mesh) continue;
      const state = this.roomGlowState(room);
      if (room._glowState !== state) {
        room._glowState = state;
        mesh.material.color.set(ROOM_GLOW_COLORS[state]);
      }
      const pulse = 0.86 + 0.14 * Math.sin(t * (state === 'dead' ? 4.5 : 2.2) + room.index);
      mesh.material.opacity = ROOM_GLOW_BASE[state] * pulse;
    }

    for (const room of this.rooms) {
      const d = room.door;
      if (d.broken) continue;
      // survivors inside or next to the room push the door open
      let open = 0;
      if (room.owner === 'player') {
        const dx = focus.x - d.x, dz = focus.z - d.z;
        if (dx * dx + dz * dz < 14) open = 1;
      }
      if (!open && room.owner && room.owner !== 'player' && room.ai) {
        const a = room.ai;
        const dx = a.x - d.x, dz = a.z - d.z;
        if (dx * dx + dz * dz < 10) open = 1;
      }
      if (d.locked) open = 0;
      d.open = lerp(d.open, open, damp(7, dt));
      d.leaf.rotation.y = -d.open * 1.75;
    }

    // Connecting doors between owned rooms swing open near the player.
    for (const d of this.adjoiningDoors || []) {
      if (d.broken) continue;
      const dx = focus.x - d.x, dz = focus.z - d.z;
      const open = dx * dx + dz * dz < 14 ? 1 : 0;
      d.open = lerp(d.open, open, damp(7, dt));
      d.leaf.rotation.y = -d.open * 1.75;
    }

    for (const l of this.lights) {
      const f = l.fixture;
      if (l.flicker) {
        const wave = Math.sin(t * 9 + f.phase) * Math.sin(t * 2.7 + f.phase * 2);
        const on = wave > -0.85 ? 1 : 0.15;
        l.light.intensity = l.base * on * (this.lightScale ?? 1);
        if (f.panel) f.panel.material.emissiveIntensity = on * 1.6;
        if (f.halo) f.halo.material.opacity = 0.3 * (this.quality?.glow || 0) * on;
        if (f.pool) f.pool.material.opacity = 0.14 * (this.quality?.glow || 0) * on;
      }
    }

    // Prop lights: warm candle / brazier flicker from GothicProps.js.
    for (const p of this.propLights || []) {
      const f = 0.8 + 0.2 * Math.sin(t * 11 + p.phase) * Math.sin(t * 3.1 + p.phase * 0.7);
      p.light.intensity = p.base * f;
    }

    // Door impact shakes: wobble the leaf around its closed pose, then restore it.
    for (let i = (this._doorShakes?.length || 0) - 1; i >= 0; i--) {
      const s = this._doorShakes[i];
      const d = s.room?.door;
      if (!d || !d.leaf || d.broken) { this._doorShakes.splice(i, 1); continue; }
      s.t += dt;
      const k = Math.max(0, 1 - s.t / s.dur);
      d.leaf.position.x = s.baseX + Math.sin(s.t * 68) * 0.04 * s.power * k;
      d.leaf.rotation.z = s.baseZ + Math.sin(s.t * 56 + 1) * 0.035 * s.power * k;
      if (k <= 0) {
        d.leaf.position.x = s.baseX;
        d.leaf.rotation.z = s.baseZ;
        this._doorShakes.splice(i, 1);
      }
    }

    // Atmosphere: shafts breathe, mist drifts, puddles shimmer, rain falls, lightning flashes.
    for (const r of this.atmoRays) {
      r.mesh.material.opacity = r.base * (0.72 + 0.28 * Math.sin(t * 0.5 + r.phase));
    }
    for (const m of this.atmoMist) {
      m.mesh.position.x = m.baseX + Math.sin(t * 0.14 + m.phase) * 1.4;
      m.mesh.material.opacity = m.base * (0.7 + 0.3 * Math.sin(t * 0.27 + m.phase));
    }
    for (const p of this.atmoPuddles) {
      p.mesh.material.opacity = p.base * (0.72 + 0.28 * Math.sin(t * 1.7 + p.phase));
    }
    if (this.atmoRain) {
      const { arr, speeds, drops, mesh } = this.atmoRain;
      for (let i = 0; i < drops; i++) {
        const len = arr[i * 6 + 1] - arr[i * 6 + 4];
        let y = arr[i * 6 + 1] - speeds[i] * dt;
        if (y < 0) y += 13;
        arr[i * 6 + 1] = y;
        arr[i * 6 + 4] = y - len;
      }
      mesh.geometry.attributes.position.needsUpdate = true;
    }
    if (this.atmoLightning) {
      if (!this._lightningEvent && this.lightning <= 0) {
        this.lightningTimer -= dt;
        if (this.lightningTimer <= 0) {
          this.lightning = 1;
          this.lightningTimer = 9 + Math.random() * 16;
          this._lightningEvent = true;
        }
      }
      if (this.lightning > 0) {
        this.lightning = Math.max(0, this.lightning - dt * 3.8);
        const flick = 0.7 + 0.3 * Math.sin(t * 95);
        const flash = this.lightning * flick;
        this.atmoLightning.intensity = flash * 7;
        // The flash washes the whole room and brightens puddle reflections briefly.
        if (this.hemi) this.hemi.intensity = 1.35 + flash * 1.6;
        if (this.ambientLight) this.ambientLight.intensity = 0.55 + flash * 0.6;
        for (const p of this.atmoPuddles) {
          if (p.mesh.material.isMeshStandardMaterial) p.mesh.material.envMapIntensity = 3.0 + flash * 4.5;
        }
      } else {
        this.atmoLightning.intensity = 0;
        if (this.hemi) this.hemi.intensity = 1.35;
        if (this.ambientLight) this.ambientLight.intensity = 0.55;
        for (const p of this.atmoPuddles) {
          if (p.mesh.material.isMeshStandardMaterial) p.mesh.material.envMapIntensity = 3.0;
        }
      }
    }

    for (const s of this.scrap) {
      if (s.taken) continue;
      if (s.mesh.userData.glint) {
        s.mesh.userData.glint.position.y = 0.26 + Math.sin(t * 2.2 + s.x) * 0.03;
        s.mesh.userData.glint.material.emissiveIntensity = 1 + Math.sin(t * 4 + s.z) * 0.5;
      }
      s.mesh.rotation.y += dt * 0.02;
    }
  }

  resetScrap() {
    for (const s of this.scrap) {
      s.taken = false;
      s.mesh.visible = true;
    }
  }

  get doorList() { return this.doors; }

  dispose() {
    // Shared geometries and materials stay cached for the next match.
    this.disposed = true;
    this.adjoiningDoors = [];
    this.dressingZones = [];
    this._doorShakes = [];
    this.atmosphere = null;
    this.atmoRays = [];
    this.atmoMist = [];
    this.atmoPuddles = [];
    this.atmoRain = null;
    this.atmoLightning = null;
    this.group.traverse((o) => { if (o.isMesh && o.parent && (o.parent.name || '').startsWith('dress:')) o.geometry.dispose?.(); });
    this.group.removeFromParent();
  }
}
