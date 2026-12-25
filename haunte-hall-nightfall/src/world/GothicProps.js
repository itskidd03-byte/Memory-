/**
 * GothicProps.js — place the imported gothic props (candelabra, sconces, ravens,
 * sarcophagi, graves, cages, braziers, ritual circles and more) from the active
 * map theme. Props are pure decoration: no colliders, no build-slot changes.
 *
 * The models load lazily from ModelLibrary (keys goth:<id>), so a match never
 * waits for them, and each theme builds its set only once per match.
 */
import * as THREE from 'three';
import { ModelLibrary } from '../core/ModelLibrary.js';
import { TILE } from '../core/Assets.js';
import { themeProps } from './MapThemes.js';

// Props that belong on a wall (hung at chest height) instead of on the floor.
const WALL_PROPS = new Set([
  'hw-scroll-wall-sconce', 'vc-gargoyle-corbel', 'vc-rose-window', 'vc-portrait-frame', 'vc-portrait-frame-oval',
  'hw-round-cobweb-frame', 'vc-banner', 'vc-tapestry', 'vc-torch-sconce', 'drb-wall-sconce', 'vc-skull-shrine'
]);

function placeModel(world, id, x, y, z, ry, targetH, group) {
  const m = ModelLibrary.get('goth:' + id, { lod: false });
  if (!m) return false;
  const box = new THREE.Box3().setFromObject(m);
  if (box.isEmpty()) return false;
  const size = box.getSize(new THREE.Vector3());
  const s = targetH / Math.max(0.05, size.y);
  m.scale.setScalar(s);
  const b2 = new THREE.Box3().setFromObject(m);
  const c = b2.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -b2.min.y, -c.z);
  const holder = new THREE.Group();
  holder.add(m);
  holder.position.set(x, y, z);
  holder.rotation.y = ry;
  holder.userData.gothicProp = id;
  group.add(holder);
  return true;
}

/**
 * Corridor + exterior prop spots. Positions use the same corridor bounds as
 * Dressing.js (main hall x: 9 tiles .. utility wall, z: corridor rows) and the
 * open ground outside the west and east walls.
 */
function propSpots(world) {
  const spots = [];
  const cz = world.corridorZ;
  const x0 = 9 * TILE + 1.5;
  const x1 = (world.utility?.minX ?? world.W * TILE - 8) - 1.5;
  const wallZ = (cz + 3) * TILE - 0.42; // south corridor wall face
  const floorZ = (cz + 3) * TILE - 0.95;
  let k = 0;
  for (let x = x0 + 1; x <= x1 - 1; x += 5.5, k++) {
    // The decorative doorway sits at tile x = 16 (32 m): leave it clear.
    if (Math.abs(x - 16.5 * TILE) < 2.2) continue;
    spots.push({ zone: 'wall', x, z: wallZ, ry: 0 });
    spots.push({ zone: 'floor', x: x + 2.6, z: floorZ, ry: -0.2 + (k % 3) * 0.25 });
  }
  const sz = world.H * TILE;
  const sx = world.W * TILE;
  const houseZ = sz * 0.42;
  for (let i = 0, z = 9; z < sz - 8; z += 6.8, i++) {
    if (Math.abs(z - houseZ) > 7) spots.push({ zone: 'grave', x: -5.4 - (i % 2) * 1.6, z, ry: Math.PI / 2 + (i % 3 - 1) * 0.3 });
    spots.push({ zone: 'grave', x: sx + 4.8 + (i % 2) * 1.5, z: z + 2.5, ry: -Math.PI / 2 + (i % 3 - 1) * 0.3 });
  }
  return spots;
}

function buildProps(world) {
  if (world.disposed || !world.group?.parent) return;
  const props = themeProps(world.theme);
  if (!props.length) return;
  const group = new THREE.Group();
  group.name = 'gothicProps';
  world.gothicPropGroup = group;
  const spots = propSpots(world);
  const walls = props.filter((id) => WALL_PROPS.has(id));
  const floors = props.filter((id) => !WALL_PROPS.has(id));
  let wi = 0, fi = 0, gi = 0, placed = 0;
  // Warm flickering lights on a few indoor fire props (candles, braziers, torches).
  const fireLights = [];
  const fireCap = Math.max(0, Number(world.quality?.propLights) || 0);
  // Scale targets keep the imported props around human size on the tile grid.
  const GRAVE_H = { 'vc-dead-tree': 4.2, 'hw-hinged-moon-gate': 1.9, 'hw-open-mausoleum-portal': 2.2, 'hw-raven-crested-headstone': 1.15, 'hw-round-arch-headstone': 1.05, 'vc-headstone-broken': 0.7, 'vc-iron-gate': 1.8, 'vc-angel-statue': 1.8, 'hw-round-cobweb-frame': 1.3 };
  for (const sp of spots) {
    let id, h, y;
    if (sp.zone === 'wall' && walls.length) {
      id = walls[wi++ % walls.length];
      h = /sconce|corbel|cobweb|frame|portrait|shrine/.test(id) ? 0.85 : 1.1;
      y = 1.45;
    } else if (sp.zone === 'grave') {
      id = floors.length ? floors[gi++ % floors.length] : props[gi++ % props.length];
      if (WALL_PROPS.has(id)) continue;
      h = GRAVE_H[id] || 1.25;
      y = 0.02;
    } else {
      id = floors.length ? floors[fi++ % floors.length] : props[fi++ % props.length];
      if (WALL_PROPS.has(id)) continue;
      h = /ritual-circle|cobbl|carpet/.test(id) ? 0.08 : 1.15;
      y = 0.02;
    }
    if (placeModel(world, id, sp.x, y, sp.z, sp.ry, h, group)) {
      placed++;
      if (fireCap > fireLights.length && sp.zone !== 'grave' && /brazier|candle|torch|sconce|fire|cauldron|ritual-circle|grimoire/i.test(id)) {
        const light = new THREE.PointLight('#ff8f45', 1.05, 7.5, 2);
        light.position.set(sp.x, y + (sp.zone === 'wall' ? 0.1 : 0.95), sp.z);
        group.add(light);
        fireLights.push({ light, base: 0.9 + (fireLights.length % 3) * 0.16, phase: fireLights.length * 1.7 });
      }
    }
  }
  if (placed) {
    world.group.add(group);
    world.gothicProps = placed;
  }
  if (fireLights.length) world.propLights = (world.propLights || []).concat(fireLights);
}

/** Kick off the lazy load and placement of the theme props for a match. */
export function scheduleGothicProps(world) {
  const props = themeProps(world?.theme);
  if (!props.length) return;
  const unique = [...new Set(props)];
  Promise.all(unique.map((id) => ModelLibrary.load('goth:' + id).catch(() => null))).then((res) => {
    if (res.some(Boolean)) buildProps(world);
  });
}
