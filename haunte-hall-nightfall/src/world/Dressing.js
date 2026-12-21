/**
 * Dressing.js — real imported interiors on top of the tile grid.
 *
 * The room grid, doors, collision and build slots stay untouched. When a match
 * starts, four imported interiors load on demand (never at boot):
 *   - investigation_house_cutaway: interior walls, window walls, doorway walls,
 *     parquet floor slabs and furniture (bed, nightstand, lamp, dresser, rug,
 *     sofa, coffee table, workbench, shelving, fuse-box wall)
 *   - cathedral_nave_crypt: checkerboard floor slabs, pews and a candelabra
 *   - house_staircase: the wooden cellar staircase
 *   - timber_house_large: an old half-timbered house outside the dorm
 *
 * Each zone has two tiers, merged per material to keep draw calls low:
 *   lean   — floor + outer window wall (or stone floor + walls for big halls)
 *   detail — side walls, furniture, benches, staircase; only shown when the
 *            player stands inside or right at the doorway (keep it light).
 * Distances are measured from the camera focus to the zone box, so far rooms
 * cost nothing. Nav, doors, build slots and collision never change.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ModelLibrary } from '../core/ModelLibrary.js';
import { scheduleGothicArchitecture } from './GothicArchitecture.js';
import { roomStyleFor, roomWallMaterial, roomFloorMaterial, themeHallMaterial } from './RoomStyles.js';

// Shared UV helpers for the themed hall/room surfaces (world metres per tile).
const hallWallUV = (ry) => ({ axis: Math.abs(Math.abs(ry) - Math.PI / 2) < 0.01 ? 'z' : 'x', tile: 2.3 });
const HALL_FLOOR_UV = { axis: 'xz', tile: 3.2 };

const CUT = 'lib:investigation_house_cutaway';
const CATH = 'lib:cathedral_nave_crypt';
const STAIR = 'lib:house_staircase';
const TIMBER = 'lib:timber_house_large';
const JUKEBOX = 'lib:jukebox';
const TILE = 2;
const KEEP_ATTRS = ['position', 'normal', 'uv'];

// The imported furniture pack ships with untinted white materials; give the
// plain pieces their intended wood/plant colours when merging.
const PROP_TINT = {
  'mw:prop_bookcase': '#5a3b26',
  'mw:prop_chair': '#4a3020',
  'mw:prop_table': '#5c3d26',
  'mw:prop_plant': '#4f7d3f'
};

const ROOM_LEAN_RANGE = 9.2;   // metres from the room box
const ROOM_DETAIL_PAD = 2.2;   // detail shows when this close to the room box (inside or at the door)
const HALL_LEAN_RANGE = 20;
const HALL_DETAIL_PAD = 2.0;
const OUT_RANGE = 24;

/**
 * The cutaway uses KHR_mesh_quantization with interleaved, normalised int/uint
 * attributes. Read every value through the attribute accessors (getX/getY/getZ)
 * so it comes out as plain floats in real metres.
 */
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

/** Merged geometry buckets per material for one zone tier. */
class Zone {
  constructor(name, box, opts = {}) {
    this.name = name;
    this.box = box; // { x, z, hx, hz } centre + half extents in world metres
    this.leanRange = opts.leanRange ?? null; // null = always visible
    this.detailPad = opts.detailPad ?? 0;
    this.tier = 'lean';
    this.tiers = { lean: new Map(), detail: new Map() };
    this.counts = { lean: 0, detail: 0 };
    this.tris = { lean: 0, detail: 0 };
  }

  at(tier) { this.tier = tier; return this; }

  _bucket(mat) {
    const map = this.tiers[this.tier];
    const id = mat.name || mat.uuid;
    let b = map.get(id);
    if (!b) {
      let m = mat;
      const n = (mat.name || '').toLowerCase();
      if (n.includes('screenglow')) {
        // Lamp shades: warm glow instead of a cold screen.
        m = mat.clone();
        m.map = null;
        m.color.set('#d8c2a0');
        m.emissive = new THREE.Color('#ffcf8a');
        m.emissiveIntensity = 0.9;
      }
      b = { mat: m, geos: [] };
      map.set(id, b);
    }
    return b;
  }

