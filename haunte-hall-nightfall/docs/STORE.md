# Store and Android release

This document explains how to turn the web build into a signed Android App
Bundle (AAB) and what the stores need. The project is set up for Capacitor 9.
The debug APK, debug AAB and release-signed AAB are built with JDK 21 and
Android SDK 37 and kept in `builds/android/` (not in git). No real-phone test
has been done yet.

The live web build at https://itskidd03-byte.github.io/Memory-/ and the privacy
policy at https://itskidd03-byte.github.io/Memory-/privacy.html (same text as
`public/privacy.html` and `docs/PRIVACY.md`) serve **1.9.7**. The signed files
are in `builds/android/`, and `public/updates/` with `public/update.json`
holds the 1.9.7 in-app update parts.

## 1. What is already set up

- `capacitor.config.json` — app id `com.hauntehall.nightfall`, app name
  `Haunte Hall`, web directory `dist`, background colour `#060608`.
- `package.json` scripts:
  - `npm run cap:add` — creates the `android/` project (run once).
  - `npm run cap:sync` — copies `dist/` and plugins into `android/`.
  - `npm run cap:open` — opens the project in Android Studio.
  - `npm run cap:build:debug` — syncs and builds a debug APK with Gradle.
  - `npm run cap:build:aab` — syncs and builds the signed, minified release AAB.
- Store art in `store/` (kept out of the web build and the Android package):
  - `splash-1080x1920.jpg`, `splash-1920x1080.jpg`
  - `icon-maskable-512.png`, `icon-maskable-1024.png`
  - `feature-graphic-1024x500.jpg`
  - `screenshots/01-menu.png` to `08-loss-recap.png` — eight 1920×1080
    captures from the browser build. Replace them with real-phone captures
    when the app is built.

## 2. Tools you need

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 20 or newer | Capacitor 9 requires it |
| JDK | 21 | Android Gradle Plugin 8.x |
| Android Studio | current | Includes SDK and platform tools |
| Android SDK | API 37 | The generated project compiles and targets API 37 |

Set `JAVA_HOME` and `ANDROID_HOME`, then check:

```bash
java -version
echo $ANDROID_HOME
```

## 3. Create the Android project

```bash
npm install
npm run build
npm run cap:add          # only the first time
```

This creates `android/`. Commit that folder. The project is already generated in
this workspace, with landscape orientation, the app name, the launcher icons and
the splash images set. Run `cap:add` only on a fresh clone that has no `android/`
folder.

Landscape is set in `android/app/src/main/AndroidManifest.xml`:

```xml
<activity
  android:name=".MainActivity"
  android:screenOrientation="sensorLandscape"
  android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"
  android:exported="true">
```

Set the app label in `android/app/src/main/res/values/strings.xml`:

```xml
<string name="app_name">Haunte Hall</string>
<string name="title_activity_main">Haunte Hall</string>
```

Launcher icons are generated from `public/icon-512.png` for every density, with
round and adaptive foreground versions. Splash images are generated from the
same icon on a `#060608` background for every portrait and landscape density.
If you change the icon, regenerate these folders or use Android Studio Image
Asset. Capacitor does not generate icons from the web manifest.

## 4. Version numbers

Edit `android/app/build.gradle`:

```gradle
defaultConfig {
    applicationId "com.hauntehall.nightfall"
    versionCode 56
    versionName "1.6.28"
    minSdkVersion 26
    targetSdkVersion 37
}
```

Increase `versionCode` by 1 for every upload. Never reuse a code. `versionName`
is the public version string. The workspace is already at `versionCode 56` and
`versionName "1.6.28"`, which matches `package.json`.

## 5. Create a signing keystore (once)

In this workspace the release key already exists at
`android/keystore/hauntehall-release.jks` (alias `hauntehall`). The passwords
are in `android/keystore.properties`. Both are git-ignored. Back both up: Google
Play needs this key for every update. To make a new key elsewhere, run:

```bash
keytool -genkeypair -v \
  -keystore hauntehall-release.jks \
  -alias hauntehall \
  -keyalg RSA -keysize 2048 -validity 10000
```

Keep the `.jks` file and the passwords safe and out of git. Add to
`.gitignore`:

```
*.jks
*.keystore
android/keystore.properties
```

Create `android/keystore.properties` (also not in git):

```properties
storeFile=../../hauntehall-release.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=hauntehall
keyPassword=YOUR_KEY_PASSWORD
```

Load it in `android/app/build.gradle` above `android { ... }`:

```gradle
def keystoreProperties = new Properties()
def keystorePropertiesFile = rootProject.file("keystore.properties")
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}
```

Then inside `android { ... }`:

```gradle
signingConfigs {
    release {
        if (keystorePropertiesFile.exists()) {
            keyAlias keystoreProperties['keyAlias']
            keyPassword keystoreProperties['keyPassword']
            storeFile file(keystoreProperties['storeFile'])
            storePassword keystoreProperties['storePassword']
        }
    }
}
buildTypes {
    release {
        signingConfig signingConfigs.release
        minifyEnabled true
        shrinkResources true
    }
}
```

## 6. Build the AAB

```bash
npm run build
npm run cap:build:aab   # cap sync android && cd android && ./gradlew bundleRelease
```

The same steps without the npm script:

```bash
npm run build
npm run cap:sync
cd android
./gradlew bundleRelease
```

Output: `android/app/build/outputs/bundle/release/app-release.aab`

Upload that file to Google Play Console. To test on a phone first:

```bash
./gradlew assembleRelease
# android/app/build/outputs/apk/release/app-release.apk
adb install -r app-release.apk
```

If you use Play App Signing, Google keeps the upload key separate. Keep the
keystore for every future update; losing it blocks updates.

## 7. Store checklist

- [ ] Signed AAB with a unique `versionCode`.
- [ ] App title: `Haunte Hall: Nightfall` (under 30 characters).
- [ ] Short description (80 characters max):
      `Build, sleep and survive the night in a haunted low-poly dorm.`
- [ ] Full description (see below).
- [ ] App icon 512×512 PNG. Use `public/icon-512.png` or the maskable version.
- [ ] Feature graphic 1024×500. Use `store/feature-graphic-1024x500.jpg`.
- [ ] At least 2 phone screenshots (16:9 or 9:16). A ready set of eight
      1920×1080 browser captures is in `store/screenshots/`: menu, dorm
      select with difficulty, Haunt List, gameplay, nightfall, build shop,
      first-hunt guide and loss recap. Replace them with phone captures if you
      can.
- [ ] Tablet screenshots if you list tablet support.
- [ ] Privacy policy URL. Use
      https://haunte-hall-nightfall-zgibll.freebuff.site/privacy.html
      (same text as `docs/PRIVACY.md`).
- [ ] Data safety form. Solo play stores progress and a local error log (up to
      8 entries) on the device only. If you publish with online features,
      declare the optional online data as described in the privacy policy
      (display name, random backup code, cloud save profile, leaderboard rows,
      co-op room data).
- [ ] Content rating questionnaire. Horror themes, fantasy violence, no blood
      shown, no user-generated content.
- [ ] Target audience and ads declaration. No ads.
- [ ] Age rating. Expect 12+ or 16+ for horror themes; follow the store result.
- [ ] Support email and website.
- [ ] Test on at least one low-RAM phone (4 GB) in landscape. Check frame rate,
      touch size, audio start after the first tap, pause/resume, the Android
      back button, saves after closing the app, and audio after a phone call
      or app switch.
- [ ] Check the version in the AAB: `versionCode 57`, `versionName 1.6.28`.

## 8. Listing text

**Title:** Haunte Hall: Nightfall

**Short description:**
Build, sleep and survive the night in a haunted low-poly dorm.

**Full description:**

> The lights are out. The doors are thin. Something walks the hall.
>
> HAUNTE HALL is a low-poly 3D horror survival and tower-defense game. Claim a
> bedroom in a haunted dormitory, build a bed, sleep for cash, and spend it on
> barricades, turrets, traps and generators before nightfall. Then hold the door
> until dawn.
>
> SURVIVE THE NIGHT
> - Claim a room and make it yours.
> - Build 17 structures, including gun turrets, a missile battery, traps,
>   stations, four cash ores that cost electric and Expansion Gear (10000 cash,
>   twice as deep room with 2× build spots).
> - Pause the game and rearrange your built structures to other free slots.
> - Monsters learn your defenses: they pick weak doors, back off from defended
>   doors that hurt them, and smash structures inside a room they break into.
> - Turrets fire through walls and gain range, damage and fire rate per upgrade.
> - Scrap repairs equipment and upgrades Repair Stations; Repair Stations heal
>   your door while monsters hit it.
> - Door upgrades cost cash to level 6, then gold and electric.
> - Sleep to earn cash, scavenge scrap, and keep the generators running.
> - Claim bedrooms with 10 to 16 build spots and upgrade your door for health.
> - Repair and upgrade doors while monsters break them down.
> - Survive 10 nights per map, with The Nightmare on the final night.
>
> PLAY AS THE MONSTER
> - Hunt AI survivors as one of seven creatures, including The Warden.
> - Break doors and smash equipment for blood. Kill survivors for a lot more.
> - Spend blood in EVOLVE on mutations. Chains can be upgraded again and again.
> - Every survivor has a personality and a plan.
> - Mutation chains: Thick Hide → Tank, Shade → Shadow, Soft Step → Mimic
>   (disguise as a survivor), Frenzy → Infiltrator (spawn fake clones) and
>   Whet → Reaver (damage and faster attacks).
>
> ENDLESS RUN
> - No final dawn. Waves grow, monsters get stronger, and The Nightmare returns
>   every fifth night. How long can you last?
>
> FOUR MAPS
> - Blackwood Dormitory: one long central hall, the simple starter dorm.
> - Hollow Creek Hospital: a ring corridor and many small rooms.
> - Ashwood Academy: two room rows, back halls, a spine hall and the largest
>   rooms.
> - Mourning Chapel: a stone wing with tight cells, back halls, ten nights and
>   The Warden.
>
> CHOOSE YOUR NIGHT
> - Story, Standard, Hard and Nightmare each set monster health, damage, speed,
>   door damage, wave size, prep time and XP. Nightmare doubles monster health
>   and damage, adds two extra monsters each night, and each death makes a
>   monster 15% stronger in health and strength.
> - The Haunt List adds eight fixed challenges with new rules.
> - Secret Chapter 6 ("THE ONES WHO MADE HIM") unlocks after Wayne's full
>   cursed campaign: pick Wayne, Tiff, Jess or Shawn, invade five guarded rooms,
>   drag each target to its own medical table, and watch the final cutscene.
>   Every death makes you stronger, and that progress stays saved.
> - A full character animation system: blended movement, directional hit
>   reactions, dragging, medical table restraints, and footstep and weapon
>   sound sync, tuned to stay light on Android.
> - A next-step hint line and a first-night guide show what to do next.
> - A first-hunt guide teaches monster mode step by step.
> - Each loss shows the main cause and one useful tip.
>
> BUILT FOR TOUCH
> - Landscape layout, virtual stick, large action buttons, tap-to-build.
> - Quality settings: Low, Medium, High and Ultra.
>
> No ads. No accounts. Progress saves on your device.

