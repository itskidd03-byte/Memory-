-- HAUNTE HALL — Nightfall API v5: lifetime research points on player accounts.
-- Only hauntehall_accounts is changed. Existing tables and functions stay untouched.
-- RLS stays on and anon/authenticated keep no grants: hauntehall-api uses the service role.

ALTER TABLE public.hauntehall_accounts
  ADD COLUMN IF NOT EXISTS research_total bigint NOT NULL DEFAULT 0 CHECK (research_total >= 0);

CREATE INDEX IF NOT EXISTS hauntehall_accounts_research_idx
  ON public.hauntehall_accounts (research_total DESC, cash_total DESC, created_at ASC);
