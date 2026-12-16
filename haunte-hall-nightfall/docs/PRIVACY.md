# Privacy policy — Haunte Hall: Nightfall

Last updated: 16 December 2026

Public page: https://haunte-hall-nightfall-zgibll.freebuff.site/privacy.html
(the same text is in `public/privacy.html`).

## Summary

Haunte Hall runs on your device. It has no accounts, no sign-in and no
advertising. Solo play sends nothing to a server. The optional **PLAY ONLINE**
screen calls our own API for co-op room links, cloud saves and leaderboards.

## What the game stores on your device

The game saves progress in your browser's or app's local storage on your device.
This includes:

- settings: sound, music, quality and control options
- progress: unlocked survivors and monsters, achievements, best nights,
  statistics and the selected survivor, monster and map
- a small error log (up to 8 entries) so you can report a crash. It stays on
  this device and is never uploaded.
- a backup copy of the save file and the last saved dorm layout for Dorm Raid
- a random player key (for example `hh-…`) and the display name you type for
  online play. These stay in local storage.

You can delete this data at any time. Open **Profile** in the game and use
**Clear error log**, or clear the app data or the site data in your browser.
Clearing site data removes all progress and the local player key.

## What PLAY ONLINE sends

Only when you use PLAY ONLINE, the game calls its own API (`hauntehall-api`,
a Supabase Edge Function in the project "Memory api") which reads and writes a
separate set of `hauntehall_*` tables:

- **Co-op rooms:** room code, dorm and mode, the display name you type, your
  random player key, and room and player status. During a match the host
  publishes a live snapshot of the shared dorm (night, phase, timer, both
  survivors' positions and health, shared cash, scrap, electric, gold, room
  owners, door health and level, structures and their health, monster and AI
  survivor positions, scrap piles, kills and win/loss). Guests send their move
  direction and sprint flag, and small action commands (use, attack, hide,
  build, upgrade, repair, salvage, door upgrade or repair). Guests can also
  send short ready, cheer and help pings.
- **Cloud save:** a copy of your save profile (settings, progress, unlocks,
  achievements, stats) when you press **Upload save**. **Download save** reads
  it back.
- **Leaderboards:** your display name, board (Endless or Daily), dorm, mode,
  nights/score, survivor or monster id and the date when a run ends.

No email address, no account, no location, no contacts and no advertising
identifier is sent. The API host (Supabase) and its network may keep standard
request logs (IP address, time) to run and protect the service.

## Retention and deletion

- Rooms, players, pings, match state and guest inputs are deleted when the
  host closes the room, and unclaimed rooms expire within 6 hours. Each new
  move input replaces the player's previous input row.
- A cloud save stays until you upload a new one. You can overwrite it at any
  time. A cloud save is tied to the random player key in this browser; clearing
  site data loses access to it.
- Leaderboard entries stay on the board. To remove one, contact the developer.
- You do not need PLAY ONLINE to play the game.

## Network access

Solo play loads the game files (including the soundtrack) from the web host on
the first visit and caches them on the device for offline play. All game files
are bundled with the Android app. The game does not use analytics, crash
reporting, advertising or accounts.

## Hosting

The game files are served by a static web host. The host may keep standard
request logs (IP address, time, requested file) to run and protect the service.
The game does not add any tracking to those requests.

## Permissions

The Android build asks only for internet access, used by the optional
PLAY ONLINE features. Solo play works in airplane mode because every file is
bundled. The app may use vibration for touch feedback if haptics are on.
Vibration does not collect data.

## Children

The game is a horror survival game and is not directed at young children. It
collects no personal data from any player.

## Contact

Add your support email here before you publish: `support@example.com`