  /**
   * Add one imported piece, fitted into a w*h*d box in piece-local axes and
   * placed with its bottom-centre at (x, y, z), turned ry around Y.
   */
  piece(key, opts) {
    let node = null;
    try { node = ModelLibrary.extract(key, opts.node || null, { exclude: opts.exclude }); } catch (err) { node = null; }
    if (!node) return false;
    node.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(node);
    if (box.isEmpty()) return false;
    const size = box.getSize(new THREE.Vector3());
    const sx = (opts.w ?? size.x) / Math.max(1e-5, size.x);
    const sy = (opts.h ?? size.y) / Math.max(1e-5, size.y);
    const sz = (opts.d ?? size.z) / Math.max(1e-5, size.z);
    const align = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    const scaleM = new THREE.Matrix4().makeScale(sx, sy, sz);
    const rotM = new THREE.Matrix4().makeRotationY(opts.ry || 0);
    const posM = new THREE.Matrix4().makeTranslation(opts.x || 0, opts.y || 0, opts.z || 0);
    const place = posM.multiply(rotM).multiply(scaleM).multiply(align);
    node.traverse((mesh) => {
      if (!mesh.isMesh) return;
      let g = mesh.geometry.clone();
      decodeAttributes(g);
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(place, mesh.matrixWorld));
      for (const name of Object.keys(g.attributes)) if (!KEEP_ATTRS.includes(name)) g.deleteAttribute(name);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (opts.uvWorld) {
        // Tile a shared material in world metres so each room panel repeats evenly.
        const tile = opts.uvWorld.tile || 2.4;
        const axis = opts.uvWorld.axis || 'z';
        const p = g.attributes.position;
        const uv = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          if (axis === 'xz') { uv[i * 2] = p.getX(i) / tile; uv[i * 2 + 1] = p.getZ(i) / tile; }
          else if (axis === 'x') { uv[i * 2] = p.getX(i) / tile; uv[i * 2 + 1] = p.getY(i) / tile; }
          else { uv[i * 2] = p.getZ(i) / tile; uv[i * 2 + 1] = p.getY(i) / tile; }
        }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      } else if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
      if (g.index) g = g.toNonIndexed();
      g.morphAttributes = {};
      let mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (!mat) return;
      if (opts.mat) {
        mat = opts.mat;
      } else {
        const tint = PROP_TINT[key];
        if (tint) {
          mat = mat.clone();
          mat.color.set(tint);
          mat.name = `${mat.name || 'prop'}:${tint}`;
        }
      }
      const b = this._bucket(mat);
      b.geos.push(g);
      const tris = g.attributes.position.count / 3;
      this.tris[this.tier] += tris;
    });
    this.counts[this.tier]++;
    return true;
  }

  /** Turn the buckets into merged meshes. Returns [{ group, tier }]. */
  build() {
    const out = [];
    for (const tier of ['lean', 'detail']) {
      const map = this.tiers[tier];
      if (!map.size) continue;
      const group = new THREE.Group();
      group.name = `dress:${this.name}:${tier}`;
      for (const b of map.values()) {
        if (!b.geos.length) continue;
        const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
        if (!merged) continue;
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, b.mat);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = true;
        group.add(mesh);
      }
      if (group.children.length) out.push({ group, tier });
    }
    return out;
  }
}

function hideProp(prop) {
  if (prop) prop.visible = false;
}

/* Piece local axes (metres, from the source files):
 * 006-interior-wall    w 2.0  h 2.6  d 0.24  (plaster wall panel)
 * 010-exterior-wall    w 0.16 h 2.6  d 2.0   (window wall, length along Z, thin along X)
 * 017-interior-door    w 2.0  h 2.6  d 0.23  (wall + panelled door + casing)
 * 000-wood-floor       w 2.0  h 0.16 d 2.0   (parquet slab)
 * 046-bed              w 1.5  h 0.95 d 2.0
 * 047-nightstand       w 0.45 h 0.55 d 0.49
 * 048-table-lamp       w 0.42 h 0.55 d 0.42
 * 044-rug              w 1.7  h 0.03 d 1.15
 * 049-dresser-mirror   w 1.1  h 1.57 d 0.59
 * 041-shelving         w 1.05 h 1.75 d 0.45
 * 039-workbench        w 1.4  h 0.99 d 0.65
 * 040-boiler           w 0.58 h 1.54 d 0.60
 * 042-sofa             w 1.8  h 0.85 d 0.80
 * 045-floor-lamp       w 0.42 h 1.30 d 0.42
 * 007-fuse-box-wall    w 2.0  h 2.6  d 0.38
 * cathedral 006-nave-floor-tile 4 x 4 m, 004-pew 0.77 x 1.31 x 2.78, 019-candelabra 0.86 x 1.77 x 0.80
 */

