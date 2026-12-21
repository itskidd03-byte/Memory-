# Privacy policy — Haunte Hall: Nightfall

Last updated: 17 December 2026

Public page: https://itskidd03-byte.github.io/Memory-/privacy.html
(the same text is in `public/privacy.html`).

## Summary

Haunte Hall runs on your device. It has no accounts, no sign-in and no
advertising. Solo play sends nothing by default. The optional **PLAY ONLINE**
screen calls our own API for co-op room links, cloud saves and leaderboards.
You can also choose to send feedback in Profile, and you can turn on anonymous
usage reports in Settings. Usage reports are off by default.

## What the game stores on your device

The game saves progress in your browser's or app's local storage on your device.
This includes:

- settings: sound, music, quality, control options and the anonymous usage
  reports switch (off by default)
- progress: unlocked survivors and monsters, achievements, best nights,
  statistics and the selected survivor, monster and map
- a small error log (up to 8 entries) so you can report a crash. It stays on
  this device and is never uploaded on its own.
- a backup copy of the save file and the last saved dorm layout for Dorm Raid
- a random player key / backup code (for example `hh-…`), the display name
  you type for online play, and the last guest room code for reconnect. These
  stay in local storage. If you turn usage reports on, a small queue of usage
  events waits in memory until it is sent; it is cleared when the app closes.

You can delete this data at any time. Open **Profile** in the game and use
**Clear error log**, or clear the app data or the site data in your browser.
Clearing site data removes all progress and the local player key.

## What the game sends

When you use **PLAY ONLINE**, or choose to send feedback or turn on anonymous
usage reports, the game calls its own API (`hauntehall-api`, a Supabase Edge
Function in the project "Memory api") which reads and writes a separate set of
`hauntehall_*` tables:

- **Co-op rooms:** room code, dorm and mode, the display name you type, your
  random player key, and room and player status. Friends may join a room while
  a match is running. During a match the host publishes a live snapshot of the
  shared dorm that includes every guest (night, phase, timer, every survivor's
  position and health, shared cash, scrap, electric, gold, room owners, door
  health and level, structures and their health, monster and AI survivor
  positions, scrap piles, kills and win/loss). Guests send their move
  direction and sprint flag, and small action commands (use, attack, hide,
  build, upgrade, repair, salvage, door upgrade or repair). Guests can also
  send short ready, cheer and help pings. If the host leaves a lobby, the next
  guest may become the host. The server gives each player a public id (a
  one-way hash of the player key) for routing in the room; the API does not
  send raw player keys to other players.
- **Cloud save:** a copy of your save profile (settings, progress, unlocks,
  achievements, stats) when you press **Upload save**. **Download save** reads
  it back. **Restore with backup code** reads a cloud save with the code you
  enter and makes that code this device's code.
- **Leaderboards:** the game stores the board (Endless or Daily), the board
  filter (such as standard survivors or one survivor), display name, dorm,
  mode, nights/score, survivor or monster id and the date when a run ends. A
  co-op guest also sends their own run when the shared Endless or Daily match
  ends. Display names are filtered for blocked words. The server records the
  run start time and a run token so it can check suspiciously fast runs.
- **Account and public score board (optional):** when you create an account,
  the server stores your username, a PBKDF2-SHA256 hash of your password with
  a random salt, a SHA-256 hash of the active session token (never the token
  itself), your lifetime cash earned, your prestige level, and created, updated
  and session-expiry times. The public score board shows your username, cash
  total and prestige level to every player. The game keeps your session token
  in this browser's local storage (`hauntehall.account.v1`). No email address
  is asked for.
- **Feedback (optional):** only sent when you press **SEND FEEDBACK** in
  Profile. It sends the feedback kind (bug, idea or other), your message, an
  optional display name, the app version and the platform (android or web). If
  the **Include error log and game details** checkbox is left checked (it is
  on by default), it also sends the same details as the copied error report:
  error log entries, screen and game state, quality setting, level and basic
  run stats. The server stores feedback under a one-way hashed public player
  id, not your raw backup code. Feedback stays until the developer deletes it.
- **Anonymous usage reports (optional, off by default):** when you turn this
  setting on, the game sends small events: app open, run start, and run end
  with mode, map, survivor, nights and win/loss, plus the app version and
  platform. These are stored under a one-way hashed public player id, never
  your raw backup code, display name or email. Usage records stay until the
  developer deletes them. Turn the setting off to stop future reports.
- **Guest progress:** a guest's XP, echoes, stats and achievements are worked
  out on the guest's own device and saved locally there. The guest device only
  sends the normal leaderboard row when a board run ends.

No login email address, no phone number, no location, no contacts and no
advertising identifier is sent. A username, password hash and board scores are
stored only when you create an optional account. A display name is sent only when you use online play or
send feedback. A feedback message is sent only when you press SEND FEEDBACK.
The API host (Supabase) and its network may keep standard request logs (IP
address, time) to run and protect the service.

## Retention and deletion

- Rooms, players, pings, match state and guest inputs are deleted when the
  host closes the room, and expired rooms (6 hours after the last host update)
  are removed with their players and events. Each new move input replaces the
  player's previous input row. Run start tokens expire after 6 hours.
- A cloud save stays until you upload a new one. You can overwrite it at any
  time. A cloud save is tied to the backup code (random player key) in this
  browser; anyone with that code can read or overwrite it. Clearing site data
  loses the code unless you wrote it down.
- Leaderboard entries, feedback records and usage records stay until the
  developer deletes them. To ask for removal, contact the developer. There are
  no accounts, so deletion requests use the details you included in the entry
  or feedback.
- An account row and its public board entry stay until you delete the account
  with `account.delete` (session token and password) or ask the developer to
  remove it. Logging out closes the session token. Unused session tokens expire
  after 30 days. A new login closes the older token.
- You do not need PLAY ONLINE, feedback, an account or usage reports to play the game.

## What the game does not collect

- No email addresses, phone numbers or real-name login details.
- No location, contacts, camera or microphone access.
- No tracking pixels or advertising identifiers.
- No analytics unless you turn on anonymous usage reports. Then only the small
  events described above are sent.
- No automatic upload of error logs or saves. The error log is only sent with
  feedback when you press SEND FEEDBACK and leave the Include error log and
  game details checkbox checked.

## Network access

Solo play loads the game files (including the soundtrack) from the web host on
the first visit and caches them on the device for offline play. All game files
are bundled with the Android app. The game does not use tracking pixels or
advertising. Optional feedback and anonymous usage reports are described above.

## Hosting

The game files are served by GitHub Pages and the online API runs on Supabase.
Both hosts may keep standard request logs (IP address, time, requested file)
to run and protect the service. The API also applies short-term rate limits to
rooms, events, saves, leaderboard runs, account sign-up/login/sync, feedback and
usage reports. The game
does not add any tracking to those requests.

## Permissions

The Android build asks only for internet access, used by the optional
PLAY ONLINE features, feedback and usage reports. Solo play works in airplane
mode because every file is bundled. The app may use vibration for touch
feedback if haptics are on. Vibration does not collect data.

## Children

The game is a horror survival game and is not directed at young children. It
does not ask for personal data. A player can choose to type a display name or
feedback message, so do not include personal details in feedback.

## Contact

Add your support email here before you publish: `support@example.com`
