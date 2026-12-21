/**
 * GothicArchitecture.js — modular gothic kit dressing for existing halls.
 *
 * Loads lib:gothic_kit lazily, extracts its named modular pieces and merges
 * them into a handful of material buckets (one mesh per surface). Pieces sit
 * on the existing 2 m tile grid: pointed arches span the hall, pillars and
 * stained windows line the walls, velvet runners cover the centre line, and
 * sconces, banners, chains, candelabra, gargoyles, braziers, coffins and
 * rubble add atmosphere. Nothing here changes collision, doors, room growth,
 * build slots, navigation or gameplay.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ModelLibrary } from '../core/ModelLibrary.js';
import { MaterialLibrary } from '../core/MaterialLibrary.js';
import { TILE } from '../core/Assets.js';

const KIT = 'lib:gothic_kit';
const KEEP_ATTRS = ['position', 'normal', 'uv'];

// Kit material name -> PBR surface set and tint. Unknown names keep the GLB material.
const KIT_SURFACES = {
  KitStone: { set: 'stone_carved', color: '#d4cec5', roughness: 0.94, normalScale: 1.05, repeatX: 1.7, repeatY: 1.7 },
  KitStoneDark: { set: 'dungeon_brick', color: '#8c8882', roughness: 0.95, normalScale: 1.0, repeatX: 1.5, repeatY: 1.5 },
  KitRubble: { set: 'dungeon_brick', color: '#77736e', roughness: 0.98, normalScale: 1.0, repeatX: 0.9, repeatY: 0.9 },
  KitBrick: { set: 'dungeon_brick', color: '#9a7a6a', roughness: 0.95, normalScale: 1.0, repeatX: 1.2, repeatY: 1.2 },
  KitIron: { set: 'metal_grate', color: '#a2a8ae', metalness: 0.34, roughness: 0.7, normalScale: 0.8, repeatX: 2.0, repeatY: 2.0 },
  KitIronDark: { set: 'metal', color: '#626870', metalness: 0.34, roughness: 0.66, normalScale: 0.7, repeatX: 2.2, repeatY: 2.2 },
  KitWood: { set: 'wood_panel', color: '#b08a62', roughness: 0.86, normalScale: 0.85, repeatX: 1.4, repeatY: 1.4 },
  KitWoodDark: { set: 'wood_rotted', color: '#7d6754', roughness: 0.9, normalScale: 0.9, repeatX: 1.3, repeatY: 1.3 },
  KitCarpet: { set: 'carpet_red', color: '#c49a9a', roughness: 0.96, normalScale: 0.6, repeatX: 1.2, repeatY: 3.2 },
  KitCrimson: { set: 'carpet_red', color: '#b48686', roughness: 0.9, normalScale: 0.6, repeatX: 1.0, repeatY: 1.6, side: THREE.DoubleSide }
};

const pbrCache = new Map();
const fallbackCache = new Map();

function kitMaterial(source) {
  const name = source?.name || 'KitMaterial';
  const spec = KIT_SURFACES[name];
  if (spec && MaterialLibrary.has(spec.set)) {
    let mat = pbrCache.get(name);
    if (!mat) {
      mat = MaterialLibrary.material(spec.set, spec);
      if (mat) {
        mat.name = name;
        pbrCache.set(name, mat);
      }
    }
    if (mat) return mat;
  }
  let mat = fallbackCache.get(name);
  if (!mat) {
    mat = source.clone();
    mat.name = name;
    fallbackCache.set(name, mat);
  }
  return mat;
}

function decodeAttributes(g) {
  for (const name of KEEP_ATTRS) {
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

class KitBucket {
  constructor() {
    this.buckets = new Map();
    this.tris = 0;
    this.pieces = 0;
  }

  /** Add one kit node at (x, y, z), turned ry, scaled uniformly. */
  add(nodeName, x = 0, y = 0, z = 0, ry = 0, scale = 1) {
    const node = ModelLibrary.extract(KIT, nodeName);
    if (!node) return false;
    node.updateMatrixWorld(true);
    const place = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(scale, scale, scale)
    );
    let added = false;
    node.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;
      let g = mesh.geometry.clone();
      decodeAttributes(g);
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(place, mesh.matrixWorld));
      for (const name of Object.keys(g.attributes)) if (!KEEP_ATTRS.includes(name)) g.deleteAttribute(name);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (g.index) g = g.toNonIndexed();
      g.morphAttributes = {};
      const mat = kitMaterial(mesh.material);
      let b = this.buckets.get(mat.name);
      if (!b) {
        b = { mat, geos: [] };
        this.buckets.set(mat.name, b);
      }
      b.geos.push(g);
      this.tris += g.attributes.position.count / 3;
      added = true;
    });
    if (added) this.pieces++;
    return added;
  }

  build(name, bounds) {
    if (!this.buckets.size) return null;
    const group = new THREE.Group();
    group.name = `gothic:${name}`;
    for (const b of this.buckets.values()) {
      if (!b.geos.length) continue;
      const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, b.mat);
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = true;
      mesh.name = `${name}:${b.mat.name}`;
      group.add(mesh);
    }
    if (!group.children.length) return null;
    return { group, bounds, tris: Math.round(this.tris), pieces: this.pieces, calls: group.children.length };
  }
}