/** Bedroom: lean = parquet floor + real window wall; detail = walls, bed and furniture. */
function dressRoom(world, room) {
  const isTop = room.door.side === 'south';
  const W = room.maxX - room.minX, D = room.maxZ - room.minZ;
  const inDir = isTop ? 1 : -1;
  const outerZ = isTop ? room.minZ : room.maxZ;
  const outerRy = isTop ? 0 : Math.PI;
  const wallH = 2.62;
  const z = new Zone(`room${room.index}`, { x: room.center.x, z: room.center.z, hx: W / 2, hz: D / 2 }, { leanRange: ROOM_LEAN_RANGE, detailPad: ROOM_DETAIL_PAD });
  // Each bedroom has its own wallpaper and floor finish (RoomStyles.js).
  if (!room.style) room.style = roomStyleFor(room);
  const wallMat = roomWallMaterial(room);
  const floorMat = roomFloorMaterial(room);
  const wallUV = (ry) => ({ axis: Math.abs(Math.abs(ry) - Math.PI / 2) < 0.01 ? 'z' : 'x', tile: 2.3 });

  // ---- lean: floor with the room's own finish and the window wall on the outer side ----
  z.piece(CUT, { node: '000-wood-floor', w: W - 0.04, h: 0.04, d: D - 0.04, x: room.center.x, y: 0.012 - 0.04, z: room.center.z, ry: (room.index % 2) * (Math.PI / 2), mat: floorMat, uvWorld: { axis: 'xz', tile: 2.2 } });
  // 010-exterior-wall runs along local Z: ry ±PI/2 turns it along the X wall.
  z.piece(CUT, { node: '010-exterior-wall', w: 0.14, h: wallH, d: 2.3, x: room.center.x, y: 0, z: outerZ + inDir * 0.07, ry: isTop ? Math.PI / 2 : -Math.PI / 2 });

  // ---- detail: side walls, corridor wall, bed, nightstand and lamp ----
  z.at('detail');
  const sideW = Math.max(0.1, (W - 2.3) / 2 - 0.01);
  z.piece(CUT, { node: '006-interior-wall', w: sideW, h: wallH, d: 0.2, x: room.minX + 0.01 + sideW / 2, y: 0, z: outerZ + inDir * 0.1, ry: outerRy, mat: wallMat, uvWorld: wallUV(outerRy) });
  z.piece(CUT, { node: '006-interior-wall', w: sideW, h: wallH, d: 0.2, x: room.maxX - 0.01 - sideW / 2, y: 0, z: outerZ + inDir * 0.1, ry: outerRy, mat: wallMat, uvWorld: wallUV(outerRy) });
  // Side walls run the full depth, split around any connecting door to a touching room.
  const sideWall = (x, ry, westSide) => {
    const gaps = (world.adjoiningDoors || [])
      .filter((d) => (d.a === room || d.b === room) && (westSide ? d.x < room.center.x : d.x >= room.center.x))
      .map((d) => ({ z0: d.tz * TILE, z1: (d.tz + 1) * TILE }))
      .sort((a, b) => a.z0 - b.z0);
    let from = room.minZ + 0.03;
    const to = room.maxZ - 0.03;
    const segs = [];
    for (const gap of gaps) {
      const g0 = Math.max(from, gap.z0), g1 = Math.min(to, gap.z1);
      if (g1 <= from || g0 >= to) continue;
      if (g0 - from > 0.3) segs.push([from, g0]);
      from = Math.max(from, g1);
    }
    if (to - from > 0.3) segs.push([from, to]);
    for (const [s0, s1] of segs) {
      z.piece(CUT, { node: '006-interior-wall', w: s1 - s0, h: wallH, d: 0.2, x, y: 0, z: (s0 + s1) / 2, ry, mat: wallMat, uvWorld: wallUV(ry) });
    }
  };
  sideWall(room.minX + 0.1, Math.PI / 2, true);
  sideWall(room.maxX - 0.1, -Math.PI / 2, false);
  // Corridor wall panels beside the door tile (the doorway stays open).
  const doorZ = isTop ? room.maxZ - 0.1 : room.minZ + 0.1;
  const doorRy = isTop ? Math.PI : 0;
  const segL = room.door.x - 1.0 - (room.minX + 0.01);
  const segR = (room.maxX - 0.01) - (room.door.x + 1.0);
  if (segL > 0.3) z.piece(CUT, { node: '006-interior-wall', w: segL, h: wallH, d: 0.2, x: room.minX + 0.01 + segL / 2, y: 0, z: doorZ, ry: doorRy, mat: wallMat, uvWorld: wallUV(doorRy) });
  if (segR > 0.3) z.piece(CUT, { node: '006-interior-wall', w: segR, h: wallH, d: 0.2, x: room.maxX - 0.01 - segR / 2, y: 0, z: doorZ, ry: doorRy, mat: wallMat, uvWorld: wallUV(doorRy) });

  // Small library props by the door give each map its own flavour.
  const ready = (key) => Boolean(world.libReady?.has(key));
  const byDoorZ = room.door.z + (isTop ? -1.25 : 1.25);
  if (world.def.id === 'hollowcreek' && room.index % 4 === 1 && ready('lib:medical_box')) {
    z.piece('lib:medical_box', { node: null, w: 0.62, h: 0.5, d: 0.5, x: room.door.x - 2.2, y: 0.012, z: byDoorZ, ry: outerRy });
  }
  if (world.def.id === 'ashwood' && room.index % 4 === 2 && ready('lib:wooden_chair')) {
    z.piece('lib:wooden_chair', { node: null, w: 0.5, h: 0.92, d: 0.5, x: room.door.x - 2.2, y: 0.012, z: byDoorZ, ry: outerRy + 0.6 });
  }
  // Imported CC0 room props: themed extras along the corridor wall, away from the build tiles.
  const propZ = doorZ + (isTop ? 0.4 : -0.4);
  if (ready('mw:prop_candelabrum') && room.index % 5 === 1) {
    z.piece('mw:prop_candelabrum', { node: null, w: 0.55, h: 1.45, d: 0.55, x: room.door.x + 2.0, y: 0.012, z: propZ, ry: outerRy });
  }
  if (ready('mw:prop_bookcase') && room.index % 5 === 2) {
    z.piece('mw:prop_bookcase', { node: null, w: 1.05, h: 1.8, d: 0.42, x: room.door.x + 2.2, y: 0.012, z: propZ, ry: outerRy });
  }
  if (ready('mw:prop_crate') && room.index % 5 === 3) {
    z.piece('mw:prop_crate', { node: null, w: 0.7, h: 0.7, d: 0.7, x: room.door.x + 2.1, y: 0.012, z: propZ, ry: outerRy + 0.3 });
  }
  if (ready('mw:prop_chest') && room.index % 5 === 4) {
    z.piece('mw:prop_chest', { node: null, w: 0.85, h: 0.6, d: 0.55, x: room.door.x + 2.1, y: 0.012, z: propZ, ry: outerRy });
  }
  if (ready('mw:prop_chair') && room.index % 5 === 0) {
    z.piece('mw:prop_chair', { node: null, w: 0.52, h: 0.95, d: 0.52, x: room.door.x + 2.1, y: 0.012, z: propZ, ry: outerRy + 0.4 });
  }

  // Bed (1.5 x 2.0 m) along the outer wall, in the left corner.
  const bedZ = outerZ + inDir * (0.1 + 0.75);
  z.piece(CUT, { node: '046-bed', w: 1.5, h: 0.9, d: 1.9, x: room.minX + 0.14 + 0.95, y: 0.012, z: bedZ, ry: Math.PI / 2 });
  // Nightstand and lit table lamp next to the bed.
  const standX = room.minX + 0.14 + 1.9 + 0.32;
  const standZ = outerZ + inDir * (0.1 + 0.25);
  z.piece(CUT, { node: '047-nightstand', w: 0.45, h: 0.55, d: 0.48, x: standX, y: 0.012, z: standZ, ry: outerRy });
  z.piece(CUT, { node: '048-table-lamp', w: 0.36, h: 0.5, d: 0.36, x: standX, y: 0.012 + 0.55, z: standZ, ry: outerRy });
  // Rug on the floor beside the bed.
  z.piece(CUT, { node: '044-rug', w: 1.6, h: 0.03, d: 1.05, x: room.minX + 3.1, y: 0.013, z: outerZ + inDir * Math.min(1.0, D * 0.2), ry: outerRy });

  // One extra piece per room so the bedrooms differ.
  const kind = room.index % 3;
  if (kind === 0) {
    // Dresser with mirror against the right wall near the outer corner.
    z.piece(CUT, { node: '049-dresser-mirror', w: 1.0, h: 1.5, d: 0.56, x: room.maxX - 0.1 - 0.28, y: 0.012, z: outerZ + inDir * (0.12 + 0.5), ry: -Math.PI / 2 });
  } else if (kind === 1) {
    // Open shelving against the right wall.
    z.piece(CUT, { node: '041-shelving', w: 0.95, h: 1.75, d: 0.42, x: room.maxX - 0.1 - 0.21, y: 0.012, z: outerZ + inDir * (0.12 + 0.5), ry: -Math.PI / 2 });
  } else {
    // Workbench under the right half of the outer wall.
    z.piece(CUT, { node: '039-workbench', w: 1.4, h: 0.95, d: 0.62, x: room.maxX - 0.14 - 0.7, y: 0.012, z: outerZ + inDir * (0.1 + 0.31), ry: outerRy });
  }

  // Real pieces replace the code-built window, poster, crate and stain.
  hideProp(room.window); hideProp(room.poster); hideProp(room.crate); hideProp(room.blood);
  return z;
}

