# Online features (stand-alone API)

HAUNTE HALL has its own online API. It does not share tables or functions with
other projects in the Supabase project "Memory api" (`totqbxkvxczgtdafktyu`).

- **API:** `https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api`
  (public Edge Function, `verify_jwt: false`, no key in the game client, API v6)
- **Tables (13):** `public.hauntehall_rooms`, `hauntehall_players`,
  `hauntehall_events`, `hauntehall_saves`, `hauntehall_runs`,
  `hauntehall_run_tokens`, `hauntehall_feedback`, `hauntehall_usage`,
  `hauntehall_accounts`, `hauntehall_profiles`, `hauntehall_profile_ranks`,
  `hauntehall_sessions`, `hauntehall_milestones`
- **Views (2):** `public.hauntehall_profiles_text` and
  `public.hauntehall_accounts_text` (exact decimal strings for the big numeric
  leaderboard and account columns).
- **Functions (4):** `public.hauntehall_credit_run`, `hauntehall_overall_scores`,
  `hauntehall_overall_board`, `hauntehall_overall_rank`.
- **Migrations:**
  [`0001_hauntehall.sql`](../supabase/migrations/0001_hauntehall.sql),
  [`0002_hauntehall_indexes.sql`](../supabase/migrations/0002_hauntehall_indexes.sql)
  and
  [`0003_hauntehall_safety_feedback.sql`](../supabase/migrations/0003_hauntehall_safety_feedback.sql)
  and
  [`0004_hauntehall_accounts.sql`](../supabase/migrations/0004_hauntehall_accounts.sql)
  and
  [`0005_hauntehall_accounts_research.sql`](../supabase/migrations/0005_hauntehall_accounts_research.sql)
  and
  [`0006_hauntehall_leaderboard.sql`](../supabase/migrations/0006_hauntehall_leaderboard.sql)
  and
  [`0007_hauntehall_exact_totals.sql`](../supabase/migrations/0007_hauntehall_exact_totals.sql)
  and
  [`0008_hauntehall_research_board.sql`](../supabase/migrations/0008_hauntehall_research_board.sql)
- **Function source:** [`supabase/functions/hauntehall-api/index.ts`](../supabase/functions/hauntehall-api/index.ts)

All thirteen tables have RLS enabled with no anon/authenticated grants. Only the
Edge Function touches them, with the service role. The view and the four
functions are revoked from `anon`, `authenticated` and `PUBLIC` too. Existing
`aegis_*`, `d1` and the `rapid-api` function are not changed.

## What the game does with it

Open **PLAY ONLINE** in the main menu.

### Online rooms with friends (separate games)

1. The host types a name, picks a dorm, and presses **HOST CO-OP ROOM**.
2. A 6-character room code appears (for example `KR9H4J`). Up to 4 players can
   be in one room: the host and up to 3 guests.
3. A friend opens **PLAY ONLINE → JOIN ROOM** and enters the code, or opens the
   invite link (`https://haunte-hall-nightfall-zgibll.freebuff.site/?room=CODE`). The link
   fills in the room code. On a phone the host can press **SHARE INVITE** to
   open the Android share sheet; on a browser it copies the invite text.
4. The host presses **START ONLINE SESSION**. Every player in the room then
   starts their own separate game on their own device: the host starts at once
   and each guest starts when their poll sees the session live.
5. Each player gets their own dorm with their own world, monsters, nights,
   timer and AI survivors. Each player claims their own room with **USE** and
   keeps their **own cash, scrap, electric, door, structures and rewards**.
   Players do not share a room, a door, resources or a simulation.
6. Every player uses the survivor selected on their own device. Wayne is
   allowed in solo and endless online rooms because each game is separate.
   Each player runs on the dorm and mode the host picked in the room.
7. The usual solo controls work in every player's own game: move, sprint,
   **USE**, **ATK**, **HIDE**, **BUILD**, **REPAIR**, sleeping and abilities.
8. When a player's run ends (win or death), the normal solo results screen
   shows and saves XP, echoes, stats, achievements and unlocks on that player's
   device. An Endless run posts to that player's Endless board under their own
   name. Other players keep playing their own runs.
9. The online room stays for the lobby, the player list and **CHEER / HELP**
   pings. Players can join late with the code while the session is live; a
   late guest starts their own game at once.