const SIDES = [
  { dx: 0, dz: -1, fx: 0, fz: 0, nx: 0, nz: 1, ry: 0, ux: 1, uz: 0, h: true },
  { dx: 0, dz: 1, fx: 0, fz: 1, nx: 0, nz: -1, ry: Math.PI, ux: 1, uz: 0, h: true },
  { dx: -1, dz: 0, fx: 0, fz: 0, nx: 1, nz: 0, ry: Math.PI / 2, ux: 0, uz: 1, h: false },
  { dx: 1, dz: 0, fx: 1, fz: 0, nx: -1, nz: 0, ry: -Math.PI / 2, ux: 0, uz: 1, h: false }
];

function walkable(world, tx, tz) {
  const W = world.W, H = world.H;
  return tx >= 0 && tz >= 0 && tx < W && tz < H && world.grid.solid[tz * W + tx] === 0;
}

function solid(world, tx, tz) {
  const W = world.W, H = world.H;
  return tx < 0 || tz < 0 || tx >= W || tz >= H || world.grid.solid[tz * W + tx] === 1;
}

function nearScrap(world, x, z, r = 2.0) {
  return (world.scrap || []).some((s) => !s.taken && (s.x - x) ** 2 + (s.z - z) ** 2 < r * r);
}

/** Fill the hall grid with modular pieces. Returns placement counts. */
function dressHalls(world, bucket) {
  const counts = { arches: 0, runners: 0, sconces: 0, banners: 0, pillars: 0, windows: 0, chains: 0, candelabra: 0, rubble: 0 };
  const doorAt = (tx, tz) => world.doorMap?.has(tz * world.W + tx);
  const halls = world.halls || [];

  halls.forEach((hall, hi) => {
    // Halls flagged as imported are dressed by their own imported models.
    if (hall.imported) return;
    const alongX = (hall.x1 - hall.x0) >= (hall.z1 - hall.z0);
    const widthTiles = alongX ? hall.z1 - hall.z0 + 1 : hall.x1 - hall.x0 + 1;
    const lenTiles = alongX ? hall.x1 - hall.x0 + 1 : hall.z1 - hall.z0 + 1;
    const a0 = alongX ? hall.x0 : hall.z0;
    const minAX = (alongX ? hall.x0 : hall.z0) * TILE;
    const maxAX = ((alongX ? hall.x1 : hall.z1) + 1) * TILE;
    const minCX = (alongX ? hall.z0 : hall.x0) * TILE;
    const maxCX = ((alongX ? hall.z1 : hall.x1) + 1) * TILE;
    const centerA = (minAX + maxAX) / 2;
    const centerC = (minCX + maxCX) / 2;
    const worldAt = (a, c) => (alongX ? { x: a, z: c } : { x: c, z: a });

    // ---- velvet runner down the centre line, in 4 m sections ----
    for (let a = minAX + 1.0; a + 4 <= maxAX - 1.0; a += 4) {
      const p = worldAt(a + 2, centerC);
      if (bucket.add('runner', p.x, 0.012, p.z, alongX ? Math.PI / 2 : 0)) counts.runners++;
    }

    // ---- pointed stone arches across the hall ----
    const archAlong = new Set();
    if (widthTiles >= 3) {
      for (let a = a0 + 3; a <= a0 + lenTiles - 4; a += 4) {
        const rel = a - a0;
        let ok = true;
        for (let c = 0; c < widthTiles; c++) {
          const tx = alongX ? a : (hall.x0 + c);
          const tz = alongX ? (hall.z0 + c) : a;
          if (!walkable(world, tx, tz)) { ok = false; break; }
        }
        if (!ok) continue;
        // Both outer neighbours must be solid wall tiles, so the arch legs stand against walls.
        for (const s of [-1, 1]) {
          const c = s < 0 ? -1 : widthTiles;
          const tx = alongX ? a : (hall.x0 + c);
          const tz = alongX ? (hall.z0 + c) : a;
          if (!solid(world, tx, tz) || doorAt(tx, tz)) { ok = false; break; }
        }
        if (!ok) continue;
        const p = worldAt((a + 0.5) * TILE, centerC);
        if (bucket.add('arch', p.x, 0.005, p.z, alongX ? Math.PI / 2 : 0)) {
          counts.arches++;
          archAlong.add(rel);
        }
      }
    }

    // ---- wall pieces along both sides of the hall ----
    for (let a = a0; a < a0 + lenTiles; a++) {
      const rel = a - a0;
      for (let c = 0; c < widthTiles; c++) {
        const tx = alongX ? a : (hall.x0 + c);
        const tz = alongX ? (hall.z0 + c) : a;
        if (!walkable(world, tx, tz)) continue;
        for (const sd of SIDES) {
          const wx = tx + sd.dx, wz = tz + sd.dz;
          if (!solid(world, wx, wz) || doorAt(wx, wz)) continue;
          // Keep one walkable tile between a wall piece and any hall end or intersection.
          if (!walkable(world, tx + sd.ux, tz + sd.uz) || !walkable(world, tx - sd.ux, tz - sd.uz)) continue;
          const faceX = (tx + sd.fx + (sd.h ? 0.5 : 0)) * TILE;
          const faceZ = (tz + sd.fz + (sd.h ? 0 : 0.5)) * TILE;
          const at = (off) => ({ x: faceX + sd.nx * off, z: faceZ + sd.nz * off });
          const mod24 = ((rel % 24) + 24) % 24;
          if (rel % 4 === 1) {
            // wall sconce: three candles and warm emissive flames
            const p = at(0.04);
            if (bucket.add('sconce', p.x, 1.74, p.z, sd.ry)) counts.sconces++;
          } else if (rel % 8 === 2 && rel % 12 !== 6 && widthTiles >= 3) {
            // pillars stand against the wall face, clear of the arch legs and walk path
            const p = at(0.32);
            const ptx = Math.floor(p.x / TILE), ptz = Math.floor(p.z / TILE);
            if (solid(world, ptx, ptz) || nearScrap(world, p.x, p.z, 1.4)) continue;
            if (bucket.add('pillar', p.x, 0.012, p.z, sd.ry)) counts.pillars++;
          } else if (rel % 12 === 6) {
            const p = at(0.05);
            if (bucket.add('banner', p.x, 2.46, p.z, sd.ry)) counts.banners++;
          } else if (mod24 === 4) {
            const p = at(0.045);
            if (bucket.add('window_gothic', p.x, 0.3, p.z, sd.ry)) counts.windows++;
          } else if (mod24 === 14) {
            const p = at(0.13);
            if (bucket.add('chains', p.x, 2.42, p.z, sd.ry)) counts.chains++;
          } else if (mod24 === 8 || mod24 === 20) {
            // floor candelabra set a little out from the wall
            const p = at(0.62);
            if (nearScrap(world, p.x, p.z, 1.3)) continue;
            const ptx = Math.floor(p.x / TILE), ptz = Math.floor(p.z / TILE);
            if (!walkable(world, ptx, ptz)) continue;
            if (bucket.add('candelabra', p.x, 0.02, p.z, sd.ry + 0.4)) counts.candelabra++;
          } else if (mod24 === 16 || mod24 === 22) {
            const p = at(0.55);
            if (nearScrap(world, p.x, p.z, 1.2)) continue;
            const kind = mod24 === 16 ? 'rubble' : 'skull_pile';
            if (bucket.add(kind, p.x, 0.018, p.z, sd.ry + 0.35, kind === 'rubble' ? 0.85 : 0.8)) counts.rubble++;
          }
        }
      }
    }
  });

  // ---- focal pieces around the main corridor / utility entrance ----
  if (world.utility) {
    const cz = (world.corridorZ + 1.5) * TILE;
    const gx = world.utility.minX - 2.4;
    for (const s of [-1, 1]) {
      const gz = cz + s * 2.3;
      if (walkable(world, Math.floor(gx / TILE), Math.floor(gz / TILE)) && !nearScrap(world, gx, gz, 1.6)) {
        bucket.add('gargoyle', gx, 0.012, gz, Math.PI / 2, 0.95);
        bucket.add('brazier', gx - 1.25, 0.012, cz + s * 2.35, 0, 0.9);
      }
    }
  }
  if (world.cafeteria) {
    // Two braziers in the front corners of the cafeteria, clear of the fixed furniture.
    const c = world.cafeteria;
    const spots = [
      { x: c.minX + 0.8, z: c.maxZ - 0.9 }
    ];
    for (const p of spots) {
      if (walkable(world, Math.floor(p.x / TILE), Math.floor(p.z / TILE))) bucket.add('brazier', p.x, 0.02, p.z, 0, 0.85);
    }
  }

  // ---- one or two coffins resting against the corridor wall, clear of scrap ----
  const czMain = (world.corridorZ + 1.5) * TILE;
  const hall0 = halls.find((h) => h.z0 <= world.corridorZ && h.z1 >= world.corridorZ + 2) || halls[0];
  if (hall0) {
    const alongX = (hall0.x1 - hall0.x0) >= (hall0.z1 - hall0.z0);
    if (alongX) {
      for (const [tx, side] of [[hall0.x0 + Math.min(10, Math.floor((hall0.x1 - hall0.x0) * 0.3)), -1], [hall0.x1 - Math.min(9, Math.floor((hall0.x1 - hall0.x0) * 0.3)), 1]]) {
        const x = (tx + 0.5) * TILE, z = czMain + side * 2.3;
        if (!walkable(world, tx, Math.floor(z / TILE)) || nearScrap(world, x, z, 1.8)) continue;
        bucket.add('coffin', x, 0.014, z, Math.PI / 2, 0.95);
      }
    }
  }
  return counts;
}

