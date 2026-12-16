# Supabase — HAUNTE HALL online backend

Project: **Memory api** (`totqbxkvxczgtdafktyu`).

This folder holds only objects for HAUNTE HALL. It does not change the existing
`aegis_*` tables, `d1` or the `rapid-api` function.

## Files

- `migrations/0001_hauntehall.sql` — creates `public.hauntehall_rooms`,
  `hauntehall_players`, `hauntehall_events`, `hauntehall_saves`,
  `hauntehall_runs`, indexes, RLS and revokes for `anon` / `authenticated`.
- `functions/hauntehall-api/index.ts` — Edge Function `hauntehall-api` v2
  (`verify_jwt: false`). It is the only reader and writer of the tables and
  uses the built-in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. It carries
  real co-op (state up to 16 KB, guest `input` and `cmd` events), cloud saves
  and leaderboards.

## Public endpoint

```
https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api
```

Example health check (no key needed):

```bash
curl -s "https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api?action=health"
```

## Apply the schema

Run `migrations/0001_hauntehall.sql` in the SQL editor or with `supabase db
push`. It is safe to run again (`IF NOT EXISTS`). The tables already exist in
the live project.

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
