# Online features (stand-alone API)

HAUNTE HALL has its own online API. It does not share tables or functions with
other projects in the Supabase project "Memory api" (`totqbxkvxczgtdafktyu`).

- **API:** `https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api`
  (public Edge Function, `verify_jwt: false`, no key in the game client)
- **Tables:** `public.hauntehall_rooms`, `hauntehall_players`,
  `hauntehall_events`, `hauntehall_saves`, `hauntehall_runs`
- **Migration:** [`supabase/migrations/0001_hauntehall.sql`](../supabase/migrations/0001_hauntehall.sql)
- **Function source:** [`supabase/functions/hauntehall-api/index.ts`](../supabase/functions/hauntehall-api/index.ts)

All five tables have RLS enabled with no anon/authenticated grants. Only the
Edge Function touches them, with the service role. Existing `aegis_*`, `d1`
and the `rapid-api` function are not changed.

## What the game does with it

Open **PLAY ONLINE** in the main menu.

### Co-op rooms (live match link)

1. The host types a name, picks a dorm and presses **HOST CO-OP ROOM**.
2. A 6-character room code appears (for example `KR9H4J`). Up to 4 players can
   be in one room.
3. A friend opens **PLAY ONLINE → JOIN ROOM** and enters the code.
4. The host presses **START MATCH + LIVE LINK**. The host plays the dorm as
   normal. Every 1.25 s the game sends a small live snapshot to the room:
   night, phase, timer, health, cash, scrap, electric, door health/level, kills.
5. Guests see the live snapshot update on their screen, and can send
   **CHEER** and **SEND HELP PING** messages. These appear as toasts and
   captions in the host's match.
6. When the host leaves the match, the room closes. Unclaimed rooms expire
   after 6 hours.

**Limit:** this is a live co-op link, not a shared simulation. The guest does
not control a second survivor in the host's world, and building / combat are
not synced. Both players' devices still run their own local game. A shared
world would need a server that owns movement, damage, resources and monsters.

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
| `health` | – | Service check |
| `room.create` | `playerKey, name, mapId, mode` | Creates a room and makes you host |
| `room.join` | `playerKey, code, name` | Lobby only, max 4 players |
| `room.poll` | `playerKey, code, after` | Room, players, events after id |
| `room.update` | `playerKey, code, status?, state?` | Host only; state max 6 KB |
| `room.event` | `playerKey, code, kind, payload` | `kind`: `ping`, `msg` or `ready` |
| `room.leave` | `playerKey, code` | Host leave deletes the room |
| `save.put` | `playerKey, profile` | Profile max 200 KB |
| `save.get` | `playerKey` | Returns `save` or `null` |
| `run.submit` | `playerKey, name, board, nights, score, ...` | `board`: `endless` or `daily` |
| `run.board` | `board, limit` | Top runs (limit 1–25) |

`playerKey` is a random id the client makes once (`hh-<uuid>`), 8–64 letters,
digits, `_` or `-`. It is not a login and grants no access to other players'
rooms or saves unless someone knows the exact key.

## Checks

```bash
node scripts/online-smoke.mjs      # live API test: rooms, save, boards, cleanup
npm test                           # unit tests incl. tests/online.test.mjs
node scripts/online-smoke.mjs      # run after any API change
```

The smoke test creates and deletes its own room. It leaves one save row and two
board rows, so delete those test rows afterwards if you want empty tables.

## Re-deploy the function

The function source is in `supabase/functions/hauntehall-api/index.ts`. It was
created with the Supabase integration (`SUPABASE_CREATE_FUNCTION`, slug
`hauntehall-api`, `verify_jwt: false`). To change it, update the source in the
Supabase dashboard (Edge Functions → `hauntehall-api`) or deploy with the
Supabase CLI.
