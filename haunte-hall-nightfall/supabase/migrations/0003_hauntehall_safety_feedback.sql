-- HAUNTE HALL — Nightfall API v4 safety, feedback and usage tables.
-- Only hauntehall_* objects are added. Existing tables and functions stay untouched.
-- RLS is on and anon/authenticated have no grants: hauntehall-api uses the service role.

CREATE TABLE IF NOT EXISTS public.hauntehall_run_tokens (
  token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_key text NOT NULL,
  board text NOT NULL,
  mode text NOT NULL,
  map_id text NOT NULL,
  survivor_id text,
  monster_id text,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.hauntehall_feedback (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id text NOT NULL,
  name text NOT NULL DEFAULT '',
  kind text NOT NULL,
  message text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  app_version text,
  platform text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hauntehall_usage (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id text NOT NULL,
  app_version text,
  platform text,
  event text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hauntehall_run_tokens_player_idx ON public.hauntehall_run_tokens (player_key, issued_at);
CREATE INDEX IF NOT EXISTS hauntehall_run_tokens_expires_idx ON public.hauntehall_run_tokens (expires_at);
CREATE INDEX IF NOT EXISTS hauntehall_feedback_created_idx ON public.hauntehall_feedback (created_at);
CREATE INDEX IF NOT EXISTS hauntehall_usage_created_idx ON public.hauntehall_usage (created_at);
CREATE INDEX IF NOT EXISTS hauntehall_usage_player_event_idx ON public.hauntehall_usage (player_id, event, created_at);

ALTER TABLE public.hauntehall_run_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hauntehall_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hauntehall_usage ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.hauntehall_run_tokens, public.hauntehall_feedback, public.hauntehall_usage
  FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.hauntehall_feedback_id_seq, public.hauntehall_usage_id_seq
  FROM anon, authenticated;
