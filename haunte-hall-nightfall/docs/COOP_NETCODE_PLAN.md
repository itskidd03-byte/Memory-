# Shared-world co-op netcode plan

Status: design only. Nothing in this document is built yet.

## 1. Goal and rules

One host runs one shared dormitory world. Up to 4 players are in that world at
the same time. **Players are not teammates.** Each player is their own
survivor, claims their own rooms, and keeps their own money, buildings and
rewards.

| Thing | Who owns it |
| --- | --- |
| Survivor body, position, health, sleep, hide | Each player (one body per player) |
| Cash, scrap, electric, gold, research, income | Each player |
| Claimed rooms, doors, door upgrades, structures | The player who owns them |
| XP, echoes, kills, achievements, run result | Each player, saved on their device |
| World seed, map, theme, corridor, build slots | Shared, owned by the host |
| Night number, phase, timer, monsters, weather, thunder | Shared, owned by the host |
| Corridor scrap piles | Shared, first player to take one gets it |

"Not teamed" means: no shared cash, no shared doors, no team goal, no revive
of another player, and no control of another player's room or structures. A
player may enter their own rooms only. The host is player 0 **and** the server
for the shared world.

Out of scope for this plan: shared wallets or team objectives (this would
undo the rule above), a player-controlled monster in the shared dorm, 5 or more
players, a dedicated game server, host migration, and ranked or verified
rewards from co-op runs.

## 2. Where the game is now (1.9.6)

- The online lobby uses the Supabase Edge Function `hauntehall-api` plus
  Postgres polling (`room.poll` and `room.sync`). Limitation in the API today:
  4 players, room state 16 KB, 400 `room.sync` calls per 10 s per player,
  60 events per poll, rooms expire 6 h after the last host update.
- The live online room is only a lobby. `START ONLINE SESSION` sets
  `ownGame: true`, and each device starts its own separate solo match
  (`startOnlineGuestGame` in `src/core/Game.js`). No world state is shared.
- Old shared-dorm code still exists: `setupCoopPartners`, `applyCoopInput`,
  `applyCoopCommand`, `buildCoopSnapshot` in `Game.js` and the full
  `src/net/CoopGuest.js` guest view. In that code guests control extra
  survivors **inside the host's game**, on the host's cash and rooms, as AI
  replacements. It is a useful prototype for input, commands and snapshots,
  but it does not meet the "own rooms, own player" rule.
- No code counts owners for wallets or structures: `Game.js` has one
  `this.resources`, one `this.playerRoom`, one `this.player` and `this.structures`
  shared by everything.

## 3. Authority model

Host-authoritative = the host device is the only one that changes the world.
Guests ask, the host checks, the host answers with the result.

| Host owns and simulates | Guest owns and sends |
| --- | --- |
| Movement collision, monsters, doors, structures, loot, damage, night clock | Move direction, sprint flag, button presses and action requests |
| Wallets, room claims, ownership checks, build costs, income, finale results | Camera, UI, audio, local settings, own save file |

Rates:

- Host simulation tick: 20 per second (same fixed step as solo is fine).
- Host snapshot: 10 per second (6–8 per second over polling alpha).
- Guest input: 20 per second, sent in batches if a message was late.
- Guest rendering: own avatar predicted locally; other players, monsters and
  moving objects interpolated about 120 ms in the past so they move smoothly.
- Guest reconciliation: host snapshot carries the last processed input number.
  The guest resets its own avatar to the host position when the gap is large
  (more than 0.75 m), then replays inputs the host has not seen yet.

Fair play: guests cannot change the world, money or rewards. The host is a
player and is trusted. A changed host can cheat in its own room, so co-op
results do not go to server-validated leaderboards in v1.

## 4. Per-player state on the host

Add one `PlayerState` per human player, and an `ownerId` on rooms, doors and
structures.

```
PlayerState = {
  id, name, survivorId, seat,          // seat 0 = host
  x, z, facing, anim, hp, alive, hidden, sleeping,
  wallet: { cash, scrap, electric, gold, research },
  roomIds: [], structureIds: [],
  stats: { nights, kills, bosses, cashEarned, scrapEarned, goldEarned,
           electricEarned, researchEarned, playSeconds },
  connected, lastInputAt
}
```

