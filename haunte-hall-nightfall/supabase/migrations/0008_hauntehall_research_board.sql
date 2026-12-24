-- HAUNTE HALL — API v6.2: research on the global leaderboard.
--
-- Research is now a ranked category like cash. The profiles.research column
-- is already exact numeric (0006) and legacy account totals are updated from
-- account.sync with the higher exact value (0007). This migration only adds
-- research to the overall ranking: 11 ranked categories, maximum 11000 points.
--
-- Safe to run again.

CREATE OR REPLACE FUNCTION public.hauntehall_overall_scores()
RETURNS TABLE(account_id bigint, points numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH totals AS (
    SELECT greatest(count(*), 1)::numeric AS n FROM public.hauntehall_profiles
  ),
  ranked AS (
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.cash DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
    UNION ALL
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.scrap DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
    UNION ALL
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.gold DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
    UNION ALL
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.electric DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
    UNION ALL
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.lifetime_currency DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
    UNION ALL
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.research DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
    UNION ALL
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.highest_night DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
    UNION ALL
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.monsters_killed DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
    UNION ALL
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.bosses_killed DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
    UNION ALL
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.play_seconds DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
    UNION ALL
    SELECT p.account_id AS aid, rank() OVER (ORDER BY p.prestige DESC, p.account_id ASC) AS r FROM public.hauntehall_profiles p
  )
  SELECT rk.aid AS account_id,
         round(sum(1000::numeric * (t.n - rk.r::numeric + 1::numeric) / t.n))::numeric AS points
  FROM ranked rk
  CROSS JOIN totals t
  GROUP BY rk.aid;
$$;

REVOKE ALL ON FUNCTION public.hauntehall_overall_scores() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hauntehall_overall_scores() TO service_role;
