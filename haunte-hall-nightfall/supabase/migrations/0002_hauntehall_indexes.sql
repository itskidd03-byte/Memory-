-- HAUNTE HALL — Nightfall API v3 support indexes.
-- Only hauntehall_* objects are changed. Existing tables and functions stay untouched.

CREATE INDEX IF NOT EXISTS hauntehall_rooms_expires_idx ON public.hauntehall_rooms (expires_at);
CREATE INDEX IF NOT EXISTS hauntehall_rooms_host_created_idx ON public.hauntehall_rooms (host_key, created_at);
CREATE INDEX IF NOT EXISTS hauntehall_events_player_idx ON public.hauntehall_events (player_key, created_at);
CREATE INDEX IF NOT EXISTS hauntehall_runs_player_created_idx ON public.hauntehall_runs (player_key, created_at);
