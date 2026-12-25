import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GOTHIC_ASSETS, GOTHIC_ASSET_BY_ID, GOTHIC_PACKS } from '../src/data/gothicAssets.js';
import { GOTHIC_LOOKS, lookFor, survivorLookIds, monsterLookIds, GOTHIC_LOOK_CREDIT } from '../src/data/gothicLooks.js';
import { MAP_THEMES, mapThemeFor, validThemeId, themeProps } from '../src/world/MapThemes.js';
import { ALL_WALLPAPERS, ALL_FLOORS, themeRoomStyle } from '../src/world/RoomStyles.js';
import { MATERIAL_SETS } from '../src/core/MaterialLibrary.js';
import { ModelLibrary } from '../src/core/ModelLibrary.js';
import { buildSurvivor, buildMonster } from '../src/core/Assets.js';
import { SaveManager } from '../src/save/SaveManager.js';
import { SURVIVORS, MONSTERS, MAPS, CLASSIC_MAPS } from '../src/data/content.js';
import { IMPORTED_MAPS, importedPlacements, sceneryClear } from '../src/world/ImportedMaps.js';

const ROOT = new URL('../', import.meta.url);
const file = (p) => new URL(p, ROOT);
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

async function loadStripped(glbPath) {
  // Node has no image decoder: strip textures from the JSON chunk, keep rig + clips.
  const buf = readFileSync(file(glbPath));
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  delete json.images; delete json.textures; delete json.samplers;
  for (const m of json.materials || []) {
    const pbr = m.pbrMetallicRoughness;
    if (pbr) { delete pbr.baseColorTexture; delete pbr.metallicRoughnessTexture; }
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
  }
  let jb = Buffer.from(JSON.stringify(json), 'utf8');
  jb = Buffer.concat([jb, Buffer.alloc((4 - (jb.length % 4)) % 4, 0x20)]);
  const rest = buf.slice(20 + jsonLen);
  const header = Buffer.alloc(20);
  header.write('glTF', 0); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jb.length + rest.length, 8);
  header.writeUInt32LE(jb.length, 12); header.writeUInt32LE(0x4E4F534A, 16);
  const glb = Buffer.concat([header, jb, rest]);
  return new Promise((resolve, reject) => loader.parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '', resolve, reject));
}

test('gothic expansion: all 302 imported models, thumbnails and the manifest exist on disk', () => {
  const manifest = JSON.parse(readFileSync(file('public/assets/models/expansion/manifest.json'), 'utf8'));
  assert.equal(manifest.assets.length, 302);
  assert.equal(GOTHIC_ASSETS.length, 302);
  assert.equal(GOTHIC_PACKS.length, 6);
  assert.equal(GOTHIC_PACKS.reduce((n, p) => n + p.count, 0), 302);
  const ids = new Set();
  let bytes = 0;
  let animated = 0;
  for (const a of GOTHIC_ASSETS) {
    assert.ok(!ids.has(a.id), `duplicate id ${a.id}`);
    ids.add(a.id);
    assert.equal(a.key, 'goth:' + a.id);
    assert.equal(GOTHIC_ASSET_BY_ID[a.id], a);
    assert.ok(a.name && a.packName && a.category && a.license && a.credit);
    assert.ok(a.license === 'CC0 1.0 Universal' || a.license === 'CC BY 4.0', a.license);
    if (a.pack.startsWith('vd-')) { assert.equal(a.license, 'CC BY 4.0'); assert.equal(a.credit, 'vinish.dev'); }
    const glb = file('public/assets/models/' + a.path);
    assert.ok(existsSync(glb), `missing model file ${a.path}`);
    assert.ok(a.path.startsWith('expansion/') && a.path.endsWith('.glb'));
    bytes += statSync(glb).size;
    if (a.thumb) assert.ok(existsSync(file('public/' + a.thumb)), `missing thumb ${a.thumb}`);
    if (a.animations.length) animated++;
    // Every gothic model is registered as a lazy, non-core library entry.
    const entry = ModelLibrary.entry(a.key);
    assert.ok(entry, `ModelLibrary missing ${a.key}`);
    assert.equal(entry.path, a.path);
    assert.equal(entry.core, false);
    assert.equal(entry.scene, null, 'gothic models must not preload');
  }
  // Meshopt compression shrinks the pack from 67 MB to about 29 MB; it still must be real geometry.
  assert.ok(bytes > 25 * 1024 * 1024, 'models should be real GLB payloads');
  assert.ok(animated >= 40, 'animated models expected');
  const cats = new Set(GOTHIC_ASSETS.map((a) => a.category));
  for (const c of ['Props', 'Architecture', 'Characters', 'Scenes', 'Creatures', 'Nature']) assert.ok(cats.has(c), `missing category ${c}`);
});

