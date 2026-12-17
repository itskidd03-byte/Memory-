# HAUNTE HALL — Nightfall

An enhanced low-poly 3D horror survival and tower-defense game for Android-first
touch play. Claim a bedroom in a haunted dormitory, build defenses, sleep for
money, and survive the night. Or play as the monster and hunt the survivors.

Built with Three.js and Vite. Solo play works fully offline. **PLAY ONLINE**
uses a separate, stand-alone Supabase API (`hauntehall-api`) for co-op room
links, cloud save and leaderboards. See [docs/ONLINE.md](docs/ONLINE.md).

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build in dist/
npm run preview    # serve the build on :3001
```

Open it on a phone in landscape, or in a desktop browser. Add it to the home
screen for a full-screen app (web app manifest included).

Checks: `npm test` runs the logic tests; `npm run verify` checks the built
`dist/` files; `node scripts/smoke.mjs <url>` runs the browser smoke test in a
local Playwright setup (needs `npm i -D playwright` and a Chromium install).

## Controls

| Action | Touch | Keyboard |
| --- | --- | --- |
| Move | Left stick | WASD / arrows |
| Sprint | Push stick to the edge | Shift |
| Use / claim / sleep / collect | USE button | E |
| Attack | ATK | Space |
| Build shop | BUILD | B |
| Evolve (monster) | EVOLVE | M |
| Hide | HIDE | H |
| Monster abilities | Ability buttons | 1–6 |
| Camera rotate | Drag the scene | Drag / Z / C |
| Zoom | Pinch | Mouse wheel |
| Pause | II button | Esc (remappable) |

Pause → **REARRANGE ROOM** pauses a solo match and lets you move built
structures to other free slots in your room.

Keys can be remapped in Settings. Gamepads work: left stick to move, A attack,
X use, B build, Y hide, Start pause. Settings also has sound captions,
left-handed controls and larger buttons. Haptics fire on damage and door breaks.

## What is playable now

- **Solo survival:** 4–5 nights per match, escalating waves, boss on the final night.
- **Wayne (level 1):** a cursed survivor for Solo Survival and Endless Run only.
  His card lists only his curses: louder footsteps and only 1 health. He cannot
  join co-op or monster mode, and AI survivors never play as him. The rest of
  his kit (2× speed, an unbreakable Diamond Door and his hidden Impaler
  structure) is not listed on his card.
- **Shawn, Tiff and Jess (level 1):** Shawn earns 2× cash, scrap, electric, gold
  and research. Tiff deals 2× damage with melee attacks, turrets, missiles, the
  Impaler (hit and bleed) and electric traps. Jess gets a 300 health shield
  over her door when she claims a room. Monsters must break the shield before
  the door takes any damage, and the shield does not return after it breaks.
- **Endless Run:** no final night. Survive as long as you can. Waves grow to four
  monsters, The Nightmare arrives every fifth night, and monsters gain health,
  speed and damage each night. Best run is saved and shown on the menu.
- **Monster mode:** play as any unlocked monster, break doors, smash equipment
  and hunt AI survivors. Breaking a door gives 60 blood, smashing a structure
  gives 30 blood, and killing a survivor gives 500 blood. Open EVOLVE (M
  button or key) to spend blood on mutations. Chains unlock tier 2 mutations:
  Thick Hide → **Tank** (+40% strength/damage and +40% health, larger body),
  Shade → **Shadow** (cameras and alarms cannot see you; turrets still target
  you), Soft Step → **Mimic** (DISGUISE as a survivor; cameras, alarms, turrets
  and survivors ignore you; ATK or any monster ability drops the disguise and
  you can only attack as a monster), Frenzy → **Infiltrator** (CLONES: spawn
  fake clones that run to the nearest door and hit it with you as a squad),
  Whet → **Reaver** (+15% damage and +8% speed, then +25% damage and 15%
  faster attacks, larger body).
  Once a chain is finished, its upgrade card stays in EVOLVE and can be bought
  again and again while you have blood. Each step costs 1.75× more blood.
  Tank adds +25% strength and health per step; Shadow shortens how close a
  turret can target you (turrets still target you); Mimic moves faster while
  disguised and adds damage; Infiltrator adds a clone per cast (max 4) and
  longer clone life; Reaver adds +18% damage and 8% faster attacks per step.
  Standalone mutations: Long Claws (120), Swift (120), Feast (150).
- **Pause and rearrange:** the pause screen has REARRANGE ROOM for solo matches.
  The game stays paused. Tap a built structure, then tap a glowing free slot (or
  the floor near it) to move it. DONE or Esc returns to the game.
- **Dorm Raid:** after a survivor match, the game saves your dorm layout. Start a
  monster match from the map screen and raid that saved dorm, with its doors,
  turrets, traps and barricades rebuilt against you.
- **Daily Run:** one fixed map per day for all players, with a local best and a
  copyable result. The layout seed comes from the map, so everyone sees the same dorm.
- **Weekly Haunt:** each UTC week picks one fixed solo Haunt List challenge for
  all players. The menu button WEEKLY HAUNT starts it. Your best nights for that
  week show on the results screen and can be shared. It does not change Haunt
  List unlocks.
- **Night director and mutators:** the game reads door damage, health and surviving
  bots, then adjusts the next wave. Every fifth Endless night adds a modifier:
  blackout, thick fog, blood rush or horde.
- **Room traits:** bedrooms can be Standard, Rich (+25% sleep income), Quiet
  (monsters look there less) or Cursed (-20% door health, +15% income).
- **Difficulty:** Story, Standard and Hard change monster health and damage,
  preparation time and XP.
- **Haunt List:** eight fixed challenges reuse the maps, monsters and modifiers:
  Blackout Dorm, Hospital Fog, The Horde, Blood Rush, Empty Pockets, No Power,
  Four Minute Hunt, Chapel Vigil. The menu shows the next unlock and the XP
  left to reach it.
- **Tutorial and hints:** a five-step survivor checklist follows real actions:
  claim, build, sleep, defend, survive. A separate first-hunt guide covers
  monster mode. The HUD hint line always shows the next useful action (claim,
  build a bed, add defense, get a generator, charge an ore, sleep). The build
  shop shows your electric and scrap rates, missing costs and ore charge time.
  The first prep timer waits for you to claim a room.
- **Loss recap:** the results screen names the main cause of a loss, gives one
  tip, and checks the last five runs for repeats.
- **AI survivors:** up to 8 independent bots with personality-weighted decisions
  (Builder, Engineer, Fighter, Coward, Medic, Scavenger, Leader). They claim
  rooms, sleep for money, build, repair, scavenge, flee and hide.
- **AI monsters:** perception through real line of sight and real noise events,
  memory of last-seen positions, investigation, door breaking, target switching,
  retreat at low health, and abilities. No wall-hacks.
- **Monster defense brain:** each match keeps a shared memory of every room.
  Monsters score rooms by door health, live turrets/traps/alarms, generators and
  ores, and what they remember (broken doors they know, failed assaults, pain).
  They walk to the easiest door, back off from a defended door when structures
  hurt them, avoid that room for a while, and after breaking in they smash its
  structures when no survivor is in sight. The HUD tells you when they learn
  something ("Monsters learned that Room 101 is defended.").
- **Construction:** 17 structures: bed, barricade, gun turret, missile
  battery, electric trap, slow trap, generator, four ore buildings, security
  camera, repair station, medical station, research station, alarm system and
  **Expansion Gear**, plus door upgrades. Expansion Gear costs 10000 cash, one
  per room, and doubles the room: the walls move outward to make the room twice
  as deep, and the build spots become 2× (for example 12 → 24). The old half
  keeps its spots, so built structures stay in place, and the new half repeats
  the same clean grid. Upgrades have no cap, with build times, health, repair
  and salvage costs, and working effects. Each upgrade level costs twice as
  much as the last. Beds add +5 cash/s per level. Turrets and missile batteries
  fire through walls (walls do not block their shots). Each upgrade adds damage,
  fire rate and range. The missile battery fires rockets with splash damage
  (800 cash). Generators
  double electric and scrap per level: electric 8, 16, 32, 64.../s and scrap
  0.5, 1, 2, 4.../s. Tap a turret or choose one in the build shop to see its
  range circle on the floor; the circle hides when you close the panel.
  The Repair Station heals the door while monsters hit it (6 hp every second at
  level 1) and repairs damaged structures. Each upgrade heals more per tick
  (+4) and ticks faster (0.1 s less, minimum 0.25 s). Door upgrades add health.
  Door upgrades cost cash to level 6; from level 7 they cost gold and electric
  (10 gold + 1200 electric, doubling each level). Gold comes from Gold Ore.
  Ores cost electric only (510, 1020, 2040, 4080) and pay cash every second
  (8, 40, 200, 1200); Gold Ore also pays 1 gold/s. Gold Ore can be upgraded
  (1600 cash, doubling each level), and each level doubles its cash and gold
  output. Shared resources cap at 999t.
- **Economy:** cash from sleeping in beds and from ores; scrap from piles and
  generators, used only to repair equipment and to upgrade the Repair Station;
  electric from generators (spent by turrets, traps, stations, ores and late
  door upgrades); gold from Gold Ore; research from a station. Generators give
  only scrap and electric. All turrets and most structures cost cash (or
  electric for ores) only.
- **Four maps:** Blackwood Dormitory (12 bedrooms, one straight central hall),
  Hollow Creek Hospital (16 bedrooms, a ring corridor and many small rooms),
  Ashwood Academy (20 bedrooms, two room rows, back halls, a spine hall and the
  largest rooms), and Mourning Chapel (14 bedrooms, a stone wing with a ring of
  back halls, tight cells, five nights and The Warden in its monster pool).
  Each has a cafeteria, security office, electrical room, corridors and 14
  scrap piles.
- **Comfort and testers:** the menu shows INSTALL APP in browsers when the PWA
  can be installed. Settings has Reduce motion and camera shake (also follows
  the system reduced-motion choice), sound captions, left-handed controls and
  Larger buttons. Profile shows the app version, exports and imports the save
  file, and has COPY ERROR REPORT: it copies the app version, device type, game
  state and the last on-device errors to the clipboard. Nothing is sent.
  Profile also has an optional **SEND FEEDBACK** form (bug, idea or other) and
  Settings has **Share anonymous usage data**, which is off by default. Error
  logs and game details go with feedback only when you press SEND FEEDBACK and
  leave the include-details box checked.
- **Progression:** account levels 1–100, XP, 13 achievements, survivor and
  monster unlocks, statistics, local save with validation, a backup copy,
  corrupt-save recovery and a storage-full warning.
  Permanent progression unlocks variety, not raw power.
- **Presentation:** imported GLB art with procedural fallbacks — all 14
  survivors use skinned figures with skeletal clips. The ten original survivors
  use Grab3D figures (CC0). Shawn, Tiff, Jess and Wayne use original skinned
  low-poly models built for Haunte Hall (CC0): each has its own mesh, rig,
  clips and silhouette (hat and coat tails, wraps and ponytail, shield and
  pauldrons, hood and ragged cloak). The earlier tinted/scaled Grab3D rigs and
  the procedural low-poly rigs remain as fallbacks. Articulated monsters, the skinned flayed-flesh Butcher, the new horned Nightmare boss (from a user-supplied
  sculpt, with vertex-colour mottling), a real gothic bed, a user-supplied
  sci-fi turret and missile battery, portable generator, real ores, library
  stations and door leaves that change at every upgrade (nine more library
  door models from level 6), PBR wood / tile floors, plaster / brick walls,
  grass ground, and imported trees, rocks, ferns and grass tufts outside.
  Torch lighting, flickering lamps, fog, particles, tracer fire, procedural
  sound effects and a streamed soundtrack of 23 tracks by crazykidd.
  Players can change the song with PREV and NEXT on the main menu or in Settings.
- **Dorm interiors:** real wall, window, doorway, floor and furniture pieces from
  four imported interiors dress the playable dorm on top of the tile grid —
  parquet floors, plaster walls, beds, nightstands, lamps, rugs, dressers,
  shelving, workbenches, sofa, chapel pews, candelabra, wooden staircases, a
  jukebox in the cafeteria and a half-timbered outbuilding. Two distance tiers (lean floor + window wall;
  full detail when inside) keep the cost low; the grid still drives collision,
  doors, Nav and building.
- **Performance:** 52 core models preload at boot (17.4 MiB), 68 library models
  load on demand, 17 LOD1 levels swap in by distance, instanced walls, shared
  geometry/material caches, merged interior dressing meshes, one-draw-call
  particle pool, capped lights, reduced update rate for distant AI, quality
  settings (Low / Medium / High). Weak phones (2 GB RAM or 2 CPU cores) start
  on Low quality. Adaptive pixel ratio lowers resolution when FPS drops.
  Measured on the preview host: menu ready at about 5.3 s on a first load and
  about 2.2 s on a cached offline load; a monster match on Mourning Chapel drew
  120 calls and about 94,000 triangles.

## Match loop

1. **Preparation** — claim a bedroom, build a bed, sleep to earn, buy defenses.
2. **Nightfall** — monsters spawn and hunt by sight and sound.
3. **Escalation** — each night adds tougher monsters and more of them. AI
   hunters also scale up with your built upgrades, up to safe caps on health,
   speed, damage and door damage so they stay beatable.
4. **Final night** — The Nightmare joins the assault.
5. **Results** — XP, echoes, achievements and unlocks are saved.

Lose your health and the match ends. Survive all nights and dawn breaks.
In **Endless Run** there is no final dawn: each night is harder than the last,
the run ends only when you die, and the results show your nights survived and
your best run.

The **Daily Run** uses the same map for every player on that date. **Dorm Raid**
reuses the last dorm you built as a monster arena. The profile screen shows your
last five runs and can export or import the save file.

## Monsters

| Monster | Role | Ability |
| --- | --- | --- |
| The Stalker | Tracker | Roar, Blood Hunt |
| The Brute | Breaker | Roar, Charge |
| The Phantom | Phaser | Darkness, Ambush |
| The Screamer | Saboteur | Sabotage, Roar |
| The Butcher | Hunter | Blood Hunt, Roar |
| The Nightmare | Boss | Roar, Darkness, Sabotage, Charge |
| The Warden | Jailer | Roar, Sabotage, Charge |

Abilities have cooldowns and a fury cost. AI monsters use the same rules.

## Structures

Bed, Barricade, Gun Turret, Missile Battery, Impaler (Wayne only), Electric Trap, Slow Trap,
Generator, Copper Ore, Silver Ore, Gold Ore, Crystal Ore, Security Camera,
Repair Station, Medical Station, Research Station, Alarm System, Expansion Gear.
The Impaler fires through walls, pins one monster in place (it cannot move or
attack) and bleeds it to death. Each upgrade adds damage, bleed, fire rate and
range. Wayne's Diamond Door never loses health and cannot break.
Rooms come in different sizes and hold 10–16 build spots (smallest 10, biggest
16). Expansion Gear (10000 cash, one per room) doubles the room depth and
makes 2× build spots, so 10–16 spots become 20–32 with the same clean spacing. The door has unlimited upgrade
levels from wood to automated security (then Fortified Door Mk 2, and so on).
Each upgrade changes the door model and colour, and adds 150 health. Levels
1–6 cost cash only; level 7 and up cost gold and electric. Upgrade costs double
each level. Click/tap a built structure to upgrade, repair or salvage it.
Scrap is only used for repairs (scrap-only cost) and Repair Station upgrades
(scrap-only cost). Turrets cost cash only. Repairing a structure costs scrap;
the Repair Station upgrade costs 40 scrap at level 1, doubling each level.

## Project layout

```
index.html               UI shell (menus, HUD, drawers)
src/main.js              boot
src/core/Game.js         match flow, night cycle, spawning, economy, camera, loop
src/core/Input.js        touch stick, buttons, keyboard, camera gestures
src/core/Assets.js       procedural geometry fallbacks, GLB character/monster rigs, props
src/core/ModelLibrary.js GLB asset registry, preload, clone, LOD1, fit, tint
src/core/MaterialLibrary.js ambientCG PBR material sets for floors, walls, ground
src/core/utils.js        math, seeded RNG, helpers
src/world/MapBuilder.js  tile-grid dorm generation, walls, doors, lights, props, scenery
src/world/Dressing.js    imported wall / floor / doorway / furniture dressing on top of the grid
src/world/Nav.js         A* pathfinding and line-of-sight on the tile grid
src/entities/Player.js   controllable survivor
src/entities/SurvivorAI.js independent survivor bots
src/entities/Monster.js  AI + player-controlled monster, brain, disguise, clones
src/core/MonsterBrain.js defense-learning room scoring for AI monsters
src/core/RoomLayout.js   bedroom and Expansion Gear slot grid math
src/systems/Construction.js structures, upgrades, turrets, traps, stations
src/systems/Effects.js   pooled particles and tracers
src/systems/Audio.js     procedural Web Audio sound and score
src/ui/UI.js             menus, HUD, build shop, structure panel, minimap
src/save/SaveManager.js  validated local save, XP, unlocks, achievements
src/net/Online.js        client for the stand-alone online API
src/net/CoopGuest.js     guest-side co-op view: renders host snapshots, sends input
src/core/Telemetry.js    opt-in usage event queue and batch sender
src/core/paths.js        base-path helpers for GitHub Pages and Android
src/data/content.js      tuning data: survivors, monsters, structures, maps
supabase/                hauntehall_* migration and hauntehall-api Edge Function
docs/ASSETS.md           imported asset library, licences, LOD list, swap guide
docs/ONLINE.md           online API actions, rooms, cloud save, leaderboards
scripts/online-smoke.mjs self-cleaning live API smoke test
scripts/deploy-api.mjs   deploy hauntehall-api and force verify_jwt false
scripts/live-check.mjs   live API health, smoke test and live site version check
.github/workflows/       CI, web deploy, API deploy and weekly live check
```

## Online (stand-alone API)

`PLAY ONLINE` opens the online screen. It calls its own public API:
`https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api`
(Supabase Edge Function in the "Memory api" project). Data lives in eight
separate `hauntehall_*` tables (rooms, players, events, saves, runs, run tokens,
feedback and usage reports); existing tables and functions are not touched.

- **Real co-op rooms:** host a room (6-letter code, up to 4 players: host and
up to 3 guests) and friends join on other devices with the code or a shared
invite link (`?room=CODE`). When the host presses START CO-OP MATCH, each guest
enters the host's dorm as their own survivor. A match has up to 9 survivors, so
AI fills open spots: with 2 real players there are 7 AI survivors and the
hunter. Monster Mode (player as hunter) has 8 AI survivors. All share one room,
door, cash, scrap, electric, monsters and build slots. Guests move, attack, hide, claim
the room, repair doors and build, upgrade, repair or salvage structures with
the shared cash. A friend can also drop in with the room code while a match is
playing and arrives as their own survivor. The host owns the simulation and
sends a compact snapshot about every 0.3 s; each guest sends move input and
action commands. A downed guest gets back up next to the host after 4 s. Each
guest earns their own XP, echoes, stats, achievements and Endless / Daily board
rows from their own device. If a guest leaves the match, their survivor leaves
the dorm. If the host leaves the lobby, the oldest guest becomes host. If the
host leaves during a match, the match ends, so the pause screen warns the host
first. A guest who drops or switches app rejoins the same room automatically;
CHEER and HELP pings are still there in the lobby.
- **Cloud save:** upload or download this profile JSON under a random backup
code stored in the browser (max 200 KB). Show or copy the backup code, then
**RESTORE WITH BACKUP CODE** on another device to load that save there.
- **Leaderboards:** Endless (all-time) and Daily Run (today, UTC) top 10;
Endless and Daily Run results post automatically when a run ends, including
for co-op guests on their own device. The survivor group selector defaults to
**Standard** (the ten original survivors) so Shawn, Tiff, Jess and Wayne do not
push them off the board; there are also filters for those four survivors and
**All**. A one-time run token from `run.start` and a minimum time per night
block instant fake scores. A modified client that waits can still cheat, so
the boards are not fully cheat-proof.
- **Feedback and usage reports:** **SEND FEEDBACK** in Profile sends a bug,
  idea or other message with an optional display name, version, platform and
  the error report/game details if the box is left checked. Anonymous usage
  reports are off by default; Settings can turn them on. They send only app
  open, run start, run end and error events with a hashed player id, never the
  display name or raw backup key.

Full API actions, tables and limits: [docs/ONLINE.md](docs/ONLINE.md).
Health check: `curl -s "https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api?action=health"`.
API test: `node scripts/online-smoke.mjs`. Online failures never block solo
play; the game stays playable offline.

## Android packaging

The build is a static web app, so it runs in any modern WebView.

**PWA / offline:** `npm run build`, serve `dist/` over HTTPS, open in Chrome on
Android and choose "Add to home screen". The manifest requests landscape,
fullscreen and a 192/512 icon. The build writes `dist/sw.js`, a service worker
that caches the whole app shell (about 45 MB: script, styles, model library and
texture sets) during install, then caches the 23 music tracks (about 61 MB)
in the background. The menu shows "Saving files for offline play… N%" and then
"Offline ready · play without internet". After that the game starts and plays
with no network. The Android app skips the worker: all files are inside the app
and it asks for only the INTERNET permission (used by optional online play,
feedback and usage reports).

**Capacitor wrapper (App Bundle / APK):**

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Haunte Hall" com.yourstudio.hauntehall --web-dir=dist
npm run build
npx cap add android
npx cap sync android
npx cap open android      # build in Android Studio
```