/** Hallway: lean = checkerboard stone floor; a real panelled doorway shows when close. */
function dressCorridor(world, zones) {
  const cz = world.corridorZ, W = world.W;
  const x0 = 9 * TILE, x1 = world.utility.minX;
  const zcx = (cz + 1.5) * TILE;
  const z = new Zone('corridor', { x: (x0 + x1) / 2, z: zcx, hx: (x1 - x0) / 2, hz: 3 }, { leanRange: null, detailPad: 0 });
  const hallFloorMat = themeHallMaterial(world.theme, 'floor');
  // Checkerboard slabs from the cathedral nave across the 6 m corridor (12 m modules).
  for (let x = x0; x < x1 - 1; x += 12) {
    const w = Math.min(12, x1 - x);
    z.piece(CATH, { node: '006-nave-floor-tile', w: w - 0.02, h: 0.04, d: 6 - 0.02, x: x + w / 2, y: 0.011 - 0.04, z: zcx, ry: 0, mat: hallFloorMat, uvWorld: HALL_FLOOR_UV });
  }
  // Ring maps: back halls and spine halls get the same stone floor.
  for (const hall of world.halls || []) {
    if (hall.x0 === 9 && hall.z0 === cz && hall.z1 === cz + 2) continue;
    const hx0 = hall.x0 * TILE, hx1 = (hall.x1 + 1) * TILE, hz0 = hall.z0 * TILE, hz1 = (hall.z1 + 1) * TILE;
    if (hx1 - hx0 >= hz1 - hz0) {
      for (let x = hx0; x < hx1 - 1; x += 12) {
        const w = Math.min(12, hx1 - x);
        z.piece(CATH, { node: '006-nave-floor-tile', w: w - 0.02, h: 0.04, d: hz1 - hz0 - 0.02, x: x + w / 2, y: 0.011 - 0.04, z: (hz0 + hz1) / 2, ry: 0, mat: hallFloorMat, uvWorld: HALL_FLOOR_UV });
      }
    } else {
      for (let z0 = hz0; z0 < hz1 - 1; z0 += 12) {
        const d = Math.min(12, hz1 - z0);
        z.piece(CATH, { node: '006-nave-floor-tile', w: hx1 - hx0 - 0.02, h: 0.04, d: d - 0.02, x: (hx0 + hx1) / 2, y: 0.011 - 0.04, z: z0 + d / 2, ry: 0, mat: hallFloorMat, uvWorld: HALL_FLOOR_UV });
      }
    }
  }
  zones.push(z);
  // Decorative doorway wall (with panelled door) on the south corridor wall.
  const rowS = cz + 3;
  const tx = 16;
  if (world.grid.solid[rowS * W + tx] !== 1 || world.grid.solid[(cz + 2) * W + tx] !== 0) return;
  const dx = (tx + 0.5) * TILE, dz = rowS * TILE - 0.11;
  const dz0 = new Zone('corridorDoor', { x: dx, z: dz, hx: 1.1, hz: 0.3 }, { leanRange: null, detailPad: 8 });
  dz0.at('detail');
  dz0.piece(CUT, { node: '017-interior-door', w: 2.0, h: 2.62, d: 0.22, x: dx, y: 0, z: dz, ry: Math.PI });
  zones.push(dz0);
}