test('gothic expansion: Poly Haven theme material sets are downloaded', () => {
  for (const key of ['hellstone', 'asylum_tile', 'cathedral_mosaic', 'heaven_marble', 'ritual_slate', 'nightmare_brick']) {
    const setName = MATERIAL_SETS[key];
    assert.ok(setName, `MATERIAL_SETS missing ${key}`);
    for (const map of ['color.jpg', 'normal.jpg', 'roughness.jpg']) {
      assert.ok(existsSync(file(`public/assets/models/materials/${setName}/${map}`)), `missing ${setName}/${map}`);
    }
  }
});

test('gothic looks: all 26 character looks are valid rigged Vinish.Dev models', async () => {
  assert.match(GOTHIC_LOOK_CREDIT, /vinish\.dev.*CC BY 4\.0/);
  assert.deepEqual(survivorLookIds().sort(), [
    'alpha-werewolf', 'grey-werewolf', 'vampire-countess', 'vampire-hunter', 'vampire-knight',
    'vampire-lord', 'vampire-maiden', 'vampire-servant'
  ]);
  for (const [mid, looks] of Object.entries({ stalker: 1, brute: 1, phantom: 1, screamer: 1, butcher: 1, nightmare: 1, warden: 1 })) {
    assert.ok(MONSTERS.some((m) => m.id === mid), `unknown monster ${mid}`);
    assert.ok(monsterLookIds(mid).length >= 3, `${mid} needs looks`);
    for (const id of monsterLookIds(mid)) assert.ok(lookFor(id), `bad look ${id} on ${mid}`);
  }
  assert.equal(lookFor('default'), null);
  assert.equal(lookFor('not-a-look'), null);
  for (const [id, info] of Object.entries(GOTHIC_LOOKS)) {
    const l = lookFor(id);
    assert.ok(l, `look ${id} has no gothic asset`);
    assert.ok(l.key === 'goth:' + id);
    assert.ok(['ghost', 'demon', 'monster', 'vampire', 'werewolf'].includes(info.kind));
    assert.ok(info.height > 1 && info.height < 3, `${id} height`);
    if (info.kind === 'monster') assert.equal(info.clips, 6);
  }
  // Parse every character GLB and check rig, clips and scale against the catalogue.
  for (const id of Object.keys(GOTHIC_LOOKS)) {
    const a = GOTHIC_ASSET_BY_ID[id];
    const gltf = await loadStripped('public/assets/models/' + a.path);
    const clips = gltf.animations.map((c) => c.name);
    for (const c of ['Idle', 'Walk', 'Run']) assert.ok(clips.includes(c), `${id} lacks ${c}`);
    if (GOTHIC_LOOKS[id].clips === 6) for (const c of ['Attack', 'Roar', 'Die']) assert.ok(clips.includes(c), `${id} lacks ${c}`);
    const bones = new Set();
    let skinned = 0;
    gltf.scene.traverse((o) => { if (o.isBone) bones.add(o.name); if (o.isSkinnedMesh) skinned++; });
    assert.ok(skinned >= 1, `${id} has no skinned mesh`);
    assert.ok(bones.has('Hand_R') && bones.has('Hand_L'), `${id} has no hand bones`);
    assert.ok(Math.abs(new (await import('three')).Box3().setFromObject(gltf.scene).getSize(new (await import('three')).Vector3()).y - GOTHIC_LOOKS[id].height) < 0.05, `${id} height mismatch`);
  }
});