## 9. Release notes — 1.9.7

- Version 1.9.7 (`versionCode 85`). Signed files:
  `builds/android/HaunteHall-1.9.7-release.aab` (SHA-256
  `4737d77e63c4bb486cc1a3f94d190ac31d76e20d6bc636bde5823e675763ee3f`,
  149,306,120 bytes) and `builds/android/HaunteHall-1.9.7-release.apk`
  (SHA-256 `ad6a3bd4271b4b37fe3723b1b55d63e145387a0457124f8745cbd73da9d758cd`,
  155,373,341 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). The
  live web build at https://itskidd03-byte.github.io/Memory-/ serves 1.9.7
  (server build; asset file names differ from the local `dist` build).
- **Night lightning fix:** the flash now adds to the room light inside
  `Game.updateDarkness()` instead of being overwritten every frame. At night
  the hemisphere/ambient light stay at the dark base (0.4 / 0.15), rise with
  the flash and return to the dark base when it ends. Puddles still get the
  short reflection boost.
- **Guide flow fix:** the first guide `claim` step now fires after the room is
  set as the player's room and after the claim toast. The next toast gives the
  real next step ("Open BUILD (B) and choose a Bed") instead of "Claim a
  bedroom first".
- **Less frame work:** the screen-space goal marker writes to the DOM only
  when its target, angle, offset or text changes; hiding it resets the cache.
- **Co-op netcode plan:** `docs/COOP_NETCODE_PLAN.md` describes a
  host-authoritative shared-world design where players are not teamed (each
  keeps their own wallet, claimed rooms, doors, structures and rewards). It is
  a design only; no shared-world code is live yet.
- **Checks:** 265 tests pass, the production build and `npm run verify` pass,
  and a browser sweep (menu, High-contrast and Low/High quality toggles, solo
  Dark Ritual run, claim and guide 1/5, dark lightning flash returning to
  0.4 / 0.15, night with a monster, build panel, pause) had 0 page or console
  errors. Not tested on an emulator or a real phone (none available).

## 9. Release notes — 1.9.6

