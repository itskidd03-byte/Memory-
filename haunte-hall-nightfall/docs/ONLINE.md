# Online features (stand-alone API)

HAUNTE HALL has its own online API. It does not share tables or functions with
other projects in the Supabase project "Memory api" (`totqbxkvxczgtdafktyu`).

- **API:** `https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api`
  (public Edge Function, `verify_jwt: false`, no key in the game client, API v4)
- **Tables (8):** `public.hauntehall_rooms`, `hauntehall_players`,
  `hauntehall_events`, `hauntehall_saves`, `hauntehall_runs`,
  `hauntehall_run_tokens`, `hauntehall_feedback`, `hauntehall_usage`
- **Migrations:**
  [`0001_hauntehall.sql`](../supabase/migrations/0001_hauntehall.sql),
  [`0002_hauntehall_indexes.sql`](../supabase/migrations/0002_hauntehall_indexes.sql)
  and
  [`0003_hauntehall_safety_feedback.sql`](../supabase/migrations/0003_hauntehall_safety_feedback.sql)
- **Function source:** [`supabase/functions/hauntehall-api/index.ts`](../supabase/functions/hauntehall-api/index.ts)

All eight tables have RLS enabled with no anon/authenticated grants. Only the
Edge Function touches them, with the service role. Existing `aegis_*`, `d1`
and the `rapid-api` function are not changed.

## What the game does with it

Open **PLAY ONLINE** in the main menu.

### Real co-op rooms

1. The host types a name, picks a dorm and presses **HOST CO-OP ROOM**.
2. A 6-character room code appears (for example `KR9H4J`). Up to 4 players can
   be in one room: the host and up to 3 guests.
3. A friend opens **PLAY ONLINE → JOIN ROOM** and enters the code, or opens the
   invite link (`https://itskidd03-byte.github.io/Memory-/?room=CODE`). The link
   fills in the room code. On a phone the host can press **SHARE INVITE** to
   open the Android share sheet; on a browser it copies the invite text.
4. The host presses **START CO-OP MATCH**. Every guest in the lobby enters the
   host's dorm. Each guest gets a different unlocked survivor; the guest's
   screen uses that same survivor. A match has up to 9 survivors, so AI
   survivors fill every empty spot: host + 1 guest = 7 AI survivors (plus the
   hunter), host + 2 guests = 6 AI, host + 3 guests = 5 AI. Solo = 8 AI
   survivors. Monster Mode (player as hunter) = 8 AI survivors.
5. Friends can join late while the match is running (drop-in). When a new guest
   joins, the host adds a survivor for them near the host and removes one AI
   survivor if needed so the roster stays at 9. If a guest leaves the room,
   their survivor is removed from the shared match.
6. All players see the same dorm. They share **one room and door, one cash pot,
   one scrap pile count, one electric pool, the monsters and the build slots**.
7. Guests play with the same stick, keys and buttons as the host:
   - Move and sprint. Each guest survivor is simulated on the host and drawn
     locally for smooth movement.
   - **USE**: collect scrap, claim a bedroom, sleep at a bed, repair the door.
   - **ATK**: strike a nearby monster.
   - **HIDE**: hide or come out.
   - **BUILD**: pick a structure and tap a glowing slot in the shared room. The
     cost comes from the shared cash and the host creates the structure.
   - Tap a built structure in the shared room to upgrade, repair or salvage it.
   - **REPAIR** on the door widget or the door upgrade button also works for
     the guest.
8. Monsters see and attack every survivor. If a monster downs a guest, that
   guest gets back up next to the host after 4 seconds. If the host dies, the
   match ends for all players.
9. When the match ends, the host publishes the result and each guest earns
   their own rewards on their own device: XP, echoes, stats, achievements and
   unlocks. An Endless or Daily co-op run also posts a row to the guest's
   leaderboard under their own name.

**Invite link and reconnect:** a guest's browser keeps the last guest room code
(`hauntehall.room.v1`). After a reload, app switch or short network drop, the
game rejoins the same room with the same player key and continues the match.
The host sees a short "link lost / reconnected" notice for guests. A guest who
presses **LEAVE ROOM** does not rejoin on the next start.

**Host leaving:** if the host leaves a lobby that still has guests, the oldest
guest becomes the new host and the room stays open. If the host leaves during or
after a match, the room closes and the match ends for everyone.

**How it is built:** the host owns the whole simulation (movement collision,
monsters, doors, resources, building, nights). The host sends a compact v3
state snapshot about every 0.3 s (rooms, doors, structures, monsters, AI
survivors, scrap, every guest survivor and shared resources) and each guest
sends move input about every 0.18 s plus small action commands. Guests need a
good connection; the host must keep the game open. Public player ids in
snapshots, player lists and events are a one-way hash of the player key; the
raw key never leaves the server.