/** Cafeteria: lean = checkerboard floor + plaster walls; detail = lounge, benches, real staircase. */
function dressCafeteria(world) {
  const minX = world.cafeteria.minX, maxX = world.cafeteria.maxX;
  const minZ = world.cafeteria.minZ, maxZ = world.cafeteria.maxZ;
  const W = maxX - minX, D = maxZ - minZ;
  const wallH = 2.62;
  const z = new Zone('cafeteria', { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, hx: W / 2, hz: D / 2 }, { leanRange: HALL_LEAN_RANGE, detailPad: HALL_DETAIL_PAD });

  // ---- lean: stone floor slabs (cathedral nave tile) and real plaster walls ----
  const cafFloorMat = themeHallMaterial(world.theme, 'floor');
  const cafWallMat = themeHallMaterial(world.theme, 'wall');
  const nx = 2, nz = 2;
  const sx = W / nx, sz = D / nz;
  for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
    z.piece(CATH, { node: '006-nave-floor-tile', w: sx - 0.03, h: 0.04, d: sz - 0.03, x: minX + sx * (ix + 0.5), y: 0.012 - 0.04, z: minZ + sz * (iz + 0.5), ry: 0, mat: cafFloorMat, uvWorld: HALL_FLOOR_UV });
  }
  const nWest = 2;
  for (let i = 0; i < nWest; i++) {
    const seg = D / nWest;
    z.piece(CUT, { node: '006-interior-wall', w: seg - 0.02, h: wallH, d: 0.2, x: minX + 0.1, y: 0, z: minZ + seg * (i + 0.5), ry: Math.PI / 2, mat: cafWallMat, uvWorld: hallWallUV(Math.PI / 2) });
  }
  z.piece(CUT, { node: '006-interior-wall', w: W - 0.1, h: wallH, d: 0.2, x: (minX + maxX) / 2, y: 0, z: minZ + 0.1, ry: 0, mat: cafWallMat, uvWorld: hallWallUV(0) });
  z.piece(CUT, { node: '006-interior-wall', w: W - 0.1, h: wallH, d: 0.2, x: (minX + maxX) / 2, y: 0, z: maxZ - 0.1, ry: Math.PI, mat: cafWallMat, uvWorld: hallWallUV(Math.PI) });

  // ---- detail: lounge corner, kitchen end and chapel benches ----
  z.at('detail');
  const loungeZ = maxZ - 7.6;
  z.piece(CUT, { node: '042-sofa', w: 1.8, h: 0.82, d: 0.78, x: minX + 0.1 + 0.42, y: 0.012, z: loungeZ, ry: Math.PI / 2 });
  z.piece(CUT, { node: '044-rug', w: 2.1, h: 0.03, d: 1.6, x: minX + 1.4, y: 0.013, z: loungeZ, ry: 0 });
  z.piece(CUT, { node: '045-floor-lamp', w: 0.4, h: 1.3, d: 0.4, x: minX + 0.42, y: 0.012, z: loungeZ - 1.35, ry: 0 });
  z.piece(CUT, { node: '039-workbench', w: 1.5, h: 0.92, d: 0.64, x: minX + 7.4, y: 0.012, z: minZ + 0.1 + 0.32, ry: 0 });
  z.piece(CUT, { node: '041-shelving', w: 1.05, h: 1.75, d: 0.42, x: minX + 5.9, y: 0.012, z: minZ + 0.1 + 0.21, ry: 0 });
  z.piece(CATH, { node: '004-pew', w: 0.72, h: 1.05, d: 2.4, x: minX + 5.2, y: 0.012, z: maxZ - 0.1 - 0.36, ry: Math.PI / 2 });
  z.piece(CATH, { node: '004-pew', w: 0.72, h: 1.05, d: 2.4, x: minX + 8.1, y: 0.012, z: maxZ - 0.1 - 0.36, ry: Math.PI / 2 });
  z.piece(CATH, { node: '019-candelabra', w: 0.72, h: 1.5, d: 0.7, x: minX + 2.6, y: 0.012, z: maxZ - 0.1 - 0.13, ry: 0 });
  // Jukebox against the north wall, clear of the workbench and vending machines.
  if (world.jukeboxReady) {
    z.piece(JUKEBOX, { node: null, w: 0.68, h: 1.5, d: 0.92, x: minX + 10.3, y: 0.012, z: minZ + 0.1 + 0.36, ry: -Math.PI / 2 });
  }
  // Extra library props for the cafeteria: planter, rations, bandages and fuel drums.
  const ready = (key) => Boolean(world.libReady?.has(key));
  if (ready('lib:planter_box')) z.piece('lib:planter_box', { node: null, w: 1.2, h: 0.75, d: 0.45, x: minX + 12.4, y: 0.012, z: minZ + 0.45, ry: 0 });
  if (ready('lib:ration_tin_stack')) z.piece('lib:ration_tin_stack', { node: null, w: 0.55, h: 0.45, d: 0.5, x: minX + 8.9, y: 0.012, z: minZ + 0.45, ry: 0.3 });
  if (ready('lib:bandage_bundle')) z.piece('lib:bandage_bundle', { node: null, w: 0.45, h: 0.3, d: 0.4, x: minX + 6.7, y: 0.012, z: minZ + 1.9, ry: 0.8 });
  if (ready('lib:fuel_drum_pair')) z.piece('lib:fuel_drum_pair', { node: null, w: 1.05, h: 1.0, d: 0.55, x: minX + 14.6, y: 0.012, z: maxZ - 0.6, ry: Math.PI });
  // Imported CC0 cafeteria set: table, chairs, bookshelf, plants and supply crates.
  if (ready('mw:prop_table')) z.piece('mw:prop_table', { node: null, w: 1.5, h: 0.78, d: 0.85, x: minX + 4.2, y: 0.012, z: maxZ - 3.1, ry: 0 });
  if (ready('mw:prop_chair')) {
    z.piece('mw:prop_chair', { node: null, w: 0.52, h: 0.95, d: 0.52, x: minX + 3.4, y: 0.012, z: maxZ - 3.15, ry: Math.PI / 2 });
    z.piece('mw:prop_chair', { node: null, w: 0.52, h: 0.95, d: 0.52, x: minX + 5.0, y: 0.012, z: maxZ - 3.15, ry: -Math.PI / 2 });
  }
  if (ready('mw:prop_bookcase')) z.piece('mw:prop_bookcase', { node: null, w: 1.15, h: 1.85, d: 0.42, x: minX + 7.7, y: 0.012, z: minZ + 0.34, ry: 0 });
  if (ready('mw:prop_plant')) {
    z.piece('mw:prop_plant', { node: null, w: 0.55, h: 0.95, d: 0.55, x: minX + 13.6, y: 0.012, z: minZ + 1.0, ry: 0.5 });
    z.piece('mw:prop_plant', { node: null, w: 0.55, h: 0.95, d: 0.55, x: minX + 15.2, y: 0.012, z: maxZ - 1.1, ry: 1.7 });
  }
  if (ready('mw:prop_crate')) z.piece('mw:prop_crate', { node: null, w: 0.8, h: 0.8, d: 0.8, x: minX + 11.4, y: 0.012, z: minZ + 0.55, ry: 0.2 });
  if (ready('mw:prop_first_aid')) z.piece('mw:prop_first_aid', { node: null, w: 0.55, h: 0.4, d: 0.42, x: minX + 6.5, y: 0.012, z: minZ + 1.35, ry: 0.4 });
  if (ready('mw:prop_barrel')) z.piece('mw:prop_barrel', { node: null, w: 0.62, h: 0.85, d: 0.62, x: minX + 13.2, y: 0.012, z: minZ + 0.5, ry: 0.8 });
  // (staircase stands in the south-west corner, lounge sits north of it)

  // The wooden staircase from house_staircase replaces the code-built cellar stairs.
  const codeStairs = world.stairsProps?.[0];
  if (codeStairs) {
    z.piece(STAIR, { node: null, w: 1.15, h: 2.7, d: 2.8, x: codeStairs.position.x + 0.25, y: 0, z: codeStairs.position.z, ry: Math.PI });
    hideProp(codeStairs);
  }
  return z;
}

