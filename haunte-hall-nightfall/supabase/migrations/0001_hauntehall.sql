-- HAUNTE HALL — Nightfall stand-alone online tables.
-- Project: "Memory api" (totqbxkvxczgtdafktyu). Only hauntehall_* objects are added.
-- RLS is on and anon/authenticated have no grants: the hauntehall-api Edge Function
-- uses the service role to read and write these tables.

CREATE TABLE IF NOT EXISTS public.hauntehall_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  host_key text NOT NULL,
  host_name text NOT NULL DEFAULT 'Host',
  mode text NOT NULL DEFAULT 'solo',
  map_id text NOT NULL DEFAULT 'blackwood',
  status text NOT NULL DEFAULT 'lobby',
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  seq bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '6 hours'
);

CREATE TABLE IF NOT EXISTS public.hauntehall_players (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_code text NOT NULL REFERENCES public.hauntehall_rooms(code) ON DELETE CASCADE,
  player_key text NOT NULL,
  name text NOT NULL DEFAULT 'Guest',
  role text NOT NULL DEFAULT 'guest',
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_code, player_key)
);

CREATE TABLE IF NOT EXISTS public.hauntehall_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_code text NOT NULL REFERENCES public.hauntehall_rooms(code) ON DELETE CASCADE,
  player_key text NOT NULL,
  name text NOT NULL DEFAULT 'Guest',
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hauntehall_saves (
  player_key text PRIMARY KEY,
  profile jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hauntehall_runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_key text NOT NULL,
  name text NOT NULL DEFAULT 'Survivor',
  board text NOT NULL DEFAULT 'endless',
  map_id text NOT NULL DEFAULT 'blackwood',
  mode text NOT NULL DEFAULT 'endless',
  survivor_id text,
  monster_id text,
  nights integer NOT NULL DEFAULT 0,
  score integer NOT NULL DEFAULT 0,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hauntehall_players_room_idx ON public.hauntehall_players (room_code, last_seen);
CREATE INDEX IF NOT EXISTS hauntehall_events_room_idx ON public.hauntehall_events (room_code, id);
CREATE INDEX IF NOT EXISTS hauntehall_runs_board_idx ON public.hauntehall_runs (board, score DESC, created_at);

ALTER TABLE public.hauntehall_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hauntehall_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hauntehall_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hauntehall_saves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hauntehall_runs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.hauntehall_rooms, public.hauntehall_players, public.hauntehall_events,
  public.hauntehall_saves, public.hauntehall_runs FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.hauntehall_players_id_seq, public.hauntehall_events_id_seq,
  public.hauntehall_runs_id_seq FROM anon, authenticated;
