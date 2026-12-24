-- HAUNTE HALL — research syncs the exact current balance.
--
-- account.sync now sends the player's current research balance. An old saved
-- value, including the old 9Qa cap, must not keep the board higher than the
-- number the player has now. Cash and prestige still keep the highest total.
-- Every statement is safe to run again.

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
  v_research numeric := CASE WHEN p_research IS NULL THEN NULL ELSE greatest(p_research, 0) END;
  v_prestige integer := greatest(coalesce(p_prestige, 0), 0);
  v_row public.hauntehall_accounts%ROWTYPE;
BEGIN
  UPDATE public.hauntehall_accounts a
  SET cash_total = greatest(a.cash_total, v_cash),
      research_total = coalesce(v_research, a.research_total),
      prestige = greatest(a.prestige, v_prestige),
      updated_at = now()
  WHERE a.id = p_account
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.hauntehall_profiles p
  SET cash = greatest(p.cash, v_row.cash_total),
      research = v_row.research_total,
      prestige = greatest(p.prestige, v_row.prestige),
      lifetime_currency = greatest(p.cash, v_row.cash_total) + p.scrap + p.gold + p.electric,
      updated_at = now()
  WHERE p.account_id = p_account AND p.legacy = true;

  RETURN QUERY SELECT v_row.cash_total::text, v_row.research_total::text, v_row.prestige;
END;
$$;

REVOKE ALL ON FUNCTION public.hauntehall_sync_legacy_totals(bigint, numeric, numeric, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hauntehall_sync_legacy_totals(bigint, numeric, numeric, integer) TO service_role;