Build commands (need JDK 21 and the Android SDK 37 platform):

```bash
npm run cap:build:debug   # debug APK -> android/app/build/outputs/apk/debug/app-debug.apk
npm run cap:build:aab     # signed, minified release AAB -> android/app/build/outputs/bundle/release/app-release.aab
```

Run `npm run build` first so `dist/` holds the current web files; `cap sync`
copies `dist/` into the Android app.

Release helpers:

```bash
npm run release:check            # tests, production build and dist check
npm run version:bump -- 1.4.0    # updates package.json, package-lock, build.gradle (versionCode +1) and STORE.md
npm run release:aab              # release check + signed AAB
npm run api:deploy               # deploy hauntehall-api and force verify_jwt false (needs SUPABASE_ACCESS_TOKEN)
npm run live:check               # live API v4 health, self-cleaning smoke test and live site version
```

`.github/workflows/ci.yml` runs the web checks and a debug Android build on
every push and pull request. That workflow has not run yet: test it on GitHub.
`.github/workflows/live-check.yml` runs the live check on demand and weekly;
`.github/workflows/deploy-api.yml` deploys the API on demand when the repository
secret `SUPABASE_ACCESS_TOKEN` is saved in GitHub.

The 1.3.0 release APK was installed on an Android 15 x86_64 emulator (Pixel 5,
software graphics). It booted online and in airplane mode and showed the menu
with no crash in logcat (online co-op was also tested on an emulator with
1.2.0). Real-phone checks remain.

