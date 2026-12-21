/**
 * ImportedMaps.js — places the imported gothic scene and architecture models
 * in playable maps.
 *
 *   blackwood  "Hollowwick Close": the existing dormitory gets an imported
 *              graveyard courtyard, a ruined cathedral arcade, rose-window
 *              front, transept gable, bell tower, mausoleums and fences around
 *              its outside. The room grid, doors, collision and balance are
 *              untouched.
 *   crypt      "Hollowwick Crypt": the new twin-gallery layout gets an
 *              imported crypt gallery inside (flagstone aisle, ossuary and
 *              burial-niche walls, pillars) and an imported cathedral close,
 *              crypt wing and dungeon scene outside.
 *
 * Every piece is decoration only (no colliders). Models are lazy entries
 * `goth:<id>` loaded after the match starts, snapped to a 4 m grid, and merged
 * per material so draw calls stay low. Placement coordinates are in world
 * metres; exterior pieces sit outside the building footprint, and
 * sceneryClear() keeps random trees out of their footprints.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ModelLibrary } from '../core/ModelLibrary.js';
import { TILE } from '../core/Assets.js';

const KEEP = ['position', 'normal', 'uv'];
const GRID = 4; // imported modular architecture is modelled on a 4 m cell

/** Public summary of what each expanded map gets. */
export const IMPORTED_MAPS = {
  blackwood: {
    name: 'Hollowwick Close',
    scenes: ['vc-west-door-graveyard', 'vc-cathe-1cf3c5bb-starter-scene'],
    note: 'Visual expansion around Blackwood Dormitory; the layout and balance do not change.'
  },
  crypt: {
    name: 'Hollowwick Crypt',
    scenes: ['vc-west-door-graveyard', 'drb-three-room-dungeon-f16c3a34-starter-scene'],
    note: 'Twin-gallery crypt map dressed with imported crypt architecture inside and outside.'
  }
};

/* --------------------------- placement plans --------------------------- */

function clearZonesFor(id, W, H) {
  const sx = W * TILE, sz = H * TILE;
  if (id === 'blackwood') {
    const cx = sx * 0.46;
    return [
      { x0: -34, x1: -15, z0: sz * 0.52 - 10, z1: sz * 0.52 + 10 },   // west graveyard scene
      { x0: sx + 12, x1: sx + 30, z0: sz * 0.42 - 10, z1: sz * 0.42 + 10 }, // east cathedral cutaway
      { x0: 8, x1: cx + 27, z0: sz + 5.5, z1: sz + 19.5 }              // south ruined cathedral + graveyard
    ];
  }
  if (id === 'crypt') {
    return [
      { x0: -34, x1: -15, z0: 36, z1: sz + 18 },                      // west graveyard scene + crypt wing
      { x0: sx + 7, x1: sx + 30, z0: sz * 0.3 - 11, z1: sz * 0.3 + 11 }, // east dungeon scene
      { x0: 8, x1: sx + 2, z0: sz + 5, z1: sz + 18 }                  // south crypt undercroft row
    ];
  }
  return [];
}

/** Rectangles (world metres) where MapBuilder must not scatter random trees. */
export function sceneryClear(world) {
  if (!world?.def?.id) return [];
  return clearZonesFor(world.def.id, world.W, world.H);
}

/** All imported pieces for a world, in world metres. Empty for other maps. */
export function importedPlacements(world) {
  const id = world?.def?.id;
  if (id === 'blackwood') return blackwoodClose(world);
  if (id === 'crypt') return cryptUnderCroft(world);
  return [];
}

function piece(id, x, z, extra = {}) {
  return { id, x, z, y: 0, ry: 0, ...extra };
}

/** Blackwood Dormitory expansion: graveyard, ruined cathedral close and fences. */
function blackwoodClose(world) {
  const sx = world.W * TILE, sz = world.H * TILE;
  const cx = sx * 0.46, zr = sz + 12;
  const out = [];

  // Two imported scenes anchor the west and east ends of the dormitory.
  out.push(piece('vc-west-door-graveyard', -24, sz * 0.52, { ry: Math.PI / 2, scene: true }));
  out.push(piece('vc-cathe-1cf3c5bb-starter-scene', sx + 21, sz * 0.42, { scene: true }));

  // Ruined cathedral front south of the dorm, built from 4 m modular bays.
  const bays = ['vc-nave-bay-blind', 'vc-nave-bay', 'vc-nave-bay', 'vc-nave-bay', 'vc-nave-bay-blind'];
  bays.forEach((bid, k) => out.push(piece(bid, cx + (k - 2) * GRID, zr)));
  out.push(piece('vc-rose-window-wall', cx - 15.5, zr + 1.4));
  out.push(piece('vc-transept-gable-wall', cx + 15.5, zr + 1.4));
  for (let k = 0; k < 4; k++) out.push(piece('vc-buttress', cx + (k - 1.5) * GRID, zr + 1.6));
  out.push(piece('vc-bell-tower-base', cx + 22.5, zr + 2));
  out.push(piece('vc-spire', cx + 22.5, zr + 2, { y: 4.1 }));

  // Walled graveyard in front of the ruin: gate, railings, two tombs and a hut.
  const gx = sx * 0.16, gz = sz + 12;
  out.push(piece('vc-iron-fence-gate', gx, gz - 3.2));
  for (const off of [-2.6, -4.7, 2.6, 4.7]) out.push(piece('vc-iron-fence-straight', gx + off, gz - 3.2));
  out.push(piece('vc-mausoleum', gx - 4, gz));
  out.push(piece('vc-mausoleum', gx + 4.2, gz + 2.5, { ry: Math.PI / 2 }));
  out.push(piece('vc-sexton-hut', gx, gz + 6.5));
  out.push(piece('vc-crypt-hatch', gx - 5.5, gz + 6));
  return out;
}