/** Electrical room: lean = floor + plaster walls; detail = fuse-box wall, workbench, boiler, shelving, stairs. */
function dressUtility(world) {
  const u = world.utility; const W = u.maxX - u.minX, D = u.maxZ - u.minZ;
  const wallH = 2.62;
  const z = new Zone('utility', { x: (u.minX + u.maxX) / 2, z: (u.minZ + u.maxZ) / 2, hx: W / 2, hz: D / 2 }, { leanRange: HALL_LEAN_RANGE, detailPad: HALL_DETAIL_PAD });
  const utilFloorMat = themeHallMaterial(world.theme, 'floor');
  const utilWallMat = themeHallMaterial(world.theme, 'wall');
  const nFloor = 3, fz = D / nFloor;
  for (let iz = 0; iz < nFloor; iz++) {
    z.piece(CUT, { node: '000-wood-floor', w: W - 0.04, h: 0.04, d: fz - 0.03, x: (u.minX + u.maxX) / 2, y: 0.012 - 0.04, z: u.minZ + fz * (iz + 0.5), ry: 0, mat: utilFloorMat, uvWorld: { axis: 'xz', tile: 2.2 } });
  }
  z.piece(CUT, { node: '006-interior-wall', w: W - 0.1, h: wallH, d: 0.2, x: (u.minX + u.maxX) / 2, y: 0, z: u.minZ + 0.1, ry: 0, mat: utilWallMat, uvWorld: hallWallUV(0) });
  const nWest = Math.max(1, Math.round(D / 10.5));
  for (let i = 0; i < nWest; i++) {
    const seg = D / nWest;
    z.piece(CUT, { node: '006-interior-wall', w: seg - 0.02, h: wallH, d: 0.2, x: u.minX + 0.1, y: 0, z: u.minZ + seg * (i + 0.5), ry: Math.PI / 2, mat: utilWallMat, uvWorld: hallWallUV(Math.PI / 2) });
  }
  z.piece(CUT, { node: '006-interior-wall', w: W - 0.1, h: wallH, d: 0.2, x: (u.minX + u.maxX) / 2, y: 0, z: u.maxZ - 0.1, ry: Math.PI, mat: utilWallMat, uvWorld: hallWallUV(Math.PI) });

  z.at('detail');
  // Fuse-box wall panel over the tile wall behind the workbench.
  z.piece(CUT, { node: '007-fuse-box-wall', w: 2.4, h: wallH, d: 0.3, x: u.minX + 2.7, y: 0, z: u.minZ + 0.14, ry: 0 });
  z.piece(CUT, { node: '039-workbench', w: 1.5, h: 0.92, d: 0.64, x: u.minX + 2.7, y: 0.012, z: u.minZ + 0.44, ry: 0 });
  z.piece(CUT, { node: '040-boiler', w: 0.6, h: 1.5, d: 0.6, x: u.minX + 0.55, y: 0.012, z: u.minZ + 0.54, ry: 0 });
  z.piece(CUT, { node: '041-shelving', w: 1.05, h: 1.75, d: 0.42, x: u.minX + 4.2, y: 0.012, z: u.minZ + 0.34, ry: 0 });
  z.piece(CUT, { node: '045-floor-lamp', w: 0.4, h: 1.3, d: 0.4, x: u.minX + 1.9, y: 0.012, z: u.minZ + 1.6, ry: 0 });
  const codeStairs = world.stairsProps?.[1];
  if (codeStairs) {
    z.piece(STAIR, { node: null, w: 1.15, h: 2.7, d: 2.8, x: u.minX + 1.65, y: 0, z: u.maxZ - 3.0, ry: Math.PI / 2 });
    hideProp(codeStairs);
  }
  if (world.libReady?.has('lib:fuel_drum_pair')) z.piece('lib:fuel_drum_pair', { node: null, w: 1.05, h: 1.0, d: 0.55, x: u.minX + 7.4, y: 0.012, z: u.minZ + 0.5, ry: 0 });
  if (world.libReady?.has('lib:medical_box')) z.piece('lib:medical_box', { node: null, w: 0.62, h: 0.5, d: 0.5, x: u.minX + 6.1, y: 0.012, z: u.minZ + 0.45, ry: 0 });
  if (world.libReady?.has('mw:prop_barrel')) {
    z.piece('mw:prop_barrel', { node: null, w: 0.62, h: 0.85, d: 0.62, x: u.minX + 6.9, y: 0.012, z: u.minZ + 0.45, ry: 0.4 });
    z.piece('mw:prop_barrel', { node: null, w: 0.62, h: 0.85, d: 0.62, x: u.minX + 7.6, y: 0.012, z: u.minZ + 0.4, ry: 1.9 });
  }
  if (world.libReady?.has('mw:prop_chest')) z.piece('mw:prop_chest', { node: null, w: 0.85, h: 0.6, d: 0.55, x: u.minX + 5.3, y: 0.012, z: u.minZ + 0.42, ry: 0 });
  return z;
}

