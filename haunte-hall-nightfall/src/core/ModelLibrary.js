/**
 * ModelLibrary.js — loads the imported GLB asset library.
 *
 * Files live under /assets/models/<type>/ (characters, military, buildings,
 * creatures, environment, weather, resources, materials). Core models are
 * preloaded once at boot; library-only models load on demand. Every builder in
 * Assets.js falls back to the old procedural art when a model is missing.
 *
 * Each get() returns a fresh clone wrapped in an outer Group, so callers can
 * call fit()/tint() on it and then position the outer group freely.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { appUrl } from './paths.js';
import { GOTHIC_ASSETS } from '../data/gothicAssets.js';

const BASE = appUrl('assets/models/');
const gltfLoader = new GLTFLoader();
// Compressed models use the Meshopt format (KHR_meshopt_compression).
gltfLoader.setMeshoptDecoder(MeshoptDecoder);

// [key, path, options] — core models load at boot (about 15 MB).
const CORE = [
  // characters (survivors) — one real figure per role (Step 2)
  ['char:mara', 'characters/survivor_mara.glb'],
  ['char:ivo', 'characters/survivor_ivo.glb'],
  ['char:sable', 'characters/survivor_sable.glb'],
  ['char:juno', 'characters/survivor_juno.glb'],
  ['char:theo', 'characters/survivor_theo.glb'],
  ['char:vera', 'characters/survivor_vera.glb'],
  ['char:bram', 'characters/survivor_bram.glb'],
  ['char:nia', 'characters/survivor_nia.glb'],
  ['char:kestrel', 'characters/survivor_kestrel.glb'],
  ['char:ellis', 'characters/survivor_ellis.glb'],
  // dedicated human figures for Shawn (broker), Tiff (bruiser) and Wayne (cursed)
  ['char:broker', 'characters/survivor_broker.glb'],
  ['char:bruiser', 'characters/survivor_bruiser.glb'],
  ['char:cursed', 'characters/survivor_cursed.glb'],
  // original survivor models (1.4.x): unique mesh, rig and clips each
  ['char:shawn', 'characters/survivor_shawn.glb'],
  ['char:tiff', 'characters/survivor_tiff.glb'],
  ['char:jess', 'characters/survivor_jess.glb'],
  ['char:wayne', 'characters/survivor_wayne.glb'],
  // creatures (playable monsters)
  ['mon:stalker', 'creatures/forest_stalker.glb'],
  ['mon:brute', 'creatures/bloated_infected.glb'],
  ['mon:butcher', 'creatures/flayed_butcher.glb'],
  ['mon:screamer', 'creatures/screamer_infected.glb'],
  ['mon:phantom', 'creatures/wandering_ghost.glb'],
  ['mon:nightmare', 'creatures/nightmare.glb'],
  // structures
  ['struct:bed', 'buildings/furniture/gothic_bed.glb', { lod: 'buildings/furniture/gothic_bed.lod1.glb', lodDistance: 14 }],
  ['struct:turret', 'military/turret_turel.glb'],
  ['struct:missile', 'military/missile_turret.glb'],
  // imported CC0 turret guns (Quaternius Turret Pack)
  ['mw:turret_gun', 'imported/qturret_gun.glb'],
  ['mw:turret_cannon', 'imported/qturret_cannon.glb'],
  ['mw:turret_laser', 'imported/qturret_laser.glb'],
  ['mw:turret_long', 'imported/qturret_long.glb'],
  ['mw:turret_gear', 'imported/qturret_gear.glb'],
  ['struct:generator', 'buildings/props/portable_generator.glb', { lod: 'buildings/props/portable_generator.lod1.glb', lodDistance: 14 }],
  ['struct:ore', 'resources/ore_chunk.glb'],
  // doors (one model per upgrade tier)
  ['door:0', 'buildings/doors/panelled_door.glb'],
  ['door:1', 'buildings/doors/cell_door_solid.glb'],
  ['door:2', 'buildings/doors/blast_door.glb'],
  ['door:3', 'buildings/doors/bulkhead_door.glb'],
  ['door:4', 'buildings/doors/chamber_end_door.glb'],
  // room props
  ['prop:table', 'buildings/furniture/wooden_table.glb', { lod: 'buildings/furniture/wooden_table.lod1.glb', lodDistance: 10 }],
  ['prop:chair', 'buildings/furniture/school_chair.glb', { lod: 'buildings/furniture/school_chair.lod1.glb', lodDistance: 10 }],
  ['prop:locker', 'buildings/furniture/stores_locker.glb'],
  ['prop:barrel', 'buildings/props/barrel.glb', { lod: 'buildings/props/barrel.lod1.glb', lodDistance: 10 }],
  ['prop:crate', 'buildings/props/wooden_crate.glb', { lod: 'buildings/props/wooden_crate.lod1.glb', lodDistance: 10 }],
  ['prop:plant', 'environment/plants/potted_plant_small.glb', { lod: 'environment/plants/potted_plant_small.lod1.glb', lodDistance: 10 }],
  ['prop:plant_large', 'environment/plants/potted_plant_large.glb', { lod: 'environment/plants/potted_plant_large.lod1.glb', lodDistance: 12 }],
  ['prop:scrap', 'resources/scrap_metal_pile.glb'],
  // exterior environment
  ['env:quiver_tree', 'environment/trees/quiver_tree.glb', { lod: 'environment/trees/quiver_tree.lod1.glb', lodDistance: 18 }],
  ['env:oak_old', 'environment/trees/oak_tree_old.glb'],
  ['env:oak', 'environment/trees/mature_english_oak.glb'],
  ['env:pine', 'environment/trees/mature_scots_pine.glb'],
  ['env:pine2', 'environment/trees/veteran_scots_pine.glb'],
  ['env:birch', 'environment/trees/silver_birch.glb'],
  ['env:island_tree', 'environment/trees/island_tree_02.glb', { lod: 'environment/trees/island_tree_02.lod1.glb', lodDistance: 18 }],
  ['env:tree_stump', 'environment/trees/tree_stump.glb', { lod: 'environment/trees/tree_stump.lod1.glb', lodDistance: 10 }],
  ['env:dead_trunk', 'environment/trees/dead_tree_trunk.glb', { lod: 'environment/trees/dead_tree_trunk.lod1.glb', lodDistance: 10 }],
  ['env:shrub', 'environment/plants/shrub.glb', { lod: 'environment/plants/shrub.lod1.glb', lodDistance: 14 }],
  ['env:fern', 'environment/plants/fern.glb'],
  ['env:lady_fern', 'environment/plants/lady_fern.glb'],
  ['env:grass_tuft', 'environment/plants/tufted_hair_grass.glb'],
  ['env:grass_dune', 'environment/plants/dune_grass_tuft.glb'],
  ['env:undergrowth', 'environment/plants/forest_undergrowth.glb'],
  ['env:nettle', 'environment/plants/nettle_plant.glb', { lod: 'environment/plants/nettle_plant.lod1.glb', lodDistance: 12 }],
  ['env:rock', 'environment/rocks/rock.glb', { lod: 'environment/rocks/rock.lod1.glb', lodDistance: 10 }],
  ['env:mossy_log', 'environment/plants/fallen_mossy_log.glb'],
  // original generated gothic arsenal: 32 non-CC0 melee nodes + 20 gun nodes (preloaded)
  ['ars:gothic_arsenal', 'gothic/gothic_arsenal.glb']
];

// Models kept in the library and loaded only when requested (window.__models.load).
const LIBRARY = [
  // characters (earlier FPS-kit figures, kept on demand; not preloaded)
  ['lib:char_scavenger', 'characters/survivor_scavenger.glb'],
  ['lib:char_raider', 'characters/masked_raider.glb'],
  ['lib:char_heavy', 'characters/armoured_heavy.glb'],
  ['lib:char_scout', 'characters/forest_scout.glb'],
  ['lib:char_medic', 'characters/field_medic.glb'],
  ['lib:char_trader', 'characters/outpost_trader.glb'],
  ['lib:char_hazmat', 'characters/hazmat_researcher.glb'],
  ['lib:char_gorgehold_hero', 'characters/gorgehold_scout.glb', { lod: 'characters/gorgehold_scout.lod1.glb', lodDistance: 14 }],
  // original generated zombie models (v1.6.28): one skinned GLB per zombie kind (lazy)
  ['zombie:rotter', 'creatures/zombie_rotter.glb'],
  ['zombie:orderly', 'creatures/zombie_orderly.glb'],
  ['zombie:guard', 'creatures/zombie_guard.glb'],
  ['zombie:crawler', 'creatures/zombie_crawler.glb'],
  ['zombie:heavy', 'creatures/zombie_heavy.glb'],
  ['zombie:feral', 'creatures/zombie_feral.glb'],
  ['zombie:burned', 'creatures/zombie_burned.glb'],
  ['zombie:toxic', 'creatures/zombie_toxic.glb'],
  ['zombie:ancient', 'creatures/zombie_ancient.glb'],
  ['zombie:cursed', 'creatures/zombie_cursed.glb'],
  ['zombie:brute', 'creatures/zombie_brute.glb'],
  ['zombie:stalker', 'creatures/zombie_stalker.glb'],
  ['zombie:abomination', 'creatures/zombie_abomination.glb'],
  ['zombie:commander', 'creatures/zombie_commander.glb'],
  // military — weapons and turrets
  ['lib:heavy_tripod_mg', 'military/heavy_tripod_mg.glb'],
  ['lib:mounted_twin_mg', 'military/mounted_twin_mg.glb'],
  ['lib:rotary_machine_gun', 'military/rotary_machine_gun.glb'],
  ['lib:light_machine_gun', 'military/light_machine_gun.glb'],
  ['lib:lmg_tactical', 'military/lmg_tactical.glb'],
  ['lib:scrap_rifle', 'military/scrap_rifle.glb'],
  ['lib:deployable_turret', 'military/deployable_turret.glb'],
  ['lib:smoke_grenade', 'military/smoke_grenade.glb'],
  ['lib:bolt_action_sniper', 'military/bolt_action_sniper.glb'],
  ['lib:bolt_action_rifle_762', 'military/bolt_action_rifle_762.glb'],
  ['lib:marksman_rifle', 'military/marksman_rifle.glb'],
  ['lib:service_pistol', 'military/service_pistol.glb'],
  ['lib:hatchet', 'military/hatchet.glb'],
  // buildings — doors, interiors, furniture, props
  ['lib:carved_door', 'buildings/doors/carved_door.glb'],
  ['lib:armory_door', 'buildings/doors/armory_door.glb'],
  ['lib:hotel_corridor_door', 'buildings/doors/hotel_corridor_door.glb'],
  ['lib:portal_door', 'buildings/doors/portal_door.glb'],
  ['lib:cell_door_barred', 'buildings/doors/cell_door_barred.glb'],
  ['lib:door_barred_leaf', 'buildings/doors/door_barred_leaf.glb'],
  ['lib:door_sheet_leaf', 'buildings/doors/door_sheet_leaf.glb'],
  ['lib:cell_isolation_locker', 'buildings/doors/cell_isolation_locker.glb'],
  ['lib:large_castle_door', 'buildings/doors/large_castle_door.glb'],
  ['lib:rollershutter_door', 'buildings/doors/rollershutter_door.glb'],
  ['lib:investigation_house_cutaway', 'buildings/interiors/investigation_house_cutaway.glb', { lod: 'buildings/interiors/investigation_house_cutaway.lod1.glb', lodDistance: 30 }],
  ['lib:timber_house_large', 'buildings/interiors/timber_house_large.glb'],
  ['lib:cathedral_nave_crypt', 'buildings/interiors/cathedral_nave_crypt.glb'],
  ['lib:house_staircase', 'buildings/interiors/house_staircase.glb'],
  ['lib:jukebox', 'buildings/props/jukebox.glb'],
  // original generated modular gothic architecture kit (lazy, merged by GothicArchitecture.js)
  ['lib:gothic_kit', 'gothic/gothic_kit.glb'],
  ['lib:single_bed', 'buildings/furniture/single_bed.glb'],
  ['lib:bunk_bed', 'buildings/furniture/bunk_bed.glb'],
  ['lib:wardrobe', 'buildings/furniture/wardrobe.glb'],
  ['lib:nurse_station_desk', 'buildings/furniture/nurse_station_desk.glb'],
  ['lib:repair_bench', 'buildings/furniture/repair_bench.glb'],
  ['lib:wooden_chair', 'buildings/furniture/wooden_chair.glb'],
  ['lib:wooden_bookshelf', 'buildings/furniture/wooden_bookshelf.glb'],
  ['lib:filled_bookshelf', 'buildings/furniture/filled_bookshelf.glb'],
  ['lib:shelf', 'buildings/furniture/shelf.glb'],
  ['lib:hanging_industrial_lamp', 'buildings/furniture/hanging_industrial_lamp.glb'],
  ['lib:planter_box', 'environment/plants/planter_box.glb'],
  ['lib:medical_box', 'buildings/props/medical_box.glb'],
  // creatures (library-only wildlife and the earlier Butcher model)
  ['lib:timber_wolf', 'creatures/timber_wolf.glb'],
  ['lib:forest_boar', 'creatures/forest_boar.glb'],
  ['lib:infected_runner', 'creatures/infected_runner.glb'],
  // weather and effects
  ['lib:rain_splash_ring', 'weather/rain_splash_ring.glb'],
  ['lib:lightning_strike', 'weather/lightning_strike.glb'],
  ['lib:chain_lightning_arc', 'weather/chain_lightning_arc.glb'],
  ['lib:poison_cloud_lobes', 'weather/poison_cloud_lobes.glb'],
  ['lib:smoke_lobes', 'weather/smoke_lobes.glb'],
  ['lib:dust_puff_dome', 'weather/dust_puff_dome.glb'],
  ['lib:dust_devil', 'weather/dust_devil.glb'],
  ['lib:falling_leaf_cluster', 'weather/falling_leaf_cluster.glb'],
  ['lib:ember_cluster', 'weather/ember_cluster.glb'],
  ['lib:breath_fog_cone', 'weather/breath_fog_cone.glb'],
  // resources
  ['lib:ore_stone_pile', 'resources/ore_stone_pile.glb'],
  ['lib:crystal_cluster', 'resources/crystal_cluster.glb'],
  ['lib:gold_bar', 'resources/gold_bar.glb'],
  ['lib:ration_tin_stack', 'resources/ration_tin_stack.glb'],
  ['lib:bandage_bundle', 'resources/bandage_bundle.glb'],
  ['lib:fuel_drum_pair', 'resources/fuel_drum_pair.glb'],
  ['lib:diesel_generator', 'resources/diesel_generator.glb'],
  // imported CC0 melee weapons (Mint library and Quaternius Medieval Weapons)
  ['mw:weapon_fireAxe', 'imported/qweapon_axe.glb'],
  ['mw:weapon_sledge', 'imported/weapon_sledge.glb'],
  ['mw:weapon_runeBlade', 'imported/weapon_rune_blade.glb'],
  ['mw:weapon_hatchet', 'imported/weapon_hatchet.glb'],
  ['mw:weapon_katana', 'imported/weapon_katana.glb'],
  ['mw:weapon_boneSaw', 'imported/weapon_bone_saw.glb'],
  ['mw:weapon_rebarSpear', 'imported/weapon_rebar_spear.glb'],
  ['mw:weapon_warHammer', 'imported/weapon_war_hammer.glb'],
  ['mw:weapon_cleaver', 'imported/weapon_cleaver.glb'],
  ['mw:weapon_pitchfork', 'imported/weapon_pitchfork.glb'],
  ['mw:weapon_combatKnife', 'imported/weapon_combat_knife.glb'],
  ['mw:weapon_shovel', 'imported/qprop_shovel.glb'],
  ['mw:weapon_barbedBat', 'imported/weapon_barbed_bat.glb'],
  ['mw:weapon_boneAxe', 'imported/weapon_bone_axe.glb'],
  ['mw:weapon_plasmaBlade', 'imported/weapon_plasma_blade.glb'],
  ['mw:weapon_voidScythe', 'imported/qweapon_scythe.glb'],
  ['mw:weapon_dragonMaul', 'imported/weapon_dragon_maul.glb'],
  ['mw:weapon_googolBlade', 'imported/weapon_googol_blade.glb'],
  // imported CC0 guns (Quaternius Survival and Animated Guns)
  ['mw:gun_pistol', 'imported/qgun_pistol.glb'],
  ['mw:gun_p90', 'imported/qgun_p90.glb'],
  ['mw:gun_rifle', 'imported/qgun_rifle.glb'],
  // imported CC0 room props (Quaternius Furniture and Medieval Dungeon)
  ['mw:prop_bookcase', 'imported/qfurn_bookcase.glb'],
  ['mw:prop_chair', 'imported/qfurn_chair.glb'],
  ['mw:prop_table', 'imported/qfurn_table.glb'],
  ['mw:prop_plant', 'imported/qfurn_plant.glb'],
  ['mw:prop_barrel', 'imported/qprop_barrel.glb'],
  ['mw:prop_candelabrum', 'imported/qprop_candelabrum.glb'],
  ['mw:prop_chest', 'imported/qprop_chest.glb'],
  ['mw:prop_crate', 'imported/qprop_crate.glb'],
  ['mw:prop_first_aid', 'imported/qprop_first_aid.glb']
];

function sanitizeMaterial(m) {
  if (!m || m.userData._ml) return;
  m.userData._ml = true;
  if (m.isMeshStandardMaterial) {
    // The scene now has an environment map, so metal and polished surfaces
    // can reflect softly. Keep caps so imported models never go fully chrome.
    if (m.metalness > 0.85) m.metalness = 0.85;
    if (m.roughness < 0.22) m.roughness = 0.22;
    m.envMapIntensity = 0.8;
  }
  if (m.map) m.map.anisotropy = 8;
}

class ModelLibraryClass {
  constructor() {
    this.entries = new Map();
    this.core = [];
    this.ready = false;
    this.loading = false;
    this.loaded = 0;
    this.total = 0;
    this.failed = 0;
    for (const [key, path, opts = {}] of CORE) this._add(key, path, { ...opts, core: true });
    for (const [key, path, opts = {}] of LIBRARY) this._add(key, path, { ...opts, core: false });
    // Gothic Expansion packs (302 CC0 / CC BY models). Library-only: each model
    // loads on demand through ModelLibrary.load('goth:<id>').
    for (const asset of GOTHIC_ASSETS) this._add(asset.key, asset.path, { core: false });
  }

  _add(key, path, opts) {
    const entry = {
      key, path, url: BASE + path,
      folder: path.split('/')[0],
      core: Boolean(opts.core),
      lodUrl: opts.lod ? BASE + opts.lod : null,
      lodDistance: opts.lodDistance || 24,
      scene: null, lodScene: null, clips: [],
      failed: false, lodLoading: null, lodFailed: false, lodTargets: [], loading: null
    };
    this.entries.set(key, entry);
    if (entry.core) this.core.push(entry);
  }

  /** Load every core model once. Never rejects: missing files fall back. */
  async preload(onProgress) {
    if (this.loading) return this;
    this.loading = true;
    this.total = this.core.length;
    this.loaded = 0;
    this.failed = 0;
    let idx = 0;
    const worker = async () => {
      while (idx < this.core.length) {
        const entry = this.core[idx++];
        try {
          const gltf = await gltfLoader.loadAsync(entry.url);
          entry.scene = gltf.scene;
          entry.clips = gltf.animations || [];
        } catch (err) {
          entry.failed = true;
          this.failed++;
          console.warn('[models] could not load', entry.url, err?.message || err);
        }
        this.loaded++;
        onProgress?.(this.loaded / this.total, entry.key);
      }
    };
    await Promise.all(Array.from({ length: 5 }, worker));
    this.ready = true;
    this.loading = false;
    return this;
  }

  /** Load one model on demand (library entries or retry). Returns the outer Group or null. */
  async load(key) {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (!entry.scene) {
      if (!entry.loading) {
        entry.loading = gltfLoader.loadAsync(entry.url)
          .then((gltf) => { entry.scene = gltf.scene; entry.clips = gltf.animations || []; entry.failed = false; })
          .catch((err) => { entry.failed = true; console.warn('[models] could not load', entry.url, err?.message || err); })
          .finally(() => { entry.loading = null; });
      }
      await entry.loading;
    }
    return entry.scene ? this.get(key) : null;
  }

  _loadLod(entry) {
    if (entry.lodScene || entry.lodLoading || entry.lodFailed || !entry.lodUrl) return;
    entry.lodLoading = gltfLoader.loadAsync(entry.lodUrl).then((gltf) => {
      entry.lodScene = gltf.scene;
      const targets = entry.lodTargets.splice(0);
      for (const lod of targets) {
        lod.addLevel(this.cloneScene(entry.lodScene), entry.lodDistance);
      }
    }).catch((err) => {
      entry.lodFailed = true;
      console.warn('[models] could not load LOD', entry.lodUrl, err?.message || err);
    });
  }

  entry(key) { return this.entries.get(key); }
  has(key) { const e = this.entries.get(key); return Boolean(e && e.scene); }

  cloneScene(scene) {
    let skinned = false;
    scene.traverse((o) => { if (o.isSkinnedMesh) skinned = true; });
    const copy = skinned ? skeletonClone(scene) : scene.clone(true);
    copy.traverse((o) => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      o.castShadow = false;
      o.receiveShadow = false;
      if (Array.isArray(o.material)) o.material.forEach(sanitizeMaterial);
      else sanitizeMaterial(o.material);
    });
    return copy;
  }

  /**
   * Get a fresh copy of a model, wrapped in an outer Group.
   * opts.lod = true uses the simplified LOD1 (loaded lazily) past lodDistance.
   */
  get(key, opts = {}) {
    const entry = this.entries.get(key);
    if (!entry || !entry.scene) return null;
    const outer = new THREE.Group();
    outer.name = key;
    if (opts.lod && entry.lodUrl) {
      const lod = new THREE.LOD();
      lod.addLevel(this.cloneScene(entry.scene), 0);
      outer.add(lod);
      if (entry.lodScene) lod.addLevel(this.cloneScene(entry.lodScene), entry.lodDistance);
      else { entry.lodTargets.push(lod); this._loadLod(entry); }
    } else {
      outer.add(this.cloneScene(entry.scene));
    }
    return outer;
  }

  /**
   * Pull a named node (plus its children) out of a model, e.g. a door leaf.
   * opts.rotationY turns the extracted part around before fitting (some door
   * leaves are modelled in the YZ plane). opts.exclude hides child meshes
   * whose name matches the given RegExp.
   */
  extract(key, nodeName = null, opts = {}) {
    const entry = this.entries.get(key);
    if (!entry || !entry.scene) return null;
    const clone = this.cloneScene(entry.scene);
    let target = clone;
    if (nodeName) {
      target = null;
      clone.traverse((o) => { if (!target && o.name === nodeName) target = o; });
      if (!target) return null;
    }
    if (opts.exclude) {
      const drop = [];
      target.traverse((o) => { if (o !== target && opts.exclude.test(o.name || '')) drop.push(o); });
      for (const o of drop) o.removeFromParent();
    }
    const outer = new THREE.Group();
    if (opts.rotationY) {
      const pivot = new THREE.Group();
      pivot.rotation.y = opts.rotationY;
      pivot.add(target);
      outer.add(pivot);
    } else {
      outer.add(target);
    }
    return outer;
  }

  /** Clone the materials of a model and pass each clone to fn(material). */
  tint(root, fn) {
    const done = new Set();
    root.traverse((o) => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      const apply = (m) => {
        if (!m || done.has(m)) return m;
        done.add(m);
        const c = m.clone();
        c.userData = { ...m.userData, _ml: true };
        fn(c, m);
        return c;
      };
      if (Array.isArray(o.material)) o.material = o.material.map(apply);
      else if (o.material) o.material = apply(o.material);
    });
  }

  /**
   * World-space bounds. With opts.tight, skinned meshes are measured from their
   * posed vertices instead of their raw geometry box (avoids oversized bounds
   * from bones or rest-pose offsets).
   */
  bounds(root, tight = false) {
    root.updateMatrixWorld(true);
    if (!tight) {
      const box = new THREE.Box3().setFromObject(root);
      return box.isEmpty() ? null : box;
    }
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    let any = false;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry?.attributes?.position;
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        if (o.isSkinnedMesh && o.getVertexPosition) o.getVertexPosition(i, v);
        else v.fromBufferAttribute(pos, i);
        v.applyMatrix4(o.matrixWorld);
        box.expandByPoint(v);
      }
      any = true;
    });
    return any && !box.isEmpty() ? box : null;
  }

  /**
   * Uniformly (or per axis) scale a model returned by get()/extract() into a
   * size box in metres, centre it on X/Z and rest its base at y = 0.
   */
  fit(root, dims = {}, opts = {}) {
    const box = this.bounds(root, Boolean(opts.tight));
    if (!box) return null;
    const size = box.getSize(new THREE.Vector3());
    const safe = (v) => Math.max(v, 1e-4);
    const tw = dims.w ?? Infinity, th = dims.h ?? Infinity, td = dims.d ?? Infinity;
    let sx, sy, sz;
    if (opts.nonUniform) {
      sx = Number.isFinite(tw) ? tw / safe(size.x) : 1;
      sy = Number.isFinite(th) ? th / safe(size.y) : 1;
      sz = Number.isFinite(td) ? td / safe(size.z) : 1;
    } else {
      const r = Math.min(tw / safe(size.x), th / safe(size.y), td / safe(size.z));
      const s = Number.isFinite(r) && r > 0 ? r : 1;
      sx = sy = sz = s;
    }
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    const wrap = new THREE.Group();
    for (const child of [...root.children]) wrap.add(child);
    wrap.scale.set(sx, sy, sz);
    wrap.position.set(-cx * sx, -box.min.y * sy, -cz * sz);
    root.add(wrap);
    root.updateMatrixWorld(true);
    return { size: new THREE.Vector3(size.x * sx, size.y * sy, size.z * sz), scale: Math.min(sx, sy, sz) };
  }

  /** Debug/help listing of every asset in the library. */
  list() {
    return [...this.entries.values()].map((e) => ({
      key: e.key, folder: e.folder, url: e.url, core: e.core,
      loaded: Boolean(e.scene), failed: e.failed, lod: e.lodUrl, clips: e.clips.map((c) => c.name)
    }));
  }
}

export const ModelLibrary = new ModelLibraryClass();
