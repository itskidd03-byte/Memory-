/**
 * Chapter6.js — Secret Chapter 6: THE ONES WHO MADE HIM (gameplay controller).
 *
 * Runs as a standalone hunt inside a normal match world:
 *   - five target rooms with barricades, traps, turrets and defenders
 *   - targets that hide, fight, flee or surrender (unique AI per target)
 *   - grab + drag a downed target through halls and doorways
 *   - strap each target to their own table in the medical bay sequence
 *   - death and respawn with permanent curse stacks
 *   - the final cutscene and its completion save
 *
 * Game.js calls into this controller from startMatch, update, interact,
 * resolvePlayerAttack, onPlayerDied and endMatch. It never replaces the
 * normal modes; it only runs while this.chapter6 is set.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildSurvivor, TILE, texturedMat, SPH } from './Assets.js';
import { SURVIVORS, ALL_PLAYER_WEAPONS } from '../data/content.js';
import { clamp, damp, dist } from './utils.js';
import {
  CHAPTER6_ID, CHAPTER6_TITLE, CHAPTER6_NUMBER, CHAPTER6_OBJECTIVE, CHAPTER6_META,
  CHAPTER6_HEROES, CHAPTER6_HERO_ORDER, CHAPTER6_TARGETS, CHAPTER6_TARGET_IDS,
  CHAPTER6_CURSE, CHAPTER6_CUTSCENE, CHAPTER6_CUTSCENE_DURATION,
  CHAPTER6_TABLE_SEQUENCE, CHAPTER6_TABLE_SEQUENCE_DURATION,
  chapter6CurseBonuses, chapter6EnemyScale, chapter6HeroStats,
  chapter6SecureTarget, chapter6AllSecured, chapter6DragSlowdown,
  defaultChapter6Save, sanitizeChapter6, chapter6Unlocked
} from '../data/chapter6.js';

const GUARD_POOL = ['ivo', 'juno', 'nia', 'vera', 'mara', 'kestrel'];
const BAY_ACCENTS = ['#e8cf8d', '#8fd6b8', '#c7d18b', '#7fd0e8', '#bfe8ff'];
const ASH_COLORS = ['#cfc8bd', '#9a948a', '#e8dcc8', '#6f6a62'];

const _v1 = new THREE.Vector3();

function lampMat(color, emissive = color, intensity = 1.4) {
  return new THREE.MeshLambertMaterial({ color: new THREE.Color(color), emissive: new THREE.Color(emissive), emissiveIntensity: intensity });
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

function cyl(rTop, rBot, h, seg, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), material);
  m.position.set(x, y, z);
  return m;
}

/* Shared detail geometry and helpers for the bay, turrets, traps and furniture. */
const RIVET = new THREE.SphereGeometry(0.022, 5, 3);
const BOLT = new THREE.CylinderGeometry(0.028, 0.028, 0.035, 6);
const LINK = new THREE.TorusGeometry(0.05, 0.015, 5, 8);
const SHROUD_RING = new THREE.TorusGeometry(0.082, 0.022, 5, 10);

/** Cached textured material (metal, rust, wood, leather, cloth, hazard, grate, stone). */
const tmat = (color, kind = 'metal', opts = {}) => texturedMat(color, kind, opts);

/** Add a rivet or hex bolt head to a parent at x/y/z. */
function stud(parent, x, y, z, material, bolt = false) {
  const m = new THREE.Mesh(bolt ? BOLT : RIVET, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/**
 * Bake the direct static mesh children of `root` into one mesh per material.
 * Child groups (turning turret heads, trap jaws, weapon racks) stay separate
 * and can be merged by calling this on them too. Cuts draw calls for detail parts.
 */
function mergeChildren(root, keep = null) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  for (const o of [...root.children]) {
    if (!o.isMesh || o.isInstancedMesh) continue;
    if (keep && keep(o)) continue;
    const mat = o.material;
    const g = o.geometry;
    if (!mat || Array.isArray(mat) || !g || !g.attributes.position || !g.attributes.normal) continue;
    if (!buckets.has(mat)) buckets.set(mat, { list: [], objs: [] });
    const b = buckets.get(mat);
    b.objs.push(o);
    const c = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(c.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') c.deleteAttribute(name);
    if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2));
    c.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    b.list.push(c);
  }
  for (const [mat, b] of buckets) {
    let merged = null;
    try { merged = b.list.length === 1 ? b.list[0] : mergeGeometries(b.list, false); } catch { merged = null; }
    if (!merged) { if (b.list.length > 1) for (const c of b.list) c.dispose(); continue; }
    for (const o of b.objs) root.remove(o);
    root.add(new THREE.Mesh(merged, mat));
    if (b.list.length > 1) for (const c of b.list) c.dispose();
  }
  return root;
}

/** Straight square bar between two points: outrigger legs, braces, lamp arms, pipes. */
function strut(parent, x1, y1, z1, x2, y2, z2, w, material, d = w) {
  const a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, d, a.distanceTo(b)), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().sub(a).normalize());
  parent.add(m);
  return m;
}

/** Pick evenly spread room indices for the five target rooms. */
export function chapter6RoomIndices(roomCount, count = CHAPTER6_TARGETS.length) {
  const n = Math.max(0, Math.floor(Number(roomCount) || 0));
  const out = [];
  if (n <= 0) return out;
  const want = Math.min(count, n);
  for (let i = 0; i < want; i++) {
    let idx = want === 1 ? 0 : Math.round(i * (n - 1) / (want - 1));
    if (n > 2) idx = clamp(idx, 1, n - 1);
    let guard = 0;
    while (out.includes(idx) && guard < n) { idx = (idx + 1) % n; guard++; }
    out.push(idx);
  }
  return out;
}

export class Chapter6Mode {
  constructor(game, opts = {}) {
    this.game = game;
    this.heroId = CHAPTER6_HEROES[opts.heroId] ? opts.heroId : 'wayne';
    this.hero = CHAPTER6_HEROES[this.heroId];
    const story = game.save?.data?.story || null;
    this.story = story;
    if (story) {
      if (!story.chapter6) story.chapter6 = defaultChapter6Save();
      story.chapter6 = sanitizeChapter6(story.chapter6, chapter6Unlocked(story));
    }
    this.saved = story?.chapter6 || defaultChapter6Save();
    this.stacks = Math.max(0, this.saved.curses || 0);
    this.tables = [];
    this.npcs = [];
    this.companions = [];
    this.traps = [];
    this.turrets = [];
    this.notes = [];
    this.targets = {};
    this.targetOrder = CHAPTER6_TARGETS.map((t) => t.id);
    this.dragged = null;
    this.phase = 'hunt';
    this.time = 0;
    this.busy = null;
    this.deathT = 0;
    this.cutscene = null;
    this.tableSeq = null;
    this.allSecuredAt = 0;
    this.log = [];
    this.stats = null;
    this.bay = null;
    this.bayFx = { lights: [], machines: [], sigil: null, bigLight: null, pulse: 0, ashT: 0, ashIndex: 0 };
    this._group = new THREE.Group();
    this._group.name = 'chapter6';
    game.scene.add(this._group);
    game.tempObjects.push(this._group);
    this._tmpV = new THREE.Vector3();
  }

  /* ================================ setup ================================ */

  setup() {
    const g = this.game;
    const p = g.player;
    if (!p) return;
    // Fresh run: every table is empty again. Curse stacks and completion are permanent.
    this.saved.targets = { ...defaultChapter6Save().targets };
    this.saved.runs = (this.saved.runs || 0) + 1;
    this.saved.lastHero = this.heroId;
    if (this.saved.notified === undefined) this.saved.notified = true;
    g.save?.save?.();

    // Hero stats and weapon for this run.
    this.stats = chapter6HeroStats(this.heroId, this.stacks);
    const def = SURVIVORS.find((s) => s.id === this.heroId) || SURVIVORS[0];
    p.def = def;
    p.maxHp = this.stats.maxHp;
    p.hp = p.maxHp;
    p.maxStamina = this.stats.maxStamina;
    p.stamina = p.maxStamina;
    p.moveSpeed = 3.4 * this.stats.speedMult;
    p.sprintSpeed = 5.6 * this.stats.speedMult;
    p.damageMult = this.stats.damageMult;
    p.armor = this.stats.armor;
    p.curseStaminaRegen = this.stats.staminaRegen;
    p.invincibleUntil = 0;
    p.limpT = 0;
    const weapon = ALL_PLAYER_WEAPONS.find((w) => w.id === this.hero.weaponId) || ALL_PLAYER_WEAPONS[0];
    p.weaponDef = weapon;
    p.attackHitAt = (weapon.swing || 0.42) * 0.52;
    p._buildWeaponMesh?.();
    p._loadImportedWeapon?.();
    p.x = g.world.start.x; p.z = g.world.start.z;
    p.mesh.position.set(p.x, 0, p.z);
    p.char.resetDeath?.();
    p.char.setAnim('idle');

    this._buildBay();
    this._assignTargets();
    this._spawnCompanions();
    this._setupCoopPositions();

    g.ui?.startChapter6?.(this);
    g.ui?.bannerChapter6?.(CHAPTER6_META.kicker, CHAPTER6_TITLE, CHAPTER6_OBJECTIVE);
    g.caption('THE ONES WHO MADE HIM');
    this.say(this.hero.name, this.hero.dialogue.start[0], 4.5);
    this._hudDirty = true;
  }

  _setupCoopPositions() {
    const g = this.game;
    const p = g.player;
    // Companions stand just behind the hero at the start.
    const offsets = [[-1.2, 1.0], [1.2, 1.0], [0, 1.7]];
    this.companions.forEach((c, i) => {
      const o = offsets[i % offsets.length];
      const t = g.world.nearestOpen(p.x + o[0], p.z + o[1]);
      c.x = t.x; c.z = t.z; c.facing = p.facing;
      c.char.group.position.set(c.x, 0, c.z);
    });
  }

  /* ============================== bay + tables ============================== */

  _buildBay() {
    const w = this.game.world;
    const wx0 = (w.utilX + 1) * TILE;
    const wx1 = (w.W - 2) * TILE;
    const wz0 = 2 * TILE;
    const wz1 = (w.H - 2) * TILE;
    const bay = {
      x0: wx0, x1: wx1, z0: wz0, z1: wz1,
      cx: (wx0 + wx1) / 2, cz: (wz0 + wz1) / 2
    };
    this.bay = bay;
    this._buildBayDressing(bay);

    const tableX = bay.x1 - 2.8;
    CHAPTER6_TARGETS.forEach((t, i) => {
      const wantedZ = bay.z0 + 4.2 + i * ((bay.z1 - bay.z0 - 8.4) / (CHAPTER6_TARGETS.length - 1));
      let x = tableX, z = wantedZ;
      if (w.solidAt(x, z) || w.solidAt(x, z - 1.2) || w.solidAt(x, z + 1.2)) {
        const free = w.nearestOpen(tableX, wantedZ);
        x = free.x; z = free.z;
      }
      const table = this._makeTable(t, i, x, z);
      this.tables.push(table);
      this.targets[t.id] = { def: t, table, room: null, npc: null, guards: [], turret: null, traps: [], note: null, secured: false };
    });
  }