/** Hollowwick Crypt: imported crypt gallery inside, cathedral close and crypt wing outside. */
function cryptUnderCroft(world) {
  const sx = world.W * TILE, sz = world.H * TILE;
  const g = world.gallery;
  const gx0 = 9 * TILE, gx1 = world.utilX * TILE;
  const cX = sx * 0.45, zS = sz + 12;
  const out = [];

  // ---- inside: the lower crypt gallery, laid out on the 4 m modular grid ----
  if (g) {
    const gzCenter = (g.z0 + 2) * TILE; // 4-tile (8 m) gallery: two 4 m rows
    // Flagstone aisle from the imported 4 x 4 m crypt floor tile.
    for (let x = gx0 + 2; x <= gx1 - 2; x += GRID) {
      out.push(piece('vc-crypt-floor-tile', x, gzCenter, { y: 0.002, w: GRID, h: 0.022, d: GRID, nonUniform: true, interior: true }));
    }
    // Ossuary and burial-niche walls against the gallery's north wall (in front of the inner bedrooms).
    const wallZ = g.z0 * TILE + 0.36;
    for (let k = 0, x = gx0 + 2; x <= gx1 - 2; x += GRID, k++) {
      if (k % 2) continue; // every other 4 m cell keeps room for the gothic wall sconces
      const wid = k % 4 === 0 ? 'vc-ossuary-wall' : 'vc-burial-niche-wall';
      out.push(piece(wid, x, wallZ, { y: 0.012, interior: true }));
    }
    // Crypt pillars against the south wall of the gallery, clear of the outer room doors.
    const doorXs = [];
    for (const room of world.doorMap?.values?.() || []) {
      if (room?.doorTile?.tz === g.outerWallZ) doorXs.push((room.doorTile.tx + 0.5) * TILE);
    }
    const pillarZ = g.outerWallZ * TILE - 0.55;
    for (let x = gx0 + 2; x <= gx1 - 2; x += GRID) {
      if (doorXs.some((dx) => Math.abs(dx - x) < GRID * 0.35)) continue;
      out.push(piece('vc-crypt-pillar', x, pillarZ, { y: 0.012, interior: true }));
    }
  }

  // ---- outside: imported scenes and modular crypt undercroft ----
  out.push(piece('vc-west-door-graveyard', -24, (world.corridorZ + 1.5) * TILE, { ry: Math.PI / 2, scene: true }));
  out.push(piece('drb-three-room-dungeon-f16c3a34-starter-scene', sx + 18.5, sz * 0.3, { scene: true }));

  out.push(piece('vc-tomb-chamber', cX - 16, zS));
  const cells = ['vc-crypt-corridor-stra', 'vc-crypt-corridor-nich', 'vc-crypt-corridor-door', 'vc-crypt-corridor-nich', 'vc-crypt-corridor-stra'];
  cells.forEach((cid, k) => out.push(piece(cid, cX - 6 + k * GRID, zS)));
  out.push(piece('vc-crypt-chapel', cX + 15, zS));
  out.push(piece('vc-mausoleum', sx * 0.82, sz + 9));
  out.push(piece('vc-mausoleum', sx * 0.9, sz + 15, { ry: Math.PI / 2 }));
  out.push(piece('vc-crypt-hatch', sx * 0.76, sz + 15));
  return out;
}

/* ------------------------------ renderer ------------------------------ */

function decodeAttributes(g) {
  for (const name of KEEP) {
    const attr = g.attributes[name];
    if (!attr) continue;
    if (attr.isInterleavedBufferAttribute || attr.normalized || !(attr.array instanceof Float32Array)) {
      const comps = attr.itemSize;
      const arr = new Float32Array(attr.count * comps);
      for (let i = 0; i < attr.count; i++) {
        const o = i * comps;
        arr[o] = attr.getX(i);
        if (comps > 1) arr[o + 1] = attr.getY(i);
        if (comps > 2) arr[o + 2] = attr.getZ(i);
        if (comps > 3) arr[o + 3] = attr.getW(i);
      }
      g.setAttribute(name, new THREE.BufferAttribute(arr, comps));
    }
  }
}