/** Wildlife in the tree line: a timber wolf and a forest boar watch the east side. */
function dressWildlife(world) {
  if (!world.libReady?.size) return null;
  const sx = world.W * TILE, sz = world.H * TILE;
  const z = new Zone('wildlife', { x: sx + 6, z: sz / 2, hx: 7, hz: sz / 2 }, { leanRange: 34, detailPad: 0 });
  let any = false;
  if (world.libReady.has('lib:timber_wolf')) any = z.piece('lib:timber_wolf', { node: null, w: 1.5, h: 1.15, d: 1.0, x: sx + 6.5, y: 0, z: sz * 0.36, ry: -1.1 }) || any;
  if (world.libReady.has('lib:forest_boar')) any = z.piece('lib:forest_boar', { node: null, w: 1.3, h: 0.95, d: 0.8, x: sx + 8.2, y: 0, z: sz * 0.66, ry: -2.0 }) || any;
  return any ? z : null;
}

/** Outside: the half-timbered house from timber_house_large as a dark outbuilding. */
function dressOutside(world) {
  const sz = world.H * TILE;
  const z = new Zone('outbuilding', { x: -11.5, z: sz * 0.42, hx: 3.4, hz: 4.4 }, { leanRange: OUT_RANGE, detailPad: 0 });
  z.piece(TIMBER, { node: null, w: 8.6, h: 10.0, d: 6.2, x: -11.5, y: -0.07, z: sz * 0.42, ry: Math.PI / 2 });
  return z;
}