  _buildBayDressing(bay) {
    const g = this._group;
    const cx = bay.cx, cz = bay.cz;
    // Dark red emergency lighting + one flickering overhead lamp.
    const mkLight = (x, z, color, intensity, d) => {
      const l = new THREE.PointLight(color, intensity, d, 2);
      l.position.set(x, 2.5, z);
      g.add(l);
      this.bayFx.lights.push({ light: l, base: intensity, phase: Math.random() * 6, flicker: 1 });
      return l;
    };
    mkLight(cx - 2.4, bay.z0 + 3, '#ff2a1a', 1.9, 15);
    mkLight(cx - 2.4, bay.z1 - 4, '#ff2a1a', 1.9, 15);
    mkLight(cx + 0.5, cz, '#ff5a3a', 1.2, 12);
    const big = new THREE.PointLight('#bfe8ff', 0, 20, 2);
    big.position.set(cx - 0.5, 2.4, cz);
    g.add(big);
    this.bayFx.bigLight = big;

    // Cursed sigil circle burnt into the floor.
    const sigilMat = lampMat('#5a141c', '#ff3a2a', 0.9);
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.95, 32), sigilMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx - 0.2, 0.035, cz);
    g.add(ring);
    this.bayFx.sigil = ring;
    const inner = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.24, 6), lampMat('#3a0c12', '#ff3a2a', 0.7));
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(cx - 0.2, 0.036, cz);
    g.add(inner);
    // Six rune bars radiate from the centre like a broken wheel, with outer rune ticks.
    const runeMat = lampMat('#3a0c12', '#ff3a2a', 0.55);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const bar = box(0.07, 0.006, 1.1, runeMat, cx - 0.2 + Math.cos(a) * 0.62, 0.034, cz + Math.sin(a) * 0.62);
      bar.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
      g.add(bar);
      const tick = box(0.24, 0.006, 0.05, runeMat, cx - 0.2 + Math.cos(a) * 2.14, 0.034, cz + Math.sin(a) * 2.14);
      tick.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
      g.add(tick);
    }

    // Bloodstains on the floor.
    const bloodMat = new THREE.MeshLambertMaterial({ color: new THREE.Color('#3a090d') });
    for (let i = 0; i < 9; i++) {
      const px = bay.x0 + 1.5 + ((i * 47) % 10) / 10 * (bay.x1 - bay.x0 - 3);
      const pz = bay.z0 + 2 + ((i * 73) % 10) / 10 * (bay.z1 - bay.z0 - 4);
      const stain = new THREE.Mesh(new THREE.CircleGeometry(0.5 + (i % 3) * 0.22, 12), bloodMat);
      stain.rotation.x = -Math.PI / 2;
      stain.rotation.z = i * 1.3;
      stain.scale.set(1.3, 0.9, 1);
      stain.position.set(px, 0.03 + i * 0.0004, pz);
      g.add(stain);
    }

    // Old operating machinery along the west wall: two humming cursed units.
    // Each has a riveted housing, glass vial cores, gauges, vents, a valve wheel and pipes.
    const mY = 0;
    const mkMachine = (x, z, color) => {
      const grp = new THREE.Group();
      grp.position.set(x, mY, z);
      const hull = tmat('#2c2228', 'metal');
      const hullDark = tmat('#16131a', 'rust');
      const steel = tmat('#5c626b', 'metal');
      const brass = tmat('#b08a4a', 'metal');
      const pipeMat = tmat('#3a2f2a', 'rust');
      const rubber = tmat('#1a181c', 'leather');
      const glass = new THREE.MeshLambertMaterial({ color: new THREE.Color('#cfe8e0'), transparent: true, opacity: 0.32, depthWrite: false });
      // Bolted plinth, ribbed housing and riveted top cover.
      grp.add(box(1.54, 0.14, 1.24, hullDark, 0, 0.07, 0));
      grp.add(box(1.4, 1.7, 1.1, hull, 0, 1.0, 0));
      grp.add(box(1.5, 0.12, 1.2, steel, 0, 1.9, 0));
      grp.add(box(1.54, 0.06, 1.24, hullDark, 0, 2.0, 0));
      for (const sx of [-0.62, 0.62]) for (let k = 0; k < 5; k++) stud(grp, sx, 0.3 + k * 0.34, 0.57, steel);
      for (let k = 0; k < 5; k++) { stud(grp, -0.56 + k * 0.28, 2.04, 0.5, steel); stud(grp, -0.56 + k * 0.28, 2.04, -0.5, steel); }
      for (const sx of [-0.66, 0.66]) for (const sz of [-0.52, 0.52]) grp.add(cyl(0.045, 0.05, 0.06, 6, hullDark, sx, 0.03, sz));
      // Recessed core bay with three glass vials of glowing fluid.
      grp.add(box(1.1, 0.56, 0.08, hullDark, 0, 1.3, 0.56));
      grp.add(box(1.18, 0.08, 0.16, steel, 0, 1.62, 0.58));
      grp.add(box(1.18, 0.08, 0.16, steel, 0, 0.98, 0.58));
      const cores = [];
      for (let k = 0; k < 3; k++) {
        const vx = -0.34 + k * 0.34;
        const coreMat = lampMat(color, color, 0.6);
        grp.add(cyl(0.085, 0.085, 0.44, 8, coreMat, vx, 1.3, 0.62));
        grp.add(cyl(0.105, 0.105, 0.48, 8, glass, vx, 1.3, 0.62));
        grp.add(cyl(0.075, 0.075, 0.06, 8, brass, vx, 1.56, 0.62));
        grp.add(cyl(0.075, 0.075, 0.06, 8, brass, vx, 1.04, 0.62));
        cores.push(coreMat);
      }
      // Two pressure gauges with brass bezels, ivory faces and red needles.
      for (const gx of [-0.34, 0.34]) {
        const bezel = cyl(0.11, 0.11, 0.05, 12, brass, gx, 1.74, 0.57); bezel.rotation.x = Math.PI / 2; grp.add(bezel);
        const face = cyl(0.088, 0.088, 0.02, 12, lampMat('#e6dcc4'), gx, 1.74, 0.6); face.rotation.x = Math.PI / 2; grp.add(face);
        const needle = box(0.014, 0.078, 0.012, lampMat('#a8201c'), gx + (gx > 0 ? 0.016 : -0.016), 1.75, 0.615); needle.rotation.z = gx > 0 ? -0.6 : 0.5; grp.add(needle);
      }
      // Vent grille and hazard label on the lower face.
      grp.add(box(0.84, 0.4, 0.03, steel, -0.22, 0.52, 0.56));
      grp.add(box(0.74, 0.3, 0.03, tmat('#ffffff', 'grate'), -0.22, 0.52, 0.58));
      grp.add(box(0.28, 0.15, 0.03, tmat('#ffffff', 'hazard'), 0.45, 0.56, 0.57));
      for (const bx of [-0.56, 0.12]) for (const by of [0.34, 0.7]) stud(grp, bx, by, 0.575, steel);
      // Red valve wheel on the side with a feed pipe up and over the housing.
      const valve = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.026, 6, 12), lampMat('#8a2f26'));
      valve.position.set(0.74, 0.72, 0.2);
      valve.rotation.y = Math.PI / 2;
      grp.add(valve);
      for (let k = 0; k < 3; k++) {
        const spoke = box(0.03, 0.03, 0.26, lampMat('#8a2f26'), 0.74, 0.72, 0.2);
        spoke.rotation.x = (k / 3) * Math.PI;
        grp.add(spoke);
      }
      const valveHub = cyl(0.04, 0.04, 0.2, 6, brass, 0.7, 0.72, 0.2);
      valveHub.rotation.z = Math.PI / 2;
      grp.add(valveHub);
      // Exhaust stack, second feed pipe, clamp bands and a hanging cable loop.
      grp.add(cyl(0.09, 0.09, 2.4, 8, pipeMat, 0.54, 3.2, -0.2));
      grp.add(cyl(0.06, 0.06, 2.4, 8, pipeMat, 0.34, 3.2, -0.34));
      for (const cy of [2.3, 2.9, 3.6]) {
        grp.add(cyl(0.13, 0.13, 0.07, 8, steel, 0.54, cy, -0.2));
        grp.add(cyl(0.1, 0.1, 0.07, 8, steel, 0.34, cy, -0.34));
      }
      const elbow = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.09, 6, 8, Math.PI / 2), pipeMat);
      elbow.position.set(0.54, 2.08, -0.2);
      grp.add(elbow);
      for (let k = 0; k < 3; k++) {
        const loop = new THREE.Mesh(LINK, rubber);
        loop.scale.set(1.4, 1.4, 1.4);
        loop.position.set(0.18 - k * 0.11, 1.5 - k * 0.22, -0.6);
        loop.rotation.y = k % 2 ? Math.PI / 2 : 0;
        grp.add(loop);
      }
      mergeChildren(grp);
      g.add(grp);
      this.bayFx.machines.push({ group: grp, cores, base: 0.6 });
    };
    mkMachine(bay.x0 + 1.4, bay.z0 + 4.5, '#ff3a2a');
    mkMachine(bay.x0 + 1.4, bay.z1 - 5.5, '#8fe8ff');

    // The four protagonists' equipment: a locker per hunter with their accent color,
    // a louvre door, brass fittings and a wall rack holding their weapon silhouette.
    CHAPTER6_HERO_ORDER.forEach((hid, i) => {
      const hero = CHAPTER6_HEROES[hid];
      const z = bay.cz - 4.5 + i * 3.0;
      const grp = new THREE.Group();
      grp.position.set(bay.x0 + 1.1, 0, z);
      const accent = hero.accent || '#e8cf8d';
      const hull = tmat('#2e2925', 'metal');
      const hullDark = tmat('#191614', 'rust');
      const doorMat = tmat('#3c342d', 'metal');
      const steel = tmat('#6a6f78', 'metal');
      const rackMat = tmat('#4a443c', 'metal');
      const stripMat = lampMat(accent, accent, 1.1);
      // Plinth, cabinet, top cap and raised corner posts.
      grp.add(box(0.8, 0.1, 0.92, hullDark, 0, 0.05, 0));
      grp.add(box(0.7, 1.2, 0.8, hull, 0, 0.7, 0));
      grp.add(box(0.76, 0.1, 0.86, steel, 0, 1.34, 0));
      for (const sz of [-0.37, 0.37]) grp.add(box(0.74, 1.16, 0.05, hullDark, 0, 0.7, sz));
      // Door inset facing the bay (+x): louvre grille, slats, hinges and handle.
      grp.add(box(0.05, 1.06, 0.62, doorMat, 0.36, 0.7, 0));
      grp.add(box(0.02, 0.3, 0.42, tmat('#ffffff', 'grate'), 0.39, 1.06, 0));
      grp.add(box(0.025, 0.035, 0.56, hullDark, 0.39, 0.34, 0));
      for (let k = 0; k < 3; k++) grp.add(box(0.03, 0.028, 0.5, hullDark, 0.39, 0.44 + k * 0.085, 0));
      for (const hz of [-0.3, 0.3]) for (const hy of [0.34, 1.06]) grp.add(box(0.05, 0.11, 0.05, steel, 0.385, hy, hz));
      grp.add(box(0.07, 0.17, 0.05, steel, 0.405, 0.74, 0.24));
      grp.add(box(0.05, 0.03, 0.05, steel, 0.41, 0.74, 0.2));
      // Accent strip, name plate and rivets.
      grp.add(box(0.03, 0.05, 0.62, stripMat, 0.375, 1.27, 0));
      grp.add(box(0.025, 0.12, 0.34, lampMat('#15131a'), 0.395, 0.9, 0));
      for (const by of [0.2, 0.62, 1.32]) for (const bz of [-0.34, 0.34]) stud(grp, 0.36, by, bz, steel);
      // Wall rack above the locker: two rails, a back plate and a weapon silhouette.
      grp.add(box(0.06, 1.2, 0.07, rackMat, -0.22, 2.05, 0.34));
      grp.add(box(0.06, 1.2, 0.07, rackMat, -0.22, 2.05, -0.34));
      grp.add(box(0.08, 0.07, 0.9, rackMat, -0.2, 2.64, 0));
      grp.add(box(0.08, 0.07, 0.9, rackMat, -0.2, 1.52, 0));
      grp.add(box(0.04, 0.62, 0.56, lampMat('#17161c'), -0.17, 2.08, 0));
      const wp = new THREE.Group();
      wp.position.set(-0.13, 2.08, 0);
      grp.add(wp);
      const wm = tmat('#9aa2ac', 'metal');
      const wd = tmat('#6a4a30', 'wood');
      const wdark = tmat('#22252b', 'metal');
      if (hero.weaponId === 'sledge') {
        wp.add(cyl(0.03, 0.036, 0.86, 6, wd, 0, -0.06, 0));
        wp.add(box(0.2, 0.24, 0.42, wdark, 0, 0.4, 0));
        for (const sz of [-0.17, 0.17]) wp.add(box(0.22, 0.27, 0.05, wm, 0, 0.4, sz));
        wp.add(box(0.09, 0.06, 0.2, stripMat, 0, -0.42, 0));
      } else if (hero.weaponId === 'crowbar') {
        wp.add(box(0.035, 0.82, 0.055, wm, 0, -0.02, 0));
        const hook = box(0.04, 0.05, 0.24, wm, 0, 0.39, 0.09); hook.rotation.x = -0.5; wp.add(hook);
        const claw = box(0.04, 0.12, 0.05, wm, 0, 0.34, 0.21); claw.rotation.x = 0.7; wp.add(claw);
        wp.add(cyl(0.03, 0.03, 0.1, 6, stripMat, 0, -0.44, 0));
      } else if (hero.weaponId === 'pistol') {
        wp.add(box(0.06, 0.15, 0.36, wm, 0, 0.14, 0.02));
        wp.add(box(0.04, 0.08, 0.3, wdark, 0, 0.065, 0.06));
        const grip = box(0.065, 0.24, 0.1, wd, 0, -0.06, -0.12); grip.rotation.x = 0.28; wp.add(grip);
        wp.add(box(0.07, 0.03, 0.1, wdark, 0, -0.22, -0.2));
        wp.add(box(0.05, 0.035, 0.05, stripMat, 0, 0.235, 0.12));
      } else {
        // Butcher cleaver: wooden grip, wide blade, rivet and hanging hole.
        wp.add(cyl(0.032, 0.04, 0.3, 6, wd, 0, -0.3, -0.04));
        wp.add(box(0.045, 0.06, 0.14, wm, 0, -0.14, -0.02));
        wp.add(box(0.035, 0.56, 0.3, wm, 0, 0.16, 0.07));
        wp.add(box(0.04, 0.06, 0.3, stripMat, 0, 0.44, 0.07));
        const hole = cyl(0.045, 0.045, 0.05, 8, lampMat('#17161c'), 0, 0.34, 0.18); hole.rotation.z = Math.PI / 2; wp.add(hole);
      }
      mergeChildren(wp);
      mergeChildren(grp);
      g.add(grp);
    });
  }

  _makeTable(target, index, x, z) {
    const accent = target.tableColor || BAY_ACCENTS[index % BAY_ACCENTS.length];
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    const iron = tmat('#2c2530', 'metal');
    const ironDark = tmat('#16131b', 'rust');
    const steel = tmat('#5c626b', 'metal');
    const bright = tmat('#8b929c', 'metal');
    const strapMat = tmat('#2a1a18', 'leather');
    // Pedestal base, ribbed column and legs with rivets.
    grp.add(box(0.9, 0.12, 1.96, ironDark, 0, 0.06, 0));
    grp.add(box(0.56, 0.72, 0.56, iron, 0, 0.44, 0));
    grp.add(box(0.62, 0.08, 0.62, steel, 0, 0.14, 0));
    grp.add(box(0.62, 0.08, 0.62, steel, 0, 0.74, 0));
    for (const sx of [-0.3, 0.3]) for (const sz of [-0.98, 0.98]) {
      grp.add(box(0.1, 0.8, 0.1, steel, sx, 0.4, sz));
      grp.add(box(0.17, 0.07, 0.17, ironDark, sx, 0.035, sz));
      grp.add(box(0.16, 0.05, 0.16, bright, sx, 0.8, sz));
    }
    for (const sx of [-0.27, 0.27]) for (let k = 0; k < 3; k++) stud(grp, sx, 0.3 + k * 0.17, 0.285, bright);
    // Diagonal braces from the column to the slab ends.
    strut(grp, 0.24, 0.68, 0.28, 0.32, 0.8, 0.88, 0.05, steel);
    strut(grp, -0.24, 0.68, 0.28, -0.32, 0.8, 0.88, 0.05, steel);
    strut(grp, 0.24, 0.68, -0.28, 0.32, 0.8, -0.88, 0.05, steel);
    strut(grp, -0.24, 0.68, -0.28, -0.32, 0.8, -0.88, 0.05, steel);
    // Operating slab: head toward -z. The padded top stays clear between z -1.0 and 1.0.
    grp.add(box(0.94, 0.13, 2.25, iron, 0, 0.86, 0));
    grp.add(box(0.8, 0.02, 2.0, tmat('#3a2f38', 'leather'), 0, 0.93, 0));
    grp.add(box(0.7, 0.09, 0.34, ironDark, 0, 0.97, -1.12)); // headrest
    grp.add(box(0.98, 0.05, 0.14, steel, 0, 0.95, 1.12)); // foot board
    // Side rails with the target's accent glow and rivet rows.
    const stripMat = lampMat(accent, accent, 0.35);
    for (const sx of [-0.5, 0.5]) {
      grp.add(box(0.06, 0.07, 2.0, stripMat, sx, 0.95, 0));
      for (let k = 0; k < 6; k++) stud(grp, sx * 1.06, 0.95, -0.85 + k * 0.34, bright);
    }
    // Restraint straps: dark leather across chest, hips and ankles with glowing buckles.
    const buckleMat = lampMat(accent, accent, 0.5);
    const straps = [];
    for (const sz of [-0.62, 0.05, 0.72]) {
      const strap = box(1.02, 0.05, 0.17, strapMat, 0, 0.955, sz);
      grp.add(strap);
      grp.add(box(0.16, 0.07, 0.2, buckleMat, 0, 0.96, sz));
      grp.add(box(0.1, 0.02, 0.06, ironDark, 0, 0.965, sz));
      straps.push({ strap, baseZ: sz });
    }
    // Wrist cuffs on the side rails with chain links to the frame.
    for (const sx of [-0.48, 0.48]) {
      grp.add(box(0.12, 0.08, 0.22, strapMat, sx, 0.99, -0.3));
      grp.add(box(0.14, 0.03, 0.05, bright, sx, 1.0, -0.3));
      for (let k = 0; k < 3; k++) {
        const link = new THREE.Mesh(LINK, steel);
        link.scale.setScalar(0.72);
        link.position.set(sx * 1.08, 0.88 - k * 0.13, -0.3);
        link.rotation.y = k % 2 ? Math.PI / 2 : 0;
        grp.add(link);
      }
    }
    // Head clamp arms beside the headrest with leather pads.
    for (const sx of [-1, 1]) {
      grp.add(box(0.05, 0.05, 0.36, steel, sx * 0.4, 1.02, -1.0));
      grp.add(box(0.05, 0.16, 0.05, steel, sx * 0.4, 0.95, -1.16));
      grp.add(box(0.06, 0.12, 0.1, strapMat, sx * 0.37, 1.04, -0.88));
    }
    // Drain tube from the pedestal to a glass jar under the foot end.
    strut(grp, 0.16, 0.34, 0.3, 0.3, 0.08, 0.66, 0.04, tmat('#1a181c', 'leather'));
    strut(grp, 0.3, 0.08, 0.66, 0.34, 0.08, 0.98, 0.04, tmat('#1a181c', 'leather'));
    grp.add(cyl(0.1, 0.12, 0.2, 8, tmat('#3a1418', 'metal'), 0.34, 0.1, 1.02));
    grp.add(cyl(0.085, 0.085, 0.03, 8, bright, 0.34, 0.21, 1.02));
    // Wheeled surgical tray on the right side with tools and a bandage roll.
    grp.add(cyl(0.035, 0.04, 0.78, 8, steel, 0.78, 0.42, 0.3));
    grp.add(cyl(0.09, 0.11, 0.04, 8, ironDark, 0.78, 0.02, 0.3));
    grp.add(box(0.34, 0.035, 0.5, steel, 0.78, 0.82, 0.3));
    grp.add(box(0.36, 0.05, 0.035, bright, 0.78, 0.86, 0.06));
    grp.add(box(0.36, 0.05, 0.035, bright, 0.78, 0.86, 0.54));
    const tool = (w, h, d, material, tx, tz, ry = 0) => { const m = box(w, h, d, material, tx, 0.85, tz); m.rotation.y = ry; grp.add(m); };
    tool(0.03, 0.018, 0.22, bright, 0.71, 0.18, 0.18);
    tool(0.035, 0.018, 0.05, strapMat, 0.69, 0.29, 0.18);
    tool(0.028, 0.018, 0.26, bright, 0.82, 0.2, -0.12);
    tool(0.05, 0.022, 0.3, steel, 0.86, 0.42, 0.1);
    tool(0.04, 0.05, 0.12, strapMat, 0.84, 0.57, 0.1);
    grp.add(cyl(0.045, 0.045, 0.14, 8, lampMat('#d8ccb0', '#d8ccb0', 0.1), 0.72, 0.87, 0.46));
    const bandageCore = cyl(0.02, 0.02, 0.15, 6, ironDark, 0.72, 0.87, 0.46);
    bandageCore.rotation.z = Math.PI / 2;
    grp.add(bandageCore);
    // Ash tray at the foot with a small pile of ash.
    grp.add(box(0.5, 0.1, 0.34, ironDark, 0, 0.05, 1.24));
    grp.add(box(0.42, 0.03, 0.26, tmat('#4a4540', 'stone'), 0, 0.11, 1.24));
    for (let k = 0; k < 3; k++) {
      const lump = new THREE.Mesh(SPH(0.06, 5, 3), tmat('#6a655e', 'stone'));
      lump.position.set(-0.12 + k * 0.12, 0.15, 1.2 + (k % 2) * 0.08);
      grp.add(lump);
    }
    // Cursed sigil rings around the table: outer ring, inner ring and four rune bars.
    const sigilMat = lampMat(accent, accent, 0.25);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.34, 24), sigilMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    grp.add(ring);
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.07, 20), sigilMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.041;
    grp.add(innerRing);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const bar = box(0.05, 0.006, 0.3, sigilMat, Math.cos(a) * 1.12, 0.042, Math.sin(a) * 1.12);
      bar.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
      grp.add(bar);
    }
    // Overhead lamp: weighted foot, pole with clamp collars, articulated arm and hooded lamp.
    grp.add(cyl(0.16, 0.2, 0.06, 10, ironDark, 0.92, 0.03, -0.9));
    grp.add(cyl(0.045, 0.045, 2.5, 8, steel, 0.92, 1.25, -0.9));
    for (const cy of [0.5, 1.4, 2.3]) grp.add(cyl(0.07, 0.07, 0.06, 8, bright, 0.92, cy, -0.9));
    const poleCap = new THREE.Mesh(SPH(0.085, 6, 4), steel);
    poleCap.position.set(0.92, 2.5, -0.9);
    grp.add(poleCap);
    const arm = box(0.08, 0.08, 1.2, steel, 0.92, 2.46, -0.35);
    grp.add(arm);
    strut(grp, 0.92, 2.56, -0.9, 0.92, 2.52, -0.3, 0.03, steel);
    const lampHead = cyl(0.24, 0.1, 0.22, 10, tmat('#2a2226', 'metal'), 0.92, 2.32, 0.2);
    grp.add(lampHead);
    grp.add(cyl(0.26, 0.26, 0.04, 12, bright, 0.92, 2.2, 0.2));
    grp.add(cyl(0.22, 0.22, 0.02, 12, tmat('#2a3a40', 'metal'), 0.92, 2.18, 0.2));
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), lampMat('#ff3a2a', '#ff3a2a', 0.4));
    lampBulb.position.set(0.92, 2.2, 0.2);
    grp.add(lampBulb);
    const light = new THREE.PointLight(new THREE.Color(accent), 0, 6, 2);
    light.position.set(0, 2.0, 0);
    grp.add(light);
    // Supernatural light column (hidden until the table activates).
    const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.74, 3.2, 12, 1, true), beamMat);
    beam.position.y = 1.6;
    grp.add(beam);
    // Small name plaque on the headrest end.
    grp.add(box(0.5, 0.16, 0.03, lampMat('#191418'), 0, 0.62, -1.16));
    grp.add(box(0.44, 0.04, 0.035, lampMat(accent, accent, 0.9), 0, 0.62, -1.17));
    mergeChildren(grp);
    this._group.add(grp);
    return {
      targetId: target.id, index, x, z, group: grp, topY: 0.94, accent,
      light, bulbMat: lampBulb.material, sigilMat, stripMat, buckleMat, beamMat,
      state: 'idle', t: 0, active: false, glow: 0.25
    };
  }

  /* ========================= target rooms + NPCs ========================= */

  securedCount() {
    let n = 0;
    for (const id of this.targetOrder) if (this.targets[id]?.secured) n++;
    return n;
  }

  _enemyScale() {
    return chapter6EnemyScale({ stacks: this.stacks, captures: this.securedCount() });
  }

  _makeChar(def) {
    const char = buildSurvivor(def);
    char.group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    this.game.scene.add(char.group);
    this.game.tempObjects.push(char.group);
    return char;
  }

  _assignTargets() {
    const w = this.game.world;
    const rooms = w.rooms || [];
    const idxs = chapter6RoomIndices(rooms.length, CHAPTER6_TARGETS.length);
    CHAPTER6_TARGETS.forEach((t, ti) => {
      const rec = this.targets[t.id];
      const room = rooms[idxs[ti] ?? ti];
      if (!rec || !room) return;
      rec.room = room;
      const door = room.door;
      const inward = door.side === 'south' ? -1 : 1;
      room.owner = 'target';
      room.ownerDead = false;
      room.chapter6 = {
        targetId: t.id, barricadeHp: t.barricadeHp, barricadeMax: t.barricadeHp,
        barricadeBroken: false, unlocked: false, entered: false
      };
      // Door starts barred and locked. Break the barricade, then unlock the door.
      door.locked = true;
      door.broken = false;
      door.level = Math.max(3, door.level || 1);
      w.refreshDoor?.(room);
      door.maxHp = t.barricadeHp;
      door.hp = door.maxHp;
      room.chapter6.barricadeMesh = this._makeBarricade(door, t);

      // Target hides at the back of the room; guards stand between target and door.
      const home = {
        x: room.center.x,
        z: clamp(room.center.z + inward * 1.4, room.minZ + 1.1, room.maxZ - 1.1)
      };
      const npc = this._makeTargetNpc(t, home, room, inward);
      rec.npc = npc;
      this.npcs.push(npc);
      for (let gi = 0; gi < (t.guards || 0); gi++) {
        const gx = clamp(room.center.x + (gi % 2 ? 1.2 : -1.2), room.minX + 0.8, room.maxX - 0.8);
        const gz = clamp(room.center.z - inward * (0.7 + gi * 0.5), room.minZ + 0.8, room.maxZ - 0.8);
        const guard = this._makeGuard(t, gi, { x: gx, z: gz }, room, inward);
        rec.guards.push(guard);
        this.npcs.push(guard);
      }
      for (let k = 0; k < (t.traps || 0); k++) {
        const tx = clamp(room.center.x + (k === 0 ? 0.5 : -1.4), room.minX + 1.0, room.maxX - 1.0);
        const tz = clamp(room.center.z + inward * (0.8 + k * 1.7), room.minZ + 1.0, room.maxZ - 1.0);
        const trap = this._makeTrap(t, rec, tx, tz, room);
        rec.traps.push(trap);
        this.traps.push(trap);
      }
      if (t.turret) {
        const tx = clamp(room.minX + 1.1, room.minX + 0.9, room.maxX - 0.9);
        const tz = clamp(room.center.z + inward * 1.1, room.minZ + 0.9, room.maxZ - 0.9);
        const tur = this._makeTurret(t, rec, tx, tz, room);
        rec.turret = tur;
        this.turrets.push(tur);
      }
      const nx = clamp(room.maxX - 1.1, room.minX + 0.9, room.maxX - 0.9);
      const nz = clamp(room.center.z + inward * 1.5, room.minZ + 0.9, room.maxZ - 0.9);
      const note = this._makeNote(t, rec, nx, nz);
      rec.note = note;
      this.notes.push(note);

      // Room tag: a faint cursed sigil plate on the floor near the door inside.
      const mark = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 12), lampMat(t.accent || '#ff3a2a', t.accent || '#ff3a2a', 0.6));
      mark.rotation.x = -Math.PI / 2;
      mark.position.set(room.center.x, 0.04, clamp(room.center.z + inward * 0.4, room.minZ + 0.6, room.maxZ - 0.6));
      this._group.add(mark);
      room.chapter6.mark = mark;
    });
  }

  _makeBarricade(door, target) {
    const grp = new THREE.Group();
    grp.position.set(door.x, 0, door.z);
    const wood = tmat('#5a4030', 'wood');
    const woodDark = tmat('#34241a', 'wood');
    const metal = tmat('#5a6068', 'metal');
    const nail = tmat('#949aa2', 'metal');
    // Five heavy planks with grain, nails and a cross brace on the hunter's side.
    for (let i = 0; i < 5; i++) {
      const y = 0.3 + i * 0.33;
      const plank = box(1.8, 0.26, 0.09, i % 2 ? wood : woodDark, 0, y, i % 2 ? 0.03 : -0.03);
      plank.rotation.z = i % 2 ? 0.045 : -0.05;
      grp.add(plank);
      for (const nx of [-0.72, 0.72]) {
        const n = new THREE.Mesh(BOLT, nail);
        n.scale.setScalar(1.3);
        n.position.set(nx, y, 0.07);
        n.rotation.x = Math.PI / 2;
        grp.add(n);
      }
    }
    // Iron uprights with foot plates, top clamps and rivet rows.
    for (const sx of [-0.66, 0.66]) {
      grp.add(box(0.15, 2.0, 0.13, metal, sx, 1.0, 0.025));
      grp.add(box(0.24, 0.08, 0.22, tmat('#3c4046', 'rust'), sx, 0.04, 0.03));
      grp.add(box(0.22, 0.2, 0.16, metal, sx, 2.02, 0.03));
      for (let k = 0; k < 5; k++) {
        const rb = stud(grp, sx, 0.24 + k * 0.4, 0.1, nail, true);
        rb.rotation.x = Math.PI / 2;
      }
    }
    // Diagonal timber brace and a second short brace across the top half.
    const brace = box(2.08, 0.14, 0.08, woodDark, 0, 1.0, 0.085);
    brace.rotation.z = 0.62;
    grp.add(brace);
    const brace2 = box(1.9, 0.11, 0.07, wood, 0, 1.62, 0.1);
    brace2.rotation.z = -0.2;
    grp.add(brace2);
    // Padlocked chain draped across the planks.
    for (let k = 0; k < 12; k++) {
      const link = new THREE.Mesh(LINK, nail);
      link.scale.set(1.05, 1.25, 1.05);
      link.position.set(-0.66 + k * 0.12, 0.8 + Math.sin(k * 0.9) * 0.05, 0.12);
      link.rotation.z = k % 2 ? Math.PI / 2 : 0.2;
      grp.add(link);
    }
    grp.add(box(0.16, 0.2, 0.08, tmat('#b08a4a', 'metal'), 0.02, 0.68, 0.15));
    grp.add(box(0.07, 0.07, 0.1, tmat('#3a3e44', 'metal'), 0.02, 0.58, 0.15));
    // Cursed wax seal and disc that pulse while the barricade stands.
    const sealMat = lampMat(target.accent || '#ff3a2a', target.accent || '#ff3a2a', 0.9);
    const seal = box(1.7, 0.06, 0.11, sealMat, 0, 1.34, 0.16);
    grp.add(seal);
    const sealDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 12), sealMat);
    sealDisc.rotation.x = Math.PI / 2;
    sealDisc.position.set(0, 1.34, 0.17);
    grp.add(sealDisc);
    mergeChildren(grp);
    // Both seal meshes share sealMat, so after merging one mesh carries the seal.
    grp.userData.seal = grp.children.find((c) => c.isMesh && c.material === sealMat) || seal;
    this._group.add(grp);
    return grp;
  }

  _makeTargetNpc(target, pos, room, inward) {
    const base = SURVIVORS.find((s) => s.id === target.modelId) || SURVIVORS[0];
    const def = { ...base, role: target.role };
    const char = this._makeChar(def);
    const scale = this._enemyScale();
    const npc = {
      kind: 'target', id: target.id, name: target.name, target, def, char, mesh: char.group,
      x: pos.x, z: pos.z, home: { ...pos }, room, inward,
      facing: inward > 0 ? Math.PI : 0, hp: target.hp, maxHp: Math.round(target.hp * scale.hpMult),
      speed: target.speed * scale.speedMult, state: 'idle', attackCd: 1.2, stunT: 0,
      path: null, pathTimer: 0, hitT: 0, voiceT: 1.5, escapeT: 0, alerted: false, moverT: 0, moveGoal: null,
      guardWeapon: 'melee', isTarget: true
    };
    npc.hp = npc.maxHp;
    char.group.position.set(npc.x, 0, npc.z);
    char.group.rotation.y = npc.facing;
    char.setState?.('idle');
    return npc;
  }

  _makeGuard(target, index, pos, room, inward) {
    const poolId = GUARD_POOL[(CHAPTER6_TARGETS.indexOf(target) * 2 + index) % GUARD_POOL.length];
    const base = SURVIVORS.find((s) => s.id === poolId) || SURVIVORS[0];
    const def = { ...base, role: 'Defender' };
    const char = this._makeChar(def);
    const scale = this._enemyScale();
    const ranged = target.guardWeapon === 'ranged' && index % 2 === 0;
    const npc = {
      kind: 'guard', id: `${target.id}_guard_${index}`, name: 'Defender', target: null, ownerTargetId: target.id,
      def, char, mesh: char.group, x: pos.x, z: pos.z, home: { ...pos }, room, inward,
      facing: inward > 0 ? Math.PI : 0, hp: 90, maxHp: Math.round(90 * scale.hpMult),
      speed: 2.7 * scale.speedMult, state: 'guard', attackCd: 0.8 + index * 0.4, stunT: 0,
      path: null, pathTimer: 0, hitT: 0, voiceT: 2, guardWeapon: ranged ? 'ranged' : 'melee', isTarget: false
    };
    npc.hp = npc.maxHp;
    char.group.position.set(npc.x, 0, npc.z);
    char.group.rotation.y = npc.facing;
    char.setState?.('idle');
    return npc;
  }

  _makeTrap(target, rec, x, z, room) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    const iron = tmat('#33363c', 'metal');
    const rust = tmat('#4a3a30', 'rust');
    const steel = tmat('#8a9098', 'metal');
    const rubber = tmat('#2a1a16', 'leather');
    // Hazard-striped floor plate, riveted iron ring and a worn spring plate.
    grp.add(cyl(0.5, 0.53, 0.028, 14, tmat('#ffffff', 'hazard'), 0, 0.014, 0));
    grp.add(cyl(0.45, 0.47, 0.05, 14, iron, 0, 0.04, 0));
    grp.add(cyl(0.34, 0.36, 0.022, 12, rust, 0, 0.068, 0));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.15;
      stud(grp, Math.cos(a) * 0.41, 0.07, Math.sin(a) * 0.41, steel);
    }
    // Glowing rune pressure ring and four trigger pads inside it.
    const ringMat = lampMat('#ff3a2a', '#ff3a2a', 1.3);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.34, 16), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.085;
    grp.add(ring);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pad = box(0.12, 0.025, 0.12, lampMat('#2a1014'), Math.cos(a) * 0.27, 0.09, Math.sin(a) * 0.27);
      pad.rotation.y = a;
      grp.add(pad);
    }
    // Hinge rod at the back, three coil springs and anchor pins on each side.
    const hinge = cyl(0.028, 0.028, 0.96, 6, iron, 0, 0.085, -0.42);
    hinge.rotation.z = Math.PI / 2;
    grp.add(hinge);
    for (const sx of [-1, 1]) {
      const coilGeo = new THREE.TorusGeometry(0.042, 0.016, 5, 8);
      for (let k = 0; k < 3; k++) {
        const coil = new THREE.Mesh(coilGeo, steel);
        coil.position.set(sx * 0.22 + k * 0.055, 0.15, -0.42);
        coil.rotation.y = Math.PI / 2;
        grp.add(coil);
      }
      grp.add(box(0.06, 0.05, 0.07, rust, sx * 0.42, 0.11, -0.42));
      for (const sz of [-0.28, 0.28]) grp.add(box(0.07, 0.04, 0.14, iron, sx * 0.38, 0.095, sz));
    }
    // Chain from the trap edge to a floor anchor ring.
    for (let k = 0; k < 5; k++) {
      const link = new THREE.Mesh(LINK, steel);
      link.scale.setScalar(0.55);
      link.position.set(0.5 + k * 0.065, 0.035, 0.12 + k * 0.05);
      link.rotation.y = k % 2 ? 0.6 : 0.2;
      grp.add(link);
    }
    const anchor = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 5, 8), rust);
    anchor.rotation.x = Math.PI / 2;
    anchor.position.set(0.84, 0.025, 0.4);
    grp.add(anchor);
    // Teeth and jaw bars: hidden until the trap springs shut.
    const spikes = new THREE.Group();
    const spikeMat = tmat('#b7bcc4', 'metal');
    for (const side of [-1, 1]) {
      const jaw = box(0.68, 0.055, 0.1, rust, 0, 0.18, side * 0.26);
      jaw.rotation.x = -side * 0.42;
      spikes.add(jaw);
      for (let k = 0; k < 6; k++) {
        const tx = -0.28 + k * 0.112;
        const tooth = cyl(0.01, 0.045, 0.26, 5, spikeMat, tx, 0.27, side * 0.2);
        tooth.rotation.x = side * 0.26;
        spikes.add(tooth);
      }
      spikes.add(box(0.1, 0.06, 0.08, rubber, side * 0.33, 0.12, side * 0.36));
    }
    spikes.visible = false;
    grp.add(spikes);
    mergeChildren(spikes);
    mergeChildren(grp);
    this._group.add(grp);
    return { room, targetId: target.id, x, z, group: grp, ringMat, spikes, armed: true, spent: false, triggerCd: 0 };
  }

  _makeTurret(target, rec, x, z, room) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    const steel = tmat('#3a3e46', 'metal');       // main armor plates
    const steelDark = tmat('#22252b', 'metal');   // 2nd armor, shrouds
    const gunmetal = tmat('#15171c', 'metal');    // barrels, gears
    const rust = tmat('#4a3a30', 'rust');         // feet and worn plates
    const brass = tmat('#b08a4a', 'metal');       // shells and fittings
    const hazard = tmat('#ffffff', 'hazard');
    const rivet = tmat('#7d848e', 'metal');
    const rubber = tmat('#1a181c', 'leather');
    const addBox = (w, h, d, material, px, py, pz, parent = grp) => { const m = box(w, h, d, material, px, py, pz); parent.add(m); return m; };
    const addCyl = (rt, rb, h, seg, material, px, py, pz, parent = grp) => { const m = cyl(rt, rb, h, seg, material, px, py, pz); parent.add(m); return m; };

    // 1) Bolted steel deck plate with hazard strips front and back.
    addBox(0.98, 0.07, 0.98, steelDark, 0, 0.035, 0);
    addBox(1.04, 0.04, 0.2, hazard, 0, 0.065, 0.42);
    addBox(1.04, 0.04, 0.2, hazard, 0, 0.065, -0.42);
    for (const sx of [-0.4, 0.4]) for (const sz of [-0.4, 0.4]) stud(grp, sx, 0.08, sz, rivet, true);

    // 2) Three splayed outrigger legs: twin struts, knee bolt and a round foot pad.
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      const c = Math.cos(a), s = Math.sin(a);
      strut(grp, c * 0.24, 0.66, s * 0.24, c * 0.62, 0.28, s * 0.62, 0.075, steel, 0.09);
      strut(grp, c * 0.62, 0.28, s * 0.62, c * 0.9, 0.07, s * 0.9, 0.065, steelDark, 0.08);
      strut(grp, c * 0.27, 0.5, s * 0.27, c * 0.58, 0.21, s * 0.58, 0.04, gunmetal, 0.04);
      const knee = stud(grp, c * 0.62, 0.28, s * 0.62, rivet, true);
      knee.rotation.z = Math.PI / 2;
      addCyl(0.13, 0.15, 0.05, 8, rust, c * 0.9, 0.025, s * 0.9);
      addCyl(0.07, 0.08, 0.06, 8, steel, c * 0.9, 0.075, s * 0.9);
      stud(grp, c * 0.9, 0.115, s * 0.9, rivet, true);
    }

    // 3) Pedestal column with rib rings, bolts, cable conduit and a ring-gear turntable.
    addCyl(0.32, 0.38, 0.12, 12, steel, 0, 0.14, 0);
    addCyl(0.17, 0.22, 0.72, 10, steelDark, 0, 0.52, 0);
    for (const ry of [0.34, 0.58, 0.8]) addCyl(0.24, 0.24, 0.045, 10, steel, 0, ry, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      stud(grp, Math.cos(a) * 0.33, 0.2, Math.sin(a) * 0.33, rivet);
    }
    addCyl(0.035, 0.035, 0.8, 6, rubber, 0.21, 0.54, -0.07);
    addBox(0.11, 0.045, 0.13, steel, 0.2, 0.36, -0.07);
    addBox(0.11, 0.045, 0.13, steel, 0.2, 0.74, -0.07);
    addCyl(0.3, 0.3, 0.1, 16, steel, 0, 0.93, 0);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      addBox(0.05, 0.08, 0.06, gunmetal, Math.cos(a) * 0.3, 0.93, Math.sin(a) * 0.3);
    }
    addCyl(0.25, 0.27, 0.05, 12, gunmetal, 0, 1.0, 0);
    // Swivel yoke: two upright arms and pivot pins that carry the turning gun head.
    for (const sx of [-1, 1]) {
      addBox(0.08, 0.3, 0.22, steel, sx * 0.29, 1.1, -0.14);
      addBox(0.04, 0.16, 0.16, steelDark, sx * 0.345, 1.16, -0.14);
      const pin = stud(grp, sx * 0.38, 1.22, -0.14, rivet, true);
      pin.rotation.z = Math.PI / 2;
      pin.scale.setScalar(1.5);
    }

    // 4) Turning gun head (pivot at y 1.18): cradle, armor, barrels, ammo and sensor.
    const head = new THREE.Group();
    head.position.y = 1.18;
    grp.add(head);
    addBox(0.5, 0.12, 0.54, gunmetal, 0, -0.08, 0.02, head);
    addBox(0.42, 0.32, 0.58, steel, 0, 0.1, 0.04, head);
    addBox(0.5, 0.09, 0.7, steelDark, 0, 0.3, 0.06, head);
    addBox(0.34, 0.07, 0.24, steelDark, 0, 0.36, 0.02, head);
    for (const sx of [-1, 1]) {
      addBox(0.055, 0.32, 0.52, steelDark, sx * 0.235, 0.1, 0.05, head);
      for (const by of [0.02, 0.18]) {
        const sb = stud(head, sx * 0.27, by, 0.12, rivet, true);
        sb.rotation.z = Math.PI / 2;
      }
    }
    for (let k = -2; k <= 2; k++) stud(head, k * 0.085, 0.352, 0.28, rivet);
    // Rear engine block and exhaust grille.
    addBox(0.34, 0.24, 0.18, steelDark, 0, 0.12, -0.3, head);
    addBox(0.26, 0.14, 0.03, tmat('#ffffff', 'grate'), 0, 0.12, -0.395, head);
    addCyl(0.04, 0.045, 0.16, 8, gunmetal, 0.12, 0.28, -0.32, head);
    // Side ammunition box, lid, latch and a brass belt feeding into the receiver.
    addBox(0.16, 0.28, 0.32, tmat('#3e4a3a', 'metal'), 0.33, 0.0, 0.1, head);
    addBox(0.18, 0.05, 0.34, steelDark, 0.33, 0.16, 0.1, head);
    addBox(0.03, 0.2, 0.03, rivet, 0.415, 0.0, 0.2, head);
    for (let k = 0; k < 5; k++) addBox(0.045, 0.08, 0.045, brass, 0.23 - k * 0.042, 0.23 + k * 0.03, 0.12 + k * 0.022, head);
    // Twin barrels: cooling shrouds with rings, long barrels and slotted muzzle brakes.
    for (const sx of [-1, 1]) {
      const bx = sx * 0.105;
      const shroud = addCyl(0.075, 0.085, 0.44, 10, steelDark, bx, 0.09, 0.48, head);
      shroud.rotation.x = Math.PI / 2;
      for (const rz of [0.36, 0.58]) {
        const ring = new THREE.Mesh(SHROUD_RING, steel);
        ring.position.set(bx, 0.09, rz);
        head.add(ring);
      }
      const barrel = addCyl(0.036, 0.042, 0.76, 8, gunmetal, bx, 0.09, 0.88, head);
      barrel.rotation.x = Math.PI / 2;
      addBox(0.13, 0.12, 0.17, steelDark, bx, 0.09, 1.2, head);
      addBox(0.14, 0.032, 0.05, gunmetal, bx, 0.09, 1.17, head);
      addBox(0.14, 0.032, 0.05, gunmetal, bx, 0.09, 1.24, head);
      const mouth = addCyl(0.032, 0.032, 0.05, 8, gunmetal, bx, 0.09, 1.3, head);
      mouth.rotation.x = Math.PI / 2;
    }
    // Hooded red sensor lens between the barrels (eyeMat dims when destroyed).
    addBox(0.28, 0.045, 0.18, steelDark, 0, 0.27, 0.34, head);
    addBox(0.2, 0.1, 0.05, gunmetal, 0, 0.2, 0.33, head);
    const eyeMat = lampMat('#ff3a2a', '#ff3a2a', 1.6);
    addBox(0.16, 0.06, 0.04, eyeMat, 0, 0.2, 0.36, head);
    addBox(0.03, 0.06, 0.05, gunmetal, -0.05, 0.2, 0.365, head);
    addBox(0.03, 0.06, 0.05, gunmetal, 0.05, 0.2, 0.365, head);
    // Rear antenna mast with a red tip and a roof optic.
    const mast = addCyl(0.012, 0.018, 0.46, 5, gunmetal, -0.19, 0.54, -0.2, head);
    mast.rotation.x = -0.16;
    addBox(0.07, 0.07, 0.07, steel, -0.19, 0.33, -0.2, head);
    const mastTip = new THREE.Mesh(SPH(0.03, 5, 4), eyeMat);
    mastTip.position.set(-0.19, 0.77, -0.24);
    head.add(mastTip);
    addBox(0.07, 0.09, 0.26, gunmetal, -0.15, 0.43, 0.06, head);
    const optic = addCyl(0.046, 0.046, 0.04, 10, brass, -0.15, 0.43, 0.2, head);
    optic.rotation.x = Math.PI / 2;
    // Hazard ID plates on both cheeks.
    addBox(0.012, 0.12, 0.26, hazard, -0.268, 0.1, 0.1, head);
    addBox(0.012, 0.12, 0.26, hazard, 0.268, 0.1, 0.1, head);
    mergeChildren(head);
    mergeChildren(grp);
    this._group.add(grp);
    const scale = this._enemyScale();
    const tur = {
      room, targetId: target.id, x, z, group: grp, head, eyeMat,
      hp: Math.round(100 * scale.hpMult), maxHp: Math.round(100 * scale.hpMult), alive: true, cd: 1.2, beamT: 0
    };
    return tur;
  }

  _makeNote(target, rec, x, z) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    const wood = tmat('#3a2c20', 'wood');
    const woodDark = tmat('#261c14', 'wood');
    const ironDark = tmat('#2c3036', 'metal');
    const brass = tmat('#b08a4a', 'metal');
    // Small writing desk: four legs, top, apron drawer with a brass pull and a lower shelf.
    grp.add(box(0.62, 0.06, 0.52, wood, 0, 0.7, 0));
    for (const sx of [-0.25, 0.25]) for (const sz of [-0.2, 0.2]) grp.add(box(0.06, 0.68, 0.06, woodDark, sx, 0.34, sz));
    grp.add(box(0.5, 0.16, 0.06, woodDark, 0, 0.6, 0.25));
    const pull = cyl(0.028, 0.028, 0.04, 8, brass, 0, 0.6, 0.3);
    pull.rotation.x = Math.PI / 2;
    grp.add(pull);
    grp.add(box(0.54, 0.025, 0.44, woodDark, 0, 0.24, 0));
    for (const sx of [-0.2, 0.2]) for (const sz of [-0.16, 0.16]) stud(grp, sx, 0.69, sz, brass, true);
    // Paper stack, loose sheet, ink pot and quill.
    const paperMat = lampMat('#e8dcc0', target.accent || '#e8cf8d', 0.55);
    const paper = box(0.34, 0.02, 0.26, paperMat, 0, 0.745, 0);
    paper.rotation.y = 0.3;
    grp.add(paper);
    const sheet = box(0.3, 0.012, 0.22, lampMat('#d8ccb0'), -0.1, 0.735, 0.14);
    sheet.rotation.y = -0.18;
    grp.add(sheet);
    grp.add(cyl(0.04, 0.05, 0.07, 8, ironDark, 0.22, 0.775, -0.12));
    const quill = cyl(0.008, 0.014, 0.26, 5, lampMat('#e8e2d2'), 0.24, 0.9, -0.12);
    quill.rotation.z = -0.35;
    grp.add(quill);
    // Book and a candle in a brass holder with a small flame.
    grp.add(box(0.2, 0.05, 0.15, tmat('#5a1c20', 'leather'), -0.18, 0.73, -0.14));
    grp.add(box(0.18, 0.04, 0.03, lampMat('#e6dcc4'), -0.16, 0.755, -0.14));
    grp.add(cyl(0.06, 0.07, 0.02, 8, brass, 0.2, 0.74, 0.16));
    grp.add(cyl(0.025, 0.03, 0.12, 8, lampMat('#e6dcc4'), 0.2, 0.81, 0.16));
    const flame = new THREE.Mesh(SPH(0.03, 5, 4), lampMat('#ffb347', '#ff7a1e', 2.2));
    flame.position.set(0.2, 0.9, 0.16);
    grp.add(flame);
    mergeChildren(grp);
    this._group.add(grp);
    return {
      targetId: target.id, x, z, group: grp, paperMat, taken: false,
      title: `${target.name} — Personal Note`,
      text: target.crime
    };
  }

  _spawnCompanions() {
    const ids = CHAPTER6_HERO_ORDER.filter((id) => id !== this.heroId);
    ids.forEach((id, i) => {
      const hero = CHAPTER6_HEROES[id];
      const base = SURVIVORS.find((s) => s.id === id) || SURVIVORS[0];
      const def = { ...base, role: hero.role };
      const char = this._makeChar(def);
      const weapon = ALL_PLAYER_WEAPONS.find((w) => w.id === hero.weaponId) || ALL_PLAYER_WEAPONS[0];
      const comp = {
        heroId: id, hero, def, char, mesh: char.group, x: 0, z: 0, facing: 0,
        speed: 2.9 * hero.stats.speedMult, hp: 90, maxHp: 90, downed: false, downT: 0,
        attackCd: 0.6 + i * 0.3, swingT: 0, swingTarget: null, hitApplied: false,
        weaponKind: weapon.kind === 'gun' ? 'ranged' : 'melee', range: weapon.kind === 'gun' ? 8.5 : 2.2,
        attackAnim: weapon.kind === 'gun' ? (weapon.pellets > 1 ? 'fire_shotgun' : 'fire_pistol') : (weapon.swing >= 0.5 ? 'swing_heavy' : 'swing_light'),
        followIdx: i, stuckT: 0, target: null
      };
      comp.hp = comp.maxHp;
      char.setState?.('idle');
      this.companions.push(comp);
    });
  }

  /* ============================ dialogue + HUD ============================ */

  say(who, text, dur = 4.2) {
    if (!text) return;
    this.line = { who, text, until: this.time + dur };
    if (this.game.ui?.chapter6Dialogue) this.game.ui.chapter6Dialogue(who, text, dur);
    else this.game.caption?.(`${who}: ${text}`);
  }

  toast(text, kind = '') {
    this.game.ui?.toast?.(text, kind);
  }

  _securedMap() {
    const out = {};
    for (const id of this.targetOrder) out[id] = Boolean(this.targets[id]?.secured);
    return out;
  }

  /* ================================ update ================================ */

  update(dt) {
    const g = this.game;
    const p = g.player;
    if (!p) return;
    this.time += dt;
    if (this.phase === 'cutscene') {
      this._updateCutscene(dt);
      this._updateBayFx(dt);
      this._syncMeshes(dt);
      this._refreshHud();
      return;
    }
    if (this.phase === 'dead') {
      this._updateDeath(dt);
      this._updateBayFx(dt);
      this._syncMeshes(dt);
      this._refreshHud();
      return;
    }
    this._updateBusy(dt);
    this._updateRooms(dt);
    this._updateNpcs(dt);
    this._updateCompanions(dt);
    this._updateTurrets(dt);
    this._updateTraps(dt);
    this._updateDrag(dt);
    this._updateTables(dt);
    this._updateBayFx(dt);
    this._syncMeshes(dt);
    // Final cutscene only starts when every required capture is complete.
    if (this.phase === 'hunt' && chapter6AllSecured(this._securedMap())) {
      if (!this.allSecuredAt) {
        this.allSecuredAt = this.time;
        this.toast('Every table is full. Return to the medical bay.', 'good');
      } else if (this.time - this.allSecuredAt > 2.4) {
        this._startFinalCutscene();
      }
    }
    this._refreshHud();
  }

  /* ============================ room invasion ============================ */

  _updateRooms(dt) {
    const p = this.game.player;
    for (const id of this.targetOrder) {
      const rec = this.targets[id];
      const room = rec?.room;
      if (!room || !room.chapter6) continue;
      const c6 = room.chapter6;
      const door = room.door;
      if (!c6.entered) {
        const inside = room.contains?.(p.x, p.z);
        const nearDoor = dist(p.x, p.z, door.x, door.z) < 3.6;
        if (inside || nearDoor) {
          c6.entered = true;
          this._alertRoom(rec);
        }
      }
      // Barricade seal pulses while it still stands.
      if (!c6.barricadeBroken && c6.barricadeMesh?.userData?.seal) {
        c6.barricadeMesh.userData.seal.material.emissiveIntensity = 0.7 + 0.4 * Math.sin(this.time * 4 + rec.def.order);
      }
      if (c6.barricadeBroken && c6.barricadeMesh) {
        c6.barricadeMesh.visible = false;
      }
      if (rec.secured || room.chapter6.mark) {
        // Room sigil dims once the target is secured.
        if (room.chapter6.mark) room.chapter6.mark.material.emissiveIntensity = rec.secured ? 0.1 : 0.5 + 0.3 * Math.sin(this.time * 3 + rec.def.order);
      }
    }
  }

  _alertRoom(rec) {
    const t = rec.def;
    for (const g of rec.guards) if (g.state === 'guard') g.state = 'alert';
    const npc = rec.npc;
    if (!npc) return;
    npc.alerted = true;
    if (t.behavior === 'surrender') {
      npc.state = 'plead';
      npc.char.setBase?.('plead', { force: true });
    } else if (t.behavior === 'fight') {
      npc.state = 'attack';
    } else if (t.behavior === 'flee') {
      npc.state = 'flee';
    } else {
      npc.state = 'cower';
      npc.char.setBase?.('fear', { force: true });
    }
    this.say(t.name, t.taunt[0], 4.0);
    this.game.audio?.play?.('alarm', { volume: 0.35 });
    this.toast(`${t.name} knows you are coming — ${t.title}.`, 'bad');
  }

  _breakBarricade(rec) {
    const room = rec.room;
    const c6 = room?.chapter6;
    if (!c6 || c6.barricadeBroken) return;
    c6.barricadeBroken = true;
    c6.barricadeHp = 0;
    const door = room.door;
    // The door is still bolted from the inside until someone unlocks it.
    door.locked = true;
    this.game.audio?.play?.('doorBreak', { volume: 0.8 });
    this.game.shake?.(0.3);
    this.game.effects?.spawnBurst?.(door.x, 1.1, door.z, '#c9a36a', 16, 2.2);
    this.toast(`${rec.def.name}'s barricade is broken. Press USE at the door to unlock it.`, 'good');
    if (this.game.ui?.chapter6Dialogue) this.say(rec.def.name, rec.def.taunt[1] || rec.def.taunt[0], 3.6);
  }

  _unlockDoor(rec) {
    const room = rec.room;
    const c6 = room?.chapter6;
    if (!c6 || c6.unlocked) return;
    c6.unlocked = true;
    const door = room.door;
    door.locked = false;
    door.broken = true; // open: the player can walk in; world.update leaves broken doors alone
    door.hp = 0;
    if (door.leaf) { door.leaf.rotation.set(0, -1.9, 0); door.leaf.position.y = 0; }
    this.game.audio?.play?.('tableLock', { volume: 0.6 });
    this.toast(`${rec.def.name}'s door is unlocked.`, 'good');
  }

  /* ================================ NPC AI ================================ */

  _enemyTargets() {
    const p = this.game.player;
    const out = [];
    if (p?.alive) out.push({ who: p, x: p.x, z: p.z, isPlayer: true });
    for (const c of this.companions) if (!c.downed) out.push({ who: c, x: c.x, z: c.z, isPlayer: false });
    return out;
  }

  _nearestHunter(x, z, maxDist = 16) {
    let best = null, bd = maxDist;
    for (const t of this._enemyTargets()) {
      const d = dist(t.x, t.z, x, z);
      if (d < bd) { bd = d; best = t; }
    }
    return best ? { ...best, dist: bd } : null;
  }

  _updateNpcs(dt) {
    const w = this.game.world;
    const p = this.game.player;
    const scale = this._enemyScale();
    for (const npc of this.npcs) {
      if (npc.state === 'secured' || npc.state === 'dragged' || npc.state === 'table') continue;
      npc.attackCd = Math.max(0, (npc.attackCd || 0) - dt);
      npc.stunT = Math.max(0, (npc.stunT || 0) - dt);
      npc.voiceT = Math.max(0, (npc.voiceT || 0) - dt);
      let moveSpeed = 0;
      if (npc.state === 'downed') {
        // Downed targets can crawl in short bursts away from the hunter; grabbing stops it.
        npc.crawlT = (npc.crawlT ?? 2.5) - dt;
        if (npc.crawlT <= 0) {
          npc.crawlT = 3.2 + Math.random() * 2;
          npc.crawlingFor = 1.2;
        }
        if ((npc.crawlingFor || 0) > 0 && !this.dragged) {
          npc.crawlingFor -= dt;
          const dx = npc.x - p.x, dz = npc.z - p.z;
          const d = Math.hypot(dx, dz) || 1;
          if (d < 6.5) {
            const res = w.moveWithCollision(npc.x, npc.z, (dx / d) * 0.55 * dt, (dz / d) * 0.55 * dt, 0.34, false);
            npc.x = res.x; npc.z = res.z; moveSpeed = 0.55;
          }
        }
        npc.char.setState?.(moveSpeed > 0.05 ? 'crawl_downed' : 'downed', { force: true });
        npc.char.speed = moveSpeed;
        npc.char.update(dt);
        // Defenders can pull a downed target back up unless the hunter drags them away.
        if (npc.isTarget && this.dragged !== npc) {
          const rec = this.targets[npc.id];
          const rescuer = rec?.guards.find((g) => g.state === 'alert' && dist(g.x, g.z, npc.x, npc.z) < 2.0);
          if (!rescuer) npc.rescueT = Math.max(0, (npc.rescueT || 0) - dt * 0.8);
          else if (!npc._rescueWarned) {
            npc._rescueWarned = true;
            this.toast(`${rescuer.name} is trying to get ${npc.name} back up. Down the defender or grab ${npc.name} now.`, 'bad');
          }
        }
        continue;
      }
      if (npc.stunT > 0) {
        npc.char.speed = 0;
        npc.char.update(dt);
        continue;
      }
      const isDownedTarget = npc.isTarget && npc.hp <= 0;
      if (isDownedTarget) continue;

      if (npc.state === 'guard') {
        // Before the hunt reaches this room, defenders wait inside looking at the door.
        npc.char.speed = 0;
        npc.char.setAnim?.('idle');
        npc.char.update(dt);
        continue;
      }

      if (npc.state === 'plead' || npc.state === 'cower') {
        npc.char.speed = 0;
        if (npc.state === 'cower' && npc.voiceT <= 0) {
          npc.voiceT = 5.5 + Math.random() * 2;
          const t = npc.target;
          if (t) this.say(t.name, t.taunt[(npc._v = ((npc._v || 0) + 1)) % t.taunt.length], 3.0);
        }
        npc.char.update(dt);
        continue;
      }

      if (npc.state === 'flee') {
        // Run to the far corner of the room, away from the hunter.
        npc.moverT = (npc.moverT || 0) - dt;
        if (!npc.moveGoal || npc.moverT <= 0) {
          npc.moverT = 0.9;
          const room = npc.room;
          const corners = [
            { x: room.minX + 0.9, z: room.minZ + 0.9 }, { x: room.maxX - 0.9, z: room.minZ + 0.9 },
            { x: room.minX + 0.9, z: room.maxZ - 0.9 }, { x: room.maxX - 0.9, z: room.maxZ - 0.9 }
          ];
          let best = corners[0], bd = -1;
          for (const c of corners) { const dd = dist(c.x, c.z, p.x, p.z); if (dd > bd) { bd = dd; best = c; } }
          npc.moveGoal = best;
        }
        const d = dist(npc.x, npc.z, npc.moveGoal.x, npc.moveGoal.z);
        if (d > 0.6) moveSpeed = this._steer(npc, npc.moveGoal.x, npc.moveGoal.z, npc.speed, dt, 'run');
        else {
          // Cornered: gives up and begs.
          npc.state = 'plead';
          npc.char.setBase?.('plead', { force: true });
          this.say(npc.name, npc.target.plead[0], 3.6);
        }
        npc.char.speed = moveSpeed;
        npc.char.update(dt);
        continue;
      }

      // Alerted defenders drop everything to pull their downed target back to their feet.
      if (!npc.isTarget && npc.ownerTargetId) {
        const ward = this.targets[npc.ownerTargetId]?.npc;
        if (ward && ward.state === 'downed' && this.dragged !== ward) {
          const rd = dist(npc.x, npc.z, ward.x, ward.z);
          npc.facing = Math.atan2(ward.x - npc.x, ward.z - npc.z);
          if (rd > 1.15) moveSpeed = this._steer(npc, ward.x, ward.z, npc.speed, dt, 'run');
          if (rd < 1.75) {
            ward.rescueT = (ward.rescueT || 0) + dt;
            if (ward.rescueT >= 2.4) this._rescueTarget(ward);
          }
          npc.char.speed = moveSpeed;
          npc.char.update(dt);
          continue;
        }
      }

      // Alerted guards and fighting targets.
      const prey = this._nearestHunter(npc.x, npc.z, 17);
      if (!prey) { npc.char.speed = 0; npc.char.setAnim?.('idle'); npc.char.update(dt); continue; }
      const ranged = npc.guardWeapon === 'ranged';
      const sees = w.lineOfSight(npc.x, npc.z, prey.x, prey.z) || dist(npc.x, npc.z, prey.x, prey.z) < 2.2;
      const dy = Math.atan2(prey.x - npc.x, prey.z - npc.z);
      npc.facing = dy;
      if (ranged) {
        // Keep a shooting distance, back off when the hunter closes in.
        if (prey.dist < 3.6) moveSpeed = this._steer(npc, npc.x - Math.sin(dy) * 2, npc.z - Math.cos(dy) * 2, npc.speed * 0.8, dt, 'walk');
        else if (prey.dist > 8.5) moveSpeed = this._steer(npc, prey.x, prey.z, npc.speed, dt, 'walk');
        if (sees && npc.attackCd <= 0) {
          npc.attackCd = 1.7 / (scale.aggression || 1);
          npc.char.trigger?.('fire_pistol', { force: true });
          this._npcShot(npc, prey, (npc.isTarget ? 10 : 7) * scale.damageMult);
        }
      } else {
        if (prey.dist > 1.65) moveSpeed = this._chase(npc, prey.x, prey.z, npc.speed, dt);
        if (prey.dist < 2.2 && npc.attackCd <= 0) {
          npc.attackCd = 1.25 / (scale.aggression || 1);
          npc.char.trigger?.('swing_light', { force: true });
          this.game.audio?.play?.('swing', { volume: 0.35 });
          this._hurtHunter(prey.who, (npc.isTarget ? 9 : 7) * scale.damageMult, npc);
          this.game.audio?.play?.('meleeHit', { volume: 0.4 });
        }
        // Fighting targets and guards that lose their cover start to beg when badly hurt.
        if (npc.isTarget && npc.target?.behavior === 'fight' && npc.hp < npc.maxHp * 0.3) {
          npc.state = 'plead';
          npc.char.setBase?.('plead', { force: true });
          this.say(npc.name, npc.target.plead[0], 3.6);
        }
      }
      npc.char.speed = moveSpeed;
      npc.char.update(dt);
    }
    // Hide/surrender targets start begging once their guards are all down.
    for (const id of this.targetOrder) {
      const rec = this.targets[id];
      const npc = rec?.npc;
      if (!npc || npc.state !== 'cower') continue;
      const guardsUp = rec.guards.some((g) => g.state !== 'downed');
      if (!guardsUp && npc.hp < npc.maxHp * 0.75) {
        npc.state = 'plead';
        npc.char.setBase?.('plead', { force: true });
        this.say(npc.name, rec.def.plead[0], 3.8);
      }
    }
  }

  /** Direct steering with collision. Used inside rooms. */
  _steer(npc, tx, tz, speed, dt, anim = 'walk') {
    const w = this.game.world;
    const dx = tx - npc.x, dz = tz - npc.z;
    const d = Math.hypot(dx, dz) || 1;
    const step = Math.min(speed * dt, d);
    const res = w.moveWithCollision(npc.x, npc.z, (dx / d) * step, (dz / d) * step, 0.34, false);
    npc.x = res.x; npc.z = res.z;
    npc.facing = Math.atan2(dx, dz);
    npc.char.setAnim?.(anim);
    return speed;
  }

  /** Follow the tile path when the prey is far or in another room. */
  _chase(npc, tx, tz, speed, dt) {
    const w = this.game.world;
    npc.pathTimer = (npc.pathTimer || 0) - dt;
    if (npc.pathTimer <= 0 || !npc.path) {
      npc.pathTimer = 0.55;
      npc.path = w.path({ x: npc.x, z: npc.z }, { x: tx, z: tz }, false) || null;
      npc.pathIndex = 0;
    }
    if (npc.path && npc.pathIndex < npc.path.length) {
      const pt = npc.path[npc.pathIndex];
      if (dist(npc.x, npc.z, pt.x, pt.z) < 0.5) npc.pathIndex++;
      else return this._steer(npc, pt.x, pt.z, speed, dt, 'walk');
    }
    return this._steer(npc, tx, tz, speed, dt, 'walk');
  }

  _npcShot(npc, prey, dmg) {
    const g = this.game;
    g.audio?.play?.('gunshot', { volume: 0.4 });
    g.effects?.tracer?.(npc.x, 1.25, npc.z, prey.x, 1.2, prey.z, '#ffb36a');
    this._hurtHunter(prey.who, dmg, npc);
  }

  _hurtHunter(victim, dmg, from) {
    if (!victim || victim.alive === false) return;
    const g = this.game;
    if (victim.isPlayer) {
      const part = ['torso', 'arm', 'leg', 'shoulder'][Math.floor(Math.random() * 4)];
      victim.takeDamage(dmg, 'chapter6', { x: from.x, z: from.z, part });
      return;
    }
    // Companion takes the hit. Jess's Ward light reduces damage nearby.
    let mult = 1;
    if (this.heroId === 'jess' && dist(victim.x, victim.z, g.player.x, g.player.z) < 4.5) mult *= 0.75;
    victim.hp -= dmg * mult;
    const dir = Math.atan2(from.x - victim.x, from.z - victim.z) - victim.facing;
    victim.char.hurt?.(dir, 'torso');
    g.effects?.spawnBurst?.(victim.x, 1.1, victim.z, '#c8382f', 5, 1.4);
    if (victim.hp <= 0 && !victim.downed) {
      victim.downed = true;
      victim.downT = 0;
      victim.hp = 0;
      victim.char.setBase?.('downed', { force: true });
      this.toast(`${victim.hero.name} is down. Stand close and press USE to revive them.`, 'bad');
    }
  }

  /* =============================== defenses =============================== */

  _updateTraps(dt) {
    const p = this.game.player;
    const scale = this._enemyScale();
    for (const trap of this.traps) {
      if (!trap.armed) continue;
      trap.triggerCd = Math.max(0, (trap.triggerCd || 0) - dt);
      trap.ringMat.emissiveIntensity = 0.9 + 0.5 * Math.sin(this.time * 6);
      if (trap.triggerCd > 0) continue;
      let hit = null;
      if (p?.alive && dist(p.x, p.z, trap.x, trap.z) < 1.05) hit = p;
      if (!hit) for (const c of this.companions) if (!c.downed && dist(c.x, c.z, trap.x, trap.z) < 1.05) { hit = c; break; }
      if (!hit) continue;
      trap.armed = false;
      trap.spent = true;
      trap.spikes.visible = true;
      trap.ringMat.emissiveIntensity = 0.1;
      trap.triggerCd = 99;
      this.game.audio?.play?.('zap', { volume: 0.8 });
      this.game.effects?.spawnBurst?.(trap.x, 0.5, trap.z, '#ff7a4a', 12, 1.8);
      this._hurtHunter(hit, 12 * scale.damageMult, { x: trap.x, z: trap.z });
      this.toast('A trap springs! Hold USE near a trap to disarm it first.', 'bad');
    }
  }

  _updateTurrets(dt) {
    const scale = this._enemyScale();
    for (const tur of this.turrets) {
      if (!tur.alive) continue;
      tur.cd = Math.max(0, (tur.cd || 0) - dt);
      const prey = this._nearestHunter(tur.x, tur.z, 11.5);
      if (!prey) continue;
      const sees = this.game.world.lineOfSight(tur.x, tur.z, prey.x, prey.z) || tur.room.contains?.(prey.x, prey.z);
      tur.head.rotation.y = Math.atan2(prey.x - tur.x, prey.z - tur.z);
      if (!sees || tur.cd > 0) continue;
      tur.cd = 1.4 / (scale.aggression || 1);
      this.game.audio?.play?.('turret', { volume: 0.55 });
      this.game.effects?.tracer?.(tur.x, 1.32, tur.z, prey.x, 1.15, prey.z, '#ff5a3a');
      this._hurtHunter(prey.who, 8 * scale.damageMult, tur);
    }
  }

  _damageTurret(tur, dmg) {
    if (!tur.alive) return;
    tur.hp -= dmg;
    this.game.effects?.spawnBurst?.(tur.x, 1.2, tur.z, '#ffd27a', 6, 1.3);
    if (tur.hp > 0) return;
    tur.hp = 0;
    tur.alive = false;
    tur.group.rotation.z = 1.15;
    tur.group.position.y = 0.12;
    tur.eyeMat.emissiveIntensity = 0;
    this.game.audio?.play?.('doorBreak', { volume: 0.45 });
    this.game.effects?.spawnBurst?.(tur.x, 1.1, tur.z, '#ff8a5c', 14, 2);
    this.toast('Room defense turret destroyed.', 'good');
  }

  /* ================================= drag ================================= */

  _updateDrag(dt) {
    const g = this.game;
    const p = g.player;
    const npc = this.dragged;
    if (!npc) return;
    if (npc.state !== 'dragged' || !p?.alive) { this._stopDragFlags(); this.dragged = null; return; }
    const w = g.world;
    const bx = p.x - Math.sin(p.facing) * 1.35;
    const bz = p.z - Math.cos(p.facing) * 1.35;
    const dToBack = dist(npc.x, npc.z, bx, bz);
    // Through doorways: pull the target toward the player first when it is far behind.
    const tx = dToBack > 2.0 ? p.x - Math.sin(p.facing) * 0.7 : bx;
    const tz = dToBack > 2.0 ? p.z - Math.cos(p.facing) * 0.7 : bz;
    const dx = tx - npc.x, dz = tz - npc.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d > 0.06) {
      const step = Math.min(d, Math.min(5.2, 2.4 + p.speed) * dt);
      const res = w.moveWithCollision(npc.x, npc.z, (dx / d) * step, (dz / d) * step, 0.34, false);
      let nx = res.x, nz = res.z;
      // If a corner blocks the pull, slide toward the player's own tile.
      if (Math.abs(nx - npc.x) + Math.abs(nz - npc.z) < step * 0.25 && dist(nx, nz, p.x, p.z) > 1.2) {
        const ddx = p.x - nx, ddz = p.z - nz; const dd = Math.hypot(ddx, ddz) || 1;
        const r2 = w.moveWithCollision(nx, nz, (ddx / dd) * step, (ddz / dd) * step, 0.34, false);
        nx = r2.x; nz = r2.z;
      }
      npc.x = nx; npc.z = nz;
    }
    npc.facing = Math.atan2(p.x - npc.x, p.z - npc.z);
    // Limp or struggle depending on how beaten the target is.
    const limp = npc.hp <= 0 && (npc.target?.behavior === 'surrender' || npc.escapeT > 0.4);
    const dragPose = limp ? 'dragged' : 'struggle_drag';
    if (npc._dragPose !== dragPose) { npc._dragPose = dragPose; npc.char.setBase?.(dragPose, { force: true }); }
    npc.char.speed = 0;
    npc.char.update(dt);
    // Slowdown + stamina drain while dragging. Standing still lets the hunter catch their breath.
    p.dragSlow = chapter6DragSlowdown(this.heroId, { dragging: true, injured: p.hp <= p.maxHp * 0.35 });
    const drain = this.heroId === 'shawn' ? 2.2 : 3.2;
    if (Math.abs(p.speed) > 0.3) p.stamina = Math.max(0, p.stamina - drain * dt);
    else p.stamina = Math.min(p.maxStamina, p.stamina + 9 * dt);
    if (p.char.animator) p.char.animator.dragging = true;
    this.dragSoundT = (this.dragSoundT || 0) - dt;
    if (this.dragSoundT <= 0 && Math.abs(p.speed) > 0.4) {
      this.dragSoundT = 0.62;
      g.audio?.play?.('drag', { volume: 0.45 });
      g.effects?.spawnBurst?.(npc.x, 0.25, npc.z, '#6a5f58', 2, 0.6);
    }
    // Target dialogue while being dragged.
    npc.dragVoiceT = (npc.dragVoiceT ?? 3.0) - dt;
    if (npc.dragVoiceT <= 0) {
      npc.dragVoiceT = 6.5 + Math.random() * 2;
      const lines = npc.target?.dragged || [];
      if (lines.length) this.say(npc.name, lines[(npc._dv = ((npc._dv || 0) + 1)) % lines.length], 3.4);
    }
    // Struggling: a tired hunter loses their grip.
    if (p.stamina <= 0.5 && Math.abs(p.speed) > 0.3) {
      npc.escapeT += dt;
      if (npc.escapeT > 1.1) {
        npc.escapeT = 0;
        this._releaseDrag(`${npc.name} twists free while you are out of breath.`);
      }
    } else {
      npc.escapeT = Math.max(0, npc.escapeT - dt * 0.5);
    }
  }

  _stopDragFlags() {
    const p = this.game.player;
    if (p) {
      p.dragSlow = 1;
      if (p.char.animator) p.char.animator.dragging = false;
    }
  }

  _releaseDrag(msg = '') {
    const npc = this.dragged;
    if (!npc) return;
    if (npc.state === 'dragged') {
      npc.state = 'downed';
      npc.crawlT = 3.0;
      npc.char.setBase?.('downed', { force: true });
    }
    this.dragged = null;
    this._stopDragFlags();
    if (msg) this.toast(msg, 'bad');
  }

  _grabTarget(npc) {
    if (!npc || npc.state !== 'downed') return false;
    const p = this.game.player;
    npc.state = 'dragged';
    npc.escapeT = 0;
    npc.dragVoiceT = 1.4;
    npc.crawlingFor = 0;
    npc.rescueT = 0;
    npc._rescueWarned = false;
    this.dragged = npc;
    if (p.char.animator) p.char.animator.dragging = true;
    npc.char.setBase?.('struggle_drag', { force: true });
    this.game.audio?.play?.('drag', { volume: 0.6 });
    this.toast(`Dragging ${npc.name}. Bring them to their table in the medical bay.`, 'good');
    return true;
  }

  /* ============================== companions ============================== */

  _companionDamage(c) {
    const hero = CHAPTER6_HEROES[c.heroId] || this.hero;
    const base = c.weaponKind === 'ranged' ? 15 : 19;
    return base * hero.stats.damageMult * (1 + this.stacks * 0.06);
  }

  _steerCompanion(c, tx, tz, speed, dt) {
    const w = this.game.world;
    let gx = tx, gz = tz;
    if (dist(c.x, c.z, tx, tz) > 5.5) {
      c.pathTimer = (c.pathTimer || 0) - dt;
      if (c.pathTimer <= 0 || !c.path) {
        c.pathTimer = 0.7;
        c.path = w.path({ x: c.x, z: c.z }, { x: tx, z: tz }, false) || null;
        c.pathIndex = 0;
      }
      if (c.path && c.pathIndex < c.path.length) {
        const pt = c.path[c.pathIndex];
        if (dist(c.x, c.z, pt.x, pt.z) < 0.5) c.pathIndex++;
        else { gx = pt.x; gz = pt.z; }
      }
    } else c.path = null;
    const dx = gx - c.x, dz = gz - c.z;
    const d = Math.hypot(dx, dz) || 1;
    const step = Math.min(speed * dt, d);
    const res = w.moveWithCollision(c.x, c.z, (dx / d) * step, (dz / d) * step, 0.34, false);
    c.x = res.x; c.z = res.z;
    if (dist(c.x, c.z, tx, tz) > 0.6) c.facing = Math.atan2(dx, dz);
    c.char.setAnim?.(speed > 3.4 ? 'run' : 'walk');
    return speed;
  }

  _updateCompanions(dt) {
    const g = this.game;
    const p = g.player;
    const w = g.world;
    for (const c of this.companions) {
      c.attackCd = Math.max(0, c.attackCd - dt);
      if (c.downed) {
        c.downT += dt;
        if (c.downT > 9.0 && p.alive) {
          c.downed = false;
          c.hp = Math.round(c.maxHp * 0.5);
          c.char.setBase?.('respawn', { force: true });
          c.char.setAnim?.('idle');
          this.toast(`${c.hero.name} gets back up.`, 'good');
        } else {
          c.char.speed = 0;
          c.char.update(dt);
          continue;
        }
      }
      if (c.swingT > 0) {
        c.swingT -= dt;
        if (!c.hitApplied && c.swingT <= 0.18) {
          c.hitApplied = true;
          const tgt = c.swingTarget;
          if (tgt && !['downed', 'dragged', 'table', 'secured'].includes(tgt.state)) {
            this._damageNpc(tgt, this._companionDamage(c), { from: c, ranged: c.weaponKind === 'ranged' });
          }
        }
      }
      // Pick the nearest hostile defender. While the hero drags a target, cover them first.
      let best = null, bd = 9.5;
      for (const npc of this.npcs) {
        if (['downed', 'dragged', 'table', 'secured', 'plead', 'cower'].includes(npc.state)) continue;
        if (npc.state === 'guard') continue; // quiet room: leave it alone
        if (npc.state === 'flee' && dist(npc.x, npc.z, p.x, p.z) > 7) continue;
        const d = dist(npc.x, npc.z, c.x, c.z);
        if (d > bd) continue;
        if (d > 2.2 && !w.lineOfSight(c.x, c.z, npc.x, npc.z)) continue;
        bd = d; best = npc;
      }
      let moveSpeed = 0;
      if (best) {
        const dx = best.x - c.x, dz = best.z - c.z;
        const d = Math.hypot(dx, dz) || 1;
        c.facing = Math.atan2(dx, dz);
        if (d > c.range) moveSpeed = this._steerCompanion(c, best.x, best.z, c.speed, dt);
        else if (c.attackCd <= 0 && c.swingT <= 0) {
          c.attackCd = c.weaponKind === 'ranged' ? 1.15 : 0.95;
          c.swingT = c.weaponKind === 'ranged' ? 0.3 : 0.42;
          c.hitApplied = false;
          c.swingTarget = best;
          c.char.trigger?.(c.attackAnim, { force: true });
          if (c.weaponKind === 'ranged') {
            g.audio?.play?.('gunshot', { volume: 0.3 });
            g.effects?.tracer?.(c.x, 1.2, c.z, best.x, 1.2, best.z, '#ffd27a');
          }
        }
        if (moveSpeed <= 0) { c.char.speed = 0; c.char.setAnim?.('idle'); }
      } else {
        // Formation behind and beside the hero.
        const side = c.followIdx === 0 ? -1 : c.followIdx === 1 ? 1 : 0;
        const back = c.followIdx === 2 ? 2.7 : 1.9;
        const tx = p.x - Math.sin(p.facing) * back + Math.cos(p.facing) * side * 1.1;
        const tz = p.z - Math.cos(p.facing) * back - Math.sin(p.facing) * side * 1.1;
        if (dist(c.x, c.z, tx, tz) > 0.75) moveSpeed = this._steerCompanion(c, tx, tz, c.speed, dt);
        else { c.char.speed = 0; c.char.setAnim?.(c.weaponKind === 'ranged' ? 'idle' : 'idle'); }
      }
      c.char.speed = moveSpeed;
      c.char.update(dt);
      c.char.consumeEvents?.();
    }
  }

  /* ============================ table sequences ============================ */

  _placeOnTable(npc, rec) {
    const p = this.game.player;
    const table = rec.table;
    this.dragged = null;
    this._stopDragFlags();
    // Stand the hero beside the table and start the bay sequence.
    p.x = table.x - 1.0; p.z = table.z; p.facing = Math.PI / 2;
    p.mesh.position.set(p.x, 0, p.z);
    p.frozen = true; p.lockAnim = true;
    p.char.setBase?.('table_activate', { force: true });
    npc.state = 'table';
    npc.x = table.x; npc.z = table.z; npc.facing = 0;
    // Lay the character on the table: the group is tipped back so feet sit at +z and the head at -z.
    npc.mesh.position.set(table.x, table.topY + 0.12, table.z + 0.85);
    npc.mesh.rotation.set(-Math.PI / 2, 0, 0);
    npc.mesh.visible = true;
    npc.char.resetDeath?.();
    npc.char.setBase?.('strapped', { force: true });
    table.state = 'sequence';
    table.t = 0;
    table.stepIdx = 0;
    this.tableSeq = table;
    this.game.audio?.play?.('tableLock', { volume: 0.8 });
    this.toast(`${npc.name} is on the table. Hold them down!`, 'bad');
  }

  _updateTables(dt) {
    const g = this.game;
    for (const table of this.tables) {
      if (table.state !== 'sequence') continue;
      const rec = this.targets[table.targetId];
      const npc = rec?.npc;
      if (!npc) { table.state = 'idle'; continue; }
      table.t += dt;
      while (table.stepIdx < CHAPTER6_TABLE_SEQUENCE.length && CHAPTER6_TABLE_SEQUENCE[table.stepIdx].t <= table.t) {
        this._tableStep(table, rec, npc, CHAPTER6_TABLE_SEQUENCE[table.stepIdx]);
        table.stepIdx++;
      }
      if (table.t > 3.6 && table.t < 8.4) {
        table.fxT = (table.fxT || 0) - dt;
        if (table.fxT <= 0) {
          table.fxT = 0.22;
          g.effects?.spawnBurst?.(table.x + (Math.random() - 0.5) * 0.6, table.topY + 0.2 + Math.random() * 0.5, table.z + (Math.random() - 0.5) * 1.4, Math.random() < 0.5 ? table.accent : '#8fe8ff', 3, 1.3);
        }
      }
      if (table.t >= CHAPTER6_TABLE_SEQUENCE_DURATION) this._finishTable(table, rec, npc);
    }
  }

  _tableStep(table, rec, npc, step) {
    const g = this.game;
    const t = rec.def;
    if (step.kind === 'place') {
      this.say(t.name, t.table[0], 3.2);
    } else if (step.kind === 'struggle') {
      npc.char.trigger?.('break_free', { force: true });
      g.effects?.spawnBurst?.(table.x, table.topY + 0.2, table.z, '#c8382f', 6, 1.2);
    } else if (step.kind === 'strap') {
      g.audio?.play?.('tableLock', { volume: 0.7 });
      g.effects?.spawnBurst?.(table.x, table.topY + 0.1, table.z, table.accent, 8, 1.4);
    } else if (step.kind === 'activate') {
      table.active = true;
      g.audio?.play?.('cursePulse', { volume: 0.8 });
      g.shake?.(0.22);
    } else if (step.kind === 'glow') {
      this.say(t.name, t.table[1] || t.table[0], 3.4);
    } else if (step.kind === 'curse') {
      this.toast(`Wayne's curse reaches ${t.name}.`, 'bad');
    } else if (step.kind === 'dust') {
      npc.char.trigger?.('dust', { force: true });
      g.audio?.play?.('ash', { volume: 0.8 });
      for (let i = 0; i < 4; i++) g.effects?.spawnBurst?.(table.x + (Math.random() - 0.5) * 0.5, table.topY + 0.3 + i * 0.35, table.z + (Math.random() - 0.5) * 1.4, ASH_COLORS[i % ASH_COLORS.length], 6, 1.8);
    }
  }

  _finishTable(table, rec, npc) {
    const g = this.game;
    table.state = 'secured';
    table.active = true;
    table.glow = 0.55;
    rec.secured = true;
    npc.state = 'secured';
    npc.mesh.visible = false;
    const r = chapter6SecureTarget(this.saved.targets, table.targetId);
    this.saved.targets = r.targets;
    this.tableSeq = null;
    g.effects?.spawnBurst?.(table.x, 1.6, table.z, '#cfc8bd', 22, 2.4);
    this.toast(`${rec.def.name} is secured (${r.secured}/${this.targetOrder.length}). ${rec.def.secured}`, 'good');
    this.say(this.hero.name, this.hero.dialogue.secured, 3.2);
    // The hero steps back from the table.
    const p = g.player;
    if (p) {
      p.frozen = false; p.lockAnim = false;
      p.char.setBase?.('idle', { force: true });
      p.char.setAnim?.('idle');
    }
    g.save?.save?.();
    this._hudDirty = true;
  }

  /* =============================== bay effects =============================== */

  _updateBayFx(dt) {
    const t = this.time;
    const active = this.tables.filter((tb) => tb.active).length;
    const pulse = this.bayFx.pulse || 0;
    // Flickering red emergency lights.
    for (const L of this.bayFx.lights) {
      const f = 0.72 + 0.28 * Math.abs(Math.sin(t * (4.2 + (L.phase % 3)) + L.phase));
      L.light.intensity = L.base * f * (0.9 + active * 0.12);
    }
    // Cursed machinery cores pulse stronger with every active table.
    for (const m of this.bayFx.machines) {
      const v = m.base + active * 0.55 + pulse * 2.2 + Math.sin(t * (2.2 + pulse * 5)) * 0.25;
      for (const cm of m.cores) cm.emissiveIntensity = Math.max(0.1, v);
    }
    if (this.bayFx.sigil) this.bayFx.sigil.material.emissiveIntensity = 0.7 + active * 0.35 + pulse * 2.2 + Math.sin(t * 2.6) * 0.2;
    // Tables.
    for (const table of this.tables) {
      const target = table.state === 'secured' ? 0.55 : table.active ? 1 : 0.22;
      const wob = table.active ? (0.08 * Math.sin(t * 6 + table.index)) + pulse * 0.4 * Math.sin(t * 9 + table.index) : 0;
      table.glow = damp(5, dt) >= 1 ? target : table.glow + (target - table.glow) * damp(4, dt);
      table.light.intensity = Math.max(0, table.glow * 2.2 + wob);
      table.sigilMat.emissiveIntensity = 0.35 + (table.glow + (table.state === 'secured' ? 0.5 : 0.1)) * 1.6 + wob;
      table.stripMat.emissiveIntensity = 0.3 + table.glow * 1.2 + wob;
      table.buckleMat.emissiveIntensity = 0.4 + table.glow * 1.3 + wob;
      table.bulbMat.emissiveIntensity = 0.4 + table.glow * 2.2;
      table.beamMat.opacity = table.active ? Math.max(0, (0.1 + 0.06 * Math.sin(t * 3.4 + table.index)) + pulse * 0.16) : 0;
    }
    // Barricades shake when hit.
    for (const id of this.targetOrder) {
      const room = this.targets[id]?.room;
      const mesh = room?.chapter6?.barricadeMesh;
      if (mesh && mesh.userData.shake > 0) {
        mesh.userData.shake = Math.max(0, mesh.userData.shake - dt);
        mesh.position.x = room.door.x + Math.sin(t * 70) * 0.035 * mesh.userData.shake;
      }
    }
  }

  /* ============================= final cutscene ============================= */

  _startFinalCutscene() {
    if (this.phase === 'cutscene' || !chapter6AllSecured(this._securedMap())) return;
    const g = this.game;
    const p = g.player;
    this.phase = 'cutscene';
    this.cutscene = { t: 0, idx: 0, pulse: 0, ashOn: false, waiting: false, finished: false, autoFinishAt: Infinity };
    if (this.dragged) this._releaseDrag('');
    if (this.busy) this._endBusy(false);
    p.frozen = true; p.lockAnim = true;
    p.dragging = false;
    if (p.char.animator) p.char.animator.dragging = false;
    p.attacking = 0;
    g.audio?.setTension?.(0);
    g.ui?.prompt?.(null);
    this._hudDirty = true;
  }

  _gatherForCutscene() {
    const g = this.game;
    const p = g.player;
    const cx = this.bay.x1 - 4.6;
    const cz = this.bay.cz;
    const slots = [
      { id: 'wayne', dx: 0, dz: 0 },
      { id: 'tiff', dx: 0.4, dz: -1.6 },
      { id: 'jess', dx: 0.4, dz: 1.6 },
      { id: 'shawn', dx: -0.5, dz: 3.1 }
    ];
    for (const s of slots) {
      const x = clamp(cx + s.dx, this.bay.x0 + 1.5, this.bay.x1 - 1.5);
      const z = clamp(cz + s.dz, this.bay.z0 + 1.5, this.bay.z1 - 1.5);
      if (s.id === this.heroId) {
        p.x = x; p.z = z; p.facing = Math.PI / 2;
        p.mesh.position.set(x, 0, z);
        p.char.setBase?.('victory_group', { force: true });
      } else {
        const c = this.companions.find((k) => k.heroId === s.id);
        if (!c) continue;
        c.downed = false;
        c.x = x; c.z = z; c.facing = Math.PI / 2;
        c.mesh.position.set(x, 0, z);
        c.mesh.visible = true;
        c.char.setBase?.('victory_group', { force: true });
      }
    }
  }

  _updateCutscene(dt) {
    const cs = this.cutscene;
    if (!cs) return;
    const g = this.game;
    cs.t += dt;
    while (cs.idx < CHAPTER6_CUTSCENE.length && CHAPTER6_CUTSCENE[cs.idx].t <= cs.t) {
      const step = CHAPTER6_CUTSCENE[cs.idx];
      cs.idx++;
      if (step.kind === 'silence') {
        g.ui?.chapter6Cutscene?.(step.text || '');
      } else if (step.kind === 'gather') {
        this._gatherForCutscene();
        g.ui?.chapter6Cutscene?.(step.text || '');
      } else if (step.kind === 'tables') {
        for (const table of this.tables) { table.active = true; table.state = 'active'; }
        g.audio?.play?.('cursePulse', { volume: 0.8 });
        g.ui?.chapter6Cutscene?.(step.text || '');
      } else if (step.kind === 'pulse') {
        cs.pulse = 1;
        g.audio?.play?.('cursePulse', { volume: 0.9 });
        g.ui?.chapter6Cutscene?.(step.text || '');
      } else if (step.kind === 'dust') {
        cs.ashOn = true;
        g.audio?.play?.('ash', { volume: 0.9 });
        g.ui?.chapter6Cutscene?.(step.text || '');
      } else if (step.kind === 'shutdown') {
        cs.pulse = 0;
        cs.ashOn = false;
        for (const table of this.tables) { table.active = false; table.state = 'secured'; }
        g.ui?.chapter6Cutscene?.(step.text || '');
      } else if (step.kind === 'look') {
        g.ui?.chapter6Cutscene?.(step.text || '');
        const p = g.player;
        if (this.heroId === 'wayne') p.char.trigger?.('talk', { force: true });
        else {
          const wc = this.companions.find((k) => k.heroId === 'wayne');
          wc?.char.trigger?.('talk', { force: true });
        }
      } else if (step.kind === 'line') {
        g.ui?.chapter6Cutscene?.('');
        this.say(step.who || 'Wayne', step.text, 2.8);
      } else if (step.kind === 'fade') {
        g.ui?.chapter6Dialogue?.('', '', 0.1);
        g.ui?.chapter6Fade?.(true);
      } else if (step.kind === 'title') {
        cs.waiting = true;
        cs.autoFinishAt = cs.t + 5;
        const data = {
          title: 'CHAPTER 6 COMPLETE', name: CHAPTER6_TITLE, badge: 'SECRET ENDING UNLOCKED',
          stats: [
            ['Hunters', CHAPTER6_HERO_ORDER.map((h) => CHAPTER6_HEROES[h].name).join(', ')],
            ['Targets secured', `${this.targetOrder.length} / ${this.targetOrder.length}`],
            ['Curse stacks', `${this.stacks}`],
            ['Time', `${Math.floor(this.time / 60)}m ${Math.floor(this.time % 60)}s`]
          ]
        };
        if (g.ui?.chapter6Complete) g.ui.chapter6Complete(data, () => this._finishChapter6());
      }
    }
    // Supernatural light fills the bay while the machinery pulses.
    const big = this.bayFx.bigLight;
    this.bayFx.pulse = cs.pulse;
    if (big) {
      big.intensity = damp(1.5, dt) >= 1 ? cs.pulse * 7 : big.intensity + ((cs.pulse ? 7 : 0) - big.intensity) * damp(1.6, dt);
    }
    if (cs.ashOn) {
      cs.ashT = (cs.ashT || 0) - dt;
      if (cs.ashT <= 0) {
        cs.ashT = 0.13;
        const table = this.tables[cs.ashIdx = ((cs.ashIdx || 0) + 1) % this.tables.length];
        g.effects?.spawnBurst?.(table.x + (Math.random() - 0.5) * 0.7, table.topY + 0.3 + Math.random() * 0.8, table.z + (Math.random() - 0.5) * 1.6, ASH_COLORS[(cs.ashIdx + 1) % ASH_COLORS.length], 4, 1.6 + Math.random() * 1.2);
      }
    }
    if (cs.waiting && !cs.finished && cs.t >= cs.autoFinishAt) {
      cs.finished = true;
      this._finishChapter6();
    }
  }

  _finishChapter6() {
    if (this._finished) return;
    this._finished = true;
    const g = this.game;
    const c6 = this.saved;
    c6.completed = true;
    c6.finalSeen = true;
    const secs = Math.round(this.time);
    c6.bestTime = c6.bestTime ? Math.min(c6.bestTime, secs) : secs;
    g.save?.save?.();
    g.ui?.hideChapter6Complete?.();
    g.ui?.chapter6Cutscene?.('');
    g.ui?.chapter6Fade?.(false);
    g.endMatch?.(true, `CHAPTER 6 COMPLETE — ${CHAPTER6_TITLE}. SECRET ENDING UNLOCKED. Curse stacks: ${this.stacks}. Time: ${secs}s.`);
  }

  /* ========================= death + curse respawn ========================= */

  onPlayerDeath() {
    if (this.phase === 'dead' || this.phase === 'cutscene' || this.phase === 'finished') return;
    this.phase = 'dead';
    this.deathT = 0;
    this._deathStep = 0;
    if (this.dragged) this._releaseDrag('');
    if (this.busy) this._endBusy(false);
    this.game.audio?.play?.('death', { volume: 0.9 });
    this.game.audio?.setTension?.(0.9);
    this.toast('You fell. The medical bay calls you back...', 'bad');
    this._hudDirty = true;
  }

  _updateDeath(dt) {
    const g = this.game;
    this.deathT += dt;
    if (this._deathStep === 0 && this.deathT >= 1.6) {
      this._deathStep = 1;
      // Every death feeds the curse: one permanent stack, saved at once.
      this.stacks += 1;
      this.saved.curses = this.stacks;
      g.save?.save?.();
      g.ui?.chapter6Fade?.(true, 'THE BAY CALLS YOU BACK', `THE CURSE GROWS · CURSE STACK ${this.stacks}`);
      g.audio?.play?.('cursePulse', { volume: 0.7 });
    }
    if (this._deathStep === 1 && this.deathT >= 3.6) {
      this._deathStep = 2;
      this._respawnPlayer();
      g.ui?.chapter6Fade?.(false);
      this.phase = 'hunt';
    }
  }

  _respawnPlayer() {
    const g = this.game;
    const p = g.player;
    this.stats = chapter6HeroStats(this.heroId, this.stacks);
    p.alive = true;
    p.maxHp = this.stats.maxHp;
    p.hp = p.maxHp;
    p.maxStamina = this.stats.maxStamina;
    p.stamina = p.maxStamina;
    p.damageMult = this.stats.damageMult;
    p.armor = this.stats.armor;
    p.curseStaminaRegen = this.stats.staminaRegen;
    p.invuln = 2.5;
    p.limpT = 0;
    p.attacking = 0;
    p.attackCd = 0;
    p.frozen = false;
    p.lockAnim = false;
    p.dragSlow = 1;
    const spot = g.world.nearestOpen(this.bay.cx - 1.0, this.bay.cz);
    p.x = spot.x; p.z = spot.z;
    p.mesh.position.set(p.x, 0, p.z);
    p.char.resetDeath?.();
    p.char.setBase?.('respawn', { force: true });
    p.char.setAnim?.('idle');
    for (const c of this.companions) {
      c.downed = false;
      c.hp = c.maxHp;
      c.downT = 0;
      c.char.setAnim?.('idle');
      const s = g.world.nearestOpen(p.x + (Math.random() - 0.5) * 2.2, p.z + (Math.random() - 0.5) * 2.2);
      c.x = s.x; c.z = s.z;
    }
    for (const npc of this.npcs) if (npc.state === 'alert') npc.attackCd = 1.2;
    g.audio?.setTension?.(0.35);
    this.say(this.hero.name, this.hero.dialogue.revive, 4.0);
    this.toast(`Curse stack ${this.stacks}: +${Math.round((this.stats.damageMult - 1) * 100)}% damage, +${Math.round((this.stats.hpMult - 1) * 100)}% health, ${Math.round(this.stats.resist * 100)}% resistance, stronger specials.`, 'good');
    this._hudDirty = true;
  }

  /* ============================ timed interactions ============================ */

  _startBusy(kind, dur, anim, data = {}) {
    const p = this.game.player;
    if (this.busy || this.phase !== 'hunt' || !p?.alive) return false;
    this.busy = { kind, t: 0, dur, ...data };
    p.frozen = true;
    p.lockAnim = true;
    p.attacking = 0;
    if (anim) p.char.setBase?.(anim, { force: true });
    return true;
  }

  _updateBusy(dt) {
    const b = this.busy;
    if (!b) return;
    if (!this.game.player?.alive) { this._endBusy(false); return; }
    b.t += dt;
    if (b.t >= b.dur) this._endBusy(true);
  }

  _endBusy(complete) {
    const b = this.busy;
    this.busy = null;
    const g = this.game;
    const p = g.player;
    if (p) {
      p.frozen = false;
      p.lockAnim = false;
      p.char.setBase?.('idle', { force: true });
      p.char.setAnim?.('idle');
    }
    if (!complete || !b) return;
    if (b.kind === 'unlock') {
      this._unlockDoor(b.rec);
    } else if (b.kind === 'disarm') {
      b.trap.armed = false;
      b.trap.spent = true;
      b.trap.triggerCd = 99;
      b.trap.ringMat.emissiveIntensity = 0.08;
      g.audio?.play?.('click', { volume: 0.6 });
      this.toast('Trap disarmed.', 'good');
    } else if (b.kind === 'search') {
      b.note.taken = true;
      b.note.paperMat.emissiveIntensity = 0.05;
      g.audio?.play?.('collect', { volume: 0.7 });
      this.toast(`${b.note.title}: ${b.note.text}`, 'good');
      g.caption?.(b.note.text);
      this.lore = [...(this.lore || []), b.note.title];
    } else if (b.kind === 'restrain') {
      this._downTarget(b.npc, true);
    } else if (b.kind === 'revive') {
      const c = b.comp;
      c.downed = false;
      c.hp = Math.round(c.maxHp * 0.6);
      c.downT = 0;
      c.char.setAnim?.('idle');
      g.effects?.spawnBurst?.(c.x, 1.2, c.z, '#8fe8ff', 14, 2);
      g.audio?.play?.('ability', { volume: 0.5 });
      this.toast(`${c.hero.name} is back on their feet.`, 'good');
    }
    this._hudDirty = true;
  }

  _busyLabel() {
    const b = this.busy;
    if (!b) return '';
    const names = { unlock: 'Unlocking door', disarm: 'Disarming trap', search: 'Searching room', restrain: 'Restraining target', revive: 'Reviving hunter' };
    return `${names[b.kind] || 'Working'}… ${Math.round((b.t / b.dur) * 100)}%`;
  }

  _tableStepLabel(table) {
    let text = '';
    for (const s of CHAPTER6_TABLE_SEQUENCE) if (s.t <= table.t && s.text) text = s.text;
    return text;
  }

  /* ============================ target capturing ============================ */

  _damageNpc(npc, dmg, opts = {}) {
    if (!npc || ['downed', 'dragged', 'table', 'secured'].includes(npc.state)) return 0;
    const d = Math.max(0, Number(dmg) || 0);
    npc.hp = Math.max(0, npc.hp - d);
    npc.hitT = 0.3;
    const from = opts.from;
    const ang = from ? Math.atan2(from.x - npc.x, from.z - npc.z) - npc.facing : 0;
    const parts = ['torso', 'arm', 'leg', 'shoulder'];
    npc.char.hurt?.(ang, parts[Math.floor(Math.random() * parts.length)]);
    this.game.effects?.spawnBurst?.(npc.x, 1.25, npc.z, '#ff7a5c', 7, 1.5);
    this.game.audio?.play?.('meleeHit', { volume: 0.35 });
    const rec = npc.isTarget ? this.targets[npc.id] : this.targets[npc.ownerTargetId];
    if (rec?.room?.chapter6 && !rec.room.chapter6.entered) {
      rec.room.chapter6.entered = true;
      this._alertRoom(rec);
    }
    if (npc.hp <= 0) {
      if (npc.isTarget) this._downTarget(npc);
      else this._downGuard(npc);
    }
    this._hudDirty = true;
    return d;
  }

  /** A defender helps the downed target back up: 30% health, back to their room behaviour. */
  _rescueTarget(npc) {
    const rec = this.targets[npc.id];
    if (!rec || npc.state !== 'downed' || this.dragged === npc) return false;
    npc.hp = Math.max(1, Math.round(npc.maxHp * 0.3));
    npc.rescueT = 0;
    npc._rescueWarned = false;
    npc.crawlingFor = 0;
    const behavior = npc.target?.behavior;
    if (behavior === 'fight') { npc.state = 'attack'; npc.char.setBase?.('idle', { force: true }); }
    else if (behavior === 'flee') { npc.state = 'flee'; npc.char.setAnim?.('idle'); }
    else { npc.state = 'cower'; npc.char.setBase?.('fear', { force: true }); }
    npc.voiceT = 2.5;
    this.game.effects?.spawnBurst?.(npc.x, 1.0, npc.z, '#ffd27a', 10, 1.8);
    this.game.audio?.play?.('ability', { volume: 0.4 });
    this.toast(`${npc.name} is back on their feet! Down the defender or grab the target fast.`, 'bad');
    this._hudDirty = true;
    return true;
  }

  _downTarget(npc, restrained = false) {
    if (!npc || npc.state === 'downed' || npc.state === 'secured') return;
    npc.state = 'downed';
    npc.hp = 0;
    npc.crawlT = 3.5;
    npc.crawlingFor = 0;
    npc.rescueT = 0;
    npc._rescueWarned = false;
    npc.char.setBase?.('downed', { force: true });
    this.game.audio?.play?.('hurt', { volume: 0.7 });
    this.game.effects?.spawnBurst?.(npc.x, 1.1, npc.z, '#ffd27a', 10, 1.8);
    this.toast(`${npc.name} is ${restrained ? 'restrained' : 'downed'}. Press USE next to them to grab and drag them to the medical bay.`, 'good');
    this._hudDirty = true;
  }

  _downGuard(npc) {
    if (!npc) return;
    npc.state = 'downed';
    npc.hp = 0;
    npc.char.setBase?.('downed', { force: true });
    this.game.audio?.play?.('hurt', { volume: 0.5 });
    this.game.effects?.spawnBurst?.(npc.x, 1.1, npc.z, '#c8382f', 10, 1.8);
  }

  _hitBarricade(rec, dmg) {
    const room = rec?.room;
    const c6 = room?.chapter6;
    if (!c6 || c6.barricadeBroken) return;
    c6.barricadeHp = Math.max(0, c6.barricadeHp - dmg);
    if (c6.barricadeMesh) c6.barricadeMesh.userData.shake = 0.28;
    this.game.audio?.play?.('doorHit', { volume: 0.8 });
    this.game.effects?.spawnBurst?.(room.door.x, 1.2, room.door.z, '#c9a36a', 7, 1.5);
    if (c6.barricadeHp <= 0) this._breakBarricade(rec);
    else this.toast(`${rec.def.name}'s barricade: ${Math.round(c6.barricadeHp)} / ${c6.barricadeMax}`, '');
    this._hudDirty = true;
  }

  /* ============================ player combat ============================ */

  onPlayerAttack(p) {
    if (this.phase !== 'hunt' || !p) return true;
    if (this.dragged) { this.toast('Your hands are full. Let go with USE first.', 'bad'); return true; }
    if (this.busy || p.frozen) return true;
    const g = this.game;
    const w = p.weaponDef || {};
    const gun = w.kind === 'gun';
    const reach = gun ? Math.min(16, w.range || 12) : (w.reach || 2.4) + 0.7;
    const cone = gun ? (w.cone || 0.3) + 0.12 : 1.35;
    const inCone = (x, z) => {
      const ang = Math.atan2(x - p.x, z - p.z);
      return Math.abs(((ang - p.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI) <= cone;
    };
    const stats = this.stats || chapter6HeroStats(this.heroId, this.stacks);
    const base = gun ? (w.damage || 1) * 12 * stats.rangedMult : (w.damage || 1) * 14 * stats.meleeMult;
    const dmgBase = base * (p.damageMult ?? 1);
    let hitSomething = false;

    // 1) Barricaded doors in front.
    for (const id of this.targetOrder) {
      const rec = this.targets[id];
      const room = rec?.room;
      const c6 = room?.chapter6;
      if (!c6 || c6.barricadeBroken) continue;
      const door = room.door;
      const d = dist(p.x, p.z, door.x, door.z);
      if (d > (gun ? reach : 2.5) || !inCone(door.x, door.z)) continue;
      let dmg = dmgBase * (gun ? 0.55 : 1);
      if (this.heroId === 'tiff') dmg *= 2; // Breaker passive
      this._hitBarricade(rec, dmg);
      if (gun) g.effects?.tracer?.(p.x, 1.2, p.z, door.x, 1.2, door.z, w.color || '#ffd27a');
      return true;
    }

    // 2) Defenders and targets.
    if (gun) {
      let best = null, bd = reach;
      for (const npc of this.npcs) {
        if (['downed', 'dragged', 'table', 'secured'].includes(npc.state)) continue;
        const d = dist(p.x, p.z, npc.x, npc.z);
        if (d > bd || !inCone(npc.x, npc.z)) continue;
        if (!g.world.lineOfSight(p.x, p.z, npc.x, npc.z) && d > 2.0) continue;
        bd = d; best = npc;
      }
      if (best) {
        let dmg = dmgBase;
        if (this.heroId === 'shawn' && best.hp <= best.maxHp * 0.5) dmg *= 1.35; // Marked Debt passive
        this._damageNpc(best, dmg, { from: p, ranged: true });
        g.effects?.tracer?.(p.x, 1.2, p.z, best.x, 1.25, best.z, w.color || '#ffd27a');
        hitSomething = true;
      } else {
        g.effects?.tracer?.(p.x, 1.2, p.z, p.x + Math.sin(p.facing) * reach * 0.7, 1.2, p.z + Math.cos(p.facing) * reach * 0.7, w.color || '#ffd27a');
        g.effects?.spawnBurst?.(p.x + Math.sin(p.facing) * 1.2, 1.1, p.z + Math.cos(p.facing) * 1.2, '#9a948a', 3, 0.9);
      }
    } else {
      let hits = 0;
      for (const npc of this.npcs) {
        if (['downed', 'dragged', 'table', 'secured'].includes(npc.state)) continue;
        if (hits >= 3) break;
        const d = dist(p.x, p.z, npc.x, npc.z);
        if (d > reach || !inCone(npc.x, npc.z)) continue;
        let dmg = dmgBase;
        if (this.heroId === 'shawn' && npc.hp <= npc.maxHp * 0.5) dmg *= 1.35;
        this._damageNpc(npc, dmg, { from: p });
        g.effects?.tracer?.(p.x, 1.2, p.z, npc.x, 1.3, npc.z, w.color || '#f2ede3');
        hitSomething = true;
        hits++;
      }
    }

    // 3) Turrets.
    for (const tur of this.turrets) {
      if (!tur.alive) continue;
      const d = dist(p.x, p.z, tur.x, tur.z);
      if (d > reach + 0.6 || !inCone(tur.x, tur.z)) continue;
      const dmg = dmgBase * (this.heroId === 'tiff' ? 2 : 1);
      this._damageTurret(tur, dmg);
      if (gun) g.effects?.tracer?.(p.x, 1.2, p.z, tur.x, 1.3, tur.z, '#ff5a3a');
      hitSomething = true;
      break;
    }
    // 4) Traps can be smashed too (Tiff's breaker passive applies).
    for (const trap of this.traps) {
      if (!trap.armed) continue;
      const d = dist(p.x, p.z, trap.x, trap.z);
      if (d > reach || !inCone(trap.x, trap.z)) continue;
      trap.armed = false;
      trap.spent = true;
      trap.triggerCd = 99;
      trap.ringMat.emissiveIntensity = 0.08;
      g.effects?.spawnBurst?.(trap.x, 0.3, trap.z, '#8a8f98', 8, 1.4);
      this.toast('Trap smashed.', 'good');
      hitSomething = true;
      break;
    }
    if (!hitSomething) g.effects?.spawnBurst?.(p.x + Math.sin(p.facing) * 1.2, 1.1, p.z + Math.cos(p.facing) * 1.2, '#9a948a', 3, 0.9);
    this._hudDirty = true;
    return true;
  }

  /* ============================ hero special ============================ */

  useSpecial() {
    const g = this.game;
    const p = g.player;
    if (!p?.alive || this.phase !== 'hunt' || this.busy) return false;
    const now = this.time;
    if ((this.specialReadyAt || 0) > now) {
      this.toast(`${this.hero.special.name} is not ready (${Math.ceil((this.specialReadyAt || 0) - now)}s).`, 'bad');
      return false;
    }
    const cd = this.stats?.specialCooldown || this.hero.special.cooldown;
    this.specialReadyAt = now + cd;
    const power = this.stats?.specialPower || 1;
    g.audio?.play?.('cursePulse', { volume: 0.8 });
    this.say(this.hero.name, this.hero.dialogue.special, 2.6);
    const hostile = (npc) => npc && !['downed', 'dragged', 'table', 'secured'].includes(npc.state);
    if (this.heroId === 'wayne') {
      const R = 5.0;
      g.effects?.spawnBurst?.(p.x, 1.2, p.z, '#8fe8ff', 28, R);
      g.shake?.(0.3);
      for (const npc of this.npcs) {
        if (!hostile(npc) || dist(p.x, p.z, npc.x, npc.z) > R) continue;
        this._damageNpc(npc, 55 * power, { from: p, part: 'torso' });
        npc.stunT = Math.max(npc.stunT || 0, 1.5);
      }
      for (const tur of this.turrets) if (tur.alive && dist(p.x, p.z, tur.x, tur.z) <= R) this._damageTurret(tur, 55 * power);
    } else if (this.heroId === 'tiff') {
      const front = { x: p.x + Math.sin(p.facing) * 2.2, z: p.z + Math.cos(p.facing) * 2.2 };
      g.effects?.spawnBurst?.(front.x, 0.6, front.z, '#ffb36a', 26, 4.5);
      g.shake?.(0.55);
      for (const npc of this.npcs) {
        if (!hostile(npc) || dist(front.x, front.z, npc.x, npc.z) > 4.5) continue;
        this._damageNpc(npc, 75 * power, { from: p, part: 'torso' });
        npc.stunT = Math.max(npc.stunT || 0, 0.8);
        const a = Math.atan2(npc.x - p.x, npc.z - p.z);
        const r = g.world.moveWithCollision(npc.x, npc.z, Math.sin(a) * 1.1, Math.cos(a) * 1.1, 0.36, false);
        npc.x = r.x; npc.z = r.z;
      }
      for (const id of this.targetOrder) {
        const rec = this.targets[id];
        const room = rec?.room;
        if (!room?.chapter6 || room.chapter6.barricadeBroken) continue;
        if (dist(front.x, front.z, room.door.x, room.door.z) <= 3.4) this._hitBarricade(rec, 170 * power);
      }
      for (const tur of this.turrets) if (tur.alive && dist(front.x, front.z, tur.x, tur.z) <= 4.5) this._damageTurret(tur, 75 * power);
    } else if (this.heroId === 'jess') {
      p.invincibleUntil = (g.time || 0) + 5.0;
      p.heal(25 * power);
      g.effects?.spawnBurst?.(p.x, 1.2, p.z, '#8fe8ff', 30, 3.0);
      this.toast('GUARDIAN AEGIS: you cannot be hurt for 5 seconds.', 'good');
    } else {
      let best = null, bd = 7.0;
      for (const npc of this.npcs) {
        if (!hostile(npc)) continue;
        const d = dist(p.x, p.z, npc.x, npc.z);
        if (d < bd) { bd = d; best = npc; }
      }
      if (best) {
        g.effects?.tracer?.(p.x, 1.2, p.z, best.x, 1.25, best.z, '#ffd76a');
        g.audio?.play?.('gunshot', { volume: 0.8 });
        this._damageNpc(best, 80 * power, { from: p, part: 'torso' });
        if (best.state !== 'downed') best.stunT = Math.max(best.stunT || 0, 4.0);
      } else {
        this.specialReadyAt = now; // nothing to mark: do not spend the cooldown
        this.toast('No defender in range for Closing Contract.', 'bad');
        this._hudDirty = true;
        return false;
      }
    }
    this._hudDirty = true;
    return true;
  }

  /* ================================ interact ================================ */

  interact() {
    const g = this.game;
    const p = g.player;
    if (!p?.alive || this.phase !== 'hunt') return;
    if (this.busy) return;
    // 1) Dragging: place on the assigned table when close, otherwise let go.
    if (this.dragged) {
      const npc = this.dragged;
      const rec = this.targets[npc.id];
      if (rec?.table && rec.table.state === 'idle' && dist(p.x, p.z, rec.table.x, rec.table.z) < 2.7) { this._placeOnTable(npc, rec); return; }
      this._releaseDrag(`You let go of ${npc.name}.`);
      return;
    }
    // 2) Downed companion: revive.
    for (const c of this.companions) {
      if (c.downed && dist(p.x, p.z, c.x, c.z) < 2.3) { this._startBusy('revive', 1.5, 'revive_other', { comp: c }); return; }
    }
    // 3) Downed target: grab and drag. Defenders stay where they fell.
    let bestNpc = null, bd = 2.4;
    for (const npc of this.npcs) {
      if (!npc.isTarget || npc.state !== 'downed') continue;
      const d = dist(p.x, p.z, npc.x, npc.z);
      if (d < bd) { bd = d; bestNpc = npc; }
    }
    if (bestNpc) { this._grabTarget(bestNpc); return; }
    // 4) Pleading target: restrain them.
    for (const npc of this.npcs) {
      if (!npc.isTarget || npc.state !== 'plead') continue;
      if (dist(p.x, p.z, npc.x, npc.z) < 2.4) { this._startBusy('restrain', 1.2, 'restrain', { npc }); return; }
    }
    // 5) Target room door: unlock once the barricade is down.
    for (const id of this.targetOrder) {
      const rec = this.targets[id];
      const room = rec?.room;
      const c6 = room?.chapter6;
      if (!c6) continue;
      if (dist(p.x, p.z, room.door.x, room.door.z) < 2.8) {
        if (c6.barricadeBroken && !c6.unlocked) { this._startBusy('unlock', 0.9, 'unlock_door', { rec }); return; }
        if (!c6.barricadeBroken && !c6.unlocked) { this.toast(`${rec.def.name}'s barricade is too strong to pull open. Attack it with ATK / SPACE.`, 'bad'); return; }
      }
    }
    // 6) Armed trap: disarm.
    for (const trap of this.traps) {
      if (trap.armed && dist(p.x, p.z, trap.x, trap.z) < 1.8) { this._startBusy('disarm', 1.1, 'set_trap', { trap }); return; }
    }
    // 7) Search spot (personal note).
    for (const note of this.notes) {
      if (!note.taken && dist(p.x, p.z, note.x, note.z) < 2.2) { this._startBusy('search', 1.0, 'search_container', { note }); return; }
    }
    // 8) Tables: remind the player who belongs there.
    for (const table of this.tables) {
      if (dist(p.x, p.z, table.x, table.z) < 2.5) {
        const rec = this.targets[table.targetId];
        this.toast(rec?.secured ? `${rec.def.name} is already secured on this table.` : `This empty table belongs to ${rec?.def?.name || 'a target'}. Bring them here.`, '');
        return;
      }
    }
    this.toast(`${CHAPTER6_OBJECTIVE} (${this.securedCount()}/${this.targetOrder.length} secured)`, '');
  }

  /* ============================== prompt + HUD ============================== */

  _hint() {
    if (this.phase === 'cutscene') return 'The medical bay falls silent.';
    if (this.phase === 'dead') return 'The bay calls you back...';
    if (this.dragged) return `Drag ${this.dragged.name} to the medical bay (east wing).`;
    const s = this.securedCount();
    if (s >= this.targetOrder.length) return 'Every table is full.';
    if (this.busy) return this._busyLabel();
    return `${CHAPTER6_OBJECTIVE} (${s}/${this.targetOrder.length} secured). Break barricades, capture targets, drag them to the east wing.`;
  }

  updatePrompt() {
    const g = this.game;
    const p = g.player;
    const ui = g.ui;
    if (!ui) return;
    if (!p?.alive || this.phase !== 'hunt') { ui.prompt(null); ui.setHint(this._hint()); return; }
    if (this.busy) { ui.prompt(null); ui.setHint(this._busyLabel()); return; }
    if (this.dragged) {
      const npc = this.dragged;
      const rec = this.targets[npc.id];
      if (rec?.table && rec.table.state === 'idle' && dist(p.x, p.z, rec.table.x, rec.table.z) < 2.7) {
        ui.prompt(`Place ${npc.name} on their table`, 'E');
      } else {
        ui.prompt(`Let go of ${npc.name}`, 'E');
      }
      ui.setHint(this._hint());
      return;
    }
    for (const c of this.companions) {
      if (c.downed && dist(p.x, p.z, c.x, c.z) < 2.3) { ui.prompt(`Revive ${c.hero.name}`, 'E'); ui.setHint('Use next to a downed hunter to revive them.'); return; }
    }
    let bd = 2.4, best = null;
    for (const npc of this.npcs) {
      if (!npc.isTarget || npc.state !== 'downed') continue;
      const d = dist(p.x, p.z, npc.x, npc.z);
      if (d < bd) { bd = d; best = npc; }
    }
    if (best) { ui.prompt(`Grab ${best.name}`, 'E'); ui.setHint('Drag them to their table in the medical bay (east wing).'); return; }
    for (const npc of this.npcs) {
      if (npc.isTarget && npc.state === 'plead' && dist(p.x, p.z, npc.x, npc.z) < 2.4) {
        ui.prompt(`Restrain ${npc.name}`, 'E');
        ui.setHint('They have given up. Restrain them, then drag them to the bay.');
        return;
      }
    }
    for (const id of this.targetOrder) {
      const rec = this.targets[id];
      const room = rec?.room;
      if (!room?.chapter6 || dist(p.x, p.z, room.door.x, room.door.z) >= 2.8) continue;
      if (!room.chapter6.barricadeBroken) { ui.prompt(`${rec.def.name}'s barricade — ATTACK it`, 'SPACE'); ui.setHint('Break the barricade with ATK, then unlock the door with USE.'); return; }
      if (!room.chapter6.unlocked) { ui.prompt('Unlock the door', 'E'); ui.setHint('The barricade is down. Unlock the door to enter.'); return; }
    }
    for (const trap of this.traps) {
      if (trap.armed && dist(p.x, p.z, trap.x, trap.z) < 1.8) { ui.prompt('Disarm trap', 'E'); ui.setHint('Traps hurt when you step on them. Disarm them first.'); return; }
    }
    for (const note of this.notes) {
      if (!note.taken && dist(p.x, p.z, note.x, note.z) < 2.2) { ui.prompt('Search room', 'E'); ui.setHint('Search rooms for notes and lore.'); return; }
    }
    ui.prompt(null);
    ui.setHint(this._hint());
  }

  _targetStatus(id) {
    const rec = this.targets[id];
    if (!rec) return 'unknown';
    if (rec.secured) return 'secured';
    const npc = rec.npc;
    if (npc) {
      if (npc.state === 'downed') return 'downed';
      if (npc.state === 'dragged') return 'dragged';
      if (npc.state === 'table') return 'table';
      if (npc.state === 'plead') return 'plead';
      if (npc.state === 'cower') return 'hiding';
      if (rec.room?.chapter6?.entered) return 'alert';
    }
    if (rec.room?.chapter6?.barricadeBroken) return 'open';
    return 'quiet';
  }

  _refreshHud() {
    const ui = this.game.ui;
    if (!ui?.refreshChapter6Hud) return;
    const table = this.tableSeq?.state === 'sequence' ? this.tableSeq : null;
    ui.refreshChapter6Hud({
      heroName: this.hero.name, heroRole: this.hero.role,
      phase: this.phase,
      objective: CHAPTER6_OBJECTIVE,
      secured: this.securedCount(), total: this.targetOrder.length,
      targets: CHAPTER6_TARGETS.map((t) => ({ name: t.name, role: t.role, accent: t.accent, status: this._targetStatus(t.id) })),
      stacks: this.stacks,
      hpMult: this.stats?.hpMult || 1, dmgMult: this.stats?.damageMult || 1, resist: this.stats?.resist || 0,
      dragging: this.dragged ? this.dragged.name : null,
      dragStrain: this.dragged ? clamp((this.dragged.escapeT || 0) / 1.1, 0, 1) : 0,
      specialName: this.hero.special.name, specialDesc: this.hero.special.desc,
      specialCd: Math.max(0, (this.specialReadyAt || 0) - this.time),
      specialMax: this.stats?.specialCooldown || this.hero.special.cooldown,
      busy: this.busy ? this._busyLabel() : null,
      busyPct: this.busy ? clamp(this.busy.t / this.busy.dur, 0, 1) : 0,
      table: table ? {
        target: this.targets[table.targetId]?.def?.name || '',
        pct: clamp(table.t / CHAPTER6_TABLE_SEQUENCE_DURATION, 0, 1),
        label: this._tableStepLabel(table)
      } : null,
      hint: this._hint()
    });
  }

  _syncMeshes(dt) {
    const k = damp(14, dt);
    for (const npc of this.npcs) {
      const m = npc.mesh;
      if (!m || npc.state === 'table' || npc.state === 'secured') continue;
      m.position.x += (npc.x - m.position.x) * k;
      m.position.z += (npc.z - m.position.z) * k;
      m.position.y = 0;
      let diff = ((npc.facing - m.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      m.rotation.y += diff * damp(12, dt);
    }
    for (const c of this.companions) {
      const m = c.mesh;
      if (!m) continue;
      m.position.x += (c.x - m.position.x) * k;
      m.position.z += (c.z - m.position.z) * k;
      m.position.y = 0;
      let diff = ((c.facing - m.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      m.rotation.y += diff * damp(12, dt);
    }
  }

  dispose() {
    this._group.removeFromParent?.();
    for (const npc of this.npcs) npc.mesh?.removeFromParent?.();
    for (const c of this.companions) c.mesh?.removeFromParent?.();
    this.npcs = [];
    this.companions = [];
    this.traps = [];
    this.turrets = [];
    this.tables = [];
    this.notes = [];
    this.dragged = null;
    this.tableSeq = null;
    this.cutscene = null;
    this.game.ui?.stopChapter6?.();
  }
}