class PieceBatch {
  constructor() {
    this.buckets = new Map();
    this.count = 0;
    this.kinds = new Set();
  }

  /** Add one imported piece, fitted and snapped at (x, y, z) with rotation ry. */
  add(id, spec) {
    const root = ModelLibrary.get('goth:' + id, { lod: false });
    if (!root) return false;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return false;
    const size = box.getSize(new THREE.Vector3());
    const safe = (v) => Math.max(v, 1e-4);
    const tw = spec.w ?? Infinity, th = spec.h ?? Infinity, td = spec.d ?? Infinity;
    let sx, sy, sz;
    if (spec.nonUniform) {
      sx = Number.isFinite(tw) ? tw / safe(size.x) : 1;
      sy = Number.isFinite(th) ? th / safe(size.y) : 1;
      sz = Number.isFinite(td) ? td / safe(size.z) : 1;
    } else {
      let s = Number.isFinite(spec.scale) ? spec.scale
        : Math.min(Number.isFinite(tw) ? tw / safe(size.x) : Infinity, Number.isFinite(th) ? th / safe(size.y) : Infinity, Number.isFinite(td) ? td / safe(size.z) : Infinity);
      if (!Number.isFinite(s) || s <= 0) s = 1;
      sx = sy = sz = s;
    }
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
    // Fit: scale, centre on X/Z, rest on the floor (y = min.y).
    const fit = new THREE.Matrix4().makeScale(sx, sy, sz);
    fit.setPosition(-cx * sx, -box.min.y * sy, -cz * sz);
    const place = new THREE.Matrix4().makeRotationY(spec.ry || 0);
    place.setPosition(spec.x || 0, spec.y || 0, spec.z || 0);
    const full = new THREE.Matrix4().multiplyMatrices(place, fit);

    let added = false;
    root.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry) return;
      let g = mesh.geometry.clone();
      // KHR_mesh_quantization ships normalized integer attributes: decode them
      // to plain floats first, so the world transform works on real units.
      decodeAttributes(g);
      if (g.index) g = g.toNonIndexed();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(full, mesh.matrixWorld));
      for (const name of Object.keys(g.attributes)) if (!KEEP.includes(name)) g.deleteAttribute(name);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.morphAttributes = {};
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (!mat) return;
      const key = mat.uuid || mat.name;
      let b = this.buckets.get(key);
      if (!b) { b = { material: mat, geos: [] }; this.buckets.set(key, b); }
      b.geos.push(g);
      added = true;
    });
    if (added) { this.count++; this.kinds.add(id); }
    return added;
  }

  build(name) {
    const group = new THREE.Group();
    group.name = name;
    let tris = 0;
    for (const b of this.buckets.values()) {
      if (!b.geos.length) continue;
      let merged = null;
      try {
        merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
      } catch (err) {
        console.warn('[imported-maps] merge failed', b.material?.name, err?.message || err);
      }
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, b.material);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      tris += (merged.attributes.position?.count || 0) / 3;
    }
    return { group, pieces: this.count, kinds: [...this.kinds], tris: Math.round(tris), calls: group.children.length };
  }
}

/** Build and mount every imported piece for the world (idempotent). */
export function buildImportedMaps(world, specs = null) {
  if (!world || world.disposed || world.importedBuilt) return null;
  const list = specs || importedPlacements(world);
  if (!list.length) return null;
  const batch = new PieceBatch();
  for (const spec of list) batch.add(spec.id, spec);
  const built = batch.build(`imported:${world.def.id}`);
  if (!built.group.children.length) return null;
  world.group.add(built.group);
  world.dressingGroups = world.dressingGroups || [];
  world.dressingGroups.push(built.group);
  world.dressingZones = world.dressingZones || [];
  world.dressingZones.push({
    name: `imported:${world.def.id}`, group: built.group, tier: 'lean',
    x: (world.W * TILE) / 2, z: (world.H * TILE) / 2, hx: world.W * TILE, hz: world.H * TILE, range: null
  });
  world.importedBuilt = true;
  world.importedMaps = { pieces: built.pieces, tris: built.tris, calls: built.calls, kinds: built.kinds };
  return world.importedMaps;
}

/** Load the needed imported pieces lazily, then build. Never rejects. */
export function scheduleImportedMaps(world) {
  if (!world || world.disposed) return Promise.resolve(null);
  const specs = importedPlacements(world);
  if (!specs.length) return Promise.resolve(null);
  const keys = [...new Set(specs.map((s) => 'goth:' + s.id))];
  return Promise.all(keys.map((k) => ModelLibrary.load(k).catch(() => null))).then((res) => {
    if (world.disposed || !world.group?.parent || !res.some(Boolean)) return null;
    return buildImportedMaps(world, specs);
  }).catch(() => null);
}
