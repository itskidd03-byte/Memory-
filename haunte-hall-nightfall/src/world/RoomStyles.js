/**
 * RoomStyles.js — one wallpaper and one floor style per bedroom.
 * The hall layout, room sizes, doors, collision and build slots stay the same;
 * each room gets its own wall covering and floor finish from the existing
 * PBR surface sets. Materials are shared per style and the wall/floor UVs are
 * scaled in metres by Dressing.js, so every room uses only a few textures.
 */
import * as THREE from 'three';
import { MaterialLibrary } from '../core/MaterialLibrary.js';

/** Wall covering for each bedroom. Colours tint the shared PBR texture. */
export const ROOM_WALLPAPERS = [
  { id: 'crimson-damask', set: 'wallpaper', color: '#b9787a', rough: 0.94 },
  { id: 'moss-damask', set: 'wallpaper', color: '#8fae8c', rough: 0.94 },
  { id: 'blue-damask', set: 'wallpaper', color: '#8ea2c8', rough: 0.94 },
  { id: 'ivory-plaster', set: 'plaster_paint', color: '#c9b58c', rough: 0.96 },
  { id: 'cracked-plaster', set: 'plaster_cracked', color: '#a59c92', rough: 0.97 },
  { id: 'oak-panel', set: 'wood_panel', color: '#8f6a48', rough: 0.86 }
];

/** Floor finish for each bedroom. */
export const ROOM_FLOORS = [
  { id: 'oak-plank', set: 'wood_floor', color: '#c8bda6', rough: 0.82 },
  { id: 'walnut-plank', set: 'wood_floor2', color: '#b09578', rough: 0.82 },
  { id: 'crimson-carpet', set: 'carpet_red', color: '#a85a5c', rough: 0.98 },
  { id: 'gothic-tile', set: 'tiles_gothic', color: '#a2aaac', rough: 0.8 },
  { id: 'black-marble', set: 'marble_black', color: '#a4a9b6', rough: 0.6, metal: 0.05 },
  { id: 'old-tile', set: 'tiles', color: '#b8ae9c', rough: 0.84 }
];

/** Extra wall coverings used by the ten map themes (MapThemes.js). */
export const THEME_WALLPAPERS = [
  { id: 'mansion-damask', set: 'wallpaper', color: '#c9a370', rough: 0.93 },
  { id: 'hellstone', set: 'hellstone', color: '#d08a64', rough: 0.88 },
  { id: 'ritual-brick', set: 'dungeon_brick', color: '#8f6a7a', rough: 0.92 },
  { id: 'nightmare-stone', set: 'nightmare_brick', color: '#8b7fa6', rough: 0.92 },
  { id: 'decay-rot', set: 'wood_rotted', color: '#8c9270', rough: 0.94 },
  { id: 'asylum-plaster', set: 'plaster_paint', color: '#a7b09c', rough: 0.95 },
  { id: 'asylum-tile', set: 'asylum_tile', color: '#b6c0b2', rough: 0.78 },
  { id: 'cathedral-stone', set: 'stone_carved', color: '#bdb8ac', rough: 0.9 },
  { id: 'heaven-marble-wall', set: 'heaven_marble', color: '#f2e2ba', rough: 0.58, metal: 0.08 }
];

/** Extra floor finishes used by the ten map themes (MapThemes.js). */
export const THEME_FLOORS = [
  { id: 'hellstone-floor', set: 'hellstone', color: '#c98462', rough: 0.82 },
  { id: 'decay-floor', set: 'wood_rotted', color: '#9c967c', rough: 0.9 },
  { id: 'asylum-floor', set: 'asylum_tile', color: '#b2bcac', rough: 0.8 },
  { id: 'cathedral-floor', set: 'cathedral_mosaic', color: '#c8c2b4', rough: 0.72 },
  { id: 'ritual-floor', set: 'ritual_slate', color: '#c8a0a0', rough: 0.82 },
  { id: 'heaven-floor', set: 'heaven_marble', color: '#f4e6c2', rough: 0.5, metal: 0.12 },
  { id: 'nightmare-floor', set: 'nightmare_brick', color: '#8e82a4', rough: 0.88 }
];

export const ALL_WALLPAPERS = Object.fromEntries([...ROOM_WALLPAPERS, ...THEME_WALLPAPERS].map((s) => [s.id, s]));
export const ALL_FLOORS = Object.fromEntries([...ROOM_FLOORS, ...THEME_FLOORS].map((s) => [s.id, s]));

const cache = new Map();

function styleMaterial(kind, style) {
  if (!style) return null;
  const key = `room:${kind}:${style.id}`;
  if (cache.has(key)) return cache.get(key);
  const m = MaterialLibrary.material(style.set, {
    repeatX: 1, repeatY: 1, color: style.color,
    roughness: style.rough ?? 0.92, metalness: style.metal ?? 0.02,
    normalScale: 0.9, side: THREE.DoubleSide
  });
  if (m) {
    m.name = key;
    cache.set(key, m);
  }
  return m;
}

/** Wallpaper and floor for a room. Adjacent rooms (index steps of 1) differ. */
export function roomStyleFor(room, seed = 0) {
  const i = Math.max(0, Number(room?.index) || 0);
  const s = ((Number(seed) || 0) % 6 + 6) % 6;
  return {
    wall: ROOM_WALLPAPERS[(i * 5 + s) % ROOM_WALLPAPERS.length],
    floor: ROOM_FLOORS[(i * 5 + 2 + s) % ROOM_FLOORS.length]
  };
}

/** Wallpaper and floor for a room under a map theme; null keeps the default cycle. */
export function themeRoomStyle(theme, room, seed = 0) {
  if (!theme) return null;
  const i = Math.max(0, Number(room?.index) || 0);
  const s = Math.abs(Number(seed) || 0);
  const walls = (theme.walls || []).map((id) => ALL_WALLPAPERS[id]).filter(Boolean);
  const floors = (theme.floors || []).map((id) => ALL_FLOORS[id]).filter(Boolean);
  if (!walls.length || !floors.length) return null;
  return {
    wall: walls[(i + s) % walls.length],
    floor: floors[(i * 2 + 1 + s) % floors.length]
  };
}

/** Shared hall wall or floor material for a map theme's corridor, cafeteria and utility room.
 *  Classic maps (no theme) use clean tileable PBR surfaces too, so the huge
 *  imported mosaic floor never shows with world-scale UVs. */
export function themeHallMaterial(theme, kind) {
  const id = theme ? (kind === 'wall' ? theme.hallWall : theme.hallFloor) : null;
  const style = id ? (kind === 'wall' ? ALL_WALLPAPERS[id] : ALL_FLOORS[id]) : null;
  const fallback = kind === 'wall' ? ALL_WALLPAPERS['crimson-damask'] : ALL_FLOORS['oak-plank'];
  return styleMaterial(kind, style || fallback);
}

/** Drop the cache so a texture-tier change builds fresh materials for new rooms. */
export function resetRoomMaterials() {
  cache.clear();
}

export function roomWallMaterial(room) {
  const style = room?.style?.wall;
  return styleMaterial('wall', style);
}

export function roomFloorMaterial(room) {
  const style = room?.style?.floor;
  return styleMaterial('floor', style);
}