Rules the host checks on every request:

- The player id comes from the room membership (player key), never from the
  payload. A guest cannot send "playerId: host".
- `claim` works only on an unclaimed room, and only when the player stands in
  it. The first claim wins. A claimed room gets `ownerId = player.id`.
- `build`, `upgrade`, `repair`, `salvage`, `sleep`, `use bed`,
  `upgradeDoor`, `repairDoor` work only on rooms, doors and structures where
  `ownerId` is that player. Costs come from that player's wallet and income
  goes to that player's wallet.
- Walking the corridor and entering your own rooms is free. Other players'
  doors and rooms are blocked for you in the host collision check (the same
  way a claimed room blocks a visitor today).
- Monsters, doors and night are shared: monsters pick targets from all
  unbroken doors and all living players. Killing a guest's door or avatar
  hurts only that guest. No survivor can damage another survivor (no PvP).
- The shared night clock starts a night for everyone. Sleeping in your bed
  pays only you and does not skip the night for other players. The host sets
  `phase` and `night`; all devices show the same values.
- A player's run ends when their avatar dies, when they leave, or when the
  host ends the session. Their result is built from their own `stats` and
  wallet. Other players keep playing.
- The existing neutral AI residents stay in the world as independent
  residents for empty seats (they are not teammates and do not share wallets).

## 5. Protocol

One room is one shared session. All messages use short field names and
rounded numbers to stay small.

**Snapshot (host -> all, unreliable, newest wins):**

```
{ t: tick, ack: lastInputSeq, night, phase, timer, clock,
  players: [{ id, s: survivorId, x, z, f, hp, st: flags, rm }],
  doors: [{ r: room, hp, lv, fl }],          // fl = broken/open/diamond
  structs: [{ o: ownerId, s: slot, k: kind, hp, pr: buildProgress, lv }],
  monsters: [{ id, k: kind, x, z, f, hp, st, an }],
  loot: [{ id, x, z, k }],
  scores: [{ id, cash, scrap, elec, gold, res }]   // own wallet only per guest
}
```

Full snapshot: at start, after reconnect and every 10 s. Delta snapshots in
between (changed players, monsters, doors and structures only). Target: full
snapshot <= 4 KB, delta <= 1.5 KB at 4 players (room state limit is 16 KB).
Positions rounded to 1 cm.

**Events (host -> all, reliable, numbered, resent until ack):**

```
ev { id, k: kind, ...data }
```

Kinds: `start` (seed, map, theme, players), `roomClaimed`, `buildPlaced`,
`doorBroken`, `doorRepaired`, `hit` (target, damage), `kill`, `nightStart`,
`dawn`, `playerJoined`, `playerLeft`, `playerDied`, `result`, `checkpoint`,
`ping` (existing CHEER/HELP). Audio bursts, toasts and effects use these
events so all clients see and hear the same result.

**Input (guest -> host, unreliable, 20/s):**

```
{ seq, ack, move: [x, z], sp: 0|1, actions: [{ seq, act, slot?, kind? }] }
```

`actions` are discrete requests with their own numbers so the host can tell
the guest "done" or "rejected" (no money, not your room, slot busy). Action
names: `claim`, `interact`, `attack`, `hide`, `build`, `upgrade`, `repair`,
`salvage`, `upgradeDoor`, `repairDoor`, `sleep`. The host ignores duplicate
seq numbers and rate-limits actions per player (for example 8 per second).

**Lifecycle:**

- Lobby: host creates room, guests join. Room state holds only lobby data and
  `sessionKind: 'shared'` plus a random 128-bit channel secret.
- Host presses START -> room status `playing` with `{ v, startedAt, channel }`.
- Guest loads the same map (seed/map id/theme from `start`), sends `hello`,
  gets the full snapshot and starts drawing. Input is enabled after that.
- Late join: allowed in `playing`. The host adds the new `PlayerState` at once
  (or at the next prep if the guest prefers) with a fresh wallet and no rooms.
  They claim a free room like everyone else.
- Reconnect: guest rejoins with the same player key; host keeps their state
  for 5 minutes and marks them offline meanwhile. On return, full snapshot
  restores everything.