test('gothic looks: buildSurvivor and buildMonster swap in a look model with lower-case clip aliases', async () => {
  const survivorDef = SURVIVORS[0];
  const sEntry = ModelLibrary.entry('goth:vampire-lord');
  const sGltf = await loadStripped('public/assets/models/' + GOTHIC_ASSET_BY_ID['vampire-lord'].path);
  sEntry.scene = sGltf.scene; sEntry.clips = sGltf.animations;
  try {
    const ch = buildSurvivor(survivorDef, { look: 'vampire-lord', flashlight: true });
    assert.equal(ch.lookId, 'vampire-lord');
    assert.equal(ch.group.userData.kind, 'survivor');
    assert.ok(ch.actions.idle && ch.actions.walk && ch.actions.run, 'lower-case clip aliases');
    assert.ok(ch.hands.R && ch.hands.L, 'weapon hand bones found');
    assert.ok(ch.group.scale.x > 0.85 && ch.group.scale.x < 1.1, `survivor look scale ${ch.group.scale.x}`);
    ch.setAnim('attack'); ch.setAnim('run'); ch.setAnim('dead');
    ch.dispose();
    // No look: the original model key is used.
    const base = buildSurvivor(survivorDef, {});
    assert.equal(base.lookId, undefined);
    base.dispose();
  } finally { sEntry.scene = null; sEntry.clips = []; }

  const mDef = MONSTERS.find((m) => m.id === 'brute') || MONSTERS[0];
  const lookId = monsterLookIds(mDef.id)[1];
  const mEntry = ModelLibrary.entry('goth:' + lookId);
  const mGltf = await loadStripped('public/assets/models/' + GOTHIC_ASSET_BY_ID[lookId].path);
  mEntry.scene = mGltf.scene; mEntry.clips = mGltf.animations;
  try {
    const rig = buildMonster(mDef, { look: lookId });
    assert.equal(rig.lookId, lookId);
    assert.equal(rig.group.userData.kind, 'monster');
    assert.ok(rig.actions.idle && rig.actions.walk && rig.actions.run && rig.actions.attack && rig.actions.die, 'monster clip aliases');
    for (const t of ['attack', 'roar', 'dead', 'run']) rig.setAnim(t);
    assert.ok(rig.group.scale.x > 0.3 && rig.group.scale.x < 1.6, `monster look scale ${rig.group.scale.x}`);
    rig.dispose?.();
  } finally { mEntry.scene = null; mEntry.clips = []; }
});