**Invite link and reconnect:** a guest's browser keeps the last guest room code
(`hauntehall.room.v1`). After a reload, app switch or short network drop, the
game rejoins the same online room with the same player key. A guest who
presses **LEAVE ROOM** does not rejoin on the next start.

**Host leaving and ending:** if the host leaves a lobby that still has guests,
the oldest guest becomes the new host and the room stays open. When the host's
own run ends, the room status becomes `ended`; guests' own runs keep going. If
the host closes the room, a guest's own run also keeps going offline; the guest
sees a notice that the room closed.

**How it is built:** the online room only carries lobby status, player
presence, pings and a small start signal (`v: 4, ownGame: true, startedAt`).
Each client runs its own local solo/endless simulation; no movement, combat or
state is streamed between players. The older shared-dorm snapshot and input
commands remain in the API for compatibility, but the game no longer uses
them. Public player ids in player lists and events are a one-way hash of the
player key; the raw key never leaves the server.

**Limits:**
- Up to 3 guests (4 players total). Each player has their own game and rewards.
- Each player's run runs locally on their own device, so there is no
  server-side validation of match results.
- New guests can join while a room is in the lobby or playing. Ended rooms
  reject new guests. An existing guest can rejoin while the session is live.
- Online rooms need the host's room to stay open for presence and pings;
  guests can finish their own run if it closes. Solo modes stay fully offline.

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

### Accounts and the public money / research / prestige board

- **CREATE ACCOUNT** uses a username and password. Usernames are 3-20
  letters, numbers, `_`, `.` or `-`, are unique without regard to case, and
  common slurs and profanity are rejected. Passwords are 6-72 characters and
  are stored as a PBKDF2-SHA256 hash with a random salt, never as plain text.
- **LOG IN** checks the password and returns a 64-letter session token valid
  for 30 days. Only the newest login token is active for an account. The game
  keeps the token in local storage (`hauntehall.account.v1`). **LOG OUT**
  clears it on the device and closes the session on the server.
- The board totals cover **regular modes** (not Gladiator): **money made**
  (lifetime cash earned through all prestiges, from the badge stats),
  **research points** (lifetime research banked through all prestiges) and
  **  prestige level**. The game syncs the totals on login, sign-up, run end,
  co-op guest run end, quitting a run and prestige; **SYNC SCORE** sends them
  at any time. Totals are exact decimal strings above 2^53, so Googol-scale
  amounts keep every digit. The server stores the higher of the saved and sent
  values, so a total never goes down.
- **PROFILE** shows your account and your base stats. When you are logged out,
  it has the **LOG IN** and **CREATE ACCOUNT** options. When you are logged in,
  it shows your username, money made, research points and prestige, with
  **SYNC SCORE** and **LOG OUT**.
- **PUBLIC SCORE BOARD** is visible to every player without a login. It shows
  the top 10 usernames by **MOST CASH**, **MOST RESEARCH** or **MOST
  PRESTIGE**, with each player's money made, research points and prestige
  totals. Your own row is marked `(you)`.
- The score is sent by the game client, so a modified client can report a
  higher total. Accounts are for a simple public board, not for anti-cheat.
- `account.delete` removes the account and its board row when the owner sends
  the session token and password.

### Global leaderboard (API v6, server-validated profiles)

- The real global board lives in `hauntehall_profiles`. It has **12
  categories**: **Overall Player Ranking** (`overall`, default) and the 11
  ranked stats **Total Cash** (`cash`), **Total Scrap** (`scrap`), **Total
  Gold** (`gold`), **Total Electric** (`electric`), **Total Lifetime Currency
  Earned** (`lifetime` = cash + scrap + gold + electric), **Total Research**
  (`research`), **Highest Night Survived** (`night`, the game's waves are
  nights), **Total Monsters Killed** (`kills`), **Total Bosses Killed**
  (`bosses`), **Total Playtime**
  (`playtime`, in seconds) and **Highest Prestige** (`prestige`).
- **No client totals for ranking.** The game never sends lifetime totals for
  the new board. When a regular run starts while logged in, the game asks for
  a run session with `progress.start` (server-issued UUID, mode, dorm,
  survivor, started_at, 6-hour expiry). When the run ends, the game sends only
  that run's deltas with `progress.submit`.
