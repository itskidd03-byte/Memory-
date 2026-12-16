# Online features (stand-alone API)

HAUNTE HALL has its own online API. It does not share tables or functions with
other projects in the Supabase project "Memory api" (`totqbxkvxczgtdafktyu`).

- **API:** `https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api`
  (public Edge Function, `verify_jwt: false`, no key in the game client, API v3)
- **Tables:** `public.hauntehall_rooms`, `hauntehall_players`,
  `hauntehall_events`, `hauntehall_saves`, `hauntehall_runs`
- **Migrations:**
  [`0001_hauntehall.sql`](../supabase/migrations/0001_hauntehall.sql) and
  [`0002_hauntehall_indexes.sql`](../supabase/migrations/0002_hauntehall_indexes.sql)
- **Function source:** [`supabase/functions/hauntehall-api/index.ts`](../supabase/functions/hauntehall-api/index.ts)

All five tables have RLS enabled with no anon/authenticated grants. Only the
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
5. All players see the same dorm. They share **one room and door, one cash pot,
   one scrap pile count, one electric pool, the monsters and the build slots**.
6. Guests play with the same stick, keys and buttons as the host:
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
7. Monsters see and attack every survivor. If a monster downs a guest, that
   guest gets back up next to the host after 4 seconds. If the host dies, the
   match ends for all players.
8. When the match ends, the host publishes the result and each guest earns
   their own rewards on their own device: XP, echoes, stats, achievements and
   unlocks. An Endless or Daily co-op run also posts a row to the guest's
   leaderboard under their own name.

**Invite link and reconnect:** a guest's browser keeps the last guest room code
(`hauntehall.room.v1`). After a reload, app switch or short network drop, the
game rejoins the same room with the same player key and continues the match.
The host sees a short "link lost / reconnected" notice for guests. A guest who
presses **LEAVE ROOM** does not rejoin on the next start.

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
- A new guest cannot join after the match has started. An existing guest in that
  room can rejoin while the match is still running.
- A guest still needs the host to be online; solo modes stay fully offline.

### Cloud save

- **UPLOAD SAVE** stores this device's profile JSON (max 200 KB) under the
  device's backup code (the random player key).
- **DOWNLOAD SAVE** loads that copy back into the local save.
- **SHOW BACKUP CODE** shows the code; **COPY** copies it. Keep it private:
  anyone with the code can read and overwrite that cloud save.
- **RESTORE WITH BACKUP CODE** reads a save from another device with that
  code, loads it locally, and makes that code this device's code.
- The code lives in local storage (`hauntehall.player.v1`). Clearing site data
  creates a new code, so write the backup code down first if you want to keep
  the cloud save.

### Leaderboards

- Two boards: **ENDLESS** (all-time top 10) and **DAILY RUN** (today's runs,
  UTC date).
- When an Endless or Daily Run ends, the game sends the run automatically:
  display name, nights, dorm, mode, survivor and date. A co-op guest also posts
  their own Endless or Daily row when the shared match ends.
- Board rows are ordered by score (nights) then earliest time.

## API actions

All calls are `POST` with a JSON body `{ "action": "...", ... }`. `GET` with
no action returns the health check. CORS is open (`*`) because the game runs
from several hosts. Requests larger than 220 KB are rejected.

| Action | Body | Notes |
| --- | --- | --- |
| `health` | – | Service check (`version: 3`) |
| `usage` | `playerKey` | Your public id, recent use and current limits |
| `room.create` | `playerKey, name, mapId, mode` | Creates a room; max 8 rooms per player per hour; map and mode must be known |
| `room.join` | `playerKey, code, name` | Lobby only for new guests, max 4 players; an existing guest can rejoin; max 12 tries per minute |
| `room.poll` | `playerKey, code, after` | Room, players with public ids, up to 60 events after id |
| `room.update` | `playerKey, code, status?, state?` | Host only; state max 16 KB |
| `room.event` | `playerKey, code, kind, payload` | `kind`: `ping`, `msg`, `ready`, `input` or `cmd`; payload max 400 bytes, text and numbers only |
| `room.leave` | `playerKey, code` | Host leave deletes the room; guest leave removes their player and input rows |
| `save.put` | `playerKey, profile` | Profile max 200 KB; max 30 uploads per player per hour |
| `save.get` | `playerKey` | Returns `save` or `null` |
| `run.submit` | `playerKey, name, board, nights, score, ...` | `board`: `endless` or `daily`; `nights` 1–999, `score` must equal `nights`; map, mode, survivor (14 ids, including `wayne`, `shawn`, `tiff` and `jess`) and monster must be known; `wayne` runs must use mode `solo` or `endless`; max 12 runs per hour and 40 per day |
| `run.board` | `board, limit` | Top runs (limit 1–25) |

Expired rooms (6 hours after the last host update) are removed together with
their players and events when a room is created or joined.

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
instead of player keys.

## Checks

```bash
npm test                       # unit tests incl. tests/online.test.mjs
node scripts/online-smoke.mjs  # live API test: rooms, guests, input/cmd, save, boards, usage
```

The smoke test creates and deletes its own room. It leaves one save row and
seven board rows, so delete those test rows afterwards if you want empty tables.

## Re-deploy the function

The function source is in `supabase/functions/hauntehall-api/index.ts`. It is
deployed with the Supabase integration (`SUPABASE_UPDATE_A_FUNCTION`, slug
`hauntehall-api`, `verify_jwt: false`, version 3). To change it, update the
source in the Supabase dashboard (Edge Functions → `hauntehall-api`) or deploy
with the Supabase CLI:

```bash
supabase functions deploy hauntehall-api --no-verify-jwt --project-ref totqbxkvxczgtdafktyu
```