The release build reads its signing values from `android/keystore.properties`
(`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). The properties file
and the key file are git-ignored. Keep a backup of the key: Google Play needs
the same key for every update. To make a new key, run `keytool -genkeypair
-keystore android/keystore/hauntehall-release.jks -alias hauntehall -keyalg RSA
-keysize 4096 -validity 10000` and write the four values into the properties
file. A release build stops with an error when the properties file is missing.

Target Android 8+ and set landscape orientation in the manifest. Use Low quality
on 4 GB devices; the game targets 30 FPS minimum and 60 FPS where the hardware
allows.

## Known limitations

- The 1.3.0 release was tested on an Android 15 emulator only (boot online
  and offline). The 1.4.1 APK/AAB was built and signature-checked here, but it
  has not been installed on a phone or emulator. Real-phone and Play Console
  closed-test checks remain: touch size, frame rate, heat, audio start, saves
  after a full restart and the back button on a phone.
- Google Play Games sign-in and Google Play Billing are not implemented. They
  need the owner's Play Console account, app signing and product IDs. Cloud
  save uses the backup code instead.
- Online co-op is host-authoritative: the guest controls a real second
  survivor in the host's dorm with shared room, door, cash, scrap, electric,
  monsters and building. Building, combat and shared state run on the host, so
  they are not server-validated; the host must stay in the match and guests
  need a working connection. A guest can drop in while a match is playing. A
  host who leaves a lobby promotes the oldest guest; a host who leaves during a
  match ends it. Guest XP, echoes, stats, achievements and Endless/Daily board
  rows are worked out and saved on the guest's own device, so they are not
  server-verified. Offline play is unaffected.
- All 14 survivors are skinned meshes with skeletal clips (idle, walk, run,
  grasp). The ten original survivors are 8k–11.5k triangle Grab3D figures
  (AI-assisted) reduced from ~300k source meshes, so fine facial detail is
  limited. Shawn, Tiff, Jess and Wayne are original 1.5k–2k triangle low-poly
  figures with their own 24–26 bone rigs and silhouettes; they use vertex
  colours and flat low-poly shapes instead of painted textures. Their earlier
  tinted/scaled Grab3D rigs stay as fallback when a new GLB is missing.
  Most monsters are articulated figures driven by node-transform clips
  plus code tilt / bob. The Butcher is a skinned 67-bone mesh with five baked
  clips. The 68 library-only models (older survivor figures, extra weapons, doors, buildings,
  weather effects, resources, the jukebox, the earlier Butcher and Nightmare
  figures) load on demand; many are wired into doors, ores, stations, room
  dressing and wildlife.
- The imported interior pieces are decoration on top of the tile grid: the tile
  walls, ceiling caps and collision stay underneath, and the imported walls are
  roofless cutaway sections, so room edges still show the tile structure.
- Only the dormitory floor is modelled. Basement stairs and courtyard are set
  dressing, not separate levels.
- Maps are generated from one layout generator with four configurations, so
  the four dorms share a layout language but differ in size, corridor rings,
  banks and room sizes.

## Credits

All code and original procedural art in this project are original. Imported
GLB models and PBR texture sets are CC0 from 3DAssets.dev, Poly Haven and
ambientCG; every asset, source link, licence and triangle count is listed in
[docs/ASSETS.md](docs/ASSETS.md). Sound effects are synthesised at runtime with
the Web Audio API. The soundtrack uses music files supplied by the project owner
(music credits: crazykidd); see [docs/CREDITS.md](docs/CREDITS.md) for the track
list and rights note.