test('map themes: 10 skins with valid wallpaper, floor and prop ids and no gameplay fields', () => {
  assert.deepEqual(MAP_THEMES.map((t) => t.name), [
    'Black Gothic', 'Blood Red Victorian', 'Demonic Hellstone', 'Haunted Decay', 'Abandoned Asylum',
    'Possessed Mansion', 'Cursed Cathedral', 'Dark Ritual', 'Corrupted Heaven', 'Nightmare Realm'
  ]);
  assert.equal(new Set(MAP_THEMES.map((t) => t.id)).size, 10);
  const forbidden = ['collision', 'nav', 'spawns', 'enemies', 'objectives', 'roomsPerSide', 'nights', 'palette', 'layout', 'difficulty'];
  for (const t of MAP_THEMES) {
    for (const k of forbidden) assert.ok(!(k in t), `${t.id} must not carry ${k}`);
    for (const w of t.walls) assert.ok(ALL_WALLPAPERS[w], `${t.id} bad wall ${w}`);
    for (const f of t.floors) assert.ok(ALL_FLOORS[f], `${t.id} bad floor ${f}`);
    assert.ok(ALL_WALLPAPERS[t.hallWall], `${t.id} bad hall wall`);
    assert.ok(ALL_FLOORS[t.hallFloor], `${t.id} bad hall floor`);
    assert.match(t.fog, /^#[0-9a-f]{6}$/i);
    assert.ok(t.props.length >= 5, `${t.id} needs props`);
    for (const id of t.props) assert.ok(GOTHIC_ASSET_BY_ID[id], `${t.id} prop ${id} is not in the manifest`);
    assert.equal(themeProps(t).length, t.props.length);
    for (const a of t.props) assert.equal(ModelLibrary.entry('goth:' + a).core, false);
    const style = themeRoomStyle(t, { index: 0 }, 3);
    assert.ok(style && t.walls.includes(style.wall.id) && t.floors.includes(style.floor.id), `${t.id} room style`);
    assert.equal(mapThemeFor(t.id), t);
  }
  assert.equal(mapThemeFor('classic'), null);
  assert.equal(mapThemeFor('nope'), null);
  assert.ok(validThemeId('classic') && validThemeId('black-gothic') && !validThemeId('nope'));
  assert.equal(themeRoomStyle(null, { index: 0 }, 1), null);
});

test('imported maps: Blackwood Close and Hollowwick Crypt place real scene and architecture models outside the playable grid', () => {
  // Daily runs keep rotating on the four original maps only.
  assert.deepEqual(CLASSIC_MAPS.map((m) => m.id), ['blackwood', 'hollowcreek', 'ashwood', 'chapel']);
  assert.equal(CLASSIC_MAPS.length, 4);
  assert.deepEqual(Object.keys(IMPORTED_MAPS).sort(), ['blackwood', 'crypt']);

  for (const id of Object.keys(IMPORTED_MAPS)) {
    assert.ok(MAPS.some((m) => m.id === id), `${id} must be a playable map`);
    for (const sid of IMPORTED_MAPS[id].scenes) {
      const a = GOTHIC_ASSET_BY_ID[sid];
      assert.ok(a, `${id} scene ${sid} missing from manifest`);
      assert.equal(a.category, 'Scenes');
    }
  }

  // Synthetic worlds with the real dimensions of both maps.
  const doors = new Map();
  doors.set(36 * 48 + 15, { doorTile: { tx: 15, tz: 36 } });
  const worlds = {
    blackwood: { def: { id: 'blackwood' }, W: 61, H: 55 },
    crypt: { def: { id: 'crypt' }, W: 48, H: 58, corridorZ: 22, utilX: 40, gallery: { z0: 32, z1: 35, outerWallZ: 36 }, doorMap: doors }
  };
  for (const [id, world] of Object.entries(worlds)) {
    const W = world.W * 2, H = world.H * 2;
    const list = importedPlacements(world);
    const clear = sceneryClear(world);
    assert.ok(list.length >= 20, `${id} should place a full set of imported pieces`);
    assert.ok(clear.length >= 2, `${id} needs foliage clear zones`);
    const ids = new Set(list.map((p) => p.id));
    for (const sid of IMPORTED_MAPS[id].scenes) assert.ok(ids.has(sid), `${id} must use scene ${sid}`);
    let scenes = 0, architecture = 0, interior = 0;
    for (const p of list) {
      const a = GOTHIC_ASSET_BY_ID[p.id];
      assert.ok(a, `${id} placement ${p.id} is not an imported asset`);
      assert.ok(['Scenes', 'Architecture'].includes(a.category), `${p.id} is ${a.category}, not a scene or architecture model`);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), `${p.id} has no position`);
      if (a.category === 'Scenes') scenes++;
      else architecture++;
      if (p.interior) {
        interior++;
        assert.equal(id, 'crypt', 'only the crypt gallery has interior imported pieces');
        const g = world.gallery;
        assert.ok(p.x - 2 >= 9 * 2 && p.x + 2 <= world.utilX * 2 + 0.01, `${p.id} must sit inside the gallery (x ${p.x})`);
        assert.ok(p.z >= g.z0 * 2 && p.z <= (g.z1 + 1) * 2, `${p.id} must sit inside the gallery (z ${p.z})`);
      } else {
        // Exterior pieces must be outside the building footprint (no overlap with rooms or halls).
        const outside = p.x < 0 || p.x > W || p.z < 0 || p.z > H;
        assert.ok(outside, `${id} exterior piece ${p.id} at (${p.x}, ${p.z}) overlaps the building footprint`);
        // Trees and shrubs are kept out of every exterior piece's footprint.
        assert.ok(clear.some((r) => p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1), `${id} piece ${p.id} at (${p.x}, ${p.z}) is not inside a foliage clear zone`);
      }
    }
    assert.ok(scenes >= 2, `${id} uses imported scenes`);
    assert.ok(architecture >= 10, `${id} uses imported architecture modules`);
    assert.ok(ids.has('vc-ossuary-wall') === (id === 'crypt'));
    assert.ok(ids.has('vc-nave-bay') === (id === 'blackwood'));
    if (id === 'crypt') {
      assert.ok(interior >= 20, 'crypt gallery uses imported floor, walls and pillars');
      assert.ok(ids.has('vc-crypt-floor-tile') && ids.has('vc-crypt-pillar') && ids.has('vc-burial-niche-wall'));
      // Inner chambers sit in front of the gallery and cannot expand; outer rooms can.
      const inner = list.filter((p) => p.interior && p.id === 'vc-ossuary-wall');
      assert.ok(inner.every((p) => Math.abs(p.z - (world.gallery.z0 * 2 + 0.36)) < 0.01), 'ossuary walls line the gallery north wall');
    }
  }
  // Other maps are untouched: no imported placements and no foliage clear zones.
  const other = { def: { id: 'hollowcreek' }, W: 74, H: 56 };
  assert.deepEqual(importedPlacements(other), []);
  assert.deepEqual(sceneryClear(other), []);
});

