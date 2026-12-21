-- HAUNTE HALL — Nightfall API v5 player accounts and public score board.
-- Only hauntehall_* objects are added. Existing tables and functions stay untouched.
-- Passwords are stored as PBKDF2-SHA256 hashes with a random salt; session tokens
-- are stored as SHA-256 hashes. RLS is on and anon/authenticated have no grants:
-- hauntehall-api uses the service role.

CREATE TABLE IF NOT EXISTS public.hauntehall_accounts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username text NOT NULL,
  username_key text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  password_salt text NOT NULL,
  session_hash text,
  session_expires_at timestamptz,
  cash_total bigint NOT NULL DEFAULT 0 CHECK (cash_total >= 0),
  prestige integer NOT NULL DEFAULT 0 CHECK (prestige >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hauntehall_accounts_session_idx
  ON public.hauntehall_accounts (session_hash);
CREATE INDEX IF NOT EXISTS hauntehall_accounts_cash_idx
  ON public.hauntehall_accounts (cash_total DESC, prestige DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS hauntehall_accounts_prestige_idx
  ON public.hauntehall_accounts (prestige DESC, cash_total DESC, created_at ASC);

ALTER TABLE public.hauntehall_accounts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.hauntehall_accounts FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.hauntehall_accounts_id_seq FROM anon, authenticated;
