# Credits

## Music

Music credits: **crazykidd**.

The soundtrack files were supplied by the project owner through Samsung Quick
Share links. They are stored in `public/audio/` as 96 kbps mono MP3 files, made
from the supplied masters with loudness normalisation.

The first link supplied eight tracks. A second link
(https://quickshare.samsungcloud.com/tT6wfMU3Fsdg, 17 songs) added 15 more
tracks to the library and refreshed the files for `night.mp3` (Shadows Among
You) and `boss.mp3` (The Devil She Knows).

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

All 23 tracks play in one continuous playlist, one after another, in the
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

The ten survivor figures are from **Grab3D** (https://grab3d.com/), released
under CC0 1.0 Universal (https://grab3d.com/license/). Grab3D marks its
characters as AI-assisted: base meshes come from Meshy image-to-3D, and are
cleaned and rigged by Grab3D. For this game they were reduced to 8k–11.5k
triangles, given new single-texture atlases and extra clips; scars and tattoo
marks were painted here.

The four imported interiors used to dress the dorm (investigation house
cutaway, cathedral nave and crypt, house staircase, timber house) are
CC0 1.0 Universal models from 3DAssets.dev.

## Code and art

All code, original procedural fallback models, textures and sound effects are
made for this project. Imported GLB models and PBR texture sets are CC0 1.0
from 3DAssets.dev, Poly Haven, ambientCG and Grab3D, apart from the five
user-supplied models above. The full list with source links, licences and
triangle counts is in [ASSETS.md](ASSETS.md).