test('save: looks and map theme are sanitized, persisted and old saves keep working', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    assert.deepEqual(save.data.selected.looks, { survivor: {}, monster: {} });
    assert.equal(save.data.settings.mapTheme, 'classic');
    assert.equal(save.getLook('survivor', 'mara'), null);
    save.setLook('survivor', 'mara', 'vampire-hunter');
    save.setLook('monster', 'brute', 'horned-demon');
    save.setLook('survivor', 'mara', 'vampire-hunter'); // same look again is fine
    save.setLook('survivor', 'shawn', 'not-a-model'); // invalid look is ignored
    assert.equal(save.getLook('survivor', 'mara'), 'vampire-hunter');
    assert.equal(save.getLook('monster', 'brute'), 'horned-demon');
    assert.equal(save.getLook('survivor', 'shawn'), null);
    save.setMapTheme('dark-ritual');
    assert.equal(save.data.settings.mapTheme, 'dark-ritual');
    save.setMapTheme('bogus');
    assert.equal(save.data.settings.mapTheme, 'classic');
    save.setMapTheme('nightmare-realm');
    save.save();
    save.setLook('survivor', 'mara', null);
    assert.equal(save.getLook('survivor', 'mara'), null);
    save.setLook('survivor', 'mara', 'vampire-hunter');
    save.save();

    // Reload from storage: looks and theme survive.
    const again = new SaveManager();
    assert.equal(again.getLook('survivor', 'mara'), 'vampire-hunter');
    assert.equal(again.getLook('monster', 'brute'), 'horned-demon');
    assert.equal(again.data.settings.mapTheme, 'nightmare-realm');

    // Old save with no looks / theme fields gets valid defaults.
    const raw = JSON.parse(mem.get('hauntehall.save.v1') || 'null') || JSON.parse(JSON.stringify(again.data));
    delete raw.selected.looks; delete raw.settings.mapTheme;
    raw.selected.looks = { survivor: { mara: 'bogus', shawn: 'vampire-lord' }, monster: { brute: 'nope', stalker: 'shadow-demon' }, extra: {} };
    raw.settings.mapTheme = 'not-a-theme';
    mem.set('hauntehall.save.v1', JSON.stringify(raw));
    const old = new SaveManager();
    assert.deepEqual(old.data.selected.looks, {
      survivor: { shawn: 'vampire-lord' },
      monster: { stalker: 'shadow-demon' }
    });
    assert.equal(old.data.settings.mapTheme, 'classic');
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});
