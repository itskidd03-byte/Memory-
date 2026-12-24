# Supabase — HAUNTE HALL online backend

Project: **Memory api** (`totqbxkvxczgtdafktyu`).

This folder holds only objects for HAUNTE HALL. It does not change the existing
`aegis_*` tables, `d1` or the `rapid-api` function.

## Files

- `migrations/0001_hauntehall.sql` — creates `public.hauntehall_rooms`,
  `hauntehall_players`, `hauntehall_events`, `hauntehall_saves`,
  `hauntehall_runs`, indexes, RLS and revokes for `anon` / `authenticated`.
- `migrations/0002_hauntehall_indexes.sql` — adds indexes for room expiry
  cleanup and per-player rate-limit lookups.
- `migrations/0003_hauntehall_safety_feedback.sql` — feedback and usage tables.
- `migrations/0004_hauntehall_accounts.sql` — username/password accounts and
  the legacy public cash/prestige board.
- `migrations/0005_hauntehall_accounts_research.sql` — lifetime research on
  accounts.
- `migrations/0006_hauntehall_leaderboard.sql` — global leaderboard: ranked
  `hauntehall_profiles`, exact-text view `hauntehall_profiles_text`,
  `hauntehall_profile_ranks` (rank movement), `hauntehall_sessions`
  (server-issued run sessions), `hauntehall_milestones` (rewards), the
  `hauntehall_credit_run` writer and the overall-ranking functions; seeds
  existing accounts once as grandfathered `legacy` rows. RLS on, anon and
  authenticated revoked, service role only.
- `migrations/0007_hauntehall_exact_totals.sql` — exact numeric account totals,
  `hauntehall_accounts_text` and `hauntehall_sync_legacy_totals` so legacy
  profiles keep exact Googol-scale cash and research to 220 digits.
- `migrations/0008_hauntehall_research_board.sql` — adds research to the
  overall ranking (11 ranked categories, maximum 11000 points).
- `functions/hauntehall-api/index.ts` — Edge Function `hauntehall-api` v6
  (`verify_jwt: false`). It is the only reader and writer of the tables and
  uses the built-in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. It carries
  real co-op for up to 3 guests (state up to 16 KB, guest `input` and `cmd`
  events), public player ids, cloud saves with backup-code restore, endless /
  daily leaderboards, accounts, the server-validated global leaderboard
  (`progress.start`, `progress.submit`, `progress.prestige`, `leaderboard.get`,
  `leaderboard.claim`), rate limits, strict run checks and a `usage` action.

## Public endpoint

```
https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api
```

Example health check (no key needed):

```bash
curl -s "https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api?action=health"
```

## Apply the schema

Run `migrations/0001_hauntehall.sql` through `migrations/0008_hauntehall_research_board.sql`
in the SQL editor or with `supabase db push`. They are safe to run again
(`IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP VIEW IF EXISTS`). All are applied
in the live project.

## Deploy the function

Dashboard → Edge Functions → `hauntehall-api`, paste
`functions/hauntehall-api/index.ts`, turn off "Enforce JWT verification" and
deploy. Or use the Supabase CLI:

```bash
supabase functions deploy hauntehall-api --no-verify-jwt --project-ref totqbxkvxczgtdafktyu
```

## Test

```bash
node scripts/online-smoke.mjs
```