/** Build and mount the merged gothic architecture for a world. */
export function buildGothicArchitecture(world) {
  if (!world || world.disposed || world.gothicBuilt) return false;
  if (!ModelLibrary.has(KIT) || !world.group?.parent) return false;
  const bucket = new KitBucket();
  let counts = {};
  try {
    counts = dressHalls(world, bucket);
  } catch (err) {
    console.warn('[gothic] placement failed', err?.message || err);
  }
  const halfW = (world.W * TILE) / 2, halfH = (world.H * TILE) / 2;
  const built = bucket.build('halls', { x: halfW, z: halfH, hx: halfW + 2, hz: halfH + 2 });
  if (!built) return false;
  world.group.add(built.group);
  world.dressingGroups = world.dressingGroups || [];
  world.dressingGroups.push(built.group);
  world.dressingZones = world.dressingZones || [];
  world.dressingZones.push({
    name: 'gothic:halls', group: built.group, tier: 'lean',
    x: built.bounds.x, z: built.bounds.z, hx: built.bounds.hx, hz: built.bounds.hz,
    range: null
  });
  world.gothicBuilt = true;
  world.gothic = { ...built, counts };
  return true;
}

/** Load the kit lazily, then build. Never rejects. */
export function scheduleGothicArchitecture(world) {
  return ModelLibrary.load(KIT).then((kit) => {
    if (kit) buildGothicArchitecture(world);
  }).catch(() => null);
}