- Version 1.9.6 (`versionCode 84`). Signed files:
  `builds/android/HaunteHall-1.9.6-release.aab` (SHA-256
  `23b6779ba93dd477ca6f82dfcadd0cf816e843d56a22aa48dc3f0e0a326b6aa7`,
  149,306,025 bytes) and `builds/android/HaunteHall-1.9.6-release.apk`
  (SHA-256 `743ab15237643484d2d43d9ca058b03e1b11341c67a34b0cd8e364355d0255f7`,
  155,373,253 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets served live: `assets/index-Bi3Dl_RM.js` and `assets/index-CwApYXKK.css`.
- **Tiered textures for weak phones:** Low quality loads 512 px copies of all
  29 PBR sets (2.9 MB total, anisotropy 4) and no prop lights; Medium and
  above keep the 1024 px maps and anisotropy 8. A tier change clears the room
  material cache, so the next run uses the new maps. The settings note says so.
- **Smaller download:** all 497 GLB models were re-encoded with Meshopt mesh
  compression and quantized attributes (136.4 MB to 69.4 MB). `GLTFLoader` now
  uses `MeshoptDecoder`. The Android files drop by 16.4 MB each: APK 171.8 to
  155.4 MB, AAB 165.7 to 149.3 MB. The test suite and dist check now decode the
  compressed models instead of reading raw accessor bounds.
- **Light and weather polish:** warm flickering point lights sit on indoor fire
  props in themed maps (candles, braziers, torches, sconces, cauldrons, ritual
  circles), with a quality cap (Low 0, Medium 1, High 2, Ultra 3). A lightning
  flash brightens the hemisphere and ambient light and boosts puddle
  reflections, and the game shows the caption "Thunder rolls". The menu end
  window has animated rain streaks; Reduce motion keeps them still.
- **First-run and accessibility:** the guide panel title shows progress, each
  completed step shows a short toast, and a screen-space goal marker sits over
  the current guide target (edge arrow when the target is off screen). The new
  High-contrast cues setting adds hatched health, door and stamina bars plus
  stronger outlines.
- **Monster feel:** monsters flinch on every hit, and a dust puff marks where
  a body lands (the rig death fall stays).
- **Still open in this build:** a real-phone or emulator test (no device or
  emulator image here), shared-world online co-op (needs a host-authoritative
  netcode rewrite), server-verified leaderboard runs (needs a Supabase deploy
  token for `hauntehall-api`), and Play Games sign-in with Billing (needs the
  owner Play Console account, app signing and product IDs).
- Checks: 263 tests pass; web build and dist check pass; browser checks on a
  headless SwiftShader Chromium cover the menu, Low and High runs and a Dark
  Ritual High run with no page or console errors: Low loads 512 px maps with no
  prop lights, High loads 1024 px sets and shows 2 flickering prop lights,
  Meshopt models load (`char:mara` and `zombie:rotter`), the menu rain texture
  animates, the guide title and "CLAIM A ROOM" marker show, the step toast
  fires, High-contrast turns on the hatched bars, a lightning flash raises the
  hemisphere light from 1.35 to 2.25 and puddle env intensity from 3.0 to 5.53,
  and the thunder caption appears. The joined update parts match the APK
  SHA-256 in `update.json`; the signed APK and AAB use the same release key.
  The Android build was not tested on the emulator or a real phone.

## 9. Release notes — 1.9.5

- Version 1.9.5 (`versionCode 83`). Signed files:
  `builds/android/HaunteHall-1.9.5-release.aab` (SHA-256
  `5fcfd8524e6a788d7d3e5670829f99cfbdab0a5d9f4879110e43c851e7ba287c`,
  165,706,067 bytes) and `builds/android/HaunteHall-1.9.5-release.apk`
  (SHA-256 `c91b6f3974f5c40333920f1144b41e55024374b5c4c7146c1436e0d28265b7a9`,
  171,767,137 bytes, 8 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets served live: `assets/index-yJbVg_IQ.js` and `assets/index-Bxbd9yuo.css`.
- **Graphics and lighting follow-ups:**
  - Image-based reflections: one shared gothic-hall environment map (PMREM)
    lights every PBR material, so marble, brass, metal, polished wood and wet
    floors show soft reflections. Imported model metal/roughness caps rise from
    0.35/0.5 to 0.85/0.22 and their textures use anisotropy 8.
  - Higher-resolution surfaces: all 29 PBR material sets moved from 512 px to
    1024 px (94 JPEGs, 16.7 MB) from the original CC0 sources (ambientCG and
    Poly Haven), including BloodStone and RitualSlate re-baked at 1024.
  - Shadows: the sun shadow box follows the camera zoom (about +/-28.5 instead
    of fixed +/-34), so shadows stay crisp. Soft dark contact pools sit under
    the player, monsters and built structures for local grounding.
  - Lamp shadows: on High one room lamp casts real soft shadows, on Ultra two
    do (512 maps). Walls, doors and props block lamp light. If the frame rate
    stays at the floor, lamp shadows turn off first, then post effects step
    down after the adaptive resolution reaches its floor.
  - Theme grade: a subtle per-skin split tone drifts shadows and highlights by
    a few percent; classic stays neutral.
  - Reflective puddles: wet-floor puddles on High and Ultra are glossy PBR
    water sheets that reflect the environment map instead of additive glow
    cards.
  - Menu scene: follows the quality tier with one soft spot-lamp shadow,
    shares the environment map, and the `repeatX` console warning is fixed.
- **Toggle Switch speed rule:**
  - While a built Toggle Switch is ON, every owned room door and connecting
    door is an unbreakable Diamond Door and movement speed returns to the
    original base speed: walk 3.4 and sprint 5.6 (Wayne keeps his 2x trait).
    Skill, mastery, Astra, adrenaline and Wayne blood speed bonuses pause.
  - Turning the switch OFF turns Diamond Doors off and restores normal
    movement speed. The structure panel, description and toast text say so.
- Checks: 263 tests pass; the web build and dist check pass; browser checks
  cover Medium, High (classic and Dark Ritual) and Low with no console or page
  errors; screenshots show clean floors, reflective puddles and working
  shadows with no overexposure; a scripted player check gives walk speed 3.4
  with the switch ON and 8.5 with it OFF; the signed APK and AAB use the same
  release key; the joined update parts match the SHA-256 in `update.json`; the
  live site serves 1.9.5. The Android build was not tested on the emulator or
  a real phone.

## 9. Release notes — 1.9.4

- Version 1.9.4 (`versionCode 82`). Signed files:
  `builds/android/HaunteHall-1.9.4-release.aab` (SHA-256
  `6dd2573b3a2937df0d946d266cb2b28d0bb8c459730726a0cc9cee52b67091ef`,
  151,324,657 bytes) and `builds/android/HaunteHall-1.9.4-release.apk`
  (SHA-256 `f58c78fdddf5d1d48bc7b534dc7cfcc8843490e681e4b0d67d07c0368fa995bd`,
  157,224,057 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets served live: `assets/index-Bb3AUQ1j.js` and `assets/index-Bxbd9yuo.css`.
- **Clean, crisp graphics overhaul:**
  - Grain and chromatic fringing are off. The image is clean and sharp.
  - Neutral tone mapping replaces ACES so colours stay true and highlights do
    not blow out. Exposure now starts at 100% and spans 80% to 130%.
  - Bloom is softer and rarer; the vignette is wide and gentle. A light clarity
    pass sharpens detail, and saturation is trimmed to 94%.
  - The post pipeline uses 4x MSAA, so edges stay smooth and crisp.
  - Shadows are soft (PCF) on Medium, High and Ultra, with 1024 or 2048 maps,
    better bias and a normal bias to stop shadow acne.
  - Lighting is balanced: a warmer key light, less flat fill and clearer dark
    rooms. Classic maps use clean tileable PBR hall floors instead of the
    imported cathedral mosaic slab with world-scale UVs.
  - Texture anisotropy is 8 for sharper floors and walls at camera angles.
- Checks: 263 tests pass; the web build and dist check pass; browser checks on
  the dev build cover High, Medium, Low, Film effects off and a themed map with
  no console errors; the signed APK and AAB use the same release key; the
  joined update parts match the SHA-256 in `update.json`; the live site serves
  1.9.4. The Android build was not tested on the emulator or a real phone.

## 9. Release notes — 1.9.3

- Version 1.9.3 (`versionCode 81`). Signed files:
  `builds/android/HaunteHall-1.9.3-release.aab` (SHA-256
  `abebce1289207e1eeb099ec7c3d2adfa189f573f773a7aa32e4ae75878c9b093`,
  151,323,932 bytes) and `builds/android/HaunteHall-1.9.3-release.apk`
  (SHA-256 `8530616f0b1afbd1548ad9fb28b2a91417f10e79eae98c2a55a481658ec6ceab`,
  157,223,341 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets served live: `assets/index-BMezX60D.js` and `assets/index-Bxbd9yuo.css`.
- **Skill tree header fix:**
  - Long huge-number balances no longer expand into thousands of words in the
    skill tree header.
  - Very long exact-word text now falls back to a short scientific value.
  - The balance and subtitle wrap inside their boxes, so the tree stays on
    screen and touch scrolling works.
- Checks: 263 tests pass; the web build and dist check pass; browser checks on
  a phone-sized screen with a 500-digit research balance show an 80 px header,
  a visible tree, and touch scrolling on the tree and page; the signed APK and
  AAB use the same release key; the joined update parts match the SHA-256 in
  `update.json`; the live site serves 1.9.3. The Android build was not tested
  on the emulator or a real phone.

## 9. Release notes — 1.9.2

- Version 1.9.2 (`versionCode 80`). Signed files:
  `builds/android/HaunteHall-1.9.2-release.aab` (SHA-256
  `0d3d45975414c3e234404a45db1e2408d6985671e2b1631deecca0098ea6503c`,
  151,323,833 bytes) and `builds/android/HaunteHall-1.9.2-release.apk`
  (SHA-256 `b387bed0976429819a3fb995a16ff42c6082546668901a8517a51017e3e5f7ac`,
  157,223,237 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets served live: `assets/index-DaJTapHG.js` and `assets/index-C50I6R9g.css`.
- **Money freeze fix:**
  - Large balances keep at most 512 significant digits, so small income no
    longer builds giant digit strings in the HUD or skill tree.
  - Research-to-Astra-Point conversion keeps the number compact instead of
    building a giant value.
  - Huge numbers show as `googol × N` instead of thousands of repeated words.
  - Legacy saves with giant digit strings load in compact form.
- Checks: 263 tests pass; the web build and dist check pass; browser checks
  confirm fast HUD updates and Astra tree opening with balances up to
  10^1,000,000; the signed APK and AAB use the same release key; the joined
  update parts match the SHA-256 in `update.json`; the live site serves 1.9.2.
  The Android build was not tested on the emulator or a real phone.

## 9. Release notes — 1.9.1

- Version 1.9.1 (`versionCode 79`). Signed files:
  `builds/android/HaunteHall-1.9.1-release.aab` (SHA-256
  `78661ba548d385e9468bdedf057b39571b6b0d98c142d1a91216d922b8ac74a1`,
  151,323,695 bytes) and `builds/android/HaunteHall-1.9.1-release.apk`
  (SHA-256 `c7486183e0fa8d08d4f7609b02dfd2485f826e92d270ce8d8dbea2a211b07af4`,
  157,223,101 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets served live: `assets/index-BbSZoIdC.js` and `assets/index-C50I6R9g.css`.
- **Astra endgame overhaul:**
  - Added permanent Heavenly and Demonic skill trees with 15 one-time abilities
    each and exact tier costs from 1 million to 999 trillion Astra Points.
  - Added exact Big-number conversion of research into Astra Points: 10 Googol
    research = 1 Astra Point (1 Googol = 0.1 AP).
  - Added real gameplay effects for all 30 abilities: health, damage, speed,
    regeneration, automatic resurrection, damage immunity, turret and structure
    boosts, explosions, chain attacks, resource multipliers, passive resource
    creation, divine strikes, singularities, demon allies, boss bonuses, contact
    kills and battlefield annihilations.
  - Heavenly and Demonic abilities stack with each other and with existing
    upgrades. Purchases remain after death, restart, mode change, prestige and
    save load. Local saves and cloud imports merge owned abilities so purchases
    cannot be lost.
  - Added the ASTRA tab with celestial and demonic styling, branching 15-tier
    paths, emblems, owned/locked/available labels, exact costs, conversion
    buttons, purchase animation and a mobile layout.
- Checks: 262 tests pass; the web build and dist check pass; browser checks on
  the Astra screen pass with no console errors and purchases persist after
  reload; the signed APK and AAB use the same release key; the joined update
  parts match the SHA-256 in `update.json`; the live site serves 1.9.1. The
  Android build was not tested on the emulator or a real phone.

## 9. Release notes — 1.9.0

- Version 1.9.0 (`versionCode 78`). Signed files:
  `builds/android/HaunteHall-1.9.0-release.aab` (SHA-256
  `cd72f9f97634673c17f416ca5d3093e9b4ec36bd38bfa72dad3166a19a513dd9`,
  151,309,922 bytes) and `builds/android/HaunteHall-1.9.0-release.apk`
  (SHA-256 `94a090e8511e190053670e6d42cd5c0ce80481c3edfed63852771195916b7bd1`,
  157,209,325 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets served live: `assets/index-DC20crHt.js` and `assets/index-Cxpecsmf.css`.
- **Graphics overhaul:**
  - Film look: ACES tone mapping, bloom, vignette, film grain, chromatic
    edges, red damage flash, low-health drain and monster-vision tint.
    Low quality and the Film effects setting skip it.
  - Live 3D corridor behind the main menu, with lamps, halos, dust, mist and
    a slow camera drift. It stops on match start and stills with Reduce motion.
  - Atmosphere per map: theme-tinted lights, lamp halos and floor pools, soft
    floor light shafts, mist cards, wet-floor puddles on High and Ultra,
    perimeter rain, lightning flashes and thunder.
  - Combat feedback: pooled muzzle lights, scorch, crack and blood decals,
    floating damage, heal and cash text, door shake and short hit stop.
  - Camera life: walk bob, idle sway, hit FOV kick and a night intro sweep.
    Reduce motion turns them off.
  - Settings: Exposure slider and Film effects toggle. The game steps post
    effects down by itself when the frame rate stays low at the floor.
  - Art pass: map card sigils, menu title gradient, panel grunge, gold
    sliders and gothic floating text.
- Checks: 251 tests pass; the web build and dist check pass; browser smoke
  checks pass on menu, settings, map cards and a live match with no console
  errors; the signed APK and AAB use the same release key; the joined update
  parts match the SHA-256 in `update.json`; the live site serves 1.9.0. The
  Android build was not tested on the emulator or a real phone.

## 9. Release notes — 1.8.9

- Version 1.8.9 (`versionCode 77`). Signed files:
  `builds/android/HaunteHall-1.8.9-release.aab` (SHA-256
  `6b0c971b52f6e9520ba3791b833b1fc3934521cdfd405eb27de86e2f30e3ef8c`,
  151,293,831 bytes) and `builds/android/HaunteHall-1.8.9-release.apk`
  (SHA-256 `f58146ae83a999edfc21e94d023d03b2ed6a48c32c78478da7267b09763fa103`,
  157,193,233 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-wuRqZ1Tn.js` and `assets/index-PKNf1HeV.css`.
- **Playthrough fixes:**
  - Story: the Story note no longer shows over the pause menu. Escape in Pause
    Settings hides the info panel. Opening Settings during the boot loader no
    longer closes the info screen.
  - Settings and save import: a bad save file shows an error and resets the
    picker. Key rebinding uses one capture listener, Escape cancels it, and
    opening Settings stops a pending capture.
  - Boss Rush uses ten hunter bosses and clamps the pack size on every
    difficulty. Expedition mastery and win rewards are finite. Rest Site gives
    one bed upgrade. Night fog is 2.4 times thicker and the lab stays locked
    before depth 2. The hazard stays cleared.
  - Horde HUD is hidden in Expedition and shows the real wave. Gladiator
    Standard and Endless labels are correct. Dawn, best-night and reward lines
    show only for solo survivors. Non-solo results use the correct labels.
  - Chapter 6: the lamp pole cap uses the right mesh, and animator calls are
    guarded. The chapter starts with no console errors.
  - Pause Settings hides the info panel, duplicate expedition and Boss Rush
    events were removed, and the main menu keeps the open screen during boot.
- Checks: 251 tests pass; the web build and dist check pass; browser playthrough
  checks pass (core, UI and modes, interactions, and fixes); the signed APK and
  AAB use the same release key; the joined update parts match the SHA-256 in
  `update.json`; the live site serves 1.8.9. The Android build was not tested on
  the emulator or a real phone.

## 9. Release notes — 1.8.8

- Version 1.8.8 (`versionCode 76`). Signed files:
  `builds/android/HaunteHall-1.8.8-release.aab` (SHA-256
  `8a38c96c8aff528cf7d203aeb45b0dc1c8496beaaa3de9d3b3981e9f62d65387`,
  151,293,010 bytes) and `builds/android/HaunteHall-1.8.8-release.apk`
  (SHA-256 `47607b4a273137f781fc7507f25af04be0d03f55bb8b2637bddf3a62a047090f`,
  157,192,433 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-C-fwutQ9.js` and `assets/index-PKNf1HeV.css`.
- **Decimal values use digits:** values under 1,000,000 show digits with commas
  and up to two decimals, such as `233.66` and `12,345.67`. Fractional values
  at million scale and above show digits before the scale word, such as
  `1.5 million`, `233.66 billion` and `233.66 googol`. Whole large values keep
  their words, such as `one million`, `one trillion` and
  `one googol googol googol`.
- Checks: 251 tests pass; the web build and dist check pass; the signed APK
  and AAB use the same release key; the joined update parts match the SHA-256
  in `update.json`; the live site serves 1.8.8. The Android build was not
  tested on the emulator or a real phone.

## 9. Release notes — 1.8.7

- Version 1.8.7 (`versionCode 75`). Signed files:
  `builds/android/HaunteHall-1.8.7-release.aab` (SHA-256
  `de8408688b076b4fdbb2fc87cb9c9fd8c1819345e69fe0918bd983d96b999970`,
  151,293,383 bytes) and `builds/android/HaunteHall-1.8.7-release.apk`
  (SHA-256 `0e04d5777e413f48c7870cc43f47847df6a51b6171711d411bce870554d2df4b`,
  157,192,696 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-BnFxUlsc.js` and `assets/index-PKNf1HeV.css`.
- **Number words replace long zeros:** the HUD, build shop, structure panels,
  skill tree, Academy, gladiator room, profile and leaderboard show values with
  short-scale words such as `one million`, `one googol`, `one googol googol`
  and `one googol googol googol`. Exact balances and leaderboard totals spell
  the whole integer and keep any remainder after "and". Long labels wrap in
  the HUD, structure panel, Academy and gladiator panels.
- **Uncapped values:** cash, scrap, electric, research and gold use Big-safe
  math for gains, carry, costs and rates. Structure upgrades, bulk upgrade,
  Academy levels, skill ranks, equipment levels and research storage have no
  cap. Saves keep the full exact research balance, including banked gladiator
  research.
- Checks: 251 tests pass; the web build and dist check pass; browser checks
  covered the HUD, build shop, structure panel, skill tree, Academy, gladiator
  panel, pending research, save and reload; the signed APK and AAB use the same
  release key; the joined update parts match the SHA-256 in `update.json`. The
  Android build was not tested on the emulator or a real phone.

## 9. Release notes — 1.8.6

- Version 1.8.6 (`versionCode 74`). Signed files:
  `builds/android/HaunteHall-1.8.6-release.aab` (SHA-256
  `5291934aab685d7edf116f2c71e7df0c203ff3b8231cf745bfc83f5888aa731c`,
  151,291,977 bytes) and `builds/android/HaunteHall-1.8.6-release.apk`
  (SHA-256 `02da99a0ed640b576d53632e8c63a67e6e282e48192f67dc7375f27700727303`,
  157,191,296 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-Ad6tpagO.js` and `assets/index-Bj4G3ggH.css`.
- **Research syncs the current balance:** `account.sync` sends the exact
  research balance in the save. The server and legacy profiles now accept a
  lower research value, so an old saved value such as `9000000000000000` no
  longer stays on the board. Cash and prestige still keep the highest total.
  Migration `0009_hauntehall_research_current_balance.sql` updates
  `hauntehall_sync_legacy_totals`.
- Checks: 250 tests pass; the web build and dist check pass; the signed APK
  and AAB use the same release key; the joined update parts match the SHA-256
  in `update.json`. The Android build was not tested on the emulator or a real
  phone.

## 9. Release notes — 1.8.5

- Version 1.8.5 (`versionCode 73`). Signed files:
  `builds/android/HaunteHall-1.8.5-release.aab` (SHA-256
  `7faa88da7c43577844e6dfaf7a6fe968355c7bc181c0b070d9438371342ab382`,
  151,291,944 bytes) and `builds/android/HaunteHall-1.8.5-release.apk`
  (SHA-256 `2e329e91d7c86b5cbc0c311ad7ca90a8e9531cc2afabd57da6e03e0e4cebdc9b`,
  157,191,252 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-FvypeuFZ.js` and `assets/index-Bj4G3ggH.css`.
- **Exact research number:** the leaderboard, account board, profile and menu
  show the full exact research number with commas, never a short form like
  `9Qa`. The menu now syncs the exact totals when it opens, so the board shows
  the number in the save without pressing SYNC SCORE. Old rounded badge stats
  no longer replace the exact lifetime total. The account and leaderboard
  digit limits are raised from 200/220 to 5000.
- Checks: 249 tests pass; the web build and dist check pass; the signed APK
  and AAB use the same release key; the joined update parts match the SHA-256
  in `update.json`. The Android build was not tested on the emulator or a real
  phone.

## 9. Release notes — 1.8.4

- Version 1.8.4 (`versionCode 72`). Signed files:
  `builds/android/HaunteHall-1.8.4-release.aab` (SHA-256
  `a98dbb3a8aefac4e6c38b65ef75959d851ed221a624a817275b089a520c99be2`,
  151,291,696 bytes) and `builds/android/HaunteHall-1.8.4-release.apk`
  (SHA-256 `2a11df9f123c74b40628e288d31861f64874d9b7157b7d3629743383ce65fc93`,
  157,191,004 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-BBfMYykP.js` and `assets/index-Bj4G3ggH.css`.
- **Exact lifetime research:** every research point banked or granted now adds
  exact Big digits to the lifetime research total at once. The points stay
  counted after research is spent or reset by prestige. Run end no longer adds
  the same banked research a second time. Badge stats stay in safe-number
  range, so they cannot round the leaderboard total. An old save lifts its
  lifetime total to the exact current research balance on load. The old capped
  9Qa value cannot recover digits the old game never stored; new research adds
  exact digits above it.
- **Prestige movement speed:** prestige no longer changes walk or sprint
  speed. The prestige panel now says movement speed is not changed.
- Checks: 249 tests pass; the web build and dist check pass; the signed APK
  and AAB use the same release key; the joined update parts match the SHA-256
  in `update.json`. The Android build was not tested on the emulator or a real
  phone.

## 9. Release notes — 1.8.3

- Version 1.8.3 (`versionCode 71`). Signed files:
  `builds/android/HaunteHall-1.8.3-release.aab` (SHA-256
  `ada2d1eb09341aca0e255f3fecad510cc40dc4155aa1b3c0c6fba03bfe6ffb21`,
  151,291,574 bytes) and `builds/android/HaunteHall-1.8.3-release.apk`
  (SHA-256 `e73ca66661dd4ca20aeb7f19d56320d2b5efd1dbb4b431b9644c54be48da4541`,
  157,190,872 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-Bbmr2mgd.js` and `assets/index-Bj4G3ggH.css`.
- **Prestige movement speed:** each prestige level now keeps raising walk and
  sprint speed. The old 2.4× foot-speed cap is removed, so Prestige 14 and
  above keep getting faster. Collision already splits long moves into short
  steps, so walls stay solid.
- Checks: 248 tests pass; the web build and dist check pass; the signed APK
  and AAB use the same release key; the joined update parts match the SHA-256
  in `update.json`. The Android build was not tested on the emulator or a real
  phone.

## 9. Release notes — 1.8.2

- Version 1.8.2 (`versionCode 70`). Signed files:
  `builds/android/HaunteHall-1.8.2-release.aab` (SHA-256
  `7b3067b326ce01916edaf768c21907583151f001c672e663130747943b602472`,
  151,291,582 bytes) and `builds/android/HaunteHall-1.8.2-release.apk`
  (SHA-256 `3a6930bfabfef07b4c71304eb0833373ae53a623bc0370fb835bceb28428f671`,
  157,190,884 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-o6xva41c.js` and `assets/index-Bj4G3ggH.css`.
- **Research leaderboard:** research is now a ranked global and local category
  with total research, like cash. Values stay exact past Googol (for example
  "9 Googol Googol"), never capped at 9Qa. Overall ranking counts 11
  categories (maximum 11000 points). The game profile uses the exact research
  balance as a floor for the lifetime research total.
- Checks: 248 tests pass; the web build and dist check pass; the signed APK
  and AAB use the same release key; the joined update parts match the SHA-256
  in `update.json`. The Android build was not tested on the emulator or a real
  phone.

## 9. Release notes — 1.8.1

- Version 1.8.1 (`versionCode 69`). Signed files:
  `builds/android/HaunteHall-1.8.1-release.aab` (SHA-256
  `2c9a983bc9dd6fc01a571d802ebccbf5dfce49546db073706534c30954fde52f`,
  151,291,056 bytes) and `builds/android/HaunteHall-1.8.1-release.apk`
  (SHA-256 `da78849a9228d2647debdb04aae3316eb5c7f79deea8f0372d16144e579a1d2e`,
  157,190,477 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-BW1S4M0_.js` and `assets/index-Bj4G3ggH.css`.
- **Exact leaderboard totals:** the leaderboard shows the exact lifetime
  cash and research total, even past Googol (for example "9 Googol Googol").
  Hold or hover on a score to see the full grouped number. The server stores
  account totals as text and updates legacy profile rows with the exact total.
- Checks: 247 tests pass; the web build and dist check pass; the signed APK
  and AAB use the same release key; the joined update parts match the SHA-256
  in `update.json`. The Android build was not tested on the emulator or a real
  phone.

## 9. Release notes — 1.8.0

- Version 1.8.0 (`versionCode 68`). Signed files:
  `builds/android/HaunteHall-1.8.0-release.aab` (SHA-256
  `c1d9101d9fe127919ad1bde5aa75555c184f3e052c675375ddfe4040d9a19550`,
  151,290,965 bytes) and `builds/android/HaunteHall-1.8.0-release.apk`
  (SHA-256 `d2cea776d820da7f8b5da5da2dd8c7873e039ef054267d18ef353b69ebf7c4df`,
  157,190,268 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-Dkz256De.js` and `assets/index-Bj4G3ggH.css`.
- **No resource cap:** cash, scrap, electric, gold, ore and research have no
  upper limit. Balances use exact Big numbers and keep building past Googol.
  The old 999,999,999,999 Googol + 1,000,000 cap is removed.
- **NPC survivors:** they claim free rooms and dead owners' rooms. In each
  room they build a bed, gun turret, generator, gold node and research table,
  add more turret types (Frost, Rail, Missile, Twin Cannon, Longshot), upgrade
  their door and turrets, and sleep for cash. Each NPC room has its own
  generator, research station and ore node.
- **Room raids:** when every room is claimed, NPCs with no room fight monsters
  in the hall at night. During prep they pick a claimed room, break its door
  and fight the owner. When the owner dies, the room is free to claim. The
  player can fight back against any NPC that attacks the player's room.
- Checks: 245 tests pass; the web build and dist check pass; the signed APK
  and AAB use the same release key; the joined update parts match the SHA-256
  in `update.json`. The Android build was not tested on the emulator or a real
  phone.

## 9. Release notes — 1.7.1

- Version 1.7.1 (`versionCode 67`). Signed files:
  `builds/android/HaunteHall-1.7.1-release.aab` (SHA-256
  `6bed25a373b8bfafa1df207e863fd84ec0ead1839b0e5d7ee46f27dd0a6f91d4`,
  151,289,244 bytes) and `builds/android/HaunteHall-1.7.1-release.apk`
  (SHA-256 `c7b62f5a62aa6fe2e5fa901a2fe879b0147b3900760c7ff23cb9d9b7b2719b58`,
  157,188,540 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-CNNdjGRU.js` and `assets/index-Bj4G3ggH.css`.
- **Resource cap:** cash, scrap, electric, gold, ore and research now cap at
  999,999,999,999 Googols + 1,000,000 instead of 1 Googol. The old save limit
  and run restore limit use the same new cap.
- **Prestige 6+ research:** from Prestige 6 and above, 100% of unspent run
  research is banked at run end. Below Prestige 6 it is still 10%. This also
  applies to Gladiator pending research on load.
- Checks: 243 tests pass; `npm run verify` passes. The Android build was not
  tested on the emulator or a real phone.

## 9. Release notes — 1.7.0

- Version 1.7.0 (`versionCode 66`). Signed files:
  `builds/android/HaunteHall-1.7.0-release.aab` (SHA-256
  `307903ee03e0b2b309083436a431fbdc173ae464025746a0133592c81bc55a30`,
  151,288,524 bytes) and `builds/android/HaunteHall-1.7.0-release.apk`
  (SHA-256 `62974db785c847526fda2a689d8ad896dc1c25397afdf5a60341a6367184f1ed`,
  157,187,941 bytes, 7 update parts). Both use the same release key as earlier
  releases (signer certificate SHA-256
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`). Web
  assets `assets/index-BaO5irNk.js` and `assets/index-Bj4G3ggH.css`.
- **Global leaderboard (Supabase API v6):** 11 boards (overall, cash, scrap,
  gold, electric, lifetime, nights, kills, bosses, playtime, prestige), top
  100 with the top 10 featured, your own rank, name search, your row
  highlighted, rank movement, auto refresh and manual refresh, Online and
  Local tabs, milestone rewards and offline queued scores. The server makes a
  run session on run start and checks the submitted score against the run
  time; an over-cap run is not ranked. Online rooms stay unaffected.
- **Big-number currency:** cash, scrap, electric, gold, ore and research
  use a new big-number format from 1,000 to Googol and beyond. Saves keep the
  full number. The HUD and panels show the short names (K, M, B, T, then
  named big numbers).
- **Shawn and ×2 doublers:** Shawn gives ×2 to all currency and it stacks
  with the new permanent ×2 doublers (up to 20, 1,000 echoes for the first,
  ×3 cost each step). Doublers stay after prestige. The profile shows the
  full currency multiplier.
- **Local leaderboard:** works without an account. Solo and Endless runs
  record local bests for the same categories.
- Checks: 243 tests pass; `npm run verify` passes; live API v6 health and the
  self-cleaning online smoke test pass. The Android build was not tested on
  the emulator or a real phone.

## 9. Release notes — 1.6.28

- Version 1.6.28 (`versionCode 57`). Signed files:
  `builds/android/HaunteHall-1.6.28-release.aab` (SHA-256 `1085ab574f726a55a9e686b784709a05a753867dd076b3f827b622e5c4eef055`,
  150,494,419 bytes) and `builds/android/HaunteHall-1.6.28-release.apk`
  (SHA-256 `b3ff3f1aa886c9d32a5f54c2ccad13a0ffaad4e139c1f7e16e442c7f04f5636b`,
  156,394,288 bytes, 7 update parts). Web assets
  `assets/index-BDztX2Vz.js` and `assets/index-BzqPrvzG.css`.
- **3D enemy model replacement**: all 10 zombie types (rotter, orderly, guard,
  crawler, heavy, feral, burned, toxic, ancient, cursed) and all 4 zombie bosses
  (brute, stalker, abomination, commander) now use their own skinned GLB model
  in `public/assets/models/creatures/zombie_<kind>.glb`. The 14 models are
  built by `scripts/build-enemy-models.mjs` (original Haunte Hall assets, CC0):
  928–1370 triangles, 20–26 joints, 207–304 KB each, with separate emissive
  glow/eye materials and six baked clips (`idle`, `walk`, `run`, `attack`,
  `roar`, `die`). `ZombieRig` loads them lazily through `ModelLibrary`
  (`zombie:<kind>`) and keeps the old code-built rig as an instant fallback
  until the model arrives. Stats, AI, behavior, speeds, hit windows and
  boss mechanics are unchanged.
- Verification in this release: unit tests parse every GLB (skin, joints,
  attributes, clips, triangle budget, size) and check the library entries and
  rig wiring; a browser check loaded all 14 models, ran every animation state
  (walk, run, attack with auto-return, roar, die, hit flinch, dispose) and ran
  a horde wave stress check. In the software-rendered VM browser, 42 zombie
  models used 259 draw calls against 1495 for the old code-built rigs; real
  phone frame rates were not measured (no device or emulator here).
- All other assets and every game system, mode, balance, progression, save
  and unlock are unchanged from 1.6.27.

## 9. Release notes — 1.6.27

- Version 1.6.27 (`versionCode 56`). Signed files:
  `builds/android/HaunteHall-1.6.27-release.aab` (SHA-256 `0d3144d21a90dfddf737a94802ea0b009f2bbbb6bef7cdec2eb79e8a34131dfc`,
  150,079,310 bytes) and `builds/android/HaunteHall-1.6.27-release.apk`
  (SHA-256 `eea9af69c198deb5f085e33c723676722ce33ffca80fbc87ff7eedefa981ae8b`,
  155,980,579 bytes, 7 update parts). Web assets
  `assets/index-DqzK-XA-.js` and `assets/index-BzqPrvzG.css`.
- **Branching skill tree** (`UI._renderSkillCanvas`, `src/gothic.css`): the box
  grid is replaced by a canvas tree with a central Survivor Core medallion,
  four tier hubs on a root spine, SVG boughs/veins/tendrils and dashed links,
  and 21 branch columns with ten rank nodes each. Owned ranks and boughs glow;
  the next rank pulses; locked ranks are dim. All 21 branches × 10 ranks,
  100,000 research cost, prerequisites, upgrades and saves are unchanged. The
  tree fits the column on desktop/tablet and scrolls sideways on phones.
- **Forbidden Library lore archive + collectible old pages**
  (`ExpansionUI.loreTab`, `#lore-reader`, `src/expansion.css`): shelves of
  leather-bound book cards (found cards open the page, undiscovered ones show
  location/unlock hints). The reader shows aged parchment with torn edges,
  fold creases, stains, wax seal and per-category paper styles; lore text uses
  a clean serif font, keeps the original story text word-for-word, scrolls
  for long entries, and supports zoom, prev/next, Esc and arrow keys. New lore
  discoveries queue the page and show it with a NEW PAGE stamp on return to
  the menu or when the archive opens.
- **Ultra quality + map ambience**: `QUALITY.ultra` (pixelRatio 2, shadows,
  420 particles, 8 lights, 150 ambience points) is selectable in Settings
  beside Low/Medium/High. Each map adds one ambient Points layer of drifting
  embers or dust in its own palette (26/56/96/150 points by tier).
- No new external image, model, audio or font assets; all other game systems,
  modes, balance, layouts, progression, saves and unlocks are unchanged.

## 9. Release notes — 1.6.26

- Version 1.6.26 (`versionCode 55`). Signed files:
  `builds/android/HaunteHall-1.6.26-release.aab` (SHA-256 `9856ec735829eadcb04d42b38cd7f97f60b0ee599f77f31bd53778cfeb1e43bd`) and
  `builds/android/HaunteHall-1.6.26-release.apk` (SHA-256 `a090d38c090e413b262ef767bbe50822e94ebe260613e8d55c719c5d07b24e52`,
  155,972,511 bytes, 7 update parts).
- New playable map: **Hollowwick Crypt** (`crypt`, difficulty 3, ten nights,
  fifth map card after the four classic maps). Twin-gallery layout in
  `_layoutGallery` (`src/world/MapBuilder.js`): four bedrooms north of the
  upper hall (101–104), four inner chambers south of it (201–204), a lower
  four-tile (8 m) crypt gallery, and four outer bedrooms south of the gallery
  (301–304). 12 rooms, the same room count as Blackwood Dormitory. Inner
  chambers sit in front of the lower gallery and cannot take Expansion Gear
  (blocked in `expandRoomGeometry`, `Game.createStructure`/`expandRoom` and
  the build list); the other eight rooms expand up to three bays as usual.
  The cafeteria and utility wing run the full height and join both halls.
  Daily runs still rotate on the four classic maps only (`CLASSIC_MAPS`).
- Imported models in play (`src/world/ImportedMaps.js`; visual only, no
  colliders, lazy `goth:` entries, merged per material, placed on the 4 m
  grid):
  - Blackwood Dormitory — "Hollowwick Close": imported graveyard west-front
    scene west of the dorm; imported cutaway cathedral scene east; south
    ruined cathedral row of five modular nave bays with blind ends,
    buttresses, rose-window wall, transept gable wall, bell-tower base and
    spire; walled graveyard with iron fence gate and railings, two
    mausoleums, sexton hut and crypt hatch. 24 pieces, 48,578 triangles,
    52 merged draw calls.
  - Hollowwick Crypt: inside the lower gallery, a 4 m flagstone aisle from
    imported crypt floor tiles, alternating ossuary and burial-niche walls
    along the north wall, and crypt pillars along the south wall clear of the
    room doors; outside, the graveyard west-front scene west, the three-room
    dungeon scene east, a tomb chamber, five modular crypt corridor cells, a
    crypt chapel, two mausoleums and a crypt hatch. 46 pieces, 62,637
    triangles, 49 merged draw calls.
  - Random trees, shrubs and grass are kept out of the landmark footprints by
    `sceneryClear`; `MapBuilder._buildScenery` skips them. Other maps are
    unchanged.
- Existing layouts and balance unchanged: Blackwood, Hollow Creek, Ashwood
  and Mourning Chapel give identical grids, rooms, room sizes, traits, doors,
  build spots, spawns and halls versus 1.6.25 (checked in the browser against
  a 1.6.25 baseline). No existing map definition, spawn, night pool,
  difficulty, mutator or trait rule changed.
- Map screen shows the new card (12 bedrooms, 10–16 spots, 10 nights) and the
  Blackwood description mentions Hollowwick Close. Crypt surfaces:
  `tiles_gothic` floor, `nightmare_brick` walls, `stone_carved` cornice, cool
  slate palette.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.26
  (`assets/index-TfybDEz2.js`, `assets/index-BSZm0_5c.css`). `update.json` and 7 APK parts match
  the signed 1.6.26 APK.
- Checks: 174 tests pass (including the new imported-maps placement test); `npm run verify` passes. In a desktop browser on the
  dev build: the four classic maps matched the saved 1.6.25 layout baseline
  exactly (grid, rooms, doors, slots, spawns, halls); Hollowwick Crypt built
  12 rooms with every room reachable, a fully open gallery, inner rooms
  blocked from expanding in the build list, `expandRoom` and
  `expandRoomGeometry`, and an outer room expanded by one bay (10 new spots);
  imported architecture drew 24 pieces / 48.6k triangles on Blackwood and 46
  pieces / 62.6k triangles on Crypt; Dark Ritual theme on Crypt kept the
  imported pieces and showed 0 errors; screenshots were taken of both maps'
  imported landmarks and the crypt gallery. Android APK was built but not
  tested on the emulator or a real phone.

## 9. Release notes — 1.6.25

- Version 1.6.25 (`versionCode 54`). Signed files:
  `builds/android/HaunteHall-1.6.25-release.aab` (SHA-256
  `6b1d61a118aca0e98b64bd23a67bb857de915c257607873adfba53a56b9dfdb7`) and
  `builds/android/HaunteHall-1.6.25-release.apk` (SHA-256
  `e343f6d42c3eee50a899cd5d175f94081e341f2387a497574d120b6b6d2f528b`,
  155,969,519 bytes, 7 update parts).
- Gothic Expansion import: 302 real GLB models (65.7 MB) and 298 preview thumbs
  from six packs are in `public/assets/models/expansion/` and
  `public/assets/ui/gothic-thumbs/`: Hollowwick Halloween (69, CC0),
  Vampire Crypt & Gothic Cathedral (127, CC0), Dungeon Room Builder (80, CC0)
  from 3DAssets.dev; Ghosts & Demons (12), Monsters (6) and Vampires &
  Werewolves (8) from Vinish.Dev (CC BY 4.0, credit "vinish.dev").
- Six new Poly Haven CC0 512 px texture sets (`Hellstone`, `AsylumTile`,
  `CathedralMosaic`, `HeavenMarble`, `RitualSlate` with a baked ritual-circle
  overlay, `NightmareBrick`) power the new map skins.
- GOTHIC ASSETS button (main menu, ENDGAME & COLLECTION) opens a new asset
  library screen: search, category filters, pack filters, 302 cards with
  preview, name, pack, licence, triangle count and animation count, plus a
  detail panel with file path, library key, height, clips, licence, credit and
  source link. All 302 models are lazy `goth:<id>` entries in ModelLibrary;
  nothing extra loads at boot.
- Appearance looks on the character screen (cosmetic, saved per character in
  `selected.looks`): 8 survivor looks (6 vampires, 2 werewolves) and 3 looks
  for each of the 7 monsters, using the 26 rigged Vinish.Dev characters. Their
  `Idle`/`Walk`/`Run`/`Attack`/`Roar`/`Die` clips are aliased to the existing
  animation code; hand bones hold weapons. Stats, abilities, AI and hit boxes
  do not change.
- Ten map skins on the map screen (saved in `settings.mapTheme`, plus
  Classic): Black Gothic, Blood Red Victorian, Demonic Hellstone, Haunted
  Decay, Abandoned Asylum, Possessed Mansion, Cursed Cathedral, Dark Ritual,
  Corrupted Heaven and Nightmare Realm. Each changes room wallpapers and
  floors, hall/cafeteria/utility surfaces, fog colour and adds up to 56 theme
  props (coffins, cages, candelabra, braziers, graves, dead trees, gargoyles,
  ritual circles and more) placed as visual-only geometry in the corridor and
  outside. Collision, room sizes, doors, navigation, spawns, objectives and
  balance do not change.
- Not wired into maps yet: the 10 scene GLBs, 89 architecture pieces and the
  remaining library props are browsable and lazy-loadable but are not placed
  in playable maps, and no new layouts were generated. ASAP Haunted Manor and
  itch.io packs were not imported (licence/download flow).
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.25
  (`assets/index-Bk32qcL-.js`, `assets/index-BSZm0_5c.css`). `update.json`
  and 7 APK parts match the signed 1.6.25 APK.
- Checks: 173 tests pass (`tests/gothic.test.mjs` is new: 302 files and thumbs
  on disk, all 26 look GLBs parsed for bones/clips/height, look swap in
  `buildSurvivor`/`buildMonster`, 10 themes with valid style/prop ids, look and
  theme save sanitising/reload); `npm run verify` passes. In a desktop browser
  on the dev build: asset library loads all 302 cards, search/category/pack
  filters, empty state and detail panel work; look chips load with thumbs and
  persist per character and monster, including after reload; theme chips
  persist; solo match on Blackwood with vampire-hunter look and Dark Ritual
  showed the theme floor/wall/fog, 56 props, the look rig and 0 errors; monster
  match as The Stalker with shadow-demon look and Nightmare Realm showed the
  look rig, 56 props, `NightmareBrick`/`DungeonBrick`/`WoodRotted` textures and
  0 errors. Android APK was built but not tested on the emulator or a real
  phone.

## 9. Release notes — 1.6.24

- Version 1.6.24 (`versionCode 53`). Signed files:
  `builds/android/HaunteHall-1.6.24-release.aab` (SHA-256
  `00a4d55927b1aed2650ab6b98debf7b81418727558a1c43f7b4d2f07c8c41d02`) and
  `builds/android/HaunteHall-1.6.24-release.apk` (SHA-256
  `b70ce588b185249fe3bf97bd982d336dbe4eed9ac25767bd473aba5903bd56eb`, 128,128,189
  bytes, 6 update parts).
- Main menu: the PLAY section is one PLAY MODES button (CONTINUE stays hidden
  until a Solo or Endless run is saved). PLAY MODES opens a new screen with all
  11 modes: Story, Solo Survival, Endless Run, Zombie Horde, Standard
  Gladiator, Endless Gladiator, Monster Mode, Roguelike Expedition, Boss Rush,
  Corruption Mode and Play Online. The PROGRESS and ENDGAME & COLLECTION rows
  stay.
- Haunted gothic look: the menu and every screen (PLAY MODES, Story, survivor
  and monster select, map select, results, pause, online, info, expansion,
  Academy, mutation) use the gothic hall backdrop with fog, crimson and gold
  serif panels, corner ornaments, gothic buttons, and sigils on the mode
  buttons and PLAY MODES button.
- Endless Run lag check: a long desktop-browser profile (nights 1–80) showed
  `game.update` at about 0.1–0.25 ms per frame, flat renderer memory, draw
  calls about 145–230 and 150k–220k triangles. Scene objects grew only from
  AI-built structures. No CPU or memory leak was found. Endless-only tuning:
  lower pixel-ratio floor (0.55), a 30 FPS drop threshold with a 0.2 step,
  and a corpse cap of 12 in Endless (Horde keeps 24).
- Characters and icons: Shawn (`char:broker`, navy pinstripe suit), Tiff
  (`char:bruiser`, indigo shinobi gi and red sash), Kestrel Vane (`char:kestrel`,
  grey curls, glasses and white lab coat) and Wayne (`char:cursed`, techwear)
  each have their own human Grab3D figure; Jess keeps `char:sable` (teal
  tint) and the original low-poly models stay as fallback. Shawn, Tiff and
  Kestrel Vane have new portrait images (360 × 360) rendered from these
  figures. All 21 portraits show on survivor and monster cards and on the
  Story Mode cards, campaign banner and allies panel.
- Bedrooms: each room gets its own wallpaper and floor. Six wallpapers and six
  floor sets cycle per room, so Blackwood's 12 bedrooms show 6 pairings. Hall
  layout, room sizes, doors, collision and build slots are unchanged.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.24
  (`assets/index-CXYlCV7_.js`). The live `update.json` and 6 APK parts match the
  signed 1.6.24 APK. `npm run live:check` passes.
- Checks: 167 tests pass; `npm run verify` passes. In a desktop browser on the
  live 1.6.24 build: the menu shows PLAY MODES and the gothic backdrop; all 11
  mode buttons open their right screens; all 14 survivor and 7 monster cards
  load their portraits; Story Mode loads its portraits; Blackwood's 12 rooms
  use 6 wallpaper and floor pairs in the match view. The Android APK was built
  but not tested on the emulator or a real phone, and Endless frame rate was
  not measured on a phone. Image generation was unavailable, so portraits are
  rendered from the existing figures.

## 9. Release notes — 1.6.20

- Version 1.6.20 (`versionCode 49`). Signed files:
  `builds/android/HaunteHall-1.6.20-release.aab` and
  `builds/android/HaunteHall-1.6.20-release.apk`. Both use the same release key
  as earlier releases and the `INTERNET` and `REQUEST_INSTALL_PACKAGES`
  permissions. Signer certificate SHA-256:
  `f59f98c9024d73043db9ee214138c5d4f198ef28fb9e6187ca56f4988f716aed`.
- Player weapons sit in the character's right hand. The weapon follows the hand
  on walk, run and attack. Guns rest slightly lowered, level to aim while
  firing and kick back. Melee weapons swing from the hand grip.
- Co-op guest views place the host and other guests' weapons in the hand
  again after each pose update. On the host side, a dead co-op partner's
  weapon stays in the hand.
- Fresh web page after a deploy: the service worker fetches the page from the
  network with no HTTP cache, the site sends no-cache headers for the page and
  the worker script, the worker registers with `updateViaCache: 'none'`, and an
  open page reloads once when a new worker takes over.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.20.
  The live `update.json` and APK parts match the signed 1.6.20 APK
  (SHA-256 `30784a40b0fdeb1cd5e9d0a7976a643d5b696c988f35a34663d92ba14c423f46`).
- Checks: 128 tests pass; `npm run release:check` passes; `npm run live:check`
  passes. In a desktop browser on the 1.6.20 build, all 14 survivors with all
  75 equipable weapons were checked (1,050 pairs): the grip stays at the palm
  in idle, walk, run and attack, the weapon moves with the hand while walking
  and running, every gun levels while firing and every melee weapon swings.
  The player has no jump, so there is no jump pose. The release was not tested
  on the Android emulator or a real phone.

## 9. Release notes — 1.6.19

- Version 1.6.19 (`versionCode 48`). Signed files:
  `builds/android/HaunteHall-1.6.19-release.aab` and
  `builds/android/HaunteHall-1.6.19-release.apk`. Both use the same release key
  as earlier releases and the `INTERNET` and `REQUEST_INSTALL_PACKAGES`
  permissions.
- New Toggle Switch structure in STRUCTURES. It appears only after the first
  prestige and after a built Repair Station reaches level 3. It costs 2,500
  cash.
- When the Toggle Switch is placed and turned on, every room door owned by the
  player becomes a Diamond Door for any character in any mode, including
  online rooms. Turning it off clears the Diamond Doors, unless Wayne's
  permanent Repair Station unlock is active.
- Online rooms sync the Toggle Switch state between host and guests. A saved
  Solo or Endless run keeps the switch state.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.19.
  The live `update.json` and APK parts match the signed 1.6.19 APK
  (SHA-256 `03d2580c48e06f4cbfa2d5aef0cfb263857292e6f988674d389975ee6e626fb8`).
- Checks: 123 tests passed at release (128 pass after the follow-up changes);
  `npm run release:check` passes;
  `npm run live:check` passes. The Toggle Switch build gating, panel button and
  Diamond Door toggle were checked in a desktop browser and on the Android 15
  x86_64 emulator with the 1.6.19 APK. The in-app update from 1.6.18 to 1.6.19
  downloaded the live parts, passed its SHA-256 check, opened the Android
  installer and installed without losing the profile. No real-phone test yet.

## 9. Release notes — 1.6.18

- Version 1.6.18 (`versionCode 47`). Signed files:
  `builds/android/HaunteHall-1.6.18-release.aab` and
  `builds/android/HaunteHall-1.6.18-release.apk`. Both use the same release key
  as earlier releases and the `INTERNET` and `REQUEST_INSTALL_PACKAGES`
  permissions.
- Prestige: new PRESTIGE button and PRESTIGE LAB shop tab after the first
  prestige. One prestige costs 10 trillion research and resets normal progress.
  Achievements and badges stay.
- Prestige 1–5: each level gives +10% base stats to store items and +10% stats
  and perks to characters (Wayne loses 10% instead). Each of these five levels
  unlocks one mythic set with an ability, a weapon and a turret: Soulbound
  Ascension, Astral Dominion, Crimson Apotheosis, Abyssal Sovereignty and
  Genesis Eternal.
- Prestige Lab: spend echoes to add 10% ability duration or remove 5% cooldown
  per level, up to 10 levels for each. These upgrades stay after a prestige.
- Prestige 6 and higher: no new mythic items. Each extra level keeps the store
  item bonus and adds +10% base damage and +10% cash, gold, electric and scrap
  gain. Wayne loses stats but gains money.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.18.
  The live `update.json` and APK parts match the signed 1.6.18 APK
  (SHA-256 `78af960a90800c88ad698d7ad674c2543ebccb74e38f7625f56f0e3b12370aa2`).
- Checks: 122 tests pass; `npm run release:check` passes; `npm run live:check`
  passes. The Prestige screens and mythic models were checked in a browser at
  1024×768 and in a 390×844 mobile viewport. The 1.6.18 APK was not tested on a
  device.

## 9. Release notes — 1.6.17

- Version 1.6.17 (`versionCode 46`). Signed files:
  `builds/android/HaunteHall-1.6.17-release.aab` and
  `builds/android/HaunteHall-1.6.17-release.apk`. Both use the same release key
  as earlier releases and the `INTERNET` and `REQUEST_INSTALL_PACKAGES`
  permissions.
- HUD: the minimap stays small at the top right. Tap it to enlarge it, and tap
  again to shrink it. USE is on the screen beside ATK. All other actions stay
  in the action wheel.
- Ore Mining Station now converts mined ore into cash during the match instead
  of storing ore. Each ore gives 20 cash, and upgrades add mining speed.
- Zombie Horde smoothness fix: dead enemies and corpses are cleared at the end
  of each wave and corpses are capped at 24 in a wave. Distant zombies now move
  at normal speed, and regular zombies and converted NPCs no longer cast
  shadows.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.17.
  The live `update.json` and APK parts match the signed 1.6.17 APK
  (SHA-256 `0cf02d0d7eae07cbf076e8f31705fe0c98259cb94d8be1c9f751b3e44148dd73`).
- Checks: 116 tests pass; `npm run release:check` passes;
  `npm run live:check` passes. The new HUD, ore and horde changes were not
  tested on a device or emulator.

## 9. Release notes — 1.6.16

- Version 1.6.16 (`versionCode 45`). Signed files:
  `builds/android/HaunteHall-1.6.16-release.aab` and
  `builds/android/HaunteHall-1.6.16-release.apk`. Both use the same release key
  as earlier releases and the `INTERNET` and `REQUEST_INSTALL_PACKAGES`
  permissions.
- Bug fix: structures restored from a saved Solo or Endless run can now be
  tapped. `restoreContinue` and `restoreRaidLayout` now set
  `group.userData.structure` on each restored structure, so a tap opens the
  structure panel. Before, only newly built structures and Gladiator quarter
  structures answered taps.
- New test: restored Solo and raid structures are found by the tap lookup.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site served 1.6.16.
  The live `update.json` and APK parts matched the signed 1.6.16 APK
  (SHA-256 `48d01397747e18dde92c570f9ba8c9702d0296517146db7b192397d9ab868843`).
- Checks: 116 tests pass; `npm run release:check` passes;
  `npm run live:check` passes.
- Emulator checks (1.6.14 and 1.6.15 APKs): opened the Academy upgrade screen
  by touch (radial USE near the powered Academy). On 1.6.15, Gladiator wave 1
  research (26) stayed in `pendingResearch` on disk and banked at load after a
  force-stop (profile research 26), then banked once at run end (26 -> 52,
  pending 0). The 1.6.16 tap fix was not tested on the emulator.

## 9. Release notes — 1.6.15

- Version 1.6.15 (`versionCode 44`). Signed files:
  `builds/android/HaunteHall-1.6.15-release.aab` and
  `builds/android/HaunteHall-1.6.15-release.apk`. Both use the same release key
  as earlier releases and the `INTERNET` and `REQUEST_INSTALL_PACKAGES`
  permissions.
- Gladiator pending research: unspent run research is saved in
  `save.data.gladiator.pendingResearch` during the run. A full app restart
  banks it into profile research on load. Run end, quit and death still bank
  it once and clear the pending value.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.15.
  The live `update.json` and six APK parts match the signed 1.6.15 APK
  (SHA-256 `eb5bf4a58d7bf982bd3638523aee97baa15966ea6f5d75308ce862216a1b77dd`).
- Checks: 115 tests pass; `npm run release:check` passes; `npm run live:check`
  passes.
- Emulator touch test (1.6.14 APK): claimed Room 201, built and powered the
  Generator, Bed, Copper Ore and Academy, and opened the Academy structure
  panel by touch. The Academy screen was not opened by touch on the emulator;
  that flow was checked on the live web build. The 1.6.15 pending-research
  restart bank was not tested on the emulator.


## 9. Release notes — 1.6.14

- Version 1.6.14 (`versionCode 43`). Signed files:
  `builds/android/HaunteHall-1.6.14-release.aab` and
  `builds/android/HaunteHall-1.6.14-release.apk`. Both use the same release key
  as earlier releases and the `INTERNET` and `REQUEST_INSTALL_PACKAGES`
  permissions.
- Academy is now a structure placed in the game only. The main-menu Academy
  button is removed. Build and power an Academy in your room to open it.
- Academy upgrades are run-only. They cost run research, double in cost each
  level, and reset when a new run starts. Unspent research banks at run end.
- Academy structure upgrades double passive research each level (0.1, 0.2,
  0.4 research/s) and cost double each level like other structures.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.14.
  The live `update.json` and six APK parts match the signed 1.6.14 APK
  (SHA-256 `038e057bfbbcc1d177bae9dc46b83ed6475764a16d7cc9ba93bc051adc19a540`).
- Emulator check: the signed 1.6.14 APK installed over 1.6.13 on an Android 15
  x86_64 emulator, booted to the menu with no Academy button, kept the saved
  profile, and the Academy structure flow was checked on the live web build.

## 9. Release notes — 1.6.13

- Version 1.6.13 (`versionCode 42`). Signed files:
  `builds/android/HaunteHall-1.6.13-release.aab` and
  `builds/android/HaunteHall-1.6.13-release.apk`. Both use the same release key
  as earlier releases and the `INTERNET` and `REQUEST_INSTALL_PACKAGES`
  permissions.
- New Gladiator Mode with two choices: Standard Gladiator (20 waves) and
  Endless Gladiator. Fight NPC gladiators in a circular gothic dome arena.
  Waves follow 1 / 2 / 3 enemies and scale in difficulty.
- Gladiator quarters: start with 500 cash plus a bank bonus, expand the room
  three times, build an Ore Mining Station, Health Station, Generator,
  Research Station and Academy. Enemy quarters also gain visible tiers.
- New universal Academy: spend research points on Health, Armor, Weapon
  Damage, Fire Rate and Weapon Range upgrades. Academy levels and research
  save across every mode and survive a restart.
- Gladiator room level, structures, levels, ore, generator capacity, records,
  research and stats save and reload.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.13.
  The live `update.json` and six APK parts match the signed 1.6.13 APK
  (SHA-256 `42ca5d889383473cdccfd08341d93d5c06c9a0f32caae01bb149e951ffd60399`).

## 9. Release notes — 1.6.12

- Version 1.6.12 (`versionCode 41`). Signed files:
  `builds/android/HaunteHall-1.6.12-release.aab` and
  `builds/android/HaunteHall-1.6.12-release.apk`. Both use the same release key
  as 1.6.1 and the `INTERNET` and `REQUEST_INSTALL_PACKAGES` permissions.
- Online join fix: a second player in the same browser now gets a separate guest key, so the host is never overwritten. Invite links open the PLAY ONLINE screen at once, and a reload of a joined guest resumes the same live room.
- CONTINUE button on the home screen for Solo and Endless runs. The run saves while playing and on pause, app close or tab close without leaving the match. CONTINUE restores the map, night, phase, timer, resources, position, owned and expanded rooms, doors, locks and built structures. The save is removed when a run ends or the player leaves the match.
- Structure: Vent. Build up to 2 vents in owned rooms and press USE at one vent to travel to the other vent in another room.
- Hall doors now have a LOCK button in the door panel. A locked door blocks players, NPCs and monsters from passing; monsters can still break the door.
- 10 new SHOP abilities bought with echoes: Blink, Scavenger, Payday, Shockwave, Repair Surge, Berserk, Vanish (invisibility for 10s), Time Freeze, Immortality (no damage for 8s) and Steal Room (take a nearby NPC room and throw its NPCs out into the hall). HUD ability keys are 1–9 and 0.
- Minimap is now a circle. Tap it to enlarge it, and tap it again to return to the small size.
- Notifications show in a small box on the left side under the health bar, out of the main screen area.
- The structure panel now has bulk upgrade buttons: x1, x10, x100 and MAX. Each level costs its own doubled price and stops when resources run out.
- When every monster in a night is killed, the night ends at once and the preparation stage starts. Prep time is 70 seconds on night 1 and drops by 10 seconds each night, down to 3 seconds.
- Dead monsters stay on the floor until the match ends in a win or a loss.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site serves 1.6.12.
  The live `update.json` and six APK parts match the signed 1.6.12 APK
  (SHA-256 `c52a486ad2bc2f019c39731fbb1b9f7a31c5216fb81825068ee29a1b8f2d255b`).

### Earlier release — 1.6.11

- Version 1.6.11 (`versionCode 40`). Minimap circle, tap-to-enlarge; notifications moved under the health bar; bulk structure upgrades x1, x10, x100 and MAX; night ends when all monsters are killed and prep time drops to 3 seconds; dead monsters stay until the match ends.
- Web build: https://haunte-hall-nightfall-zgibll.freebuff.site served 1.6.11. The live `update.json` and six APK parts matched the signed 1.6.11 APK (SHA-256 `ec72f34834411c6d2c54b1bf7e02db3921304caf8264657064ec0204812f5b1c`).

### Earlier release — 1.6.10

- Version 1.6.10 (`versionCode 39`). Online rooms with friends now run separate
  games: each player starts their own game on their own device, claims their own
  room and keeps their own resources, monsters and rewards. The online room
  keeps the lobby, player list and CHEER / HELP pings.
- Online API fixed and redeployed. Wayne's Diamond Door stays unlocked for the
  whole run after the Repair Station reaches level 3.
- Main menu adapts to phone screens: compact portrait layout, two-column layout
  when a phone is held sideways, safe-area padding, and scrolling from the top
  when the menu is taller than the screen.
- Rarity tier perks for security cameras, turrets, traps and weapons. Player
  guns show gun models and use gun shots, range and perks.

### Earlier release — 1.6.6

- Version 1.6.6 (`versionCode 35`) is live at
  https://haunte-hall-nightfall-zgibll.freebuff.site. Signed files:
  `builds/android/HaunteHall-1.6.6-release.aab` (about 120 MB) and
  `builds/android/HaunteHall-1.6.6-release.apk` (about 126 MB).
- Separate difficulty tiers: Story, Standard, Hard and Nightmare now each set
  monster health, damage, speed, door damage and wave size, plus prep time and
  XP. Standard is harder than before. Hard adds one extra monster each night.
  Nightmare adds two extra monsters each night and keeps 2× monster health and
  damage, with faster monsters, stronger door damage and the uncapped 15% death
  buff. The low-pressure wave reduction was removed.
- Turret-free achievement chain: Bronze Unplugged (survive 1 night without
  building a turret), Silver Trap Master (5 nights), Gold No Turrets Needed
  (10 nights) and Platinum Genie's Favour (ten 10-night turret-free runs). Traps
  are allowed in every tier. A night only counts if no player turret was built
  during that run.
- Genie Bottle special unlock: Platinum Genie's Favour (ten 10-night turret-free runs) unlocks the Genie Bottle.
  Press GENIE in the HUD for 3 free drops per run: a random weapon carried for
  the run, or a free random trap, ore or structure placed in a free slot of your
  room. With no free slot, the drop becomes cash.
- Build menu tabs: the BUILD drawer now groups structures under ROOM, TURRETS,
  TRAPS, ORE, SECURITY and GUARD. The five specialist tabs appear only when at
  least one structure in the group is unlocked. The door upgrade stays on the
  ROOM tab.
- Bug fix: Arc Trap and Plasma Trap now count as traps in checks and menus.
- Achievement count is now 104 (was 100).

### Earlier release — 1.6.5

- Added aggressive predator AI, the Settings UPDATE TO LATEST VERSION button
  with split APK parts and `update.json`, 10-night runs on all maps, and
  Nightmare difficulty.

## 10. What remains

- Emulator test: the signed 1.3.0 release APK was installed on an Android 15
  x86_64 emulator (Pixel 5, software graphics). It booted online and in
  airplane mode, showed the menu and no crash appeared in logcat
  (`shots/emu130-online-boot.png`, `shots/emu130-offline-boot.png`). Earlier
  1.2.0 emulator checks opened the survivor select screen by touch and hosted
  an online room. The 1.6.13 APK was installed on the Android 15 x86_64
  emulator and checked for boot, Standard and Endless Gladiator start, Academy
  opening and save persistence after a full reboot. The 1.6.14 build is
  `builds/android/HaunteHall-1.6.14-release.aab` and
  `builds/android/HaunteHall-1.6.14-release.apk` (signed with the same key and
  the `INTERNET` and `REQUEST_INSTALL_PACKAGES` permissions). It installs over
  1.6.13, boots to the menu without an Academy button and keeps the saved
  profile. The Academy structure flow was checked on the live web build. The
  1.6.15 build installed over 1.6.14 on the emulator and passed the pending
  Gladiator research check: wave 1 research stayed in `pendingResearch` on
  disk, banked at load after a force-stop and banked once at run end. The
  1.6.16 build is `builds/android/HaunteHall-1.6.16-release.aab` and
  `builds/android/HaunteHall-1.6.16-release.apk` (signed with the same key and
  permissions). It fixes taps on structures restored from a saved Solo or
  Endless run. The 1.6.17 build is
  `builds/android/HaunteHall-1.6.17-release.aab` and
  `builds/android/HaunteHall-1.6.17-release.apk`; it adds the cash-converting
  ore station, smoother Horde waves, the small on-screen minimap and the
  on-screen USE button. The 1.6.18 build is
  `builds/android/HaunteHall-1.6.18-release.aab` and
  `builds/android/HaunteHall-1.6.18-release.apk`; it adds Prestige, ability
  mastery and the five mythic reward sets. The 1.6.16, 1.6.17 and 1.6.18
  changes have logic tests but were not tested on a device. The 1.6.19 build
  is `builds/android/HaunteHall-1.6.19-release.aab` and
  `builds/android/HaunteHall-1.6.19-release.apk`; it adds the Toggle Switch
  structure and Diamond Door toggle. On the Android 15 x86_64 emulator with
  the 1.6.19 APK, the Toggle Switch build gating, panel button and Diamond
  Doors were checked. The in-app update from 1.6.18 to 1.6.19 downloaded the
  live parts, passed its SHA-256 check, opened the Android installer and
  installed over 1.6.18 without losing the profile. The 1.6.20 build is
  `builds/android/HaunteHall-1.6.20-release.aab` and
  `builds/android/HaunteHall-1.6.20-release.apk`; it adds hand-held weapons
  that follow walk, run and fire poses, remote co-op weapon placement and
  fresh web pages after a deploy. It has logic tests and a desktop browser
  check but was not tested on the emulator or a device. The live site serves
  the 1.6.20 split APK parts and `update.json`; the first install still needs
  the APK once, then later versions can use the in-app button. The 1.6.21 build
  is `builds/android/HaunteHall-1.6.21-release.aab` and
  `builds/android/HaunteHall-1.6.21-release.apk` (`versionCode 50`); it adds
  Wayne's curse systems (Cursed Station and blood shop, enemy Wayne AI, cursed
  hunters), Bram's Computer Station permanent Endgame & Collection unlock, and
  a web update refresh when `update.json` is missing. It has logic tests and
  was not tested on the emulator or a device. The 1.6.23 build is
  `builds/android/HaunteHall-1.6.23-release.aab` and
  `builds/android/HaunteHall-1.6.23-release.apk` (`versionCode 52`); it adds
  the corrected lore for Shawn, Tiff and Jess and Endless Run frame-rate fixes
  (dead bodies clear at dawn, body cap, lower adaptive resolution floor, less
  per-frame DOM work). It has logic tests and was not tested on the emulator
  or a device. The 1.6.24 build is
  `builds/android/HaunteHall-1.6.24-release.aab` and
  `builds/android/HaunteHall-1.6.24-release.apk` (`versionCode 53`); it adds
  the PLAY MODES screen, the gothic menu and screen theme, human primary rigs
  and portraits for all characters, per-room wallpapers and floors, and
  Endless-only frame-rate tuning. It has tests and desktop-browser checks but
  was not tested on the emulator or a device. The live site serves the 1.6.24
  build, split APK parts and `update.json`. The 1.7.0 build is
  `builds/android/HaunteHall-1.7.0-release.aab` and
  `builds/android/HaunteHall-1.7.0-release.apk` (`versionCode 66`); it adds
  the global leaderboard, big-number currency, permanent ×2 doublers and
  Shawn's ×2 stack. It has tests and API smoke checks but was not tested on
  the emulator or a real phone. The live site serves the 1.7.0 build, split
  APK parts and `update.json`. The 1.7.1 build is
  `builds/android/HaunteHall-1.7.1-release.aab` and
  `builds/android/HaunteHall-1.7.1-release.apk` (`versionCode 67`); it raises
  the shared resource cap to 999,999,999,999 Googols + 1,000,000 and makes
  Prestige 6+ bank 100% of unspent run research. It has tests but was not
  tested on the emulator or a real phone. The live site serves the 1.7.1 build,
  split APK parts and `update.json`. The 1.8.0 build is
  `builds/android/HaunteHall-1.8.0-release.aab` and
  `builds/android/HaunteHall-1.8.0-release.apk` (`versionCode 68`); it adds
  realistic NPC survivors and removes the shared resource cap. It has tests
  but was not tested on the emulator or a real phone. The live site serves the
  1.8.0 build, split APK parts and `update.json`. The 1.8.1 build is
  `builds/android/HaunteHall-1.8.1-release.aab` and
  `builds/android/HaunteHall-1.8.1-release.apk` (`versionCode 69`); it shows
  exact Googol-scale lifetime totals on the leaderboard. It has tests but was
  not tested on the emulator or a real phone. The live site serves the 1.8.1
  build, split APK parts and `update.json`. The 1.8.2 build is
  `builds/android/HaunteHall-1.8.2-release.aab` and
  `builds/android/HaunteHall-1.8.2-release.apk` (`versionCode 70`); it adds
  research as a ranked leaderboard category with exact unlimited totals and
  11-category overall scoring. It has tests but was not tested on the emulator
  or a real phone. The live site serves the 1.8.2 build, split APK parts and
  `update.json`. The 1.8.3 build is
  `builds/android/HaunteHall-1.8.3-release.aab` and
  `builds/android/HaunteHall-1.8.3-release.apk` (`versionCode 71`); it removes
  the prestige foot-speed cap so each prestige keeps raising movement speed.
  It has tests but was not tested on the emulator or a real phone. The live
  site serves the 1.8.3 build, split APK parts and `update.json`. The 1.8.4
  build is `builds/android/HaunteHall-1.8.4-release.aab` and
  `builds/android/HaunteHall-1.8.4-release.apk` (`versionCode 72`); it tracks
  lifetime research exactly and makes prestige leave movement speed unchanged.
  It has tests but was not tested on the emulator or a real phone. The live
  site serves the 1.8.4 build, split APK parts and `update.json`. The 1.8.5
  build is `builds/android/HaunteHall-1.8.5-release.aab` and
  `builds/android/HaunteHall-1.8.5-release.apk` (`versionCode 73`); it shows
  the full exact research number and syncs it when the menu opens. It has
  tests but was not tested on the emulator or a real phone. The live site
  serves the 1.8.5 build, split APK parts and `update.json`. The 1.8.6 build is
  `builds/android/HaunteHall-1.8.6-release.aab` and
  `builds/android/HaunteHall-1.8.6-release.apk` (`versionCode 74`); it syncs
  the exact current research balance even when an old saved value was higher.
  It has tests but was not tested on the emulator or a real phone. The live
  site serves the 1.8.6 build, split APK parts and `update.json`. The 1.8.7 build
  is `builds/android/HaunteHall-1.8.7-release.aab` and
  `builds/android/HaunteHall-1.8.7-release.apk` (`versionCode 75`); it shows
  number words and removes caps on upgrades and resources. It has tests and
  browser checks but was not tested on the emulator or a real phone. The live
  site serves the 1.8.7 build, split APK parts and `update.json`. The 1.8.8 build
  is `builds/android/HaunteHall-1.8.8-release.aab` and
  `builds/android/HaunteHall-1.8.8-release.apk` (`versionCode 76`); it shows
  small and fractional values as digits while keeping million-scale and larger
  scale words. It has tests and a live web check but was not tested on the
  emulator or a real phone. The live site serves the 1.8.8 build, split APK
  parts and `update.json`. The 1.8.9 build is
  `builds/android/HaunteHall-1.8.9-release.aab` and
  `builds/android/HaunteHall-1.8.9-release.apk` (`versionCode 77`); it fixes
  the bugs found in the browser playthrough. It has tests, browser checks and a
  live web check but was not tested on the emulator or a real phone. The live
  site serves the 1.8.9 build, split APK parts and `update.json`. The 1.9.0 build
  is `builds/android/HaunteHall-1.9.0-release.aab` and
  `builds/android/HaunteHall-1.9.0-release.apk` (`versionCode 78`); it adds the
  graphics overhaul (post effects, live 3D menu, atmosphere, decals, floating
  text and camera life). It has tests, browser checks and a live web check but
  was not tested on the emulator or a real phone. The live site serves the
  1.9.0 build, split APK parts and `update.json`.
- No real-phone test has been done yet. Check touch size, safe areas, frame
  rate, heat, background/resume, the back button, saves after a restart and
  audio start on a low-RAM phone.
- No gameplay clip is recorded yet. The store assets (icon, feature graphic,
  splash and eight 1920×1080 browser screenshots in `store/screenshots/`) are
  ready as placeholders. Record a real-phone clip and phone captures before the
  store upload.
- Offline play: the browser build caches the app shell (about 66 MB) and all
  29 music tracks (about 76 MB) on the first visit (`dist/sw.js`); the menu line
  shows when it is ready. The Android app bundles every file and asks only for
  internet access,
  used by PLAY ONLINE, feedback and usage reports. Test both on a real phone
  with airplane mode on before release.
- Google Play upload, listing, Data safety and content rating are not submitted:
  they need the owner's Play Console account and the signing key backup.
  Google Play Games sign-in and Google Play Billing also need Play Console
  credentials and product setup, so cloud save recovery uses a backup code
  instead and no paid supporter pack is sold.
- Online features are built on the separate `hauntehall-api` (Supabase
  "Memory api" project, API v4): online rooms for up to 4 players (host and up
  to 3 guests) where every player runs their own separate game in their own
  room with their own rewards, late join with the room code while the session
  is live, lobby host handoff to the oldest guest, invite links, guest
  reconnect, backup-code cloud save restore, Endless / Daily leaderboards with
  survivor-group filters and
  one-time run tokens, profile feedback, opt-in anonymous usage reports,
  blocked names, blocked fast-run scores and API rate limits. The privacy policy
  is updated for the new data. Weekly Haunt adds one fixed solo challenge each
  UTC week. Shawn, Tiff, Jess and Wayne now use original skinned GLB figures
  with their own rigs, meshes and clips (1,514–1,954 triangles, CC0); the
  earlier tinted/scaled reuse of the Ivo, Juno, Sable and Kestrel rigs stays as
  fallback. The signed 1.6.13
  APK and AAB use the internet permission and still bundle every file for
  offline play.
- The live web build is deployed on Freebuff Sites at
  https://haunte-hall-nightfall-zgibll.freebuff.site (preview:
  https://haunte-hall-nightfall-zgibll-preview.freebuff.site). The production
  site serves the 1.6.23 build.
- The owner-only items still need the owner: real-phone test, Play Console
  closed test, store upload, Google Play Games sign-in cloud save, and Google
  Play Billing for a cosmetic or supporter pack.