- **Time validation.** The API compares each delta with the wall-clock time
  since `progress.start`: nights ≤ `1 + floor(seconds / 20)` (max 10000),
  playtime ≤ `ceil(seconds) + 5`, kills ≤ `5 + floor(seconds × 2)`, boss kills
  ≤ `1 + floor(seconds / 15)`, cash ≤ `5000 + floor(seconds × 25000)`, scrap ≤
  `500 + floor(seconds × 500)`, gold ≤ `100 + floor(seconds × 250)`, electric
  ≤ `100 + floor(seconds × 500)` and research ≤ `100 + floor(seconds × 250)`.
  If any delta is above its cap the whole run is marked `flagged`, returns
  `verified: false` and adds nothing to the profile. A session can be posted
  only once (409 after that). `progress.submit` also stores the run's survivor
  as the profile's `character` and sets `verified = true`.
- **Only one writer.** Ranked totals grow only through `hauntehall_credit_run`
  (atomic increments inside Postgres, values cast to exact decimal strings in
  the text view). The old `account.sync` and `account.board` stay as the legacy
  profile board and never write to `hauntehall_profiles`.
- **Legacy accounts.** On migration, every existing account is seeded once
  into `hauntehall_profiles` with its old `cash_total`, `research_total` and
  `prestige` (and `lifetime_currency = cash_total`) and `legacy = true`. These
  grandfathered totals stay on the board and keep their place. `account.sync`
  updates the cash, research and prestige of a legacy profile with the higher
  exact lifetime totals from the game, so the board shows the real Googol-scale
  amount. Verified profiles are never changed by `account.sync`; new ranking
  growth still comes only from verified runs. `verified` turns true after the
  first verified run. Players without an account play and save locally and
  appear only on the device-local board.
- **Prestige** is checked with `progress.prestige`: a new level is accepted
  only when `level × 10^13` is at most the profile's lifetime research. It is
  never lowered.
- **Ranks and movement.** `hauntehall_profile_ranks` stores the last seen rank
  per account and category from the server. When a board is read, each changed
  rank stores its previous rank and the response carries `movement` (positive
  = moved up, negative = moved down, `null` = first sighting or unchanged).
  The client never writes ranks.
- **Overall ranking** is computed on read (not stored): every ranked category
  gives up to 1000 points scaled by rank position (ties share a rank), for a
  maximum of 11000 points.
- **Milestones and rewards.** Reaching **Top 100**, **Top 10**, **Top 3** or
  **Rank 1** in any category earns a milestone in `hauntehall_milestones`
  worth **500**, **2500**, **6000** or **15000** echoes. `leaderboard.get`
  returns the viewer's milestone states and `pendingRewards`; `leaderboard.claim`
  marks one as claimed and returns its echoes for the game to add locally. Each
  milestone can be claimed once; one milestone row is stored per account.
- **Boards and search.** `leaderboard.get` returns the top `limit` rows (1–100,
  default 100) ordered by the category column (ties by lowest account id),
  the same top 10 as `featured`, the viewer's own row `me` (even outside the
  top 100, by rank count), `total` ranked players and optional `searchResults`
  (case-insensitive part of a username, max 10, wildcard characters stripped).
  Values arrive as exact text strings, so huge Googol-scale totals lose no
  digits.
- **Verified vs local.** Global rows return `verified` (at least one
  validated run) and `legacy` (grandfathered pre-v6 totals). Rows on the device
  board (game side, `hauntehall.localboard.v1`) never claim to be verified
  global records. Runs that end offline stay local; when a run was started
  online it keeps its server session and the game retries `progress.submit`
  after reconnecting (for up to 6 hours). Flagged runs are dropped from the
  queue and never reach the competitive totals.

### Leaderboards

- Two run boards: **ENDLESS** (all-time top 10) and **DAILY RUN** (today's runs,
  UTC date).
- Each board has filters: **standard** (the 10 original survivors: Mara, Ellis,
  Ivo, Sable, Juno, Theo, Vera, Bram, Nia and Kestrel), one filter for each of
  the 14 survivors (including Shawn, Tiff, Jess and Wayne), and **all**. The
  game defaults to the standard filter so Shawn, Tiff, Jess and Wayne runs do
  not push the original survivors off the board.
