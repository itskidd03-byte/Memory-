# Credits

## Music

Music credits: **crazykidd**.

The soundtrack files were supplied by the project owner through Samsung Quick
Share links. They are stored in `public/audio/` as 96 kbps mono MP3 files, made
from the supplied masters with loudness normalisation.

The first link supplied eight tracks. A second link
(https://quickshare.samsungcloud.com/tT6wfMU3Fsdg, 17 songs) added 15 more
tracks to the library and refreshed the files for `night.mp3` (Shadows Among
You) and `boss.mp3` (The Devil She Knows). A third link
(https://quickshare.samsungcloud.com/rwvnBSZySCpg, 7 files) added 6 more tracks
and repeated `put-the-page-between.mp3` (Put the Page Between), which was
already in the library and was not added twice.

| File | Track | Starts on |
| --- | --- | --- |
| `menu.mp3` | Under These Streetlights | Main menu |
| `prep.mp3` | Closed My Eyes | Preparation phase and dawn |
| `night.mp3` | Shadows Among You | Night hunt |
| `boss.mp3` | The Devil She Knows | Final night (The Nightmare) |
| `monster.mp3` | Coffin | Monster mode |
| `escalation.mp3` | Raised by the Pain | Endless Run, night 7 and later |
| `death.mp3` | The Antidote Is The Same | Defeat screen |
| `victory.mp3` | Through The War | Victory screen |
| `i-aint-tripping.mp3` | I Ain't Tripping | Playlist |
| `id-kill-for-her.mp3` | I'd Kill For Her | Playlist |
| `put-the-page-between.mp3` | Put the Page Between | Playlist |
| `leave-me-something.mp3` | Leave Me Something That's Mine | Playlist |
| `men-dont-cry.mp3` | Men Don't Cry | Playlist |
| `painting-scenes.mp3` | Painting Scenes | Playlist |
| `glass-in-my-eyes.mp3` | Glass in My Eyes | Playlist |
| `necks-tucked.mp3` | Necks Tucked | Playlist |
| `glass-on-my-knuckles.mp3` | Glass on My Knuckles | Playlist |
| `with-the-business.mp3` | With The Business | Playlist |
| `you-still-had-more-songs.mp3` | You Still Had More Songs | Playlist |
| `laughing-dying-inside.mp3` | Laughing Dying Inside | Playlist |
| `kingdom-of-pain.mp3` | Kingdom of Pain | Playlist |
| `peace.mp3` | Peace | Playlist |
| `damage-was-done.mp3` | Damage Was Done | Playlist |
| `borrowed-frame.mp3` | Borrowed Frame | Playlist |
| `smiling-through-the-cracks.mp3` | Smiling Through the Cracks | Playlist |
| `tears-in-parentheses.mp3` | Tears in Parentheses | Playlist |
| `learning-the-way.mp3` | Learning the Way | Playlist |
| `stone-cold-sober.mp3` | Stone Cold Sober | Playlist |
| `trouble-looks-divine.mp3` | Trouble Looks Divine | Playlist |

All 29 tracks play in one continuous playlist, one after another, in the
order below. When a track ends the next one starts. Menu changes, game phase
changes, match start and match end never cut or restart the current track.
The playlist loops from the last track back to the first. Players can change
the song by hand with PREV and NEXT on the main menu or in SETTINGS (open from
the main menu or the pause screen).

Rights note: the project owner provided these tracks. Confirm that you hold the
rights before you publish or sell the game. The repository does not grant a
licence for this music.

## User-supplied models

Five models came from files supplied by the project owner through Samsung Quick
Share. The files give no author or licence statement.

- Earlier pack (https://quickshare.samsungcloud.com/7S8PKYx9NhgN): `Monster_4`
  (now the Butcher, `flayed_butcher.glb`), the Turel low-poly turret
  (`turret_turel.glb`) and the jukebox (`jukebox.glb`).
- `evil.zip`: a ZBrush sculpt (OBJ, 19.66M triangles). It was reduced to 58,830
  triangles and saved as `creatures/nightmare.glb`, now the Nightmare boss.
- Missile turret FBX: the low-poly model was joined and saved as
  `military/missile_turret.glb` (13,980 triangles), now the Missile Battery.

Rights note: confirm that you hold the rights to these files before you publish
or sell the game. The repository does not grant a licence for them.

`Survival_Character_5.1.zip` is an Unreal Engine 5 project (`.uproject`,
`.uasset` and `.umap` files). It has no FBX or GLB mesh, so it is not used in
the web or Android build.

## Imported people and interiors

The survivor figures are from **Grab3D** (https://grab3d.com/), released
under CC0 1.0 Universal (https://grab3d.com/license/). Grab3D marks its
characters as AI-assisted: base meshes come from Meshy image-to-3D, and are
cleaned and rigged by Grab3D. For this game they were reduced to 8k–11.5k
triangles, given new single-texture atlases and extra clips; scars and tattoo
marks were painted here. Besides the ten original survivor roles, the figures
for Shawn (Businessman), Tiff (Kunoichi), Kestrel Vane (Scientist) and Wayne
(Cyberpunk Character) come from the same source and are rebuilt with
`scripts/build-grab3d-survivors.mjs`.

The four imported interiors used to dress the dorm (investigation house
cutaway, cathedral nave and crypt, house staircase, timber house) are
CC0 1.0 Universal models from 3DAssets.dev.

## Imported CC0 graphics library (v1.6.x)

35 GLB models and 19 render previews are used by the game and stored in
`public/assets/models/imported/` and `public/assets/ui/imported/`. All are
CC0 1.0 Universal. Models that no game system uses were removed.

- **Mint** (https://mint.gg/free-3d-models): 15 weapon GLB models, plus 19
  `.webp` render previews for shop cards. Download links use
  `https://mint.gg/free-3d-models/download/<slug>`.
- **Quaternius** (https://quaternius.com/): 20 GLB models from the CC0
  Medieval Weapons, Survival, Animated Guns, Turret Pack, Furniture and
  Medieval Dungeon packs. Fetched from the CC0 mirror at
  https://huggingface.co/datasets/codepawl/quaternius-glb.

`public/assets/models/imported/manifest.json` lists every imported asset with
its key, path, source and licence. See [ASSETS.md](ASSETS.md) for the wiring.

## Graphics expansion: original gothic models and Poly Haven PBR sets

Two original game-ready model packs were generated for Haunte Hall and are
released under CC0 1.0 Universal (built by `scripts/build-gothic-kit.mjs` and
`scripts/build-gothic-arsenal.mjs`; no third-party model files are used):

- `public/assets/models/gothic/gothic_arsenal.glb` — 52 weapon nodes (32 melee
  weapons and all 20 guns), built from original procedural geometry and shared
  PBR materials. The 18 CC0 melee imports stay in use for their weapon IDs.
- `public/assets/models/gothic/gothic_kit.glb` — 19 modular gothic
  architecture and prop nodes (pointed arch, pillars, sconce, candelabra,
  chandelier, chains, banner, skull pile, gargoyle, rubble, coffin, altar,
  railing, velvet runner, stained-glass window, pew, wainscot and brazier).

Eleven new 512 px PBR texture sets live under `public/assets/models/materials/`.
Ten are CC0 1.0 Universal from [Poly Haven](https://polyhaven.com/)
(`marble_01`, `marble_mosaic_tiles`, `stone_wall_05`, `medieval_blocks_06`,
`dark_wooden_planks`, `dark_wood`, `velour_velvet`, `metal_grate_rusty`,
`damaged_plaster` and `decrepit_wallpaper`). `BloodStone` is a derived set built
from the ambientCG CC0 `PavingStones070` maps with a baked crimson stain
overlay. All are fetched or built by `scripts/fetch-graphics-textures.mjs`.

## Gothic Expansion (v1.6.25)

302 GLB models live in `public/assets/models/expansion/` with 298 preview
images in `public/assets/ui/gothic-thumbs/` (manifest:
`public/assets/models/expansion/manifest.json`).

- **Vinish.Dev — CC BY 4.0, credit "vinish.dev" required.** 26 rigged
  character models with `Idle`, `Walk`, `Run` clips (plus `Attack`, `Roar`,
  `Die` on the six monsters), used as cosmetic looks and in the asset library:
  - Ghosts & Demons: https://vinish.dev/free-3d-models/ghosts-and-demons
  - Monsters: https://vinish.dev/free-3d-models/monsters
  - Vampires & Werewolves: https://vinish.dev/free-3d-models/vampires-and-werewolves
  - Licence: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
    No changes were made to the model files; the game changes their scale and
    animation speed at runtime.
- **3DAssets.dev — CC0 1.0 Universal.** 276 props, architecture pieces, scenes
  and creatures from the packs Hollowwick Halloween (69), Vampire Crypt &
  Gothic Cathedral (127) and Dungeon Room Builder (80):
  https://3dassets.dev/packs/hollowwick-halloween,
  https://3dassets.dev/packs/vampire-crypt-and-gothic-cathedral,
  https://3dassets.dev/packs/dungeon-room-builder. Since v1.6.26 these models
  dress playable maps in `src/world/ImportedMaps.js`: the graveyard west-front
  and cathedral cutaway scenes, modular nave bays, rose-window and transept
  walls, buttresses, bell tower and spire, mausoleums, sexton hut, fences,
  crypt hatch, ossuary/burial-niche walls, crypt pillars, floor tiles, tomb
  chamber, crypt corridor cells, crypt chapel and the three-room dungeon scene
  (Blackwood Dormitory "Hollowwick Close" and Hollowwick Crypt).
- **Poly Haven — CC0.** Six 512 px PBR texture sets: `Hellstone`
  (`volcanic_rock_tiles`), `AsylumTile` (`dirty_tiles`), `CathedralMosaic`
  (`old_mosaic_floor`), `HeavenMarble` (`marble_01`), `RitualSlate`
  (`slate_floor`, with an added crimson ritual-circle overlay) and
  `NightmareBrick` (`dark_brick_wall`). https://polyhaven.com/textures.

Download scripts: `scripts/fetch-gothic-expansion.mjs` and
`scripts/fetch-gothic-textures.mjs`.

## Enemy models (1.6.28)

- **Original Haunte Hall assets — CC0 1.0 Universal.** The 14 skinned zombie
  models (`public/assets/models/creatures/zombie_<kind>.glb`: 10 zombie types
  and 4 bosses) are generated from scratch by `scripts/build-enemy-models.mjs`
  with three.js and glTF-Transform. No third-party art is used in them.

## Animation system and Chapter 6 (original)

The character animation layer (`src/core/AnimationSystem.js`) and the secret
Chapter 6 mode (`src/core/Chapter6.js`, `src/data/chapter6.js`,
`src/ui/Chapter6UI.js`) are original project code and add no third-party files.
The animation layer is a procedural pose and state layer over the existing
survivor GLB clips (`idle`, `walk`, `run`, `grasp`), and Chapter 6 builds its
medical bay, tables, barricades, turrets and traps from the same procedural
geometry and shared material caches as the rest of the game.

## Code and art

All code, original procedural fallback models, original generated gothic model
packs, original textures and sound effects are made for this project. Imported
GLB models and PBR texture sets are CC0 1.0 from 3DAssets.dev, Poly Haven,
ambientCG and Grab3D, apart from the five user-supplied models above and the 26
Vinish.Dev character models (CC BY 4.0, credit "vinish.dev"). The full list
with source links, licences and triangle counts is in
[ASSETS.md](ASSETS.md).