- Guest leaves or dies: host marks their run over, sends `result`, keeps their
  body as a corpse or removes it, and frees nothing they own (their door and
  structures stay as part of the world until the match ends).
- Host closes the game or loses connection: no host migration in v1. Guests
  save their last `checkpoint` (sent at every dawn and at least every 30 s)
  as "session ended by host", show their results and keep their own XP and
  currency. Server room status becomes `ended`.
- No global pause in a shared match. The host's pause key opens a menu while
  the world keeps running; the host can leave, which ends the session for all
  after the checkpoint.

**Rewards:** the host computes each guest's `result` from host truth
(`nights`, `kills`, `cashEarned`, ...) and sends it when that guest's run ends.
The guest applies it to its own save through the normal solo save path and
shows the normal results screen. No guest writes to the host's save. Co-op
counts stay on the device and the existing local board; they are not posted to
the global verified board in v1.

## 6. Transport

| Option | Fit | Cost | Verdict |
| --- | --- | --- | --- |
| Existing Edge Function polling (`room.sync`, `room.poll`) | Already live. 16 KB state, 400 calls / 10 s per player. 150–400 ms per step in tests so far. No new deploy needed to prototype. | Free to start. Host writes state every step; DB load grows with players and rooms. | Use for the first playable alpha at 6–8 snapshots/s, with compact snapshots and polling fallback. |
| Supabase Realtime Broadcast + Presence on a per-room topic | Same Supabase project. WebSocket, server relays messages; no DB write per snapshot. Presence gives ping and player list. Needs the public anon key in the client and channel rules. | Low client work, no new vendor, no TURN server. Public topics rely on the random channel secret. | Recommended live transport. Keep the Edge Function for lobby, membership and fallback. |
| WebRTC data channels between host and each guest | Lowest latency. Needs signaling and STUN/TURN; mobile networks often need TURN. | Extra servers and failure cases. | Later, only if Realtime latency is not enough. |

Live setup: host subscribes to `hh:<roomCode>:<channelSecret>` and broadcasts
`snap:<base64 JSON>` at 10/s. Guests subscribe to the same topic, send
`in:<base64 JSON>` at 20/s, and use Presence for ping and online dots. Events
use a reliable signal or are resent until acked. The Edge Function stays the
source of truth for who is in the room and the session state, and
`room.sync` remains the fallback if the socket drops.

API work needed for live: add `sessionKind: 'shared'` and `channelSecret` to
the room state, validate protocol `v` on join, and add an optional host
`room.result` record for audit. Deploying the API needs `SUPABASE_ACCESS_TOKEN`,
which is not set in this workspace. The alpha can run on the current live API
because `room.sync` and 16 KB state already exist.

## 7. Client code plan

New modules:

- `src/net/SharedSession.js` (host): seats, `PlayerState` list, input
  application, action checks, snapshot builder (full/delta), event numbers,
  checkpoints, guest results.
- `src/net/SharedGuest.js` (guest): world mirror (map + theme, no monster AI),
  avatar prediction/replay, interpolation buffer, event handling, HUD state
  mirror, results and checkpoint save.

Changes to existing code:

- `Game.js`: split wallet, room and structure handling by `ownerId` (the host
  player is owner `local`). Reuse `applyCoopInput`, `applyCoopCommand` and
  `buildCoopSnapshot` as references, then replace them. Add the shared match
  start path and remove the `ownGame: true` separate-game start for shared
  rooms.
- `Construction.js`, `Player.js`, `Monster.js`, `Dungeon`/room code and
  `SurvivorAI.js`: take a player/owner instead of global `this.game.playerRoom`
  and `this.game.resources`; monster target choice reads all owners.
- `Online.js`: shared room kind, channel secret and transport adapter
  (polling now, Realtime later); keep separate-game rooms available behind a
  mode flag until shared rooms pass tests.
- `UI.js`: lobby option "SHARED WORLD (own rooms, not a team)" and player
  list with each wallet/room count; pause shows "world continues".
- `CoopGuest.js`: keep until shared guest replaces it, then delete or keep
  only for the old compatibility path.

## 8. Targets and acceptance checks

- Bandwidth: guest <= 10 KB/s down and 1 KB/s up; host <= 25 KB/s up with 4
  players.