**Limits:**
- Up to 3 guests, each with their own survivor and own local rewards.
- AI survivors fill the roster to 9 survivors in survivor mode. With 2 real
  players there are 7 AI survivors and the hunter. When a player chooses the
  hunter in Monster Mode, 8 AI survivors fill the dorm. AI survivors use
  different survivor models.
- Combat damage, doors, cash and building are owned by the host, so there is no
  server-side cheat protection for a private room with friends.
- New guests can drop in while a room is playing (status `lobby` or `playing`).
  Ended rooms reject new guests. An existing guest can rejoin while the match
  is still running.
- A guest still needs the host to be online; solo modes stay fully offline.

### Cloud save

- **UPLOAD SAVE** stores this device's profile JSON (max 200 KB) under the
  device's backup code (the random player key).
- **DOWNLOAD SAVE** loads that copy back into the local save.
- **SHOW BACKUP CODE** shows the code; **COPY** copies it. Keep it private:
  anyone with the code can read and overwrite that cloud save.
- **RESTORE WITH BACKUP CODE** reads a save from another device with that
  code, loads it locally, and makes that code this device's code.
- `save.delete` lets the owner remove their own cloud save row; the game's
  **UPLOAD SAVE** overwrites it in place.
- The code lives in local storage (`hauntehall.player.v1`). Clearing site data
  creates a new code, so write the backup code down first if you want to keep
  the cloud save.

### Leaderboards

- Two boards: **ENDLESS** (all-time top 10) and **DAILY RUN** (today's runs,
  UTC date).
- Each board has filters: **standard** (the 10 original survivors: Mara, Ellis,
  Ivo, Sable, Juno, Theo, Vera, Bram, Nia and Kestrel), one filter for each of
  the 14 survivors (including Shawn, Tiff, Jess and Wayne), and **all**. The
  game defaults to the standard filter so Shawn, Tiff, Jess and Wayne runs do
  not push the original survivors off the board.
- When an Endless or Daily Run ends, the game sends the run automatically:
  display name, nights, dorm, mode, survivor and date. A co-op guest also posts
  their own Endless or Daily row when the shared match ends.
- Board rows are ordered by score (nights) then earliest time.
- A finished run needs a one-time run token from `run.start`. The token is
  tied to the player key, board, mode, dorm, survivor and monster, expires
  after 6 hours, and can be posted only once. The API allows the first night
  immediately and one more night for each 20 seconds since `run.start`; a run
  that ends too fast is rejected. This blocks instant fake scores such as
  `nights: 999`. It does not stop a modified client that waits, so the boards
  are not fully cheat-proof.
- Display names are limited to 24 characters. Common slurs and profanity are
  rejected (including simple leet spellings such as `sh1t`).
- A player can delete their own run rows with `run.delete` (used by the smoke
  test and for support).

### Feedback and optional usage reports

- **Feedback** is sent only when the player presses **SEND FEEDBACK** in
  Profile. It stores the message kind (`bug`, `idea` or `other`), the message
  text, an optional display name, app version and platform, and optional
  details (such as the copied error report and game state) when the player
  leaves the include-details box checked. The row stores the player's hashed
  public id (`p` + 16 hex letters), never the raw player key.
- **Usage reports** are off by default. When the player turns on **Share
  anonymous usage data** in Settings, the game sends small events: `open`,
  `run_start`, `run_end` and `error`. Each event carries the app version,
  platform (`android`, `web` or `other`) and small details (mode, dorm,
  survivor, nights, win/loss). The row stores the hashed public id, never the
  display name or raw player key. Turn the setting off to stop future sends.
- Both tables are read-only for the public: there is no public list action.
  The owner reads them in the Supabase SQL editor, for example:

```sql
select id, created_at, name, kind, app_version, platform, message, details
from public.hauntehall_feedback
order by created_at desc
limit 50;

select event, count(*) as total, count(distinct player_id) as players
from public.hauntehall_usage
where created_at > now() - interval '30 days'
group by event
order by total desc;
```

## API actions

All calls are `POST` with a JSON body `{ "action": "...", ... }`. `GET` with
no action returns the health check. CORS is open (`*`) because the game runs
from several hosts. Requests larger than 220 KB are rejected.

