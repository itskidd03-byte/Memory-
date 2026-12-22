-- HAUNTE HALL — API v6.1: exact Googol-scale totals for legacy accounts.
--
-- The old money/research board capped totals at 9e15 and stored them in
-- bigint columns. The game now earns past Googol, so these columns become
-- exact numeric and legacy (grandfathered) profiles can receive the player's
-- exact lifetime totals from account.sync. Verified profiles are never
-- changed by account.sync; they still grow only from validated runs.
--
-- Every statement is safe to run again.

-- Exact numeric totals for all accounts.
ALTER TABLE public.hauntehall_accounts
  ALTER COLUMN cash_total TYPE numeric USING cash_total::numeric,
  ALTER COLUMN research_total TYPE numeric USING research_total::numeric;

-- Exact-text view for account responses and the public account board.
DROP VIEW IF EXISTS public.hauntehall_accounts_text;
CREATE VIEW public.hauntehall_accounts_text WITH (security_invoker = true) AS
SELECT
  a.id,
  a.username,
  a.username_key,
  a.session_hash,
  a.session_expires_at,
  a.cash_total::text AS cash_text,
  a.research_total::text AS research_text,
  a.prestige,
  a.created_at,
  a.updated_at,
  a.cash_total AS cash_sort,
  a.research_total AS research_sort,
  a.prestige AS prestige_sort
FROM public.hauntehall_accounts a;

REVOKE ALL ON public.hauntehall_accounts_text FROM anon, authenticated;
GRANT SELECT ON public.hauntehall_accounts_text TO service_role;

-- Keep the higher exact totals and copy them to legacy leaderboard profiles.
CREATE OR REPLACE FUNCTION public.hauntehall_sync_legacy_totals(
  p_account bigint,
  p_cash numeric,
  p_research numeric,
  p_prestige integer
)
RETURNS TABLE(cash text, research text, prestige integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cash numeric := greatest(coalesce(p_cash, 0), 0);
  v_research numeric := greatest(coalesce(p_research, 0), 0);
  v_prestige integer := greatest(coalesce(p_prestige, 0), 0);
  v_row public.hauntehall_accounts%ROWTYPE;
BEGIN
  UPDATE public.hauntehall_accounts a
  SET cash_total = greatest(a.cash_total, v_cash),
      research_total = greatest(a.research_total, v_research),
      prestige = greatest(a.prestige, v_prestige),
      updated_at = now()
  WHERE a.id = p_account
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.hauntehall_profiles p
  SET cash = greatest(p.cash, v_row.cash_total),
      research = greatest(p.research, v_row.research_total),
      prestige = greatest(p.prestige, v_row.prestige),
      lifetime_currency = greatest(p.cash, v_row.cash_total) + p.scrap + p.gold + p.electric,
      updated_at = now()
  WHERE p.account_id = p_account AND p.legacy = true;

  RETURN QUERY SELECT v_row.cash_total::text, v_row.research_total::text, v_row.prestige;
END;
$$;

REVOKE ALL ON FUNCTION public.hauntehall_sync_legacy_totals(bigint, numeric, numeric, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hauntehall_sync_legacy_totals(bigint, numeric, numeric, integer) TO service_role;