/** Add one built room/corridor zone to the world and register its culling box. */
function mountZone(world, zone) {
  const built = zone.build();
  const groups = [];
  for (const { group, tier } of built) {
    world.group.add(group);
    world.dressingGroups.push(group);
    world.dressingZones.push({
      name: `${zone.name}:${tier}`, group, tier,
      x: zone.box.x, z: zone.box.z, hx: zone.box.hx, hz: zone.box.hz,
      range: tier === 'lean' ? zone.leanRange : zone.detailPad,
    });
    if (tier === 'detail') group.visible = false;
    groups.push(group);
  }
  return built;
}

/** Rebuild one bedroom's imported dressing after its walls move outward. */
export function redressRoom(world, room) {
  if (!world || !room || world.disposed) return false;
  const prefix = `room${room.index}:`;
  const keep = [];
  for (const d of world.dressingZones || []) {
    if ((d.name || '').startsWith(prefix)) {
      d.group.removeFromParent?.();
      d.group.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); });
    } else {
      keep.push(d);
    }
  }
  world.dressingZones = keep;
  world.dressingGroups = (world.dressingGroups || []).filter((g) => g.parent);
  // Interiors are still loading: buildAll will use the new room bounds.
  if (!world.dressing) return false;
  try {
    const zone = dressRoom(world, room);
    if (mountZone(world, zone).length) {
      updateInteriorDressing(world, world.start);
      return true;
    }
  } catch (err) {
    console.warn('[dressing] could not rebuild expanded room', err?.message || err);
  }
  return false;
}

function buildAll(world) {
  if (world.disposed || !world.group.parent) return;
  const zones = [];
  try {
    for (const room of world.rooms) zones.push(dressRoom(world, room));
    dressCorridor(world, zones);
    zones.push(dressCafeteria(world));
    zones.push(dressUtility(world));
    zones.push(dressOutside(world));
    const wildlife = dressWildlife(world);
    if (wildlife) zones.push(wildlife);
  } catch (err) {
    console.warn('[dressing] could not dress the dorm', err?.message || err);
  }
  const stats = { rooms: 0, pieces: 0, tris: 0, calls: 0, zones: [], leanTris: 0, detailTris: 0 };
  for (const zone of zones) {
    const built = mountZone(world, zone);
    if (!built.length) continue;
    for (const { group, tier } of built) {
      stats.calls += group.children.length;
      const tris = Math.round(tier === 'lean' ? zone.tris.lean : zone.tris.detail);
      if (tier === 'lean') stats.leanTris += tris; else stats.detailTris += tris;
      stats.zones.push({ name: `${zone.name}:${tier}`, pieces: zone.counts[tier], tris, calls: group.children.length });
    }
    stats.pieces += zone.counts.lean + zone.counts.detail;
    stats.tris += Math.round(zone.tris.lean + zone.tris.detail);
    if (zone.name.startsWith('room')) stats.rooms++;
  }
  world.dressing = stats;
  updateInteriorDressing(world, world.start);
}

/** Show/hide dressing tiers by distance from the camera focus (called from World.update). */
export function updateInteriorDressing(world, focus) {
  if (!world.dressingZones || !focus) return;
  const fx = focus.x, fz = focus.z;
  for (const d of world.dressingZones) {
    if (d.range === null) { d.group.visible = true; continue; }
    const dx = Math.max(d.x - d.hx - fx, 0, fx - (d.x + d.hx));
    const dz = Math.max(d.z - d.hz - fz, 0, fz - (d.z + d.hz));
    const dist = Math.sqrt(dx * dx + dz * dz);
    d.group.visible = dist <= d.range;
  }
}

// Small library props and wildlife that dress the map (loaded with the interiors).
const LIB_PROPS = [
  'lib:planter_box', 'lib:ration_tin_stack', 'lib:bandage_bundle', 'lib:fuel_drum_pair',
  'lib:medical_box', 'lib:wooden_chair', 'lib:timber_wolf', 'lib:forest_boar',
  'mw:prop_barrel', 'mw:prop_bookcase', 'mw:prop_candelabrum', 'mw:prop_chair',
  'mw:prop_chest', 'mw:prop_crate', 'mw:prop_first_aid', 'mw:prop_plant', 'mw:prop_table'
];

/** Kick off the lazy interior load; builds the dressing as soon as it arrives. */
export function scheduleInteriorDressing(world) {
  // The modular gothic kit loads and mounts on its own; a failure never blocks interiors.
  scheduleGothicArchitecture(world);
  const base = [CUT, CATH, STAIR, TIMBER, JUKEBOX];
  Promise.all([...base, ...LIB_PROPS].map((k) => ModelLibrary.load(k).catch(() => null))).then((res) => {
    world.jukeboxReady = Boolean(res[4]);
    world.libReady = new Set(LIB_PROPS.filter((k, i) => Boolean(res[base.length + i])));
    if (res[0]) buildAll(world);
  });
}
