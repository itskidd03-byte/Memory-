# Online features (stand-alone API)

HAUNTE HALL has its own online API. It does not share tables or functions with
other projects in the Supabase project "Memory api" (`totqbxkvxczgtdafktyu`).

- **API:** `https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api`
  (public Edge Function, `verify_jwt: false`, no key in the game client, API v2)
- **Tables:** `public.hauntehall_rooms`, `hauntehall_players`,
  `hauntehall_events`, `hauntehall_saves`, `hauntehall_runs`
- **Migration:** [`supabase/migrations/0001_hauntehall.sql`](../supabase/migrations/0001_hauntehall.sql)
- **Function source:** [`supabase/functions/hauntehall-api/index.ts`](../supabase/functions/hauntehall-api/index.ts)

All five tables have RLS enabled with no anon/authenticated grants. Only the
Edge Function touches them, with the service role. Existing `aegis_*`, `d1`
and the `rapid-api` function are not changed.

## What the game does with it

Open **PLAY ONLINE** in the main menu.

### Real co-op rooms

1. The host types a name, picks a dorm and presses **HOST CO-OP ROOM**.
2. A 6-character room code appears (for example `KR9H4J`). Up to 4 players can
   be in one room.
3. A friend opens **PLAY ONLINE → JOIN ROOM** and enters the code.
4. The host presses **START CO-OP MATCH**. A friend in the lobby becomes the
   second survivor in the host's dorm (a different unlocked survivor).
5. Both players see the same dorm. They share **one room and door, one cash pot,
   one scrap pile count, one electric pool, the monsters and the build slots**.
6. The guest plays with the same stick, keys and buttons as the host:
   - Move and sprint. The guest survivor is simulated on the host and drawn
     locally for smooth movement.
   - **USE**: collect scrap, claim a bedroom, sleep at a bed, repair the door.
   - **ATK**: strike a nearby monster.
   - **HIDE**: hide or come out.
   - **BUILD**: pick a structure and tap a glowing slot in the shared room. The
     cost comes from the shared cash and the host creates the structure.
   - Tap a built structure in the shared room to upgrade, repair or salvage it.
   - **REPAIR** on the door widget or the door upgrade button also works for
     the guest.
7. Monsters see and attack both survivors. If a monster downs the guest, the
   guest gets back up next to the host after 4 seconds. If the host dies, the
   match ends for both players.
8. When the match ends, the host publishes the result. The guest sees the
   results screen and leaves the room.

**How it is built:** the host owns the whole simulation (movement collision,
monsters, doors, resources, building, nights). The host sends a compact state
snapshot about every 0.3 s (rooms, doors, structures, monsters, AI survivors,
scrap, both survivors and shared resources) and the guest sends move input
about every 0.18 s plus small action commands. Guests need a good connection;
the host must keep the game open.

**Limits:**
- This is one shared second survivor, not two extra AI teammates. If several
  guests are in the room, they all control that same second survivor.
- Combat damage, doors, cash and building are owned by the host, so there is no
  server-side cheat protection for a private room with friends.
- Guest play does not add XP, achievements or leaderboard rows to the guest's
  own save. The host save gets the match rewards.
- A new guest cannot join after the match has started. A guest who was already
  in the lobby can rejoin with the same browser key.

### Cloud save

- **UPLOAD SAVE** stores this device's profile JSON (max 200 KB) under the
  browser's random player key.
- **DOWNLOAD SAVE** loads that copy back into the local save.
- The key lives in local storage (`hauntehall.player.v1`). Clearing site data
  creates a new key, so an old cloud save can no longer be reached from that
  browser.

### Leaderboards

- Two boards: **ENDLESS** (all-time top 10) and **DAILY RUN** (today's runs,
  UTC date).
- When an Endless or Daily Run ends, the game sends the run automatically:
  display name, nights/score, dorm, mode, survivor and date.
- Board rows are ordered by score (nights) then earliest time.

## API actions

All calls are `POST` with a JSON body `{ "action": "...", ... }`. `GET` with
no action returns the health check. CORS is open (`*`) because the game runs
from several hosts.

| Action | Body | Notes |
| --- | --- | --- |
| `health` | – | Service check (`version: 2`) |
| `room.create` | `playerKey, name, mapId, mode` | Creates a room and makes you host |
| `room.join` | `playerKey, code, name` | Lobby only for new guests, max 4 players; an existing guest can rejoin |
| `room.poll` | `playerKey, code, after` | Room, players, up to 60 events after id |
| `room.update` | `playerKey, code, status?, state?` | Host only; state max 16 KB |
| `room.event` | `playerKey, code, kind, payload` | `kind`: `ping`, `msg`, `ready`, `input` or `cmd`; payload max 400 bytes |
| `room.leave` | `playerKey, code` | Host leave deletes the room (players and events cascade) |
| `save.put` | `playerKey, profile` | Profile max 200 KB |
| `save.get` | `playerKey` | Returns `save` or `null` |
| `run.submit` | `playerKey, name, board, nights, score, ...` | `board`: `endless` or `daily` |
| `run.board` | `board, limit` | Top runs (limit 1–25) |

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
digits, `_` or `-`. It is not a login and grants no access to other players'
rooms or saves unless someone knows the exact key.

## Checks

```bash
node scripts/online-smoke.mjs      # live API test: rooms, co-op input/cmd, save, boards
npm test                           # unit tests incl. tests/online.test.mjs
node scripts/online-smoke.mjs      # run after any API change
```

The smoke test creates and deletes its own room. It leaves one save row and two
board rows, so delete those test rows afterwards if you want empty tables.

## Re-deploy the function

The function source is in `supabase/functions/hauntehall-api/index.ts`. It was
deployed with the Supabase integration (`SUPABASE_UPDATE_A_FUNCTION`, slug
`hauntehall-api`, `verify_jwt: false`, version 2). To change it, update the
source in the Supabase dashboard (Edge Functions → `hauntehall-api`) or deploy
with the Supabase CLI.