- Latency: own movement feels local (prediction); other players and monsters
  smooth at 10 Hz snapshots; command result within 200 ms in region.
- Acceptance scenarios (two browser clients, then 4):
  1. Host and guest see each other move and animate in one dorm.
  2. Guest claims room B while host claims room A. Neither can enter, build
     in, or spend the other's money on the other's room.
  3. Host and guest each build a bed and a turret in their own room; each
     wallet pays only its own costs; each gets own income.
  4. Monsters break doors and attack players of both owners.
  5. Night clock, dawn and night number match on both screens.
  6. Guest dies: guest gets own result and save; host keeps playing.
  7. Guest reloads mid-night: same room, same wallet and structures return.
  8. Host closes the tab: guest gets the last checkpoint, results screen, and
     keeps earned XP and currency.
  9. 4 players for 10 minutes: no snapshot over 4 KB, no console errors, no
     state that differs between host and guest beyond interpolation.
  10. Version mismatch is refused at join with a clear message.

## 9. Ranked work to get it live

Ranked by what must come first and by risk to the "not teamed" rule.

| Rank | Work | Why this rank | Size | Gate or risk |
| --- | --- | --- | --- | --- |
| 1 | Per-player state and ownership: wallets, rooms, doors, structures, rewards, owner checks; split from global `resources` / `playerRoom` | The "own rooms, own player, not teamed" rule lives here. Everything else reads this state. Do it first with solo tests so solo stays unchanged. | XL | Touches many `Game.js` paths; needs tests for build/upgrade/repair/salvage/income/claim |
| 2 | Host authority session core and protocol: seats, input/action handling, full/delta snapshots, events, action acks | Turns the host's game into the single source of truth for 4 players. Can be built and tested against fake guests without a network. | XL | Keep snapshot <= 4 KB; validate every action; keep deterministic tick |
| 3 | Guest client: local world mirror, prediction and replay, interpolation, mirrored HUD and build/claim actions, results screen | Without it there is no player side. Predict own movement so the game still feels like solo. | L | Hidden state must never be trusted; show pending action until host acks |
| 4 | Transport: polling alpha (`room.sync`) first, then Supabase Realtime Broadcast + Presence, with fallback and drop detection | Polling can prove the game loop now on the live API; Realtime is needed for smooth live play. | M | API deploy token for new fields and channel auth (`SUPABASE_ACCESS_TOKEN` missing today) |
| 5 | Shared match flow: lobby toggle, start, late join, leave, death, host quit, no pause, checkpoint every dawn/30 s, host result to guest save | Makes sessions safe to start and end without losing guest rewards. Checkpoints are the fallback because host migration is not in v1. | M | Clear messages for host end; no co-op posting to verified boards |
| 6 | Monster and AI retargeting for independent players; anti-grief checks (cannot enter/use/spend other owner's things) | Makes the shared dorm behave correctly when players are not a team. | M | Monster path cost with 4 players; keep neutral AI residents |
| 7 | Test harness and real-network checks: automated 2-client and 4-client shared-world runs, reconnect, host close, weak-phone load | Catches desync and packet loss before release. | M | Needs real phones; no device or emulator here today, so only browser and scripted checks are possible now |
| 8 | Later: host migration, server-verified co-op rewards, player-controlled monster in shared dorm, Realtime channel authorization hardening | Valuable, but not required to ship shared-world independent co-op, and each adds large risk. | XL | Server verification needs API deploy token and a per-player proof design |

First shippable slice: ranks 1–5 on polling with 2 players, then rank 6 and
switch rank 4 to Realtime Broadcast for 4 players. Ranks 7–8 follow.

## 10. Product choices picked here

- No shared cash, no team goal, no revive. This follows "not teamed".
- Each player can only use their own rooms and structures. Unclaimed rooms are
  first-come, first-claimed on the host.
- One shared night clock and one shared monster set; all players share the
  same prep/night timing. Sleeping is personal pay and does not skip the night.
- Neutral AI residents stay as non-team residents so empty seats still have
  life and prey for monsters.
- The host is a player and trusted. Guests are checked, and co-op rewards stay
  out of verified global leaderboards in v1.
- Host leaving ends the shared match after sending results from the last
  checkpoint. No silent host migration.