- When an Endless or Daily Run ends, the game sends the run automatically:
  display name, nights, dorm, mode, survivor and date. An online guest also
  posts their own Endless or Daily row when their own run ends.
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
| `health` | – | Service check (`version: 6`) |
| `account.register` | `username, password, cash?, research?, prestige?` | Creates an account; username 3-20 chars, unique (case-insensitive); password 6-72 chars; blocked usernames rejected; max 6 sign-up tries per username per hour; returns `{ ok, token, account, expiresAt }` |
| `account.login` | `username, password` | Returns `{ ok, token, account, expiresAt }`; a new login closes the old token; wrong details return 401; max 12 tries per username per minute |
| `account.me` | `token` | Returns the signed-in account and its saved scores |
| `account.sync` | `token, cash, research, prestige` | Stores the higher of saved and sent lifetime cash, research and prestige (exact decimal strings up to 220 digits); also updates the higher exact totals on a legacy leaderboard profile, never on a verified profile; max 60 syncs per minute; returns the account |
| `account.logout` | `token` | Closes the active session token |
| `account.delete` | `token, password` | Deletes the account and its public board row |
| `account.board` | `sort?, limit?` | Public top accounts; `sort`: `cash` (default), `research` or `prestige`; limit 1-25; returns `{ ok, sort, accounts: [{ rank, username, cash, research, prestige }] }`; big totals are exact decimal strings |
| `progress.start` | `token, mode, mapId, survivorId?, character?` | Starts a server-validated run session for the global leaderboard; `mode`: `solo`, `endless` or `daily`; `mapId` known dorm; `survivorId`/`character` known survivor; max 60 sessions per account per hour; returns `{ ok, sessionId, startedAt, expiresAt, minSecondsPerNight: 20 }`. Requires a login token. |
| `progress.submit` | `token, sessionId, mode, mapId, survivorId?, character?, nights, kills, bossKills, cash, scrap, gold, electric, research, playSeconds, win` | Posts one finished run's deltas for the matching open session; currency values are non-negative decimal strings; run data must match the session; every value is capped by elapsed wall-clock time (see Global leaderboard above); over-cap runs return `{ ok: true, verified: false, flagged: true, reasons, credited: null }` and add nothing; a session can be posted once; verified runs return `{ ok: true, verified: true, flagged: false, credited, profile, session }`; max 60 submits per account per hour |
| `progress.prestige` | `token, prestige` | Sets a higher prestige on the verified profile only when `prestige × 10^13` ≤ lifetime research; returns `{ ok, verified, profile, reason? }` |
| `leaderboard.get` | `category?, limit?, search?, token?` | Public global board; `category`: `overall` (default), `cash`, `scrap`, `gold`, `electric`, `lifetime`, `research`, `night`, `kills`, `bosses`, `playtime` or `prestige`; `limit` 1–100 (default 100); optional viewer by `token`; returns `{ ok, category, updatedAt, total, top, featured, me, searchResults }`; rows: `{ rank, username, character, score (exact text), verified, legacy, movement, you, stats }`; `me` adds `milestones` and `pendingRewards`; max 120 reads per minute per viewer (or anonymous) |
| `leaderboard.claim` | `token, id` | Claims an earned milestone reward; `id`: `top100`, `top10`, `top3` or `rank1`; returns `{ ok, id, echoes }`; 404 when not reached, 409 when already claimed |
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
node scripts/online-smoke.mjs  # live API test: rooms, drop-in, host transfer, save, run tokens, boards, accounts, global leaderboard, usage
```

The smoke test creates random rooms, a save, several board runs and test
accounts, then deletes its rooms, its save, every board row and the accounts in
a `finally` block. The leaderboard part registers a fresh account, submits one
valid run (verified, exact totals) and one cheating run (flagged, nothing
credited), checks public rows, viewer rank, milestones, search and reward
claims, and confirms that legacy `account.sync` never changes the verified
totals. Deleting the account also removes its profile, sessions, rank rows and
milestones (ON DELETE CASCADE).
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
  health check (API v6), runs the self-cleaning smoke test, and checks that the
  live site serves the current package version.
- `.github/workflows/live-check.yml` runs the live check on demand and weekly.
  `.github/workflows/deploy-api.yml` deploys on demand when the repository
  secret `SUPABASE_ACCESS_TOKEN` is set.

Manual fallback with the Supabase CLI:

```bash
supabase functions deploy hauntehall-api --no-verify-jwt --project-ref totqbxkvxczgtdafktyu
```
