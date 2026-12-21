# Art, audio and pack links

## Imported asset library (current build)

The game now ships a real GLB model library under `public/assets/models/`, kept
in folders by type: `characters/`, `creatures/`, `military/`, `buildings/`
(`doors/`, `interiors/`, `furniture/`, `props/`), `environment/` (`trees/`,
`plants/`, `rocks/`), `weather/`, `resources/`, `gothic/` and `materials/`.

- **161 GLB models + 17 `.lod1.glb` files** (model folder 70 MB), plus **23 PBR
  material sets = 2.7 MB** (512 px JPG). The graphics-expansion pack adds two
  generated gothic GLBs (`gothic/gothic_kit.glb`, `gothic/gothic_arsenal.glb`)
  and 11 new PBR sets.
- **Sources:** [3DAssets.dev](https://3dassets.dev/) (direct GLB downloads,
  CC0 1.0 Universal), [Poly Haven](https://polyhaven.com/) (CC0, 1k glTF
  converted to GLB, and ten texture sets resized to 512 px),
  [ambientCG](https://ambientcg.com/) (CC0, 1K-JPG zips
  resized to 512 px), [Grab3D](https://grab3d.com/) (CC0 1.0 Universal,
  ten rigged human figures; licence: https://grab3d.com/license/), four
  original skinned survivor models and two original generated gothic model
  packs built for Haunte Hall (CC0 1.0 Universal,
  see the Characters and Graphics expansion sections) and five
  user-supplied models from Samsung Quick Share files supplied by the project
  owner: the earlier [Quick Share pack](https://quickshare.samsungcloud.com/7S8PKYx9NhgN),
  `evil.zip` (Nightmare) and a missile turret FBX (Missile Battery).
  No Sketchfab, CGTrader, TurboSquid or Fab assets are used, and no images are
  used as stand-in models.
- **Licences:** every row in the tables below has its source link and licence.
  All shipped assets are CC0 unless the row says "User-supplied", so attribution
  is optional; credits are kept as good practice. The Quick Share pack gives no
  licence statement; the owner supplied those files for this game. Soundtrack
  credit: see the Audio section.

### Gothic Expansion packs (v1.6.25, CC0 and CC BY 4.0)

302 real GLB models are imported under `public/assets/models/expansion/`
(65.7 MB, manifest `public/assets/models/expansion/manifest.json`, metadata in
`src/data/gothicAssets.js`). 298 models have a JPG preview thumb in
`public/assets/ui/gothic-thumbs/<id>.jpg` (1.6 MB). Fetch or repeat the import
with `node scripts/fetch-gothic-expansion.mjs` (0 failures).

| Pack | Models | Folder | Licence | Credit | Source |
| --- | --- | --- | --- | --- | --- |
| Hollowwick Halloween | 69 | `expansion/hw/` | CC0 1.0 Universal | 3DAssets.dev | https://3dassets.dev/packs/hollowwick-halloween |
| Vampire Crypt & Gothic Cathedral | 127 | `expansion/vc/` | CC0 1.0 Universal | 3DAssets.dev | https://3dassets.dev/packs/vampire-crypt-and-gothic-cathedral |
| Dungeon Room Builder | 80 | `expansion/drb/` | CC0 1.0 Universal | 3DAssets.dev | https://3dassets.dev/packs/dungeon-room-builder |
| Ghosts & Demons | 12 | `expansion/vinish-ghosts/` | CC BY 4.0 | vinish.dev | https://vinish.dev/free-3d-models/ghosts-and-demons |
| Monsters | 6 of 12 | `expansion/vinish-monsters/` | CC BY 4.0 | vinish.dev | https://vinish.dev/free-3d-models/monsters |
| Vampires & Werewolves | 8 of 10 | `expansion/vinish-vampires/` | CC BY 4.0 | vinish.dev | https://vinish.dev/free-3d-models/vampires-and-werewolves |

- Categories in the manifest: Props 169, Architecture 89, Characters 27,
  Scenes 10, Creatures 4, Nature 3. 42 models carry skeletal or node clips.
- The 26 Vinish.Dev characters in `src/data/gothicLooks.js` are rigged with
  `Idle`, `Walk`, `Run` (humanoids) or `Idle`, `Walk`, `Run`, `Attack`, `Roar`,
  `Die` (the six monsters), `Hand_L` / `Hand_R` bones, embedded textures and
  real scale (1.29–2.65 m). GLB rigs in `src/core/Assets.js` alias clip names to
  lower case so `Idle`/`Walk`/`Run`/`Attack`/`Roar`/`Die` drive the existing
  animation code.
- Six more Poly Haven CC0 512 px texture sets were added under
  `public/assets/models/materials/` by `node scripts/fetch-gothic-textures.mjs`:
  `Hellstone` (`volcanic_rock_tiles`), `AsylumTile` (`dirty_tiles`),
  `CathedralMosaic` (`old_mosaic_floor`), `HeavenMarble` (`marble_01`),
  `RitualSlate` (`slate_floor` with a baked crimson ritual-circle overlay) and
  `NightmareBrick` (`dark_brick_wall`). Each holds `color.jpg`, `normal.jpg`
  and `roughness.jpg`, wired in `MATERIAL_SETS` (`src/core/MaterialLibrary.js`).
- **Lazy loading:** every model is registered as a non-core library entry
  `goth:<id>` in `ModelLibrary` (`src/core/ModelLibrary.js`). Nothing loads at
  boot. A look loads when it is picked or saved, theme props load when a match
  starts, and the library screen only loads thumbnails.
- **Wired into play:** 26 character looks (8 survivor looks: 6 vampires and 2
  werewolves; 3 looks for each of the 7 monsters) chosen on the character
  screen and saved per character in `selected.looks`. Ten map skins
  (`src/world/MapThemes.js`) chosen on the map screen, saved in
  `settings.mapTheme`: each sets room wallpapers and floors, the hall,
  cafeteria and utility-room walls/floors, fog colour, and places up to 56
  theme prop instances (lazy loaded, visual only, no colliders) in the corridor and around
  the building via `src/world/GothicProps.js`. Classic keeps the old random
  room styles and adds no props. A skin never changes collision, navigation,
  room sizes, doors, spawns, objectives or balance.
- **Imported scenes and architecture in play (v1.6.26):** `src/world/ImportedMaps.js`
  places real imported GLBs in two playable maps, outside the tile grid and
  visual only (no colliders). Models are lazy `goth:<id>` entries, decoded from
  quantized GLB attributes, merged per material and snapped to a 4 m grid;
  `sceneryClear()` keeps random trees and plants out of their footprints.
  - *Hollowwick Close* (Blackwood Dormitory expansion, layout and balance
    unchanged): 24 pieces / 48,578 triangles / 52 merged draw calls — scenes
    `vc-west-door-graveyard` (west) and `vc-cathe-1cf3c5bb-starter-scene`
    (east); south ruined cathedral from `vc-nave-bay` and `vc-nave-bay-blind`
    (five bays), `vc-buttress` (4), `vc-rose-window-wall`,
    `vc-transept-gable-wall`, `vc-bell-tower-base` + `vc-spire`; graveyard with
    `vc-iron-fence-gate`, `vc-iron-fence-straight` (4), `vc-mausoleum` (2),
    `vc-sexton-hut`, `vc-crypt-hatch`.
  - *Hollowwick Crypt* (new twin-gallery map): 46 pieces / 62,637 triangles /
    49 merged draw calls. Inside the lower crypt gallery: `vc-crypt-floor-tile`
    aisle, alternating `vc-ossuary-wall` / `vc-burial-niche-wall` along the
    north wall, `vc-crypt-pillar` along the south wall. Outside: scenes
    `vc-west-door-graveyard` (west) and
    `drb-three-room-dungeon-f16c3a34-starter-scene` (east); south crypt row of
    `vc-tomb-chamber`, `vc-crypt-corridor-stra`, `vc-crypt-corridor-nich` (2),
    `vc-crypt-corridor-door`, `vc-crypt-chapel`, `vc-mausoleum` (2) and
    `vc-crypt-hatch`.
  - The remaining props/creatures/nature models stay in the asset library and
    theme prop pools.
- **Overhaul UI and atmosphere (v1.6.27; no new external asset files):**
  - *Branching skill tree* — `UI._renderSkillCanvas` in `src/ui/UI.js` plus
    `src/gothic.css`: central Survivor Core medallion, four tier hubs, an SVG
    root spine with curved boughs, tendrils and dashed links, and 21 branch
    columns with ten positioned rank nodes each (210 `.skill-node` buttons).
    Uses the existing `SKILL_TIERS`, `SKILL_BRANCHES`, `SKILL_GLYPH`, costs,
    ranks, prerequisites and save data unchanged.
  - *Forbidden Library lore archive* — `loreTab` in `src/ui/ExpansionUI.js`,
    `#lore-reader` in `index.html` and `src/expansion.css`: leather-and-wood
    shelf cards (found books with OPEN PAGE, sealed locked records), plus an
    aged parchment page reader with torn edges, fold creases, stains, wax
    seal, per-category paper styles (`data-kind`), readable serif body text,
    zoom, prev/next paging, scroll and Esc/arrow keys. New discoveries show
    the page with a NEW PAGE stamp when the player returns to the menu or
    opens the archive.
  - *Ultra quality and map ambience* — `QUALITY.ultra` in
    `src/data/content.js` and the settings panel; `MapBuilder._buildAmbient`
    / `_updateAmbient` add one `THREE.Points` ember or dust layer per map
    (26 / 56 / 96 / 150 points for Low / Medium / High / Ultra, colour palette
    per map, drawn from the same per-frame clock as the map effects).
  - All overhaul visuals are procedural CSS/SVG/Three.js work: no new image,
    model, audio or font files. External asset credits are unchanged
    (`docs/CREDITS.md`).
- **Asset library UI:** menu button GOTHIC ASSETS opens `#asset-library` with
  search, category chips, pack chips, 302 cards (preview, name, pack, licence,
  triangle count, animation count) and a detail panel (category, licence,
  credit, height, clips, file path, library key, source link).
- **Skipped sources:** the ASAP Haunted Manor pack (custom licence, zip-only
a  download flow), itch.io packs and Sketchfab were not imported.

### Imported CC0 graphics (v1.6.x, graphics only)

A second, separately organised library lives in
`public/assets/models/imported/` with its own `manifest.json` (35 GLBs,
CC0 1.0 Universal). Every file is registered in `src/core/ModelLibrary.js`
under an `mw:` key and is used by the game. Extra downloaded models that no
system used were removed.

- **Weapons (18):** Mint (`cross-pein-hammer`, `low-poly-sword`,
  `low-poly-medieval-hand-axe`, `antique-katana`, `saw-blade`,
  `medieval-pike-spear`, `dwarven-war-hammer`, `fantasy-orc-cleaver-sword`,
  `medieval-halberd`, `fixed-blade-survival-knife`, `wooden-baseball-bat`,
  `double-bladed-war-axe`, `sci-fi-energy-sword`, `fantasy-war-hammer`,
  `claymore-greatsword`) and Quaternius (`medievalweapons__Scythe`,
  `survival__Shovel`, `medievalweapons__Axe`). The first-person viewmodel in
  `src/entities/Player.js` loads the matching GLB when equipped and falls back
  to the code-built mesh if it is not ready. Weapon stats and hit timing do not
  change.
- **Guns and turrets:** helper guns use Quaternius Survival/Animated Guns
  (`qgun_pistol`, `qgun_p90`, `qgun_rifle`). Core turrets `mw:turret_gun`,
  `mw:turret_cannon`, `mw:turret_laser`, `mw:turret_long`, `mw:turret_gear`
  are Quaternius Turret Pack models wired into `buildModelStructure` for the
  Gun, Twin Cannon, Longshot, Rail, Frost and Impaler turret families.
- **Room props (9):** Quaternius Furniture and Medieval Dungeon models
  (bookcase, chair, table, plant, barrel, candelabrum, chest, crate and
  first-aid kit) load with the interior dressing in
  `src/world/Dressing.js` and sit against walls; collision and build tiles are
  untouched.
- **Shop and skill-tree graphics:** `shopImageFor()` in `src/core/Shop.js`
  maps shop cards to 19 downloaded Mint render previews under
  `public/assets/ui/imported/`; the shop shows animated previews, hover tilt,
  owned/rarity glow and cost states. The skill tree adds illustrated inline
  SVG branch glyphs, rank fill, glowing unlocked nodes and animated links in
  `src/ui/UI.js` and `src/styles.css`. Progression and prices are unchanged.

### Graphics expansion (original gothic arsenal, architecture kit and PBR sets)

This graphics-only pass adds real assets without changing weapon IDs, stats,
items, prices, progression, combat, collision, navigation, rooms, doors or
build slots. Regenerate the files with `node scripts/fetch-graphics-textures.mjs`,
`node scripts/build-gothic-kit.mjs` and `node scripts/build-gothic-arsenal.mjs`
(shared helpers in `scripts/gothic-build-utils.mjs`).

- **Gothic arsenal — `gothic/gothic_arsenal.glb`** (CC0 1.0 Universal, original
  models built for Haunte Hall with Three.js + `GLTFExporter`; 52 nodes, 1,535
  source meshes, about 40.7k triangles, 3.7 MB). Registered as core key
  `ars:gothic_arsenal`. It holds one named node per non-CC0 melee weapon (32:
  `w_pipe`, `w_machete`, `w_crowbar`, `w_stopSign`, `w_chainsaw`, `w_golfClub`,
  `w_wrench`, `w_obsidianCleaver`, `w_sunFireAxe`, `w_voidReaper`,
  `w_titanBreaker`, `w_heavenSplitter`, `w_pocketKnife`, `w_woodenClub`,
  `w_rustyCleaver`, `w_tireIron`, `w_policeBaton`, `w_firePoker`,
  `w_spikedClub`, `w_switchblade`, `w_electricAxe`, `w_frostHatchet`,
  `w_serratedBlade`, `w_crusherMaul`, `w_infernoSword`, `w_thunderHammer`,
  `w_eclipseBlade`, `w_dragonSlayer`, `w_celestialAxe`, `w_abyssReaver`,
  `w_starlightBlade`, `w_worldEnder`) and per gun (20: `w_gun_<id>` for every
  entry in `GUNS`). Each has its own geometry, 17 shared materials (blackened
  steel, weathered steel, aged silver, antique gold, copper, rust, crimson,
  wood, leather, bone, rubber and six emissive rune/ember/frost/lens glows).
  `Player.js` extracts the matching node, merges it into one mesh per material
  (cutting each weapon to a handful of draw calls), swaps steel/gold/wood/rust
  materials for shared textured PBR sets and fits it to the existing hand
  slot. The 18 CC0 melee imports stay first choice for their IDs; procedural
  fallbacks stay in place for every weapon.
- **Gothic architecture kit — `gothic/gothic_kit.glb`** (CC0 1.0 Universal,
  original; 19 nodes, 522 source meshes, about 15.1k triangles, 1.26 MB).
  Library key `lib:gothic_kit` loads lazily. Nodes: `arch`, `pillar`,
  `pillar_broken`, `sconce`, `candelabra`, `chandelier`, `chains`, `banner`,
  `skull_pile`, `gargoyle`, `rubble`, `coffin`, `altar`, `railing`, `runner`,
  `window_gothic`, `pew`, `wainscot`, `brazier`. `GothicArchitecture.js`
  merges every placed piece into one mesh per PBR material bucket, then adds:
  pointed stone arches across 3-tile halls, 1.5 m velvet runners with gold
  borders down hall centre lines, wall sconces with emissive candles, tattered
  crimson banners, wall pillars, stained-glass windows, hanging chains, floor
  candelabra, rubble and skull piles, gargoyles and braziers at the main
  corridor entrance, and a coffin or two against corridor walls. Placement is
  purely visual on top of the tile grid and avoids doors, scrap piles and hall
  ends. In the checked Blackwood map it placed 82 pieces (7 arches, 21 runner
  sections, 20 sconces, 8 banners, 5 pillars, 3 windows, 4 chains, 3 candelabra,
  5 rubble/skull piles, plus focal pieces) in 19 draw calls and about 52k
  triangles.
- **Surface upgrade:** `MapBuilder.js` now maps Blackwood to wood floor +
  peeling wallpaper, Hollow Creek to gothic tile floor + cracked plaster,
  Ashwood to blood-stained stone floor + dungeon brick, and Chapel to dark
  marble + carved stone walls, all with an instanced carved cornice under the
  wall cap. `MaterialLibrary.js` has 11 new 512 px PBR sets (colour, normal,
  roughness); `blood_stone` is built from the packed-stone set with a baked
  crimson stain overlay. See the materials table below for Poly Haven IDs.

### How the library stays light

- `src/core/ModelLibrary.js` holds **124 keys**: **56 core models preload at
  boot (18.8 MiB)** and **68 library-only keys (18.1 MiB) load on demand**
  with `window.__models.load(key)`, so they cost nothing until a feature uses
  them. The fourteen survivor GLBs total 5.2 MiB (the four new original models
  add 1.37 MiB); the eight older survivor figures moved to library-only keys. Five user-supplied models come from Quick Share
  files: the Butcher (`flayed_butcher.glb`, core, 1.17 MB), the turret
  (`turret_turel.glb`, core, 173 KB), the jukebox (`jukebox.glb`, library only,
  617 KB, loaded by `Dressing.js` in the cafeteria), the Nightmare
  (`creatures/nightmare.glb`, core, 0.95 MB, from `evil.zip`) and the Missile
  Battery (`military/missile_turret.glb`, core, 0.89 MB, from the missile
  turret FBX). The old Butcher (`infected_runner.glb`), the old turret
  (`heavy_tripod_mg.glb`) and the earlier Nightmare figure
  (`characters/armoured_heavy.glb`) stay as library-only keys
  (`lib:infected_runner`, `lib:heavy_tripod_mg`, `lib:char_heavy`).
- Every builder in `src/core/Assets.js` and `src/world/MapBuilder.js` checks for
  a loaded model first and falls back to the old procedural art if it is missing,
  so a missing or late file never breaks a match.
- **LOD1 files** are made with `gltf-transform` + `meshoptimizer`. They are
  fetched lazily the first time an LOD needs them and swapped by camera distance
  (9–18 m): `gorgehold_scout`, `gothic_bed`, `portable_generator`,
  `wooden_crate`, `school_chair`, `barrel`, `wooden_table`,
  `potted_plant_small`, `potted_plant_large`, `quiver_tree`, `tree_stump`,
  `dead_tree_trunk`, `shrub`, `nettle_plant`, `rock`, `island_tree_02`,
  `investigation_house_cutaway`, `gorgehold_scout`. LOD1 triangle counts are in
  the tables. The four interiors used for the room dressing load on demand
  (main files only, 2.9 MB: cutaway 1.6 MB, cathedral 0.5 MB, staircase
  0.4 MB, timber house 0.3 MB); they are never part of the boot preload.
- `src/core/MaterialLibrary.js` loads 23 PBR sets (colour, normal, roughness,
  512 px JPG): 12 ambientCG sets plus 11 graphics-expansion sets. Current map
  surfaces: Blackwood = `WoodFloor051` floor + `WallpaperPeeling` walls + wood
  cornice; Hollow Creek = `TilesGothic` floor + `PlasterCracked` walls (+ wood
  cornice); Ashwood = `BloodStone` floor + `DungeonBrick` walls (+ wood
  cornice); Chapel = `MarbleBlack` floor + `StoneCarved` walls and cornice;
  all maps = `Grass004` ground. The same sets texture the generated kit and
  weapon materials.
- Model materials are clamped at load (metalness ≤ 0.35, roughness ≥ 0.5)
  because the game has no environment map.
- **Offline:** `dist/sw.js` precaches the app shell including the whole model
  library and material sets. Checked with the network off before this expansion:
  the game booted, all core models and the material sets loaded, and the menu
  appeared. The two generated gothic GLBs and new JPG sets are static files in
  the same public folders for the service worker to cache.

### What is wired into play

- **Survivors:** the ten original survivor roles each have a real, skinned
  human figure from [Grab3D](https://grab3d.com/) (CC0 1.0 Universal,
  AI-assisted; see the Characters table). Each role has its own look, hair,
  clothing colour, height and build — builds run from slim (Nia 0.94 × 0.95)
  through fit (Juno, Sable) to stocky and hulking (Bram 1.09, Theo 1.13 × 1.03).
  All ten have `idle`, `walk`, `run` and `grasp` clips, one 448 px base-colour
  texture, smooth normals and **8,000–11,538 triangles** (the old 3DAssets
  figures were 13k–16k). Scars and tattoo marks are painted into the colour
  atlas where the UV layout allows it (cheek, brow or jaw scars, forearm
  sleeves, neck bars).
  Shawn, Tiff, Jess and Wayne also use human Grab3D rigs as their primary
  figures (own look, hair, clothing, `idle` / `walk` / `run` / `grasp` clips).
  Shawn and Tiff now have their own dedicated figures: Shawn = `char:broker`
  (`survivor_broker.glb`, Grab3D Businessman: navy pinstripe three-piece suit,
  dark slick hair, beard; 0.98 × 1.03 × 0.98), Tiff = `char:bruiser`
  (`survivor_bruiser.glb`, Grab3D Kunoichi: high ponytail, indigo shinobi gi,
  red sash; 1.0 × 1.01 × 0.98). Kestrel Vane has her own researcher look =
  `char:kestrel` (`survivor_kestrel.glb`, Grab3D Scientist: grey curls,
  glasses, teal knit, white lab coat; 1.0 × 1.04 × 1.0), and Wayne's techwear
  figure moved to its own key and file `char:cursed` (`survivor_cursed.glb`,
  Grab3D Cyberpunk Character, pale cyan-blue tint, 0.97 × 1.01 × 0.97) so the
  two no longer share a model. Jess = `char:sable` (cool teal tint, 1.0).
  `SURVIVOR_MODEL` in `src/core/Assets.js` sets these.
  Their original low-poly skinned models (CC0 1.0 Universal, built for this
  game; one skinned mesh with vertex colours, no texture files, 24–26 bones,
  `idle` / `walk` / `run` / `grasp` clips, **1,514–1,954 triangles**) stay as
  `SURVIVOR_MODEL_FALLBACK`: Shawn's wide-brim hat, split coat tails, satchel
  and ledger; Tiff's broad bare arms, bandage wraps, knuckle guards and
  two-bone ponytail; Jess's layered pauldrons, half helm, tassets, greaves and
  strapped tower shield; Wayne's gaunt hooded shape, three-bone ragged cloak
  and glowing cyan shards. If the human rig is missing, the fallback low-poly
  model loads; if that is missing too, the procedural `Character` rig is used.
  AI bots also use these figures. The eight older 3DAssets figures are
  now library-only keys (`lib:char_*`).
- **UI portraits (1.6.24):** 21 JPEGs (360 × 360, about 10 KB each) in
  `public/assets/ui/portraits/<id>.jpg` were rendered from the in-game GLB
  figures (14 survivors and 7 monsters, including The Warden); Shawn, Tiff
  and Kestrel Vane show their new figures (navy suit, shinobi wraps, lab
  coat). The survivor
  and monster select cards and the Story Mode cards, campaign banner and
  Wayne's allies panel show these images; the card falls back to initials (and
  Story Mode to the old flat SVG) if an image is missing.
- **Per-room wallpapers and floors (1.6.24):** `src/world/RoomStyles.js` gives
  each bedroom its own wallpaper and floor set, applied to the imported
  interior wall and floor pieces in `Dressing.js` with world-metre UVs and
  shared cached materials. Six wallpapers (`crimson-damask`, `moss-damask`,
  `blue-damask`, `ivory-plaster`, `cracked-plaster`, `oak-panel`) and six
  floors (`oak-plank`, `walnut-plank`, `crimson-carpet`, `gothic-tile`,
  `black-marble`, `old-tile`) cycle per room, so Blackwood's 12 bedrooms show
  6 distinct wallpaper + floor pairs. Hall layout, room sizes, doors, collision
  and build slots do not change.
- **Monsters:** stalker, brute, screamer, phantom (translucent violet tint) and
  Nightmare use animated creature GLBs. The Nightmare (`nightmare.glb`,
  user-supplied from `evil.zip`) is a horned executioner with a sword and a
  tattered cape, 58,830 triangles, fitted to 1.6 × 2.7 × 1.6 m; it is a static
  mesh with vertex-colour mottling (`mottleMonster` in `Assets.js`) that adds
  grain and darker patches to untextured monster meshes. Nightmare and the
  other untextured monsters use this mottling. The Butcher
  (`flayed_butcher.glb`, user-supplied `Monster_4`) is a skinned model: 7
  skinned meshes, 67 bones, 30,016 triangles, 512 px body and plank base
  colour textures and a 256 px emissive map. It has five baked clips: `idle`,
  `walk`, `run`, `arm-swing` (attack) and `head-turn` (roar). Its atlas colours
  stay as authored (no tint). The glow ring and core stay in code.
- **Structures:** bed (`gothic_bed`, tiers 1–5 with code lanterns and glow
  ring), turret (`turret_turel`, user-supplied low-poly sci-fi turret, 2,323
  triangles, barrel along +Z, on the code steel pedestal, aims at targets),
  missile battery (`missile_turret.glb`, user-supplied low-poly rocket turret,
  13,980 triangles, rockets and blast radius from code), generator
  (`portable_generator`), and copper / silver / gold / crystal ore nodes. The
  core ore chunk (`ore_chunk` with per-tier gem tint) is the fallback; when
  the library model is ready, copper uses `lib:ore_stone_pile`, gold uses
  `lib:gold_bar` and crystal uses `lib:crystal_cluster`. Medical Station uses
  `lib:medical_box` and Repair Station uses `lib:repair_bench` (lazy load,
  `KIND_LIBRARY` in `Construction.js`, code fallback).
- **Doors:** each upgrade tier uses a real leaf. Single leaves (about 0.9 m
  wide) are paired into a double door to fill the 1.84 m opening:
  tier 1 panelled door, tier 2 solid cell door (wood tint + code iron bands,
  rivets and brace), tier 3 blast door (steel tint + vision slit and rivets),
  tier 4 bulkhead door (rotated, blue-grey clad + code glowing coil overlay),
  tier 5 chamber end door (round vault door in a dark backing plate with code
  glow strips and control pad). From level 6 the door cycles through nine
  library door leaves (`LIB_DOOR_MODEL` in `MapBuilder.js`: carved entrance,
  armoury, hotel corridor, portal, barred cell, large castle, rollershutter,
  sheet metal and barred leaf), loaded on demand with the code leaf as
  fallback. Frames, lanterns, hinges, rank studs and the tier glow colours
  stay in code.
- **Props:** cafeteria tables (`wooden_table` ×3 per long table), chairs,
  lockers, barrels, crates and room nightstands, corridor plants, scrap piles
  with glint. Dressing also places eight library props lazily per map
  (`LIB_PROPS` in `Dressing.js`: planter box, ration tins, bandage bundles,
  fuel drums, medical boxes, wooden chairs) and two wildlife zones with the
  timber wolf and forest boar models outside or beside the dorm.
- **Dorm interiors (`src/world/Dressing.js`):** the four imported interiors
  dress the tile dorm after the match starts. They are loaded lazily (never at
  boot), fitted, turned and merged per material into a few meshes per zone; a
  distance pass in `World.update` keeps only zones near the camera focus.
  - Bedrooms (12 on Blackwood): parquet floor (`000-wood-floor`) and real
    window wall (`010-exterior-wall`) from up to 9 m; inside the room (or at
    its door) plaster wall panels (`006-interior-wall`), bed (`046-bed`),
    nightstand (`047-nightstand`), lit lamp (`048-table-lamp`), rug (`044-rug`)
    and one extra piece per room — dresser with mirror (`049-dresser-mirror`),
    shelving (`041-shelving`) or workbench (`039-workbench`). The code-built
    window, poster, crate and floor stain are hidden.
  - Corridor: checkerboard stone floor from the cathedral nave
    (`cathedral_nave_crypt` `006-nave-floor-tile`) and a real panelled doorway
    wall (`017-interior-door`) on the south wall when close.
  - Cafeteria: checkerboard stone floor, plaster walls, sofa (`042-sofa`), rug,
    floor lamp (`045-floor-lamp`), workbench, shelving, two cathedral pews
    (`004-pew`), a candelabra (`019-candelabra`) and the wooden staircase from
    `house_staircase` in place of the code stairs. A user-supplied jukebox
    (`lib:jukebox`, 8,265 triangles) stands against the north wall, clear of
    the workbench and vending machines.
  - Electrical room: parquet floor, plaster walls, fuse-box wall
    (`007-fuse-box-wall`), workbench, boiler (`040-boiler`), shelving, floor
    lamp and the wooden staircase in place of the code stairs.
  - Exterior: the half-timbered `timber_house_large` cottage stands outside
    the west wall (shown within 24 m).
  The tile floor and walls, caps, doors, collision, Nav grid, build slots and
  room claiming are unchanged; the real pieces sit on top as decoration.
- **Exterior:** real wood / tile floors, PBR walls and a grass ground, plus
  about 60 scattered scenery objects per map: island tree, pines, oak, birch
  and dead-trunk trees, stumps, fallen logs, rocks, ferns, shrubs and grass
  tufts (no colliders; all outside the walls).

### What could not be got

- **People:** the direct-download sites had only one realistic skinned human
  before step 2. Ten rigged humans were then found on Grab3D (CC0 1.0) and now
  fill every role. Their source meshes are 300k-triangle AI-assisted sculpts
  (Meshy image-to-3D, cleaned and rigged by Grab3D); they were reduced here to
  8k–11.5k triangles, so fine facial detail of the originals is not kept.
- **Walk-in buildings:** the four imported interiors are roofless cutaway set
  pieces, not playable levels. They are fitted onto the tile grid (non-uniform
  scale where a wall span differs from the source piece); the grid stays the
  single source of truth for collision, Nav, doors and building slots.
- **Weather models:** the direct-download sites had no CC0 weather models apart
  from the 3DAssets "VFX Mesh Library" effect meshes (rain splash ring,
  lightning strike, chain lightning arc, poison / smoke cloud lobes, dust puffs,
  falling leaves, embers, breath fog). These are imported to `weather/` but are
  library-only; rain, fog, darkness and particles are still code effects.
- **Other files in the Quick Share pack:** nine of the twelve files were not
  used. The two human figures, the other OBJ and FBX meshes, the extra texture
  sets, the Blender scene (`Zombie_Schoolgirl.blend`) and the rest of the Unity
  package were skipped: they need Blender, have no rig, or do not fit the
  current pipeline. The Unity package was used only for `Monster_4`.
- **`Survival_Character_5.1.zip`:** this is an Unreal Engine 5 project (`.uproject`,
  `.uasset` and `.umap` files). It has no FBX or GLB mesh, so it cannot load in
  the web or Android build and is not used. `evil.zip` was used (its 58,830
  triangle decimation is the Nightmare), and the missile turret FBX became the
  Missile Battery.
- **Dense photoreal forest:** Poly Haven trees are million-triangle scans
  (`island_tree_02` was reduced from 1.07M to 17k triangles, LOD1 4.3k). Fitting
  many of them in a 33 MB budget was not possible, so the treeline mixes one
  Poly Haven species with lighter 3DAssets trees. Grass is a PBR ground texture
  with imported tufts, not a full blade field.

### What is still built in code

- Tile walls, floors, caps and trims (instanced boxes and planes) still form
  the grid under the imported panels, plus door frames, lanterns, glow overlays
  and rank studs. The imported wall panels are roofless, so the tile caps stay
  on top.
- Code-built props still in use where no imported piece replaced them:
  counters, vending machines, ceiling fixtures, posters (hidden in dressed
  rooms), blood stains, scrap sparkle, electric and slow traps, alarm, camera,
  research station, baskets and other small props. The
  corridor south wall and the outer wall faces beyond the placed panels stay
  tile.
- All fallback procedural characters, monsters, structures, doors and props used
  when a GLB is not loaded; all UI, particles, tracers, weather effects, sound
  effects and the map generator itself.

## Full asset list by folder

### `buildings/doors/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Armoury Door (Mega Weapon Pack) | `armory_door.glb` | `lib:armory_door` | [3DAssets.dev #33433](https://3dassets.dev/asset/mega-weapon-pack-armoury-door-458b0887) | CC0 1.0 Universal | 2892 | 59 KB | Library only (lazy load) |
| Blast Door (Nuclear Power Station and Control Room) | `blast_door.glb` | `door:2` | [3DAssets.dev #36877](https://3dassets.dev/asset/nuclear-power-station-and-control-room-blast-door-8eab95de) | CC0 1.0 Universal | 1712 | 72 KB | Wired: door tier 3 base leaf (double door, steel tint) |
| Corridor Door Bulkhead (Arctic Station FPS Kit) | `bulkhead_door.glb` | `door:3` | [3DAssets.dev #28475](https://3dassets.dev/asset/arctic-station-fps-kit-corridor-door-bulkhead-0a8a13f8) | CC0 1.0 Universal | 10548 | 430 KB | Wired: door tier 4 base leaf (double door, rotated, electrified overlay) |
| Carved Entrance Door (Desert Caravanserai and Bazaar) | `carved_door.glb` | `lib:carved_door` | [3DAssets.dev #30450](https://3dassets.dev/asset/desert-caravanserai-and-bazaar-carved-entrance-door-2f8fe990) | CC0 1.0 Universal | 7508 | 127 KB | Library only (lazy load) |
| cell door barred (Prison Complex Builder) | `cell_door_barred.glb` | `lib:cell_door_barred` | [3DAssets.dev #25588](https://3dassets.dev/asset/prison-complex-builder-cell-door-barred-a0e85427) | CC0 1.0 Universal | 4052 | 196 KB | Library only (lazy load) |
| solid cell door (Prison Complex Builder) | `cell_door_solid.glb` | `door:1` | [3DAssets.dev #25589](https://3dassets.dev/asset/prison-complex-builder-solid-cell-door-5d978e5f) | CC0 1.0 Universal | 5372 | 258 KB | Wired: door tier 2 base leaf (double door, wood tint) |
| Recovered Cell Isolation Locker (Gorgehold Survivor Gallery and Operations) | `cell_isolation_locker.glb` | `lib:cell_isolation_locker` | [3DAssets.dev #32856](https://3dassets.dev/asset/gorgehold-survivor-gallery-and-operations-recovered-ce-a32b9000) | CC0 1.0 Universal | 30912 | 539 KB | Library only (lazy load) |
| Chamber End Door (Spacecraft Thermal Test Chamber) | `chamber_end_door.glb` | `door:4` | [3DAssets.dev #32024](https://3dassets.dev/asset/spacecraft-thermal-test-chamber-chamber-end-door-449dc4c4) | CC0 1.0 Universal | 8808 | 160 KB | Wired: door tier 5 round vault door in dark backing plate |
| Door Barred Leaf (Modular Survival Base Builder) | `door_barred_leaf.glb` | `lib:door_barred_leaf` | [3DAssets.dev #24203](https://3dassets.dev/asset/modular-survival-base-builder-door-barred-leaf-61f33d17) | CC0 1.0 Universal | 344 | 19 KB | Library only (lazy load) |
| Door Sheet Metal Leaf (Modular Survival Base Builder) | `door_sheet_leaf.glb` | `lib:door_sheet_leaf` | [3DAssets.dev #24202](https://3dassets.dev/asset/modular-survival-base-builder-door-sheet-metal-leaf-8e81f2b5) | CC0 1.0 Universal | 352 | 20 KB | Library only (lazy load) |
| Hotel corridor door (Backrooms and Liminal Spaces Kit) | `hotel_corridor_door.glb` | `lib:hotel_corridor_door` | [3DAssets.dev #25325](https://3dassets.dev/asset/liminal-spaces-kit-hotel-door-07d35d7d) | CC0 1.0 Universal | 2696 | 163 KB | Library only (lazy load) |
| Large Castle Door | `large_castle_door.glb` | `lib:large_castle_door` | [Poly Haven `large_castle_door`](https://polyhaven.com/a/large_castle_door) | CC0 | 7582 | 471 KB | Library only (lazy load) |
| Panelled interior door (Haunted House and Ghost Hunting Kit) | `panelled_door.glb` | `door:0` | [3DAssets.dev #26695](https://3dassets.dev/asset/paranormal-investigation-house-interior-door-3d3cfbcc) | CC0 1.0 Universal | 2476 | 135 KB | Wired: door tier 1 base leaf (double door) |
| Portal Door (Vampire Crypt and Gothic Cathedral) | `portal_door.glb` | `lib:portal_door` | [3DAssets.dev #22956](https://3dassets.dev/asset/vampire-crypt-and-gothic-cathedral-portal-door-35e02a92) | CC0 1.0 Universal | 1116 | 60 KB | Library only (lazy load) |
| Rollershutter Door | `rollershutter_door.glb` | `lib:rollershutter_door` | [Poly Haven `rollershutter_door`](https://polyhaven.com/a/rollershutter_door) | CC0 | 1104 | 181 KB | Library only (lazy load) |

### `buildings/furniture/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bunk Bed Twin (Bedroom and Living Room Furniture) | `bunk_bed.glb` | `lib:bunk_bed` | [3DAssets.dev #38772](https://3dassets.dev/asset/bedroom-and-living-room-furniture-bunk-bed-twin-1f611645) | CC0 1.0 Universal | 3456 | 124 KB | Library only (lazy load) |
| Filled bookshelf (Haunted House and Ghost Hunting Kit) | `filled_bookshelf.glb` | `lib:filled_bookshelf` | [3DAssets.dev #26735](https://3dassets.dev/asset/paranormal-investigation-house-bookshelf-f0589701) | CC0 1.0 Universal | 5424 | 277 KB | Library only (lazy load) |
| Gothic Bed 01 | `gothic_bed.glb` | `struct:bed` | [Poly Haven `GothicBed_01`](https://polyhaven.com/a/GothicBed_01) | CC0 | 18745 (3749) | 778 KB | Wired: bed structure tiers 1-5 (LOD1) |
| Hanging Industrial Lamp | `hanging_industrial_lamp.glb` | `lib:hanging_industrial_lamp` | [Poly Haven `hanging_industrial_lamp`](https://polyhaven.com/a/hanging_industrial_lamp) | CC0 | 5716 | 384 KB | Library only (lazy load) |
| Nurse Station Desk with Call Panel (Care Home and Day Room) | `nurse_station_desk.glb` | `lib:nurse_station_desk` | [3DAssets.dev #35749](https://3dassets.dev/asset/care-home-and-day-room-nurse-station-desk-bd2950c1) | CC0 1.0 Universal | 3354 | 139 KB | Library only (lazy load) |
| Repair Bench (Wipe Day Survival Island) | `repair_bench.glb` | `lib:repair_bench` | [3DAssets.dev #27467](https://3dassets.dev/asset/wipe-day-survival-island-repair-bench-6d198c17) | CC0 1.0 Universal | 356 | 19 KB | Library only (lazy load) |
| School Chair 01 | `school_chair.glb` | `prop:chair` | [Poly Haven `SchoolChair_01`](https://polyhaven.com/a/SchoolChair_01) | CC0 | 5072 (1268) | 216 KB | Wired: cafeteria chairs (LOD1) |
| Shelf 01 | `shelf.glb` | `lib:shelf` | [Poly Haven `Shelf_01`](https://polyhaven.com/a/Shelf_01) | CC0 | 182 | 134 KB | Library only (lazy load) |
| Single Bed (Cozy Home Interiors) | `single_bed.glb` | `lib:single_bed` | [3DAssets.dev #17186](https://3dassets.dev/asset/cozy-home-interiors-single-bed-7cf46abc) | CC0 1.0 Universal | 656 | 34 KB | Library only (lazy load) |
| Stores Locker (Submarine Interior and Control Room) | `stores_locker.glb` | `prop:locker` | [3DAssets.dev #36510](https://3dassets.dev/asset/submarine-interior-and-control-room-stores-locker-d0b59ff9) | CC0 1.0 Universal | 640 | 24 KB | Wired: utility room lockers |
| Double wardrobe (Haunted House and Ghost Hunting Kit) | `wardrobe.glb` | `lib:wardrobe` | [3DAssets.dev #26716](https://3dassets.dev/asset/paranormal-investigation-house-wardrobe-5da252d8) | CC0 1.0 Universal | 1092 | 39 KB | Library only (lazy load) |
| Wooden Bookshelf Worn | `wooden_bookshelf.glb` | `lib:wooden_bookshelf` | [Poly Haven `wooden_bookshelf_worn`](https://polyhaven.com/a/wooden_bookshelf_worn) | CC0 | 6063 | 332 KB | Library only (lazy load) |
| Wooden Chair 01 | `wooden_chair.glb` | `lib:wooden_chair` | [Poly Haven `WoodenChair_01`](https://polyhaven.com/a/WoodenChair_01) | CC0 | 7995 | 374 KB | Wired: room dressing prop (lazy load, `Dressing.js`) |
| Wooden Table 02 | `wooden_table.glb` | `prop:table` | [Poly Haven `WoodenTable_02`](https://polyhaven.com/a/WoodenTable_02) | CC0 | 1514 (604) | 171 KB | Wired: cafeteria refectory tables (3 per table, LOD1) |

### `buildings/interiors/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Cathedral Nave and Crypt (Vampire Crypt and Gothic Cathedral) | `cathedral_nave_crypt.glb` | `lib:cathedral_nave_crypt` | [3DAssets.dev #23058](https://3dassets.dev/asset/vampire-crypt-and-gothic-cathedral-cathe-1cf3c5bb-starter-scene) | CC0 1.0 Universal | 10262 | 506 KB | Wired: checkerboard floor slabs (`006-nave-floor-tile`), pews (`004-pew`), candelabra (`019-candelabra`) in corridor and cafeteria (lazy load, `Dressing.js`) |
| House staircase (Haunted House and Ghost Hunting Kit) | `house_staircase.glb` | `lib:house_staircase` | [3DAssets.dev #26706](https://3dassets.dev/asset/paranormal-investigation-house-house-staircase-b3f746ca) | CC0 1.0 Universal | 9136 | 436 KB | Wired: wooden cellar staircase in cafeteria and electrical room (lazy load, `Dressing.js`) |
| Investigation house cutaway (Haunted House and Ghost Hunting Kit) | `investigation_house_cutaway.glb` (+ `.lod1.glb`) | `lib:investigation_house_cutaway` | [3DAssets.dev #26895](https://3dassets.dev/asset/paranormal-investigation-house-investiga-30208f4c-starter-scene) | CC0 1.0 Universal | 96832 (14304) | 1625 KB | Wired: plaster walls, window walls, panelled doorway wall, parquet floors, bed, nightstand, lamp, rug, dresser, shelving, workbench, boiler, sofa, floor lamp (lazy load, `Dressing.js`) |
| Timber House Large (Medieval MMO Starter Realm) | `timber_house_large.glb` | `lib:timber_house_large` | [3DAssets.dev #28760](https://3dassets.dev/asset/medieval-mmo-starter-realm-timber-house-large-4ffa48c3) | CC0 1.0 Universal | 5800 | 284 KB | Wired: half-timbered house outside the west wall (lazy load, `Dressing.js`) |

### `buildings/props/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Barrel_01 | `barrel.glb` | `prop:barrel` | [Poly Haven `Barrel_01`](https://polyhaven.com/a/Barrel_01) | CC0 | 2682 (803) | 224 KB | Wired: barrels (LOD1) |
| Jukebox (user-supplied) | `jukebox.glb` | `lib:jukebox` | User-supplied (Samsung Quick Share pack) | User-supplied (licence not stated) | 8265 | 617 KB | Wired: cafeteria north wall (lazy load, `Dressing.js`) |
| Medical Box | `medical_box.glb` | `lib:medical_box` | [Poly Haven `medical_box`](https://polyhaven.com/a/medical_box) | CC0 | 3718 | 261 KB | Wired: Medical Station and room dressing prop (lazy load) |
| Portable Generator | `portable_generator.glb` | `struct:generator` | [Poly Haven `portable_generator`](https://polyhaven.com/a/portable_generator) | CC0 | 14559 (4708) | 777 KB | Wired: generator structure (LOD1) |
| Wooden Crate 01 | `wooden_crate.glb` | `prop:crate` | [Poly Haven `wooden_crate_01`](https://polyhaven.com/a/wooden_crate_01) | CC0 | 6576 (1484) | 315 KB | Wired: crates and room nightstands (LOD1) |

### `characters/`

**Grab3D survivor figures (step 2, wired to every role).** The ten original
survivors plus the dedicated Shawn, Tiff and Wayne figures are from
[Grab3D](https://grab3d.com/) under CC0 1.0 Universal (licence:
https://grab3d.com/license/), downloaded from `https://grab3d.com/dl/<slug>-rigged/<slug>-rigged.glb`.
Grab3D states that its characters are **AI-assisted**: base meshes come from
Meshy image-to-3D, then are cleaned, retopologised and rigged by Grab3D. For
this game each figure was cut from ~300k to 8k–11.5k triangles, given one
448 px JPEG base-colour texture, smooth vertex normals, and extra `idle` and
`grasp` clips on top of the source `walk` / `run` clips. Scar and tattoo marks
are painted into the colour atlas.

| Asset | File | Key | Source | Licence | Tris | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Businessman (rigged) | `survivor_broker.glb` | `char:broker` | [Grab3D businessman](https://grab3d.com/models/characters/businessman/) | CC0 1.0 Universal, AI-assisted | 7992 | 343 KB | Wired: Shawn, Broker (navy pinstripe three-piece suit, dark slick hair, beard) |
| Business Woman (rigged) | `survivor_mara.glb` | `char:mara` | [Grab3D business-woman](https://grab3d.com/models/characters/business-woman/) | CC0 1.0 Universal, AI-assisted | 8000 | 342 KB | Wired: survivor Mara (pinstripe suit, jaw scar, neck bars) |
| Construction Worker (rigged) | `survivor_ellis.glb` | `char:ellis` | [Grab3D construction-worker](https://grab3d.com/models/characters/construction-worker/) | CC0 1.0 Universal, AI-assisted | 11538 | 551 KB | Wired: survivor Ellis (hard hat, hi-vis vest, moustache) |
| Cyberpunk Character (rigged) | `survivor_cursed.glb` | `char:cursed` | [Grab3D cyberpunk-character](https://grab3d.com/models/characters/cyberpunk-character/) | CC0 1.0 Universal, AI-assisted | 8000 | 375 KB | Wired: Wayne, Cursed (shaved head, techwear, neck bars, cyan tone) |
| Female Athlete (rigged) | `survivor_nia.glb` | `char:nia` | [Grab3D female-athlete](https://grab3d.com/models/characters/female-athlete/) | CC0 1.0 Universal, AI-assisted | 8000 | 367 KB | Wired: survivor Nia (red tank, leggings, sleeve + neck marks) |
| Female Mechanic (rigged) | `survivor_juno.glb` | `char:juno` | [Grab3D female-mechanic](https://grab3d.com/models/characters/female-mechanic/) | CC0 1.0 Universal, AI-assisted | 8000 | 378 KB | Wired: survivor Juno (black tank, orange work trousers, forearm sleeve, cheek scar) |
| Female Pilot (rigged) | `survivor_vera.glb` | `char:vera` | [Grab3D female-pilot](https://grab3d.com/models/characters/female-pilot/) | CC0 1.0 Universal, AI-assisted | 8000 | 372 KB | Wired: survivor Vera (flight jacket, cheek scar, armband) |
| Female Soldier (rigged) | `survivor_sable.glb` | `char:sable` | [Grab3D female-soldier](https://grab3d.com/models/characters/female-soldier/) | CC0 1.0 Universal, AI-assisted | 10206 | 469 KB | Wired: survivor Sable (olive combat uniform, brow scar, neck bars) |
| Fisherman (rigged) | `survivor_bram.glb` | `char:bram` | [Grab3D fisherman](https://grab3d.com/models/characters/fisherman/) | CC0 1.0 Universal, AI-assisted | 8500 | 390 KB | Wired: survivor Bram (yellow rain jacket, beanie, white beard, brow scar) |
| Guitarist (rigged) | `survivor_ivo.glb` | `char:ivo` | [Grab3D guitarist](https://grab3d.com/models/characters/guitarist/) | CC0 1.0 Universal, AI-assisted | 8000 | 367 KB | Wired: survivor Ivo (long dark hair, leather jacket, guitar on back, neck bars, forearm marks) |
| Kunoichi (rigged) | `survivor_bruiser.glb` | `char:bruiser` | [Grab3D kunoichi](https://grab3d.com/models/characters/kunoichi/) | CC0 1.0 Universal, AI-assisted | 8000 | 410 KB | Wired: Tiff, Bruiser (high ponytail, indigo shinobi gi, red sash, sword hilt) |
| Mechanic (rigged) | `survivor_theo.glb` | `char:theo` | [Grab3D mechanic](https://grab3d.com/models/characters/mechanic/) | CC0 1.0 Universal, AI-assisted | 8000 | 357 KB | Wired: survivor Theo (overalls, grey moustache, sleeve + cheek scar) |
| Scientist (rigged) | `survivor_kestrel.glb` | `char:kestrel` | [Grab3D scientist](https://grab3d.com/models/characters/scientist/) | CC0 1.0 Universal, AI-assisted | 8000 | 350 KB | Wired: Kestrel Vane, Researcher (grey curls, glasses, teal knit, white lab coat, pen) |

**Original survivor figures (built for Haunte Hall, CC0 1.0 Universal).**
Shawn, Tiff, Jess and Wayne each have an original skinned GLB under
`characters/`. These are new assets made for this project, not third-party
files: generated by `scripts/build-survivor-models.mjs` with
`@gltf-transform/core` (no image textures, no morph targets). Each figure has
one vertex-coloured skinned body mesh, an optional emissive accent primitive
(Jess's emblem, Wayne's shards and eyes, Shawn's buckle and clasp), its own
joint chain with character-prefixed bone names, and baked `idle` (2.4 s),
`walk` (1.05 s), `run` (0.68 s) and `grasp` (1.2 s) clips. All four files pass
`gltf-validator` with 0 errors and 0 warnings. `SURVIVOR_MODEL` in
`src/core/Assets.js` sets the group scale shown below.

| Asset | File | Key | Source | Licence | Tris | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Shawn, Broker (original) | `survivor_shawn.glb` | `char:shawn` | Haunte Hall, `scripts/build-survivor-models.mjs` | CC0 1.0 Universal | 1514 | 313 KB | Fallback Shawn figure (primary is `char:broker`): slate coat with gold trim, wide-brim hat, split coat tails, satchel and ledger. 24 joints, 2.02 m (scaled 0.92 = 1.86 m) |
| Tiff, Bruiser (original) | `survivor_tiff.glb` | `char:tiff` | Haunte Hall, `scripts/build-survivor-models.mjs` | CC0 1.0 Universal | 1540 | 321 KB | Fallback Tiff figure (primary is `char:bruiser`): broad shoulders, crimson wrap top, bandage wraps, knuckle guards, two-bone ponytail. 25 joints, 1.77 m (scaled 0.96 = 1.70 m) |
| Jess, Guardian (original) | `survivor_jess.glb` | `char:jess` | Haunte Hall, `scripts/build-survivor-models.mjs` | CC0 1.0 Universal | 1954 | 394 KB | Fallback Jess figure (primary is `char:sable`): layered pauldrons, half helm, tassets, greaves, strapped tower shield with teal emblem. 24 joints, 1.82 m (scaled 0.95 = 1.73 m) |
| Wayne, Cursed (original) | `survivor_wayne.glb` | `char:wayne` | Haunte Hall, `scripts/build-survivor-models.mjs` | CC0 1.0 Universal | 1814 | 371 KB | Fallback Wayne figure (primary is `char:cursed`): gaunt hooded shape, three-bone ragged cloak, glowing cyan eyes and chest/brow shards. 26 joints, 2.05 m (scaled 0.94 = 1.93 m) |

**Primary human rigs for Kestrel, Shawn, Tiff, Jess and Wayne:** `SURVIVOR_MODEL`
in `src/core/Assets.js` picks the human Grab3D figures and their body scale.
Shawn, Tiff and Kestrel Vane use their own untinted figures; Jess and Wayne
use an HSL tint. The four new files (`survivor_broker.glb`, `survivor_bruiser.glb`,
`survivor_kestrel.glb`, `survivor_cursed.glb`) come from
`scripts/build-grab3d-survivors.mjs` (same pipeline as the other Grab3D
figures: 448 px base-colour JPEG, ~8000 triangles, 24 joints, cleaned `walk` /
`run` plus `idle` / `grasp`). The Businessman and Scientist source meshes are
cut into thousands of small UV islands, so they were collapsed in meshopt
permissive mode; a few seam triangles on their clothing sample two texture
islands, which is only visible at close range (the portraits are rendered
from the full-detail sources).

| Survivor | Primary key / file | Tint | Size (w, h, d) |
| --- | --- | --- | --- |
| Kestrel Vane | `char:kestrel` / `survivor_kestrel.glb` | none (grey curls, glasses, teal knit, white lab coat) | 1.0, 1.04, 1.0 |
| Shawn | `char:broker` / `survivor_broker.glb` | none (navy pinstripe suit, dark hair, beard) | 0.98, 1.03, 0.98 |
| Tiff | `char:bruiser` / `survivor_bruiser.glb` | none (high ponytail, indigo shinobi gi, red sash) | 1.0, 1.01, 0.98 |
| Jess | `char:sable` / `survivor_sable.glb` | cool teal (hue 0.47, sat 0.45) | 1.0, 1.0, 1.0 |
| Wayne | `char:cursed` / `survivor_cursed.glb` | pale cyan-blue (hue 0.53, sat 0.42) | 0.97, 1.01, 0.97 |

**Fallback for the four newer survivors:** if a human GLB is missing or does
not load, `SURVIVOR_MODEL_FALLBACK` in `src/core/Assets.js` uses their original
low-poly models (`char:shawn`, `char:tiff`, `char:jess`, `char:wayne`). If
those are missing too, the procedural `Character` rig is the last fallback.

**Earlier 3DAssets figures (step 1, now library-only):**

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Armoured Heavy, Jointed (FPS Survival Forest Outpost) | `armoured_heavy.glb` | `lib:char_heavy` | [3DAssets.dev #32701](https://3dassets.dev/asset/fps-survival-forest-outpost-figure-armoured-heavy-50145224) | CC0 1.0 Universal | 16132 | 295 KB | Library only (lazy load; earlier Nightmare figure) |
| Field Medic, Jointed (FPS Survival Forest Outpost) | `field_medic.glb` | `lib:char_medic` | [3DAssets.dev #32703](https://3dassets.dev/asset/fps-survival-forest-outpost-figure-field-medic-e9128e01) | CC0 1.0 Universal | 13466 | 244 KB | Library only (lazy load; retired step-1 figure) |
| Forest Scout with Bow, Jointed (FPS Survival Forest Outpost) | `forest_scout.glb` | `lib:char_scout` | [3DAssets.dev #32702](https://3dassets.dev/asset/fps-survival-forest-outpost-figure-scout-archer-39d4ea47) | CC0 1.0 Universal | 14500 | 308 KB | Library only (lazy load; retired step-1 figure) |
| Gorgehold Scout (Gorgehold Survivor Gallery and Operations) | `gorgehold_scout.glb` (+ `.lod1.glb`) | `lib:char_gorgehold_hero` | [3DAssets.dev #32901](https://3dassets.dev/asset/gorgehold-survivor-gallery-and-operations-gorgehold-sc-5418288a) | CC0 1.0 Universal | 97952 (15192) | 2247 KB | Library only (lazy load; retired step-1 hero, LOD1 kept) |
| Hazmat Researcher, Jointed (FPS Survival Forest Outpost) | `hazmat_researcher.glb` | `lib:char_hazmat` | [3DAssets.dev #32705](https://3dassets.dev/asset/fps-survival-forest-outpost-figure-hazmat-researcher-22ebafd5) | CC0 1.0 Universal | 13592 | 247 KB | Library only (lazy load; retired step-1 figure) |
| Masked Raider, Jointed (FPS Survival Forest Outpost) | `masked_raider.glb` | `lib:char_raider` | [3DAssets.dev #32700](https://3dassets.dev/asset/fps-survival-forest-outpost-figure-masked-raider-958f10e5) | CC0 1.0 Universal | 13976 | 253 KB | Library only (lazy load; retired step-1 figure) |
| Outpost Trader, Jointed (FPS Survival Forest Outpost) | `outpost_trader.glb` | `lib:char_trader` | [3DAssets.dev #32704](https://3dassets.dev/asset/fps-survival-forest-outpost-figure-trader-96f9bfd4) | CC0 1.0 Universal | 13680 | 292 KB | Library only (lazy load; retired step-1 figure) |
| Survivor Scavenger, Jointed (FPS Survival Forest Outpost) | `survivor_scavenger.glb` | `lib:char_scavenger` | [3DAssets.dev #32699](https://3dassets.dev/asset/fps-survival-forest-outpost-figure-survivor-scavenger-2d14537c) | CC0 1.0 Universal | 15776 | 288 KB | Library only (lazy load; retired step-1 figure) |

### `creatures/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bloated Infected, Jointed (FPS Survival Forest Outpost) | `bloated_infected.glb` | `mon:brute` | [3DAssets.dev #32706](https://3dassets.dev/asset/fps-survival-forest-outpost-creature-infected-bloated-605d5b91) | CC0 1.0 Universal | 12668 | 225 KB | Wired: Brute monster |
| Forest Boar, Jointed (FPS Survival Forest Outpost) | `forest_boar.glb` | `lib:forest_boar` | [3DAssets.dev #32710](https://3dassets.dev/asset/fps-survival-forest-outpost-creature-boar-2eae041a) | CC0 1.0 Universal | 8544 | 166 KB | Wired: wildlife zone (lazy load, `Dressing.js`) |
| Forest Stalker, Jointed (FPS Survival Forest Outpost) | `forest_stalker.glb` | `mon:stalker` | [3DAssets.dev #32708](https://3dassets.dev/asset/fps-survival-forest-outpost-creature-stalker-ec567238) | CC0 1.0 Universal | 12016 | 217 KB | Wired: Stalker monster |
| Flayed Butcher (`Monster_4`, user-supplied) | `flayed_butcher.glb` | `mon:butcher` | User-supplied (Samsung Quick Share pack) | User-supplied (licence not stated) | 30016 | 1.17 MB | Wired: Butcher monster (skinned, 67 bones, 5 clips) |
| Nightmare demon (`evil.zip`, user-supplied) | `nightmare.glb` | `mon:nightmare` | User-supplied (`evil.zip` ZBrush sculpt) | User-supplied (licence not stated) | 58830 | 968 KB | Wired: Nightmare boss (static mesh, vertex-colour mottling, sword and cape) |
| Infected Runner, Jointed (FPS Survival Forest Outpost) | `infected_runner.glb` | `lib:infected_runner` | [3DAssets.dev #32707](https://3dassets.dev/asset/fps-survival-forest-outpost-creature-infected-runner-d6e26047) | CC0 1.0 Universal | 12564 | 226 KB | Library only (earlier Butcher model, lazy load) |
| Screamer infected (Zombie Horde and Infected Characters) | `screamer_infected.glb` | `mon:screamer` | [3DAssets.dev #11999](https://3dassets.dev/asset/undead-horde-and-infected-variants-screamer-infected-359c18ab) | CC0 1.0 Universal | 6039 | 287 KB | Wired: Screamer monster |
| Timber Wolf, Jointed (FPS Survival Forest Outpost) | `timber_wolf.glb` | `lib:timber_wolf` | [3DAssets.dev #32709](https://3dassets.dev/asset/fps-survival-forest-outpost-creature-wolf-4be4d311) | CC0 1.0 Universal | 8536 | 165 KB | Wired: wildlife zone (lazy load, `Dressing.js`) |
| Wandering draped ghost (Hollowwick Halloween) | `wandering_ghost.glb` | `mon:phantom` | [3DAssets.dev #21641](https://3dassets.dev/asset/hollowwick-halloween-wandering-sheet-ghost-dcf35a54) | CC0 1.0 Universal | 4440 | 248 KB | Wired: Phantom monster (ghost shader) |

### `environment/plants/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dune Grass Tuft (Beach Surf and Paddle Kit) | `dune_grass_tuft.glb` | `env:grass_dune` | [3DAssets.dev #39457](https://3dassets.dev/asset/beach-surf-and-paddle-kit-dune-grass-tuft-ae12b134) | CC0 1.0 Universal | 1380 | 27 KB | Wired: grass tufts |
| Fallen Mossy Log 5.4 m (FPS Survival Forest Outpost) | `fallen_mossy_log.glb` | `env:mossy_log` | [3DAssets.dev #32687](https://3dassets.dev/asset/fps-survival-forest-outpost-fallen-log-56e7e78a) | CC0 1.0 Universal | 664 | 58 KB | Wired: scenery log |
| Fern 02 | `fern.glb` | `env:fern` | [Poly Haven `fern_02`](https://polyhaven.com/a/fern_02) | CC0 | 784 | 95 KB | Wired: wall-side ferns |
| Forest Undergrowth Clump 2 m (FPS Survival Forest Outpost) | `forest_undergrowth.glb` | `env:undergrowth` | [3DAssets.dev #32689](https://3dassets.dev/asset/fps-survival-forest-outpost-undergrowth-clump-d68b2daa) | CC0 1.0 Universal | 820 | 19 KB | Wired: undergrowth |
| Lady Fern (Dense Temperate Forest Flora) | `lady_fern.glb` | `env:lady_fern` | [3DAssets.dev #28390](https://3dassets.dev/asset/dense-temperate-forest-flora-fern-lady-e6c77e1c) | CC0 1.0 Universal | 535 | 22 KB | Wired: wall-side ferns |
| Nettle Plant | `nettle_plant.glb` | `env:nettle` | [Poly Haven `nettle_plant`](https://polyhaven.com/a/nettle_plant) | CC0 | 1768 (807) | 184 KB | Preloaded spare (nettle clump) |
| Planter Box 01 | `planter_box.glb` | `lib:planter_box` | [Poly Haven `planter_box_01`](https://polyhaven.com/a/planter_box_01) | CC0 | 5664 | 320 KB | Wired: room dressing prop (lazy load, `Dressing.js`) |
| Potted Plant 02 | `potted_plant_large.glb` | `prop:plant_large` | [Poly Haven `potted_plant_02`](https://polyhaven.com/a/potted_plant_02) | CC0 | 17443 (6249) | 730 KB | Preloaded spare (large planter pot) |
| Potted Plant 04 | `potted_plant_small.glb` | `prop:plant` | [Poly Haven `potted_plant_04`](https://polyhaven.com/a/potted_plant_04) | CC0 | 6248 (1744) | 323 KB | Wired: corridor plants (LOD1) |
| Shrub 02 | `shrub.glb` | `env:shrub` | [Poly Haven `shrub_02`](https://polyhaven.com/a/shrub_02) | CC0 | 3144 (1019) | 187 KB | Wired: scenery shrub (LOD1) |
| Tufted hair grass (Forest Trees and Woodland Plants) | `tufted_hair_grass.glb` | `env:grass_tuft` | [3DAssets.dev #3847](https://3dassets.dev/asset/temperate-forest-ecology-tufted-hair-grass-7d62ee65) | CC0 1.0 Universal | 752 | 37 KB | Wired: grass tufts |

### `environment/rocks/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Rock 07 | `rock.glb` | `env:rock` | [Poly Haven `rock_07`](https://polyhaven.com/a/rock_07) | CC0 | 8906 (3264) | 401 KB | Wired: scenery rocks (LOD1) |

### `environment/trees/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dead Tree Trunk | `dead_tree_trunk.glb` | `env:dead_trunk` | [Poly Haven `dead_tree_trunk`](https://polyhaven.com/a/dead_tree_trunk) | CC0 | 12214 (4072) | 448 KB | Wired: scenery fallen trunk (LOD1) |
| Island Tree 02 | `island_tree_02.glb` | `env:island_tree` | [Poly Haven `island_tree_02`](https://polyhaven.com/a/island_tree_02) | CC0 | 17112 (4328) | 1725 KB | Wired: scenery tree (Poly Haven, LOD1) |
| Mature English oak (Forest Trees and Woodland Plants) | `mature_english_oak.glb` | `env:oak` | [3DAssets.dev #3776](https://3dassets.dev/asset/temperate-forest-ecology-english-oak-mature-ac520af6) | CC0 1.0 Universal | 2191 | 104 KB | Wired: scenery tree |
| Mature Scots pine (Forest Trees and Woodland Plants) | `mature_scots_pine.glb` | `env:pine` | [3DAssets.dev #3805](https://3dassets.dev/asset/temperate-forest-ecology-scots-pine-mature-818bd1b5) | CC0 1.0 Universal | 2062 | 98 KB | Wired: scenery tree |
| Oak Tree Old (Dense Temperate Forest Flora) | `oak_tree_old.glb` | `env:oak_old` | [3DAssets.dev #28313](https://3dassets.dev/asset/dense-temperate-forest-flora-oak-old-f9dff193) | CC0 1.0 Universal | 1528 | 81 KB | Wired: scenery tree |
| Quiver Tree 01 | `quiver_tree.glb` | `env:quiver_tree` | [Poly Haven `quiver_tree_01`](https://polyhaven.com/a/quiver_tree_01) | CC0 | 24016 (8253) | 949 KB | Wired: scenery tree (LOD1) |
| Mature silver birch (Forest Trees and Woodland Plants) | `silver_birch.glb` | `env:birch` | [3DAssets.dev #3790](https://3dassets.dev/asset/temperate-forest-ecology-silver-birch-mature-c3711d50) | CC0 1.0 Universal | 1958 | 94 KB | Wired: scenery tree |
| Tree Stump 01 | `tree_stump.glb` | `env:tree_stump` | [Poly Haven `tree_stump_01`](https://polyhaven.com/a/tree_stump_01) | CC0 | 11491 (4104) | 508 KB | Wired: scenery stump (LOD1) |
| Veteran wind-shaped Scots pine (Forest Trees and Woodland Plants) | `veteran_scots_pine.glb` | `env:pine2` | [3DAssets.dev #3806](https://3dassets.dev/asset/temperate-forest-ecology-scots-pine-veteran-b5e9e504) | CC0 1.0 Universal | 1580 | 76 KB | Wired: scenery tree |

### `military/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bolt Action Rifle 7.62 | `bolt_action_rifle_762.glb` | `lib:bolt_action_rifle_762` | [Poly Haven `bolt_action_rifle_7_62`](https://polyhaven.com/a/bolt_action_rifle_7_62) | CC0 | 9996 | 761 KB | Library only (lazy load) |
| Bolt Action Sniper Rifle (Tactical Shooter Hill Town) | `bolt_action_sniper.glb` | `lib:bolt_action_sniper` | [3DAssets.dev #27552](https://3dassets.dev/asset/tactical-shooter-hill-town-bolt-sniper-rifle-4bf1076c) | CC0 1.0 Universal | 4420 | 99 KB | Library only (lazy load) |
| Deployable Turret (Hero Shooter Harbour Payload) | `deployable_turret.glb` | `lib:deployable_turret` | [3DAssets.dev #27671](https://3dassets.dev/asset/hero-shooter-harbour-payload-item-deployable-turret-71709ea5) | CC0 1.0 Universal | 1364 | 33 KB | Library only (lazy load) |
| Hatchet | `hatchet.glb` | `lib:hatchet` | [Poly Haven `hatchet`](https://polyhaven.com/a/hatchet) | CC0 | 3150 | 230 KB | Library only (lazy load) |
| Heavy Tripod Machine Gun (Mega Weapon Pack) | `heavy_tripod_mg.glb` | `lib:heavy_tripod_mg` | [3DAssets.dev #33346](https://3dassets.dev/asset/mega-weapon-pack-heavy-tripod-gun-866778f8) | CC0 1.0 Universal | 32300 | 752 KB | Library only (earlier turret model, lazy load) |
| Light machine gun (FPS Guns and Shooting Range) | `light_machine_gun.glb` | `lib:light_machine_gun` | [3DAssets.dev #19440](https://3dassets.dev/asset/fps-weapon-set-and-firing-range-lmg-d458abb4) | CC0 1.0 Universal | 11816 | 563 KB | Library only (lazy load) |
| Light Machine Gun (Tactical Shooter Hill Town) | `lmg_tactical.glb` | `lib:lmg_tactical` | [3DAssets.dev #27553](https://3dassets.dev/asset/tactical-shooter-hill-town-light-machine-gun-bb8b7e43) | CC0 1.0 Universal | 4312 | 96 KB | Library only (lazy load) |
| Marksman Rifle (Tactical Shooter Hill Town) | `marksman_rifle.glb` | `lib:marksman_rifle` | [3DAssets.dev #27551](https://3dassets.dev/asset/tactical-shooter-hill-town-marksman-rifle-44d21155) | CC0 1.0 Universal | 4144 | 92 KB | Library only (lazy load) |
| Mounted Twin Machine Gun (Mega Weapon Pack) | `mounted_twin_mg.glb` | `lib:mounted_twin_mg` | [3DAssets.dev #33347](https://3dassets.dev/asset/mega-weapon-pack-mounted-twin-gun-dbad2016) | CC0 1.0 Universal | 35768 | 842 KB | Library only (lazy load) |
| Rotary Machine Gun (Mega Weapon Pack) | `rotary_machine_gun.glb` | `lib:rotary_machine_gun` | [3DAssets.dev #33348](https://3dassets.dev/asset/mega-weapon-pack-rotary-gun-2cb62e79) | CC0 1.0 Universal | 36156 | 919 KB | Library only (lazy load) |
| Improvised Scrap Rifle (FPS Survival Forest Outpost) | `scrap_rifle.glb` | `lib:scrap_rifle` | [3DAssets.dev #32652](https://3dassets.dev/asset/fps-survival-forest-outpost-weapon-scrap-rifle-b357ed81) | CC0 1.0 Universal | 2626 | 97 KB | Library only (lazy load) |
| Turret (Turel, user-supplied) | `turret_turel.glb` | `struct:turret` | User-supplied (Samsung Quick Share pack) | User-supplied (licence not stated) | 2323 | 173 KB | Wired: turret structure (low-poly set, barrel +Z) |
| Missile turret (user-supplied) | `missile_turret.glb` | `struct:missile` | User-supplied (missile turret FBX) | User-supplied (licence not stated) | 13980 | 912 KB | Wired: Missile Battery structure (rocket turret) |
| Service Pistol | `service_pistol.glb` | `lib:service_pistol` | [Poly Haven `service_pistol`](https://polyhaven.com/a/service_pistol) | CC0 | 10494 | 657 KB | Library only (lazy load) |
| Smoke Grenade (Tactical Shooter Hill Town) | `smoke_grenade.glb` | `lib:smoke_grenade` | [3DAssets.dev #27557](https://3dassets.dev/asset/tactical-shooter-hill-town-smoke-grenade-fa3e11eb) | CC0 1.0 Universal | 816 | 17 KB | Library only (lazy load) |

### `resources/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bandage Roll Bundle (FPS Survival Forest Outpost) | `bandage_bundle.glb` | `lib:bandage_bundle` | [3DAssets.dev #32667](https://3dassets.dev/asset/fps-survival-forest-outpost-bandage-roll-6fb139f6) | CC0 1.0 Universal | 492 | 13 KB | Wired: room dressing prop (lazy load, `Dressing.js`) |
| Glowing Crystal Cluster (Sunken City and Underwater Ruins) | `crystal_cluster.glb` | `lib:crystal_cluster` | [3DAssets.dev #36999](https://3dassets.dev/asset/sunken-city-and-underwater-ruins-glowing-crystal-clust-897febc9) | CC0 1.0 Universal | 424 | 22 KB | Wired: Crystal Ore node (lazy load) |
| Diesel Generator (Zombie Quarantine Streets) | `diesel_generator.glb` | `lib:diesel_generator` | [3DAssets.dev #19350](https://3dassets.dev/asset/zombie-quarantine-streets-diesel-generator-b63e7795) | CC0 1.0 Universal | 96 | 6 KB | Library only (lazy load) |
| Fuel Drum Pair (Zombie Quarantine Streets) | `fuel_drum_pair.glb` | `lib:fuel_drum_pair` | [3DAssets.dev #19360](https://3dassets.dev/asset/zombie-quarantine-streets-fuel-drum-pair-8591f276) | CC0 1.0 Universal | 320 | 17 KB | Wired: room dressing prop (lazy load, `Dressing.js`) |
| Gold bar (Pickups and Collectibles) | `gold_bar.glb` | `lib:gold_bar` | [3DAssets.dev #19863](https://3dassets.dev/asset/pickups-and-collectibles-gold-bar-e23e11d8) | CC0 1.0 Universal | 224 | 13 KB | Wired: Gold Ore node (lazy load) |
| Ore chunk (Pickups and Collectibles) | `ore_chunk.glb` | `struct:ore` | [3DAssets.dev #19909](https://3dassets.dev/asset/pickups-and-collectibles-ore-chunk-5067f1fe) | CC0 1.0 Universal | 434 | 24 KB | Wired: copper / silver / gold / crystal ore nodes (tinted) |
| Ore and Stone Pile 0.9 m (FPS Survival Forest Outpost) | `ore_stone_pile.glb` | `lib:ore_stone_pile` | [3DAssets.dev #32670](https://3dassets.dev/asset/fps-survival-forest-outpost-ore-pile-595ae3b5) | CC0 1.0 Universal | 1156 | 210 KB | Wired: Copper Ore node (lazy load) |
| Ration Tin Stack, Seven (FPS Survival Forest Outpost) | `ration_tin_stack.glb` | `lib:ration_tin_stack` | [3DAssets.dev #32669](https://3dassets.dev/asset/fps-survival-forest-outpost-ration-tin-stack-0e22a226) | CC0 1.0 Universal | 840 | 23 KB | Wired: room dressing prop (lazy load, `Dressing.js`) |
| Scrap Metal Pile (Wipe Day Survival Island) | `scrap_metal_pile.glb` | `prop:scrap` | [3DAssets.dev #27452](https://3dassets.dev/asset/wipe-day-survival-island-scrap-pile-110d7f1b) | CC0 1.0 Universal | 228 | 12 KB | Wired: scrap piles with glint |

### `weather/`

| Asset | File | Key | Source | Licence | Tris (LOD1) | Size | Use in game |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Breath Fog Cone (Haunted House and Ghost Hunting Kit) | `breath_fog_cone.glb` | `lib:breath_fog_cone` | [3DAssets.dev #26866](https://3dassets.dev/asset/paranormal-investigation-house-breath-fog-cone-5016b493) | CC0 1.0 Universal | 128 | 7 KB | Library only (lazy load) |
| Chain lightning arc (VFX Mesh Library) | `chain_lightning_arc.glb` | `lib:chain_lightning_arc` | [3DAssets.dev #21902](https://3dassets.dev/asset/vfx-mesh-library-chain-lightning-arc-20f818cf) | CC0 1.0 Universal | 1092 | 53 KB | Library only (lazy load) |
| Dust devil (VFX Mesh Library) | `dust_devil.glb` | `lib:dust_devil` | [3DAssets.dev #21926](https://3dassets.dev/asset/vfx-mesh-library-dust-devil-c5329707) | CC0 1.0 Universal | 1884 | 90 KB | Library only (lazy load) |
| Dust puff dome (VFX Mesh Library) | `dust_puff_dome.glb` | `lib:dust_puff_dome` | [3DAssets.dev #21858](https://3dassets.dev/asset/vfx-mesh-library-dust-puff-dome-735b0dd5) | CC0 1.0 Universal | 1280 | 62 KB | Library only (lazy load) |
| Ember cluster (VFX Mesh Library) | `ember_cluster.glb` | `lib:ember_cluster` | [3DAssets.dev #21922](https://3dassets.dev/asset/vfx-mesh-library-ember-cluster-3e828dd2) | CC0 1.0 Universal | 1138 | 56 KB | Library only (lazy load) |
| Falling leaf cluster (VFX Mesh Library) | `falling_leaf_cluster.glb` | `lib:falling_leaf_cluster` | [3DAssets.dev #21923](https://3dassets.dev/asset/vfx-mesh-library-falling-leaf-cluster-f2130df5) | CC0 1.0 Universal | 1440 | 69 KB | Library only (lazy load) |
| Lightning strike (VFX Mesh Library) | `lightning_strike.glb` | `lib:lightning_strike` | [3DAssets.dev #21927](https://3dassets.dev/asset/vfx-mesh-library-lightning-strike-f525cfcd) | CC0 1.0 Universal | 948 | 46 KB | Library only (lazy load) |
| Poison cloud lobes (VFX Mesh Library) | `poison_cloud_lobes.glb` | `lib:poison_cloud_lobes` | [3DAssets.dev #21894](https://3dassets.dev/asset/vfx-mesh-library-poison-cloud-lobes-98bd82cd) | CC0 1.0 Universal | 1556 | 75 KB | Library only (lazy load) |
| Rain splash ring (VFX Mesh Library) | `rain_splash_ring.glb` | `lib:rain_splash_ring` | [3DAssets.dev #21925](https://3dassets.dev/asset/vfx-mesh-library-rain-splash-ring-370934d8) | CC0 1.0 Universal | 1216 | 59 KB | Library only (lazy load) |
| Smoke lobes (VFX Mesh Library) | `smoke_lobes.glb` | `lib:smoke_lobes` | [3DAssets.dev #21921](https://3dassets.dev/asset/vfx-mesh-library-smoke-lobes-b76b0032) | CC0 1.0 Universal | 1068 | 53 KB | Library only (lazy load) |

### `materials/` — ambientCG PBR sets (512 px JPG, CC0)

| Folder | ambientCG ID | Maps | Size | Used for |
| --- | --- | --- | --- | --- |
| `Bricks105/` | [Bricks105](https://ambientcg.com/a/Bricks105) | ao, color, normal, roughness | 87 KB | Ashwood walls |
| `Concrete034/` | [Concrete034](https://ambientcg.com/a/Concrete034) | color, normal, roughness | 41 KB | Library set (concrete surfaces) |
| `Grass004/` | [Grass004](https://ambientcg.com/a/Grass004) | ao, color, normal, roughness | 312 KB | Exterior ground (all maps) |
| `Ground037/` | [Ground037](https://ambientcg.com/a/Ground037) | ao, color, normal, roughness | 247 KB | Library set (muddy ground) |
| `Metal032/` | [Metal032](https://ambientcg.com/a/Metal032) | color, normal, roughness | 13 KB | Library set (plates) |
| `PaintedPlaster017/` | [PaintedPlaster017](https://ambientcg.com/a/PaintedPlaster017) | color, normal, roughness | 38 KB | Hollow Creek walls |
| `PavingStones070/` | [PavingStones070](https://ambientcg.com/a/PavingStones070) | ao, color, normal, roughness | 225 KB | Library set (paving) |
| `Plaster001/` | [Plaster001](https://ambientcg.com/a/Plaster001) | color, normal, roughness | 71 KB | Blackwood walls |
| `Rust009/` | [Rust009](https://ambientcg.com/a/Rust009) | ao, color, normal, roughness | 138 KB | Library set (rusted metal) |
| `Tiles074/` | [Tiles074](https://ambientcg.com/a/Tiles074) | color, normal, roughness | 72 KB | Hollow Creek floor |
| `WoodFloor040/` | [WoodFloor040](https://ambientcg.com/a/WoodFloor040) | ao, color, normal, roughness | 79 KB | Ashwood floor |
| `WoodFloor051/` | [WoodFloor051](https://ambientcg.com/a/WoodFloor051) | ao, color, normal, roughness | 84 KB | Blackwood floor |

Material sets total: 23 sets, about 2.7 MB. Graphics-expansion sets (Poly Haven
CC0 1.0 Universal, fetched by `scripts/fetch-graphics-textures.mjs`; 512 px JPG):

| Folder | Source ID | Set key | Used for |
| --- | --- | --- | --- |
| `MarbleBlack/` | [Poly Haven `marble_01`](https://polyhaven.com/a/marble_01) | `marble_black` | Chapel floor (dark tint) |
| `TilesGothic/` | [Poly Haven `marble_mosaic_tiles`](https://polyhaven.com/a/marble_mosaic_tiles) | `tiles_gothic` | Hollow Creek floor |
| `StoneCarved/` | [Poly Haven `stone_wall_05`](https://polyhaven.com/a/stone_wall_05) | `stone_carved` | Chapel walls, kit stone, cornice |
| `DungeonBrick/` | [Poly Haven `medieval_blocks_06`](https://polyhaven.com/a/medieval_blocks_06) | `dungeon_brick` | Ashwood walls, kit dark stone and rubble |
| `WoodRotted/` | [Poly Haven `dark_wooden_planks`](https://polyhaven.com/a/dark_wooden_planks) | `wood_rotted` | Kit dark wood, weapon wood handles |
| `WoodPanel/` | [Poly Haven `dark_wood`](https://polyhaven.com/a/dark_wood) | `wood_panel` | Cornices, kit wood panels and stocks |
| `CarpetVelvet/` | [Poly Haven `velour_velvet`](https://polyhaven.com/a/velour_velvet) | `carpet_red` | Velvet runners, banners and altar cloth |
| `MetalGrate/` | [Poly Haven `metal_grate_rusty`](https://polyhaven.com/a/metal_grate_rusty) | `metal_grate` | Kit ironwork |
| `PlasterCracked/` | [Poly Haven `damaged_plaster`](https://polyhaven.com/a/damaged_plaster) | `plaster_cracked` | Hollow Creek walls |
| `WallpaperPeeling/` | [Poly Haven `decrepit_wallpaper`](https://polyhaven.com/a/decrepit_wallpaper) | `wallpaper` | Blackwood walls |
| `BloodStone/` | Built from ambientCG `PavingStones070` + crimson overlay | `blood_stone` | Ashwood floor |

All new sets store `color.jpg`, `normal.jpg` and `roughness.jpg`. `BloodStone`
reuses the stone normal/roughness maps and adds baked stains and spatter.

## How files were built

- **Original survivor models (Shawn, Tiff, Jess, Wayne):** built with
  `@gltf-transform/core` by `node scripts/build-survivor-models.mjs`. Each
  figure is assembled from low-poly boxes, cylinders, spheres, cones and
  octahedra with vertex colours (linear `COLOR_0`); every part is weighted to
  one joint of a bespoke 24–26 bone skeleton with inverse bind matrices. The
  script writes four loopable clips (`idle`, `walk`, `run`, `grasp`) as
  rotation channels on the bones plus a `Hips` translation channel, and adds
  an emissive accent primitive where needed. Files are self-contained GLBs
  with no images, no Draco and no Meshopt. Regenerate them any time with
  `node scripts/build-survivor-models.mjs`; the output paths are
  `public/assets/models/characters/survivor_{shawn,tiff,jess,wayne}.glb`.
- **User-supplied models (Samsung Quick Share files):** converted with three.js
  `FBXLoader` / `GLTFExporter`, `gltf-transform` and `meshoptimizer`.
  `Monster_4` (Unity package): the low-poly skinned meshes are kept (30,016
  triangles, 67 bones), with 512 px body and plank base colour JPEGs and a
  256 px emissive map; five new clips were baked from the rest pose (2 s
  `idle`, 0.9 s `walk`, 0.6 s `run`, 0.55 s `arm-swing`, 0.85 s `head-turn`);
  no mesh simplification. `Turel`: low-poly FBX meshes joined (the high-poly
  set, about 2.46M triangles, was ignored), 2,323 triangles, two 512 px JPEG
  textures, rotated so the barrel points +Z. Jukebox: 8,265 triangles, seven
  512 px WebP textures. `evil.zip`: a ZBrush sculpt (OBJ, 19.66M triangles) was
  decimated with `MeshoptSimplifier` to 58,830 triangles, saved as
  `nightmare.glb` and fitted to 1.6 × 2.7 × 1.6 m. Missile turret FBX: low-poly
  meshes joined, 13,980 triangles, five materials, 912 KB, saved as
  `missile_turret.glb`. The earlier three are quantised
  (`KHR_mesh_quantization`; no Draco or Meshopt).
- **Poly Haven:** metadata from `api.polyhaven.com/files/<id>`; 1k glTF and its
  includes downloaded; textures resized to 512 px JPG with PIL; converted to a
  self-contained GLB with `@gltf-transform/core` + `functions` (prune, dedup,
  weld, simplify via `meshoptimizer`) and LOD1 regenerated at a lower ratio.
- **Grab3D:** rigged GLB downloaded from
  `https://grab3d.com/dl/<slug>-rigged/<slug>-rigged.glb` (source pages
  `https://grab3d.com/models/characters/<slug>/`, licence
  https://grab3d.com/license/). Reduced with `meshoptimizer`
  (`MeshoptSimplifier` on the skinned index buffer, 300k → 8k–11.5k triangles),
  vertices compacted, smooth normals kept, quantised
  (`KHR_mesh_quantization`), one 448 px JPEG base colour (normal / ORM removed),
  dropped scale and head-end tracks, added `idle` (2.4 s) and `grasp` (1.2 s)
  clips. Scar / tattoo marks were painted into the texture with a 3D-aware UV
  splat pass from rest-pose vertex positions.
- **3DAssets.dev:** direct download from
  `https://cdn.3dassets.dev/assets/<id>/v1/model.glb`; titles and licences from
  `https://3dassets.dev/api/assets/<id>`. The four interior cutaways use
  `KHR_mesh_quantization` with interleaved attributes; `Dressing.js` decodes
  those to plain floats before fitting the pieces. Heavy models were simplified once
  (`gorgehold_scout` 0.32, `heavy_tripod_mg` / `mounted_twin_mg` /
  `rotary_machine_gun` / `bulkhead_door` / `chamber_end_door` /
  `cell_isolation_locker` 0.35, `investigation_house_cutaway` 0.14,
  `cathedral_nave_crypt` / `house_staircase` 0.4), the rest only pruned and
  deduplicated. Extra LOD1 files were reduced from the finished GLBs.
- **Gothic kit and arsenal:** generated by `node scripts/build-gothic-kit.mjs`
  and `node scripts/build-gothic-arsenal.mjs` (shared helpers in
  `scripts/gothic-build-utils.mjs`). Parts are Three.js boxes, cylinders,
  cones, spheres, tori, octahedra and extruded silhouettes with shared
  `MeshStandardMaterial` entries; `GLTFExporter` writes binary GLBs. No external
  model files are downloaded for these two packs. Both were scanned after
  export: no non-finite vertices, normals or UVs.
- **Poly Haven PBR sets:** `node scripts/fetch-graphics-textures.mjs` reads the
  Poly Haven files API for ten CC0 texture sets, downloads the 1k colour,
  normal and roughness JPGs and resizes them to 512 px; `BloodStone` is made
  with `sharp` from `PavingStones070` plus an SVG stain overlay.
- **ambientCG:** 1K-JPG zips for each material ID; colour, normal, roughness and
  ambient-occlusion maps resized to 512 px JPG.

To add a model: put the GLB in its folder, add a `[key, 'folder/file.glb']` row
to `CORE` (preloaded) or `LIBRARY` (on demand) in `src/core/ModelLibrary.js`,
then use `ModelLibrary.get(key, { lod: true })` plus `ModelLibrary.fit(...)` and
`ModelLibrary.tint(...)`. Keep the origin at the floor and forward along +Z.

## Other packs (optional, not shipped)

No files from these packs are in the build; they are listed as future options.
Check each licence before commercial release.

| Pack | What it gives you | Link | Licence |
| --- | --- | --- | --- |
| Quaternius — Ultimate Modular Characters | Stylized rigged humans with clothing parts | https://quaternius.com/packs/ultimatemodularcharacters.html | CC0 |
| Quaternius — on GitHub | CC0 model packs with direct downloads | https://github.com/quaternius | CC0 |
| KayKit — on GitHub | CC0 low-poly character and dungeon kits | https://github.com/KayKit-Game-Assets | CC0 |
| Kenney — Furniture Kit, Horror Pack, UI Pack | Props, icons, UI panels | https://kenney.nl/assets | CC0 |
| Shuriken Studio | Stylized game assets | https://shurikenstudio.itch.io/ | Per pack |
| OpenGameArt | Community models, textures and sound | https://opengameart.org/ | Varies per item |

## Zombie models (original, 1.6.28)

All 10 zombie types and 4 zombie bosses use their own skinned GLB model in
`public/assets/models/creatures/zombie_<kind>.glb` (14 files, about 3.4 MB in
total). They are generated from scratch by `scripts/build-enemy-models.mjs`
(three.js geometry, glTF-Transform), so each kind has its own anatomy, head,
clothing, mutations and palette matching `src/data/horde.js`:

| Kind | Role | File | Tris | Joints | Height |
| --- | --- | --- | --- | --- | --- |
| rotter | zombie | `zombie_rotter.glb` | 1052 | 20 | 1.95 m |
| orderly | zombie | `zombie_orderly.glb` | 1038 | 20 | 1.96 m |
| guard | zombie (armored) | `zombie_guard.glb` | 1136 | 20 | 1.97 m |
| crawler | zombie | `zombie_crawler.glb` | 928 | 20 | 1.63 m |
| heavy | zombie (brute) | `zombie_heavy.glb` | 1138 | 20 | 1.91 m |
| feral | zombie (runner) | `zombie_feral.glb` | 970 | 20 | 1.98 m |
| burned | zombie | `zombie_burned.glb` | 936 | 20 | 1.93 m |
| toxic | zombie | `zombie_toxic.glb` | 1140 | 20 | 1.95 m |
| ancient | zombie | `zombie_ancient.glb` | 1128 | 20 | 1.97 m |
| cursed | zombie | `zombie_cursed.glb` | 1132 | 23 | 2.14 m |
| brute | boss | `zombie_brute.glb` | 1056 | 20 | 1.91 m |
| stalker | boss | `zombie_stalker.glb` | 1062 | 20 | 2.14 m |
| abomination | boss | `zombie_abomination.glb` | 1370 | 26 | 1.97 m |
| commander | boss | `zombie_commander.glb` | 1320 | 23 | 2.21 m |

Each file has one skin, a vertex-coloured body primitive plus separate emissive
glow and eye materials, and six baked clips: `idle`, `walk`, `run`, `attack`,
`roar` and `die`. `ZombieRig` loads the model lazily through `ModelLibrary`
(`zombie:<kind>`) and keeps the code-built rig as an instant fallback. Rebuild
the files with `node scripts/build-enemy-models.mjs`. These are original
Haunte Hall assets released under CC0 1.0 Universal.

## Audio

The soundtrack is 23 MP3 tracks in `public/audio/` (see
[docs/CREDITS.md](CREDITS.md) for the full list), supplied by the
project owner. **Music credit: crazykidd.** They play as one continuous
playlist in the order in `docs/CREDITS.md`; state changes never cut or restart
the current song. The service worker warms the audio
cache in the background so the music plays offline; the Android wrapper reads
the files directly. Sound effects (footsteps, door hits, turret fire, zaps,
alarms, roars, UI clicks) are synthesised at runtime in `src/systems/Audio.js`.

## Attribution

All models and texture sets listed above are CC0 (3DAssets.dev CC0 1.0
Universal, Poly Haven CC0, ambientCG CC0, Grab3D CC0 1.0 Universal — Grab3D
characters are AI-assisted, see the Characters section — and the four original
survivor models plus the original gothic arsenal and architecture kit made for
Haunte Hall, released under CC0 1.0 Universal),
apart from the five user-supplied Quick Share models (The Butcher, the Turel
turret, the jukebox, the Nightmare and the Missile Battery) and the 26 Vinish.Dev
character models (Ghosts & Demons, Monsters, Vampires & Werewolves), which are
licensed **CC BY 4.0** and require credit: **vinish.dev**
(https://vinish.dev/free-3d-models/ghosts-and-demons). Attribution is not
required for CC0 assets; the source links are kept so each artist can be
credited. Music: crazykidd (see `docs/CREDITS.md`).

## Animation system and Chapter 6 (no new binary assets)

The animation layer in `src/core/AnimationSystem.js` adds no models or
textures. It drives the existing survivor GLBs (`assets/models/survivors/*.glb`)
with pose tables on the shared bones (hips, spine, arms, hands, legs, feet,
head) and the four existing clips `idle`, `walk`, `run` and `grasp`. Footsteps,
weapon swings, shots, reloads and impacts are fired by animation events and use
the procedural Web Audio sounds in `src/systems/Audio.js` (`gunshot`, `swing`,
`meleeHit`, `reloadClick`, `cursePulse`, `ash`, `drag`, `tableLock`).
Chapter 6's medical bay, tables, barricades, turrets and traps are built from
the shared geometry and material caches in `src/core/Assets.js`, so the
download size does not change.

### Attire, textures and model detail

No binary files were added for the attire, turrets, traps, structures or gear.
`src/core/Attire.js` builds each unlocked outfit (Gothic, Tactical, Demonic,
Heavenly, Mastery/Prestige) and each turret or bed skin as small meshes from
cloth, leather, chain, quilted padding and metal textures drawn on small
cached canvas textures. Outfits are merged per material (6-9 draw calls per
outfit, about 2-3k triangles) and attach to the character rig so they follow
crouch, fall and downed poses. `src/core/Assets.js` uses the same canvas
texture approach for survivor belts and role gear, turret emplacement bases,
procedural turret and trap fallbacks, and the Chapter 6 bay models; the
Chapter 6 gun turret, spring traps, medical tables, cursed machines, hero
lockers and barricaded doors are built and merged there in `Chapter6.js`.
Weapons that have no imported GLB model get their grain, leather wrap and
steel textures from `src/entities/Player.js`.
