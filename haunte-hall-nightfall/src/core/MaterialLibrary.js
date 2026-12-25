/**
 * MaterialLibrary.js — PBR surface textures from ambientCG (CC0).
 * Texture sets live in /assets/models/materials/<assetId>/ as 512 px JPGs
 * (color, normal, roughness). Materials fall back to the painted canvas
 * textures in Assets.js when a set is missing.
 */
import * as THREE from 'three';
import { appUrl } from './paths.js';

const BASE = appUrl('assets/models/materials/');

export const MATERIAL_SETS = {
  wood_floor: 'WoodFloor051',
  wood_floor2: 'WoodFloor040',
  plaster: 'Plaster001',
  plaster_paint: 'PaintedPlaster017',
  concrete: 'Concrete034',
  bricks: 'Bricks105',
  tiles: 'Tiles074',
  stone: 'PavingStones070',
  grass: 'Grass004',
  ground: 'Ground037',
  metal: 'Metal032',
  rust: 'Rust009',
  // Graphics expansion (Poly Haven CC0, 512 px sets; BloodStone is built from PavingStones070)
  marble_black: 'MarbleBlack',
  tiles_gothic: 'TilesGothic',
  stone_carved: 'StoneCarved',
  dungeon_brick: 'DungeonBrick',
  wood_rotted: 'WoodRotted',
  wood_panel: 'WoodPanel',
  carpet_red: 'CarpetVelvet',
  metal_grate: 'MetalGrate',
  plaster_cracked: 'PlasterCracked',
  wallpaper: 'WallpaperPeeling',
  blood_stone: 'BloodStone',
  // Gothic Expansion map themes (Poly Haven CC0, 512 px sets; RitualSlate has a baked circle overlay)
  hellstone: 'Hellstone',
  asylum_tile: 'AsylumTile',
  cathedral_mosaic: 'CathedralMosaic',
  heaven_marble: 'HeavenMarble',
  ritual_slate: 'RitualSlate',
  nightmare_brick: 'NightmareBrick'
};

const loader = new THREE.TextureLoader();

class MaterialLibraryClass {
  constructor() {
    this.sets = new Map();
    this.ready = false;
    this.loading = false;
    this.loaded = 0;
    this.total = 0;
    this.failed = 0;
    // Weak phones (Low quality) draw the 512 px versions to save memory and fill time.
    this.lowRes = false;
  }

  /** Pick the texture tier. Returns true when the tier changed. */
  setQuality(q = {}) {
    const want = Boolean(q.lowRes);
    const changed = want !== this.lowRes;
    this.lowRes = want;
    return changed;
  }

  async preload(onProgress) {
    if (this.loading) return this;
    this.loading = true;
    const names = Object.keys(MATERIAL_SETS);
    this.total = names.length;
    this.loaded = 0;
    this.failed = 0;
    let idx = 0;
    const loadMaps = async (dir, aniso) => {
      const [map, normalMap, roughnessMap] = await Promise.all([
        loader.loadAsync(`${dir}color.jpg`),
        loader.loadAsync(`${dir}normal.jpg`),
        loader.loadAsync(`${dir}roughness.jpg`)
      ]);
      map.colorSpace = THREE.SRGBColorSpace;
      for (const t of [map, normalMap, roughnessMap]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        // High anisotropy keeps floor and wall texture detail crisp at the camera angles.
        t.anisotropy = aniso;
      }
      return { map, normalMap, roughnessMap };
    };
    const worker = async () => {
      while (idx < names.length) {
        const name = names[idx++];
        const id = MATERIAL_SETS[name];
        try {
          const [hi, low] = await Promise.all([
            loadMaps(`${BASE}${id}/`, 8),
            // The 512 px set is optional; a missing one simply falls back to the 1024 set.
            loadMaps(`${BASE}low/${id}/`, 4).catch(() => null)
          ]);
          this.sets.set(name, { ...hi, low, id });
        } catch (err) {
          this.failed++;
          console.warn('[materials] could not load', name, err?.message || err);
        }
        this.loaded++;
        onProgress?.(this.loaded / this.total, name);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    this.ready = true;
    this.loading = false;
    return this;
  }

  has(name) { return this.sets.has(name); }

  /** New MeshStandardMaterial for a set, with its own texture repeat. Null if missing. */
  material(name, opts = {}) {
    const set = this.sets.get(name);
    if (!set) return null;
    const {
      repeatX = 1, repeatY = 1, color = '#ffffff',
      roughness = 0.92, metalness = 0.02, normalScale = 1, side = THREE.FrontSide,
      emissive = '#000000', emissiveIntensity = 0
    } = opts;
    const useLow = this.lowRes && set.low;
    const maps = useLow ? set.low : set;
    const aniso = useLow ? 4 : 8;
    const tx = (t) => {
      const c = t.clone();
      c.needsUpdate = true;
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(repeatX, repeatY);
      c.anisotropy = aniso;
      return c;
    };
    const mat = new THREE.MeshStandardMaterial({
      map: tx(maps.map),
      normalMap: tx(maps.normalMap),
      roughnessMap: tx(maps.roughnessMap),
      color: new THREE.Color(color),
      roughness,
      metalness,
      side,
      emissive: new THREE.Color(emissive),
      emissiveIntensity
    });
    mat.normalScale.set(normalScale, normalScale);
    return mat;
  }
}

export const MaterialLibrary = new MaterialLibraryClass();