| Action | Body | Notes |
| --- | --- | --- |
| `health` | – | Service check (`version: 4`) |
| `usage` | `playerKey` | Your public id, recent use and current limits |
| `room.create` | `playerKey, name, mapId, mode` | Creates a room; max 8 rooms per player per hour; map and mode must be known; blocked names rejected |
| `room.join` | `playerKey, code, name` | Allowed in `lobby` and `playing` (drop-in), rejected in `ended`; max 4 players; an existing guest can rejoin; max 12 tries per minute; blocked names rejected |
| `room.poll` | `playerKey, code, after` | Room, players with public ids, up to 60 events after id |
| `room.update` | `playerKey, code, status?, state?` | Host only; state max 16 KB |
| `room.event` | `playerKey, code, kind, payload` | `kind`: `ping`, `msg`, `ready`, `input` or `cmd`; payload max 400 bytes, text and numbers only |
| `room.leave` | `playerKey, code` | Host leaving a lobby with guests promotes the oldest guest to host; otherwise host leave deletes the room; guest leave removes their player and input rows |
| `save.put` | `playerKey, profile` | Profile max 200 KB; max 30 uploads per player per hour |
| `save.get` | `playerKey` | Returns `save` or `null` |
| `save.delete` | `playerKey` | Deletes the owner's cloud save row; returns `{ ok, deleted }` |
| `run.start` | `playerKey, board, mode, mapId, survivorId?, monsterId?` | Issues a one-time run token; validates board, mode, dorm, survivor, monster and the Wayne mode rule; max 60 starts per player per hour; returns `{ ok, token, minSecondsPerNight: 20, issuedAt }` |
| `run.submit` | `playerKey, runToken, name, board, nights, score, ...` | Requires a matching unused, unexpired `runToken`; `board`: `endless` or `daily`; `nights` 1–999, `score` must equal `nights`; `nights` cannot exceed `1 + floor(seconds since run.start / 20)`; map, mode, survivor (14 ids, including `wayne`, `shawn`, `tiff` and `jess`) and monster must be known and match the token; `wayne` runs must use mode `solo` or `endless`; blocked names rejected; max 12 runs per hour and 40 per day |
| `run.delete` | `playerKey, id` | Deletes the owner's run row; returns `{ ok, deleted }` |
| `run.board` | `board, filter?, limit?` | Top runs (limit 1–25); `filter`: `all` (default), `standard` or a survivor id; response includes `filter` |
| `feedback.submit` | `playerKey, kind, text, name?, details?, appVersion?, platform?` | `kind`: `bug`, `idea` or `other`; text 3–2000 chars; details plain JSON max 6000 chars; max 10 per player per hour; blocked names rejected; stores hashed public id |
| `stats.submit` | `playerKey, appVersion?, platform?, events` | `events`: 1–20 items `{ name, detail? }`; `name`: `open`, `run_start`, `run_end` or `error`; detail plain JSON max 600 chars; max 240 events per player per hour; stores hashed public id |

Expired rooms (6 hours after the last host update) are removed together with
their players and events when a room is created or joined. Expired run tokens
are removed on later `run.start` calls.

Co-op events:
- `input`: `{ "mx": -1..1, "mz": -1..1, "sp": 0|1 }` — the guest's world-space
  move direction and sprint flag. Each new input replaces the same player's
  old input row, so only the newest direction is kept and the event table stays
  small.
- `cmd`: `{ "act": "interact" | "attack" | "hide" | "build" | "upgrade" |
  "repair" | "salvage" | "upgradeDoor" | "repairDoor", ... }` — one discrete
  guest action. `build` also has `kind` and `slot` (slot index in the room);
  `upgrade`, `repair` and `salvage` have `slot`.

`playerKey` is a random id the client makes once (`hh-<uuid>`), 8–64 letters,
digits, `_` or `-`. It works as a backup code for cloud saves. It is not a
login and grants no access to other players' rooms or saves unless someone
knows the exact key. The API returns public player ids (`p` + 16 hex letters)
instead of player keys in rooms, events, leaderboards and feedback/usage rows.

## Checks

```bash
npm test                       # unit tests incl. tests/online.test.mjs
node scripts/online-smoke.mjs  # live API test: rooms, drop-in, host transfer, save, run tokens, boards, usage
```

The smoke test creates random rooms, a save and several board runs, then
deletes its rooms, its save and every board row it made in a `finally` block.
Unused run tokens from rejected checks expire after 6 hours and are removed on
later `run.start` calls. It exits with a non-zero code on any failed check or
cleanup.

## Deploy and live checks

The function source is in `supabase/functions/hauntehall-api/index.ts`. The
project ref is `totqbxkvxczgtdafktyu` and the function slug is `hauntehall-api`.
A normal deploy resets `verify_jwt` to `true`, which breaks public access.

```bash
npm run api:deploy
npm run live:check
```

- `npm run api:deploy` (script `scripts/deploy-api.mjs`) deploys the function
  with `SUPABASE_ACCESS_TOKEN` and a Supabase access token saved in the
  environment (never in a file), forces `verify_jwt: false`, and prints the
  health result. Set `SUPABASE_PROJECT_REF` to override the default project.
- `npm run live:check` (script `scripts/live-check.mjs`) verifies the public
  health check (API v4), runs the self-cleaning smoke test, and checks that the
  live site serves the current package version.
- `.github/workflows/live-check.yml` runs the live check on demand and weekly.
  `.github/workflows/deploy-api.yml` deploys on demand when the repository
  secret `SUPABASE_ACCESS_TOKEN` is set.

Manual fallback with the Supabase CLI:

```bash
supabase functions deploy hauntehall-api --no-verify-jwt --project-ref totqbxkvxczgtdafktyu
```
