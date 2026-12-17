# Store and Android release

This document explains how to turn the web build into a signed Android App
Bundle (AAB) and what the stores need. The project is set up for Capacitor 9.
The debug APK, debug AAB and release-signed AAB are built with JDK 21 and
Android SDK 37 and kept in `builds/android/` (not in git). No real-phone test
has been done yet.

The web build is live at https://itskidd03-byte.github.io/Memory-/ and the
privacy policy is public at
https://itskidd03-byte.github.io/Memory-/privacy.html (same text as
`public/privacy.html` and `docs/PRIVACY.md`). The current version is **1.4.1**.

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
    versionCode 23
    versionName "1.4.1"
    minSdkVersion 26
    targetSdkVersion 37
}
```

Increase `versionCode` by 1 for every upload. Never reuse a code. `versionName`
is the public version string. The workspace is already at `versionCode 23` and
`versionName "1.4.1"`, which matches `package.json`.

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
      https://itskidd03-byte.github.io/Memory-/privacy.html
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
- [ ] Check the version in the AAB: `versionCode 23`, `versionName 1.4.1`.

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
> - Survive 4–5 nights per map, with The Nightmare on the final night.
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
> - Mourning Chapel: a stone wing with tight cells, back halls, five nights and
>   The Warden.
>
> CHOOSE YOUR NIGHT
> - Story, Standard and Hard change monster strength, prep time and XP.
> - The Haunt List adds eight fixed challenges with new rules.
> - A next-step hint line and a first-night guide show what to do next.
> - A first-hunt guide teaches monster mode step by step.
> - Each loss shows the main cause and one useful tip.
>
> BUILT FOR TOUCH
> - Landscape layout, virtual stick, large action buttons, tap-to-build.
> - Quality settings for low, medium and high phones.
>
> No ads. No accounts. Progress saves on your device.

## 9. What remains

- Emulator test: the signed 1.3.0 release APK was installed on an Android 15
  x86_64 emulator (Pixel 5, software graphics). It booted online and in
  airplane mode, showed the menu and no crash appeared in logcat
  (`shots/emu130-online-boot.png`, `shots/emu130-offline-boot.png`). Earlier
  1.2.0 emulator checks opened the survivor select screen by touch and hosted
  an online room. The 1.4.1 build is
  `builds/android/HaunteHall-1.4.1-release.aab` and
  `builds/android/HaunteHall-1.4.1-release.apk` (signed with the same key and
  the `INTERNET` permission). It was built and signature-checked here, but it
  has not been installed on a phone or emulator in this environment.
- No real-phone test has been done yet. Check touch size, safe areas, frame
  rate, heat, background/resume, the back button, saves after a restart and
  audio start on a low-RAM phone.
- No gameplay clip is recorded yet. The store assets (icon, feature graphic,
  splash and eight 1920×1080 browser screenshots in `store/screenshots/`) are
  ready as placeholders. Record a real-phone clip and phone captures before the
  store upload.
- Offline play: the browser build caches the app shell, models and all 23
  music tracks on the first visit (`dist/sw.js`); the menu line shows when it is
  ready. The Android app bundles every file and asks only for internet access,
  used by PLAY ONLINE, feedback and usage reports. Test both on a real phone
  with airplane mode on before release.
- Google Play upload, listing, Data safety and content rating are not submitted:
  they need the owner's Play Console account and the signing key backup.
  Google Play Games sign-in and Google Play Billing also need Play Console
  credentials and product setup, so cloud save recovery uses a backup code
  instead and no paid supporter pack is sold.
- Online features are built on the separate `hauntehall-api` (Supabase
  "Memory api" project, API v4): real co-op rooms for up to 3 guests with their
  own survivors and own rewards, drop-in while a match is playing, lobby host
  handoff to the oldest guest, invite links, guest reconnect, backup-code cloud
  save restore, Endless / Daily leaderboards with survivor-group filters and
  one-time run tokens, profile feedback, opt-in anonymous usage reports,
  blocked names, blocked fast-run scores and API rate limits. The privacy policy
  is updated for the new data. Weekly Haunt adds one fixed solo challenge each
  UTC week. Shawn, Tiff, Jess and Wayne now use original skinned GLB figures
  with their own rigs, meshes and clips (1,514–1,954 triangles, CC0); the
  earlier tinted/scaled reuse of the Ivo, Juno, Sable and Kestrel rigs stays as
  fallback. The signed 1.4.1
  APK and AAB use the internet permission and still bundle every file for
  offline play.
- The live web build is deployed on GitHub Pages at
  https://itskidd03-byte.github.io/Memory-/ by the `haunte-hall-pages.yml`
  workflow. The game folder also syncs from this repo through
  `haunte-hall-sync.yml`.
- The owner-only items still need the owner: real-phone test, Play Console
  closed test, store upload, Google Play Games sign-in cloud save, and Google
  Play Billing for a cosmetic or supporter pack.
