/**
 * ArenaBuilder.js — the Gladiator dome world.
 * A circular stone arena sits between the player's quarter on the west and the
 * enemy quarter on the east. It implements the same movement, room and minimap
 * interface as the dorm World, so the existing player, structures and HUD work
 * inside it. Room expansion and enemy room upgrades rebuild real 3D geometry.
 */
import * as THREE from 'three';
import { ARENA, GLADIATOR_MAP, gladiatorRoomDef, gladiatorEnemyRoomTier } from '../data/gladiator.js';

const TILE = 2;
const HALF = ARENA.roomHalf;

function mat(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, ...extra });
}

function mesh(geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

export class ArenaWorld {
  constructor(quality = {}, opts = {}) {
    this.def = GLADIATOR_MAP;
    this.quality = quality;
    this.name = this.def.name;
    this.W = 44;
    this.H = 44;
    this.group = new THREE.Group();
    this.group.name = 'gladiator-arena';
    this.time = 0;
    this._flames = [];
    this._gateState = { west: 1, east: 0 };
    this._gateTarget = { west: 1, east: 0 };
    this._gateBars = { west: null, east: null };
    this.scrap = [];
    this.monsterSpawns = [{ x: ARENA.enemySpawn.x, z: ARENA.enemySpawn.z }];
    this.survivorSpawns = [];
    this.start = { x: ARENA.playerSpawn.x, z: ARENA.playerSpawn.z };
    this._enemyTier = 0;
    this._roomLevel = -1;
    this.grid = { solid: new Uint8Array(this.W * this.H) };

    this._materials = {
      stone: mat('#2c282c'), stoneDark: mat('#1d1a1e'), stoneLight: mat('#3d363c'),
      floor: mat('#32282b'), floorDark: mat('#241c20'), trim: mat('#6a2830'),
      iron: mat('#262a30'), ironLight: mat('#4a515a'), blood: mat('#6a1418'),
      bloodGlow: mat('#b82022', { emissive: '#b82022', emissiveIntensity: 0.8 }),
      gold: mat('#c9a24a', { emissive: '#6a4a12', emissiveIntensity: 0.25 }),
      flame: mat('#ff8a2a', { emissive: '#ff6a14', emissiveIntensity: 2.2 }),
      banner: mat('#741c24'), bannerDark: mat('#3a0c12'),
      skinDark: mat('#181416')
    };

    this.playerRoom = this._makeRoom({
      id: 'player-quarter', name: 'Gladiator Quarter', owner: 'player', ownerIsPlayer: true,
      x0: 7, x1: 12, z0: 21, z1: 26, trait: 'normal', expandLevel: Number(opts.roomLevel) || 0
    });
    this.enemyRoom = this._makeRoom({
      id: 'enemy-quarter', name: 'Champion Quarter', owner: 'bot', ownerIsPlayer: false,
      minX: ARENA.enemyMinX, maxX: ARENA.enemyMaxX, minZ: 43, maxZ: 53,
      x0: 35, x1: 41, z0: 21, z1: 26, trait: 'cursed', expandLevel: 0
    });
    this.enemyRoom.ai = { name: 'The Arena Master' };
    this.enemyRoom.door = {
      x: this.enemyRoom.minX, z: ARENA.gateEast.z, side: 'west',
      approachX: this.enemyRoom.minX - 2.2, approachZ: ARENA.gateEast.z,
      level: 1, hp: 9999, maxHp: 9999, broken: false, locked: false, open: 0, bonus: 1,
      shieldHp: 0, shieldMax: 0, diamond: true, leaf: null, visualLevel: 1
    };
    this.rooms = [this.playerRoom, this.enemyRoom];
    this._applyRoomLevel(this.playerRoom, Number(opts.roomLevel) || 0, false);

    this._buildDome();
    this._buildPlayerRoom();
    this._buildEnemyRoom(Math.max(0, (Number(opts.enemyTier) || 1) - 1));
    this._rebuildSolidGrid();
  }

  /* --------------------------- room objects --------------------------- */
  _makeRoom(meta) {
    const minX = meta.minX ?? meta.x0 * TILE, maxX = meta.maxX ?? meta.x1 * TILE;
    const minZ = meta.minZ ?? meta.z0 * TILE, maxZ = meta.maxZ ?? meta.z1 * TILE;
    const room = {
      ...meta,
      minX, maxX, minZ, maxZ, roomLevel: Number(meta.expandLevel) || 0,
      structures: [],
      slots: [],
      center: { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 },
      cols: 0, rows: 0, expanded: false,
      switchLevel: 0, efficiency: 1, storage: 80, incomeMult: 1,
      alarm: false, alarmUntil: 0, ownerDead: false,
      contains(x, z) {
        return x >= this.minX && x <= this.maxX && z >= this.minZ && z <= this.maxZ;
      }
    };
    return room;
  }

  _applyRoomLevel(room, level, rebuild = true) {
    const def = gladiatorRoomDef(level);
    const oldLevel = Math.max(0, Number(room.roomLevel ?? room.expandLevel) || 0);
    const existingSlots = room.slots || [];
    room.roomLevel = def.level;
    room.expandLevel = def.level;
    room.expanded = def.level > 0;
    room.minX = def.minX; room.maxX = def.maxX; room.minZ = def.minZ; room.maxZ = def.maxZ;
    room.center = { x: (def.minX + def.maxX) / 2, z: (def.minZ + def.maxZ) / 2 };
    room.x0 = Math.floor(def.minX / TILE); room.x1 = Math.floor(def.maxX / TILE);
    room.z0 = Math.floor(def.minZ / TILE); room.z1 = Math.floor(def.maxZ / TILE);
    room.cols = 0; room.rows = 0;
    room.storage = def.storage;
    room.efficiency = def.efficiency;
    room.incomeMult = def.incomeMult;
    room.unlocks = [...def.unlocks];
    // Keep built structures in their old slot objects and append only new spots.
    const slots = existingSlots.slice(0, def.slots.length);
    for (let i = slots.length; i < def.slots.length; i++) {
      slots.push({ x: def.slots[i][0], z: def.slots[i][1], structure: null });
    }
    // If a lower level was loaded, trim unused empty slots.
    room.slots = slots;
    room.door = {
      x: room.maxX, z: ARENA.gateWest.z, side: 'east', approachX: room.maxX + 2.2, approachZ: ARENA.gateWest.z,
      level: 1, hp: 9999, maxHp: 9999, broken: false, locked: false, open: 0, bonus: 1,
      shieldHp: 0, shieldMax: 0, diamond: true, leaf: null, visualLevel: 1
    };
    if (rebuild && oldLevel !== def.level) this._buildPlayerRoom();
    return room;
  }

  /** Expand the player's quarter and visibly rebuild the 3D room. */
  expandPlayerRoom(level) {
    const room = this.playerRoom;
    this._applyRoomLevel(room, level, false);
    this._buildPlayerRoom();
    this._rebuildSolidGrid();
    return room;
  }

  /** tier is 1-based (1 = base Champion Quarter, 4 = grand champion tier). */
  setEnemyRoomTier(tier) {
    const t = Math.max(0, Math.min(3, Math.floor(Number(tier) || 1) - 1));
    if (t === this._enemyTier) return;
    this._enemyTier = t;
    this._buildEnemyRoom(t);
  }

  _buildPlayerRoom() {
    if (this._playerRoomGroup) {
      this.group.remove(this._playerRoomGroup);
      this._disposeGroup(this._playerRoomGroup);
    }
    const r = this.playerRoom;
    const def = gladiatorRoomDef(r.roomLevel);
    const g = new THREE.Group();
    g.name = 'player-quarter';
    const M = this._materials;
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const cx = (r.minX + r.maxX) / 2;
    const cz = (r.minZ + r.maxZ) / 2;
    const wallH = 3.6;
    const wallT = 0.42;
    // Floor: a warm stone slab and a crimson runner.
    g.add(mesh(new THREE.BoxGeometry(w + 0.6, 0.24, d + 0.6), M.floor, cx, 0.02, cz));
    g.add(mesh(new THREE.BoxGeometry(w * 0.5, 0.05, 1.6), M.banner, cx - 0.4, 0.17, cz));
    g.add(mesh(new THREE.BoxGeometry(w * 0.5, 0.03, 0.18), M.gold, cx - 0.4, 0.2, cz + 0.65));
    // Back wall (west), two side walls, and the front wall with a gate gap.
    g.add(mesh(new THREE.BoxGeometry(wallT, wallH, d + wallT), M.stoneLight, r.minX, wallH / 2, cz));
    g.add(mesh(new THREE.BoxGeometry(w, wallH, wallT), M.stoneLight, cx, wallH / 2, r.minZ));
    g.add(mesh(new THREE.BoxGeometry(w, wallH, wallT), M.stoneLight, cx, wallH / 2, r.maxZ));
    const frontX = r.maxX;
    const gap = ARENA.gateHalf;
    const segLow = (r.maxZ - ARENA.centerZ) - gap;
    const segHigh = (ARENA.centerZ - gap) - r.minZ;
    g.add(mesh(new THREE.BoxGeometry(wallT, wallH, segLow), M.stoneLight, frontX, wallH / 2, ARENA.centerZ + gap + segLow / 2));
    g.add(mesh(new THREE.BoxGeometry(wallT, wallH, segHigh), M.stoneLight, frontX, wallH / 2, ARENA.centerZ - gap - segHigh / 2));
    // Gate arch on the arena side.
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.7, 4.6, 0.7), M.trim, frontX, 2.3, ARENA.centerZ + sz * (gap + 0.35)));
    }
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.7, gap * 2 + 1.4), M.trim, frontX, 4.55, ARENA.centerZ));
    // Trim rails and corner pillars.
    for (const [x, z] of [[r.minX, r.minZ], [r.minX, r.maxZ]]) {
      g.add(mesh(new THREE.BoxGeometry(0.68, wallH + 0.8, 0.68), M.stoneDark, x, (wallH + 0.8) / 2, z));
      g.add(mesh(new THREE.ConeGeometry(0.44, 0.7, 4), M.trim, x, wallH + 1.15, z, 0, Math.PI / 4, 0));
    }
    // Crimson banners on the back wall.
    for (const bz of [cz - 2.4, cz + 2.4]) {
      g.add(mesh(new THREE.BoxGeometry(0.08, 2.2, 0.9), M.banner, r.minX + 0.3, 2.3, bz));
      g.add(mesh(new THREE.BoxGeometry(0.1, 0.16, 1.02), M.gold, r.minX + 0.32, 3.38, bz));
      g.add(mesh(new THREE.ConeGeometry(0.45, 0.5, 4), M.bannerDark, r.minX + 0.26, 0.98, bz, 0, 0, Math.PI / 2));
    }
    // Torches inside the room.
    for (const tz of [cz - 2.8, cz + 2.8]) {
      const torch = this._makeTorch(0.55, true);
      torch.position.set(r.minX + 1.0, 0, tz);
      g.add(torch);
    }
    if (r.roomLevel >= 1) {
      // Training dummies and a weapon rack make each expansion visible.
      for (const [px, pz] of [[r.minX + 2.2, r.minZ + 1.5], [r.minX + 2.2, r.maxZ - 1.5]]) {
        g.add(mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.5, 6), M.stoneDark, px, 0.75, pz));
        g.add(mesh(new THREE.BoxGeometry(0.9, 0.28, 0.3), M.bannerDark, px, 1.35, pz));
        g.add(mesh(new THREE.SphereGeometry(0.24, 6, 5), M.stoneLight, px, 1.78, pz));
      }
      g.add(mesh(new THREE.BoxGeometry(1.8, 0.14, 0.42), M.stoneDark, cx - w * 0.22, 1.5, r.minZ + 0.55));
      for (let i = 0; i < 4; i++) g.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.15, 5), M.ironLight, cx - w * 0.22 - 0.63 + i * 0.42, 1.05, r.minZ + 0.62));
    }
    if (r.roomLevel >= 2) {
      // A war table and braziers fill the second expansion.
      g.add(mesh(new THREE.BoxGeometry(2.0, 0.22, 1.05), M.stoneLight, cx - w * 0.31, 0.92, cz));
      for (const [ox, oz] of [[-0.8, -0.38], [0.8, -0.38], [-0.8, 0.38], [0.8, 0.38]]) {
        g.add(mesh(new THREE.BoxGeometry(0.14, 0.86, 0.14), M.stoneDark, cx - w * 0.31 + ox, 0.44, cz + oz));
      }
      g.add(mesh(new THREE.CylinderGeometry(0.38, 0.3, 0.4, 8), M.iron, cx - w * 0.16, 0.75, cz - 3.3));
      const f = mesh(new THREE.ConeGeometry(0.3, 0.75, 6), M.flame, cx - w * 0.16, 1.2, cz - 3.3);
      g.add(f); this._flames.push(f);
    }
    if (r.roomLevel >= 3) {
      // Grand Ludus: a champion statue and gold floor seals.
      g.add(mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.36, 12), M.stoneDark, cx - w * 0.42, 0.3, cz));
      g.add(mesh(new THREE.BoxGeometry(0.62, 1.9, 0.5), M.stoneLight, cx - w * 0.42, 1.42, cz));
      g.add(mesh(new THREE.SphereGeometry(0.32, 7, 5), M.gold, cx - w * 0.42, 2.58, cz));
      g.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.7, 5), M.gold, cx - w * 0.42 + 0.45, 2.1, cz));
      g.add(mesh(new THREE.ConeGeometry(0.16, 0.45, 4), M.gold, cx - w * 0.42 + 0.45, 3.05, cz));
      for (const oz of [-2.8, 2.8]) {
        g.add(mesh(new THREE.RingGeometry(1.1, 1.24, 24), M.gold, cx - w * 0.16, 0.16, cz + oz, -Math.PI / 2, 0, 0));
      }
    }
    const light = new THREE.PointLight('#ffb46a', 1.8, 15, 2);
    light.position.set(r.minX + 2.2, 3.2, cz);
    g.add(light);
    this._playerLight = light;
    this.group.add(g);
    this._playerRoomGroup = g;
    r.x0 = Math.floor(r.minX / TILE); r.x1 = Math.floor(r.maxX / TILE);
    r.z0 = Math.floor(r.minZ / TILE); r.z1 = Math.floor(r.maxZ / TILE);
    // keep unused variable explicit for future visual tiers
    void def;
  }

  _buildEnemyRoom(tier = 0) {
    if (this._enemyRoomGroup) {
      this.group.remove(this._enemyRoomGroup);
      this._disposeGroup(this._enemyRoomGroup);
    }
    const r = this.enemyRoom;
    const g = new THREE.Group();
    g.name = 'enemy-quarter';
    const M = this._materials;
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const cx = (r.minX + r.maxX) / 2;
    const cz = (r.minZ + r.maxZ) / 2;
    const wallH = 3.6;
    const wallT = 0.42;
    g.add(mesh(new THREE.BoxGeometry(w + 0.6, 0.24, d + 0.6), M.floorDark, cx, 0.02, cz));
    g.add(mesh(new THREE.BoxGeometry(w * 0.45, 0.05, 1.5), M.blood, cx + 0.4, 0.17, cz));
    g.add(mesh(new THREE.BoxGeometry(wallT, wallH, d + wallT), M.stoneDark, r.maxX, wallH / 2, cz));
    g.add(mesh(new THREE.BoxGeometry(w, wallH, wallT), M.stoneDark, cx, wallH / 2, r.minZ));
    g.add(mesh(new THREE.BoxGeometry(w, wallH, wallT), M.stoneDark, cx, wallH / 2, r.maxZ));
    const frontX = r.minX;
    const gap = ARENA.gateHalf;
    const segLow = (r.maxZ - ARENA.centerZ) - gap;
    const segHigh = (ARENA.centerZ - gap) - r.minZ;
    g.add(mesh(new THREE.BoxGeometry(wallT, wallH, segLow), M.stoneDark, frontX, wallH / 2, ARENA.centerZ + gap + segLow / 2));
    g.add(mesh(new THREE.BoxGeometry(wallT, wallH, segHigh), M.stoneDark, frontX, wallH / 2, ARENA.centerZ - gap - segHigh / 2));
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.7, 4.6, 0.7), M.blood, frontX, 2.3, ARENA.centerZ + sz * (gap + 0.35)));
    }
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.7, gap * 2 + 1.4), M.blood, frontX, 4.55, ARENA.centerZ));
    for (const [x, z] of [[r.maxX, r.minZ], [r.maxX, r.maxZ]]) {
      g.add(mesh(new THREE.BoxGeometry(0.68, wallH + 0.8, 0.68), M.stoneLight, x, (wallH + 0.8) / 2, z));
      g.add(mesh(new THREE.ConeGeometry(0.44, 0.7, 4), M.blood, x, wallH + 1.15, z, 0, Math.PI / 4, 0));
    }
    for (const bz of [cz - 2.4, cz + 2.4]) {
      g.add(mesh(new THREE.BoxGeometry(0.08, 2.2, 0.9), M.blood, r.maxX - 0.3, 2.3, bz));
      g.add(mesh(new THREE.BoxGeometry(0.1, 0.16, 1.02), M.gold, r.maxX - 0.32, 3.38, bz));
    }
    const torch = this._makeTorch(0.6, false);
    torch.position.set(r.maxX - 1.0, 0, cz);
    g.add(torch);
    // Enemy room structures become more visible as the wave record rises.
    if (tier >= 0) {
      // Weapon rack with red blades.
      g.add(mesh(new THREE.BoxGeometry(0.24, 0.94, 1.7), M.stoneLight, r.maxX - 2.1, 0.47, cz));
      for (let i = 0; i < 4; i++) {
        g.add(mesh(new THREE.BoxGeometry(0.08, 0.9, 0.12), M.ironLight, r.maxX - 2.0, 1.0, cz - 0.65 + i * 0.43, 0, 0, -0.08));
        g.add(mesh(new THREE.ConeGeometry(0.09, 0.26, 4), M.bloodGlow, r.maxX - 1.96, 1.55, cz - 0.65 + i * 0.43));
      }
    }
    if (tier >= 1) {
      // Two training captives / armor stands.
      for (const [ox, oz] of [[cx + 1.2, cz - 2.7], [cx + 1.8, cz + 2.7]]) {
        g.add(mesh(new THREE.BoxGeometry(0.5, 1.3, 0.42), M.ironLight, ox, 1.0, oz));
        g.add(mesh(new THREE.SphereGeometry(0.25, 6, 5), M.iron, ox, 1.88, oz));
        g.add(mesh(new THREE.BoxGeometry(0.72, 0.16, 0.55), M.blood, ox, 1.5, oz));
      }
    }
    if (tier >= 2) {
      // Forge and glowing coals.
      g.add(mesh(new THREE.BoxGeometry(1.5, 0.85, 1.1), M.stoneDark, cx + 0.4, 0.42, cz - 1.2));
      g.add(mesh(new THREE.BoxGeometry(1.05, 0.12, 0.72), M.flame, cx + 0.4, 0.9, cz - 1.2));
      g.add(mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.65, 8), M.blood, cx + 0.4, 0.33, cz + 1.3));
      const glow = new THREE.PointLight('#ff5a2a', 2.0, 10, 2);
      glow.position.set(cx + 0.4, 2.1, cz);
      g.add(glow);
    }
    if (tier >= 3) {
      // Champion throne and skull pile.
      g.add(mesh(new THREE.BoxGeometry(1.25, 1.7, 1.35), M.stoneDark, cx, 0.85, cz));
      g.add(mesh(new THREE.BoxGeometry(1.5, 0.32, 0.42), M.blood, cx, 1.9, cz - 0.62));
      g.add(mesh(new THREE.BoxGeometry(0.42, 2.2, 1.5), M.blood, cx, 1.35, cz - 0.7));
      g.add(mesh(new THREE.SphereGeometry(0.28, 7, 5), M.gold, cx, 2.76, cz));
      for (let i = 0; i < 5; i++) {
        g.add(mesh(new THREE.SphereGeometry(0.16, 5, 4), M.stoneLight, cx - 1.2 + (i % 3) * 0.28, 0.36 + Math.floor(i / 3) * 0.2, cz + 1.5 + (i % 2) * 0.25));
      }
      const glow = new THREE.PointLight('#ff2a2a', 2.2, 12, 2);
      glow.position.set(cx, 3.2, cz);
      g.add(glow);
    }
    this.group.add(g);
    this._enemyRoomGroup = g;
    this._enemyTier = tier;
    void w; void d; void gladiatorEnemyRoomTier;
  }

  /* ------------------------------ dome ------------------------------ */
  _buildDome() {
    const M = this._materials;
    const cx = ARENA.centerX, cz = ARENA.centerZ;
    // Arena sand floor, slightly raised.
    const floor = mesh(new THREE.CylinderGeometry(ARENA.radius + 0.4, ARENA.radius + 0.8, 0.4, 56), M.floor, cx, -0.18, cz);
    this.group.add(floor);
    // Concentric stone rings and a blood-red central sigil.
    for (const [r0, r1, color, y] of [[7.5, 7.85, '#5a2a2e', 0.035], [14.7, 15.05, '#4a363a', 0.035], [20.6, 21.15, '#5a2a2e', 0.04]]) {
      const ring = mesh(new THREE.RingGeometry(r0, r1, 64), mat(color), cx, y, cz, -Math.PI / 2, 0, 0);
      this.group.add(ring);
    }
    this.group.add(mesh(new THREE.CircleGeometry(3.6, 32), M.blood, cx, 0.03, cz, -Math.PI / 2, 0, 0));
    this.group.add(mesh(new THREE.RingGeometry(3.6, 4.05, 32), M.gold, cx, 0.045, cz, -Math.PI / 2, 0, 0));
    this.group.add(mesh(new THREE.RingGeometry(1.2, 1.55, 24), M.bloodGlow, cx, 0.055, cz, -Math.PI / 2, 0, 0));
    // Four crossed iron blades in the center sigil.
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 4;
      this.group.add(mesh(new THREE.BoxGeometry(0.16, 0.05, 5.4), M.ironLight, cx, 0.075, cz, 0, a, 0));
    }
    // Blood stains and scattered broken stone across the sand.
    const stainMat = mat('#4a0f13', { transparent: true, opacity: 0.75 });
    for (const [sx, sz, sr] of [[-7, 5, 1.8], [9, -6, 2.2], [-11, -8, 1.5], [6, 9, 1.6], [12, 4, 1.2]]) {
      this.group.add(mesh(new THREE.CircleGeometry(sr, 16), stainMat, cx + sx, 0.045, cz + sz, -Math.PI / 2, 0, 0));
    }
    for (const [sx, sz, s] of [[-5, -13, 0.6], [8, 13, 0.8], [15, -4, 0.55], [-15, 6, 0.7], [2, -16, 0.5]]) {
      const rock = mesh(new THREE.DodecahedronGeometry(s, 0), M.stoneDark, cx + sx, s * 0.45, cz + sz, 0.3, sx, 0.2);
      this.group.add(rock);
    }
    // Tall ring wall.
    const wallRing = mesh(new THREE.CylinderGeometry(22.9, 22.9, 7.2, 56, 1, true), mat('#2a2428', { side: THREE.DoubleSide }), cx, 3.55, cz);
    this.group.add(wallRing);
    const rim = mesh(new THREE.TorusGeometry(22.9, 0.42, 8, 56), M.stoneLight, cx, 7.15, cz, Math.PI / 2, 0, 0);
    this.group.add(rim);
    const lowBand = mesh(new THREE.TorusGeometry(22.82, 0.22, 6, 56), M.trim, cx, 1.15, cz, Math.PI / 2, 0, 0);
    this.group.add(lowBand);
    // Crenellations on top of the wall, skipping the two gates.
    const crenGeo = new THREE.BoxGeometry(0.95, 0.95, 0.55);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const gx = cx + Math.cos(a) * 22.85, gz = cz + Math.sin(a) * 22.85;
      if (Math.abs(gz - cz) < 3.4 && Math.abs(gx - cx) > 18) continue;
      this.group.add(mesh(crenGeo, M.stoneLight, gx, 7.65, gz, 0, -a + Math.PI / 2, 0));
    }
    // Spectator stands: stepped stone arcs on the north and south sides only, so
    // the player and enemy quarters on the west and east sides stay open to the sky.
    const arcs = [
      { start: -Math.PI / 2 + 0.62, len: Math.PI - 1.24 }, // south arc (+Z)
      { start: Math.PI / 2 + 0.62, len: Math.PI - 1.24 }   // north arc (-Z)
    ];
    const tiers = [
      { r: 25.3, h: 2.0, n: 10 },
      { r: 27.2, h: 2.8, n: 11 },
      { r: 29.1, h: 3.6, n: 12 }
    ];
    for (const arc of arcs) {
      for (let ti = 0; ti < tiers.length; ti++) {
        const t = tiers[ti];
        const inner = t.r - (ti === 0 ? 2.4 : 1.9);
        // Annular seat ring (not a solid disc) so the arena floor and quarters stay open.
        const seat = mesh(new THREE.RingGeometry(inner, t.r, 18, 1, arc.start - Math.PI / 2, arc.len), mat('#3a292e', { side: THREE.DoubleSide }), cx, t.h, cz, -Math.PI / 2, 0, 0);
        this.group.add(seat);
        const back = mesh(new THREE.CylinderGeometry(t.r + 0.06, t.r + 0.14, t.h, 20, 1, true, arc.start, arc.len), mat('#2c2024', { side: THREE.DoubleSide }), cx, t.h / 2, cz);
        this.group.add(back);
      }
    }
    // Low-poly spectators in one instanced mesh for Android performance.
    const bodyGeo = new THREE.BoxGeometry(0.58, 1.02, 0.48);
    const total = arcs.length * tiers.reduce((sum, t) => sum + t.n, 0);
    const spectators = new THREE.InstancedMesh(bodyGeo, mat('#ffffff'), total);
    const dummy = new THREE.Object3D();
    let idx = 0;
    const colors = [new THREE.Color('#6a2a32'), new THREE.Color('#8a3238'), new THREE.Color('#4a3a50'), new THREE.Color('#9a6a2e')];
    for (const arc of arcs) {
      for (const t of tiers) {
        for (let i = 0; i < t.n; i++) {
          const a = arc.start + 0.08 + (i / (t.n - 1)) * (arc.len - 0.16);
          const gx = cx + Math.sin(a) * (t.r - 1.05);
          const gz = cz + Math.cos(a) * (t.r - 1.05);
          dummy.position.set(gx, t.h + 0.52, gz);
          dummy.rotation.set(0, a + Math.PI, 0);
          dummy.scale.set(1, 0.9 + ((i * 7 + idx * 3) % 5) * 0.07, 1);
          dummy.updateMatrix();
          spectators.setMatrixAt(idx, dummy.matrix);
          spectators.setColorAt(idx, colors[(i + idx) % colors.length]);
          idx++;
        }
      }
    }
    spectators.count = idx;
    spectators.instanceMatrix.needsUpdate = true;
    if (spectators.instanceColor) spectators.instanceColor.needsUpdate = true;
    this.group.add(spectators);

    // Torches around the arena rim (skipping the gate lanes).
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.26;
      const x = cx + Math.cos(a) * 21.2;
      const z = cz + Math.sin(a) * 21.2;
      if (Math.abs(z - cz) < 3.2) continue;
      const torch = this._makeTorch(1, false);
      torch.position.set(x, 0, z);
      this.group.add(torch);
    }
    // Large stone pillars between torch positions.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39;
      const x = cx + Math.cos(a) * 22.1, z = cz + Math.sin(a) * 22.1;
      if (Math.abs(z - cz) < 4) continue;
      this.group.add(mesh(new THREE.CylinderGeometry(0.55, 0.68, 8.2, 8), M.stoneDark, x, 4.1, z));
      this.group.add(mesh(new THREE.BoxGeometry(1.25, 0.45, 1.25), M.stoneLight, x, 8.3, z));
      this.group.add(mesh(new THREE.BoxGeometry(1.1, 0.35, 1.1), M.stoneLight, x, 0.2, z));
    }

    // Iron gates at the west and east openings.
    this._buildGate('west', cx - 22.35, cz);
    this._buildGate('east', cx + 22.35, cz);

    // Blood-red light atmosphere.
    this.hemi = new THREE.HemisphereLight('#b46a5a', '#1a0a0c', 0.95);
    this.group.add(this.hemi);
    this.ambient = new THREE.AmbientLight('#5a2a2a', 0.45);
    this.group.add(this.ambient);
    const glowSpots = [[-11, -11, '#ff3a2a'], [11, 11, '#ff4a2a'], [-11, 11, '#ff8a3a'], [11, -11, '#ff3a36']];
    for (const [ox, oz, color] of glowSpots) {
      const l = new THREE.PointLight(color, 2.4, 26, 2);
      l.position.set(cx + ox, 5.5, cz + oz);
      this.group.add(l);
    }
  }

  _buildGate(side, x, z) {
    const M = this._materials;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    // Stone jambs and crossbeam.
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.95, 5.2, 0.95), M.stoneLight, 0, 2.6, sz * (ARENA.gateHalf + 0.75)));
      g.add(mesh(new THREE.ConeGeometry(0.62, 0.85, 4), M.trim, 0, 5.55, sz * (ARENA.gateHalf + 0.75), 0, Math.PI / 4, 0));
    }
    g.add(mesh(new THREE.BoxGeometry(1.05, 0.75, ARENA.gateHalf * 2 + 2.5), M.trim, 0, 5.0, 0));
    // Iron portcullis bars in a separate group so they can lift.
    const bars = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const bz = -ARENA.gateHalf + 0.15 + (i / 6) * (ARENA.gateHalf * 2 - 0.3);
      bars.add(mesh(new THREE.CylinderGeometry(0.065, 0.065, 4.3, 5), M.iron, 0, 2.25, bz));
      bars.add(mesh(new THREE.ConeGeometry(0.12, 0.42, 4), M.ironLight, 0, 0.08, bz, Math.PI, 0, 0));
    }
    for (const by of [0.55, 1.8, 3.05, 4.25]) bars.add(mesh(new THREE.BoxGeometry(0.12, 0.13, ARENA.gateHalf * 2), M.iron, 0, by, 0));
    bars.add(mesh(new THREE.BoxGeometry(0.16, 0.2, ARENA.gateHalf * 2), M.bloodGlow, 0, 2.45, 0));
    g.add(bars);
    this.group.add(g);
    this._gateBars[side] = bars;
    this._gateBars[side].position.y = this._gateState[side] * 3.5;
  }

  _makeTorch(scale = 1, warm = true) {
    const M = this._materials;
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.07 * scale, 0.11 * scale, 2.0 * scale, 6), M.iron, 0, 1.0 * scale, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.24 * scale, 0.14 * scale, 0.34 * scale, 6), M.ironLight, 0, 2.12 * scale, 0));
    const flameMat = mat(warm ? '#ffb347' : '#ff5a2a', { emissive: warm ? '#ff9a2a' : '#ff3a1a', emissiveIntensity: 2.4 });
    const flame = mesh(new THREE.ConeGeometry(0.2 * scale, 0.72 * scale, 6), flameMat, 0, 2.62 * scale, 0);
    g.add(flame);
    this._flames.push(flame);
    return g;
  }

  /* --------------------------- collision/API --------------------------- */
  _allowed(x, z, r = 0.4) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (x < 1 + r || x > 87 - r || z < 1 + r || z > 87 - r) return false;
    const pr = this.playerRoom, er = this.enemyRoom;
    // Player quarter interior (ring wall and gate lane handle the arena side).
    if (x >= pr.minX + r && x <= pr.maxX + 0.05 && z >= pr.minZ + r && z <= pr.maxZ - r) return true;
    // Enemy quarter interior.
    if (x >= er.minX - 0.05 && x <= er.maxX - r && z >= er.minZ + r && z <= er.maxZ - r) return true;
    // Two gate lanes, sweeping from the rim wall to the open arena.
    if (Math.abs(z - ARENA.centerZ) <= ARENA.gateHalf - r) {
      if (x >= pr.maxX - 0.2 && x <= 28.6) return true;
      if (x >= 67.4 && x <= er.minX + 0.2) return true;
    }
    const dx = x - ARENA.centerX, dz = z - ARENA.centerZ;
    return dx * dx + dz * dz <= (ARENA.floorRadius - r) ** 2;
  }

  _rebuildSolidGrid() {
    const solid = this.grid.solid;
    for (let tz = 0; tz < this.H; tz++) {
      for (let tx = 0; tx < this.W; tx++) {
        const x = (tx + 0.5) * TILE, z = (tz + 0.5) * TILE;
        solid[tz * this.W + tx] = this._allowed(x, z, 0.35) ? 0 : 1;
      }
    }
  }

  solidAt(x, z) { return !this._allowed(x, z, 0.3); }
  collides(x, z, r = 0.42, _forMonster = false) { return !this._allowed(x, z, r); }
  doorBlocked() { return false; }
  doorLocked() { return false; }
  blockedForMonster(x, z) { return !this._allowed(x, z, 0.5); }

  moveWithCollision(x, z, dx, dz, r = 0.42, forMonster = false) {
    const rr = Math.max(0.2, Number(r) || 0.42);
    let nx = x, nz = z;
    const len = Math.hypot(dx, dz);
    if (!Number.isFinite(len) || len === 0) return { x: nx, z: nz };
    // Split long moves into short steps so fast figures never skip past arena walls or gates.
    const steps = Math.max(1, Math.ceil(len / Math.min(0.2, Math.max(0.08, rr * 0.5))));
    const sx = dx / steps, sz = dz / steps;
    for (let i = 0; i < steps; i++) {
      if (sx !== 0) {
        const tx = nx + sx;
        if (!this.collides(tx, nz, rr, forMonster)) nx = tx;
      }
      if (sz !== 0) {
        const tz = nz + sz;
        if (!this.collides(nx, tz, rr, forMonster)) nz = tz;
      }
    }
    return { x: nx, z: nz };
  }

  nearestOpen(x, z) {
    if (Number.isFinite(x) && Number.isFinite(z) && this._allowed(x, z, 0.45)) return { x, z };
    const bx = Number.isFinite(x) ? x : ARENA.centerX;
    const bz = Number.isFinite(z) ? z : ARENA.centerZ;
    for (let ring = 1; ring <= 8; ring++) {
      const rad = ring * 0.55;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + ring * 0.3;
        const cx = bx + Math.cos(a) * rad, cz = bz + Math.sin(a) * rad;
        if (this._allowed(cx, cz, 0.45)) return { x: cx, z: cz };
      }
    }
    // Last resort: snap to arena center area.
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const cx = ARENA.centerX + Math.cos(a) * 8, cz = ARENA.centerZ + Math.sin(a) * 8;
      if (this._allowed(cx, cz, 0.45)) return { x: cx, z: cz };
    }
    return { x: ARENA.playerSpawn.x, z: ARENA.playerSpawn.z };
  }

  isInArena(x, z) {
    const dx = x - ARENA.centerX, dz = z - ARENA.centerZ;
    if (dx * dx + dz * dz > (ARENA.radius - 2.4) ** 2) return false;
    if (this.playerRoom.contains(x, z) || this.enemyRoom.contains(x, z)) return false;
    return true;
  }

  roomAt(x, z) {
    if (this.playerRoom.contains(x, z)) return this.playerRoom;
    if (this.enemyRoom.contains(x, z)) return this.enemyRoom;
    return null;
  }

  lineOfSight() { return true; }
  lineOfSightBlockingDoors() { return true; }
  path(from, to) { return [{ x: to.x, z: to.z }]; }

  // Door stubs keep shared UI and structure code safe in the arena.
  doorMaxHp(room) { return room?.door?.maxHp || 9999; }
  doorHealthFor(room) { return room?.door?.maxHp || 9999; }
  refreshDoor(room) { if (room?.door) { room.door.hp = room.door.maxHp; room.door.broken = false; } }
  _doorVisual() {}
  _doorShieldVisual() {}
  repairDoor(room) { this.refreshDoor(room); return true; }
  upgradeDoor(room) { return false; }
  attackDoor() { return false; }
  resetScrap() {}
  openGate(side) {
    if (side === 'west' || side === 'east') this._gateTarget[side] = 1;
  }
  closeGate(side) {
    if (side === 'west' || side === 'east') this._gateTarget[side] = 0;
  }

  update(dt = 0, _focus = null) {
    this.time += dt;
    // Torch flicker with shared cheap math (no allocations).
    for (let i = 0; i < this._flames.length; i++) {
      const f = this._flames[i];
      if (!f) continue;
      const k = 1 + Math.sin(this.time * (7 + (i % 5)) + i * 1.7) * 0.14 + Math.sin(this.time * 13 + i) * 0.06;
      f.scale.set(0.9 + (k - 1) * 0.5, k, 0.9 + (k - 1) * 0.5);
      if (f.material?.emissiveIntensity !== undefined) f.material.emissiveIntensity = 2.0 + (k - 1) * 2.2;
    }
    // Gate bars rise or fall smoothly.
    for (const side of ['west', 'east']) {
      const target = this._gateTarget[side];
      const cur = this._gateState[side];
      if (Math.abs(target - cur) > 0.001) {
        this._gateState[side] = cur + (target - cur) * Math.min(1, dt * 3.2);
        const bars = this._gateBars[side];
        if (bars) bars.position.y = this._gateState[side] * 3.5;
      }
    }
    if (this._playerLight) this._playerLight.intensity = 1.7 + Math.sin(this.time * 4.3) * 0.18;
  }

  _disposeGroup(group) {
    if (!group) return;
    const shared = new Set(Object.values(this._materials));
    group.traverse((o) => {
      if (!o.isMesh) return;
      if (o.geometry && !o.userData?.sharedGeo) o.geometry.dispose?.();
      if (o.material && !shared.has(o.material)) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
        else o.material.dispose?.();
      }
    });
  }

  dispose() {
    this.group.removeFromParent();
    this._disposeGroup(this.group);
    this._flames = [];
  }
}
