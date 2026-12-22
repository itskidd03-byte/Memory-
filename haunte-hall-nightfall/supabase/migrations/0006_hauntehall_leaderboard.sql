-- HAUNTE HALL — Nightfall API v6: real persistent global leaderboard.
--
-- Only hauntehall_* objects are added or changed. Existing tables (including
-- hauntehall_accounts) and functions stay untouched.
--
-- Trust model:
--  * hauntehall_profiles holds the ranked totals. New ranking growth comes ONLY
--    from hauntehall_credit_run(), called by the Edge Function after it checks
--    a per-run submission against elapsed wall-clock time (progress.submit).
--  * Existing accounts are seeded once as legacy = true with the totals they
--    already had on the old profile board (cash_total, research_total,
--    prestige). They are grandfathered so no current progression is lost.
--  * hauntehall_profile_ranks stores the last seen rank per category so the
--    game can show rank movement (up/down) without any client-side writes.
--  * hauntehall_sessions are server-issued run sessions for progress.submit.
--  * hauntehall_milestones stores leaderboard reward milestones.
--
-- RLS is on and anon/authenticated have no grants: hauntehall-api uses the
-- service role. Every statement is safe to run again.

-- ---- Ranked player profiles ----
CREATE TABLE IF NOT EXISTS public.hauntehall_profiles (
  account_id bigint PRIMARY KEY REFERENCES public.hauntehall_accounts(id) ON DELETE CASCADE,
  username text NOT NULL,
  character_id text NOT NULL DEFAULT 'mara',
  cash numeric NOT NULL DEFAULT 0 CHECK (cash >= 0),
  scrap numeric NOT NULL DEFAULT 0 CHECK (scrap >= 0),
  gold numeric NOT NULL DEFAULT 0 CHECK (gold >= 0),
  electric numeric NOT NULL DEFAULT 0 CHECK (electric >= 0),
  lifetime_currency numeric NOT NULL DEFAULT 0 CHECK (lifetime_currency >= 0),
  research numeric NOT NULL DEFAULT 0 CHECK (research >= 0),
  highest_night integer NOT NULL DEFAULT 0 CHECK (highest_night >= 0),
  monsters_killed bigint NOT NULL DEFAULT 0 CHECK (monsters_killed >= 0),
  bosses_killed bigint NOT NULL DEFAULT 0 CHECK (bosses_killed >= 0),
  play_seconds bigint NOT NULL DEFAULT 0 CHECK (play_seconds >= 0),
  prestige integer NOT NULL DEFAULT 0 CHECK (prestige >= 0),
  verified boolean NOT NULL DEFAULT false,
  legacy boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hauntehall_profiles_cash_idx ON public.hauntehall_profiles (cash DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_scrap_idx ON public.hauntehall_profiles (scrap DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_gold_idx ON public.hauntehall_profiles (gold DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_electric_idx ON public.hauntehall_profiles (electric DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_lifetime_idx ON public.hauntehall_profiles (lifetime_currency DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_research_idx ON public.hauntehall_profiles (research DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_night_idx ON public.hauntehall_profiles (highest_night DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_kills_idx ON public.hauntehall_profiles (monsters_killed DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_bosses_idx ON public.hauntehall_profiles (bosses_killed DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_playtime_idx ON public.hauntehall_profiles (play_seconds DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_prestige_idx ON public.hauntehall_profiles (prestige DESC);
CREATE INDEX IF NOT EXISTS hauntehall_profiles_username_idx ON public.hauntehall_profiles (lower(username));

ALTER TABLE public.hauntehall_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hauntehall_profiles FROM anon, authenticated;

-- ---- Text view: exact decimal strings for big numeric values ----
-- PostgREST returns numeric columns as JSON numbers, which lose precision
-- above 2^53. The view exposes them as text and keeps the numeric columns as
-- *_sort columns for indexing and ordering.
DROP VIEW IF EXISTS public.hauntehall_profiles_text;
CREATE VIEW public.hauntehall_profiles_text WITH (security_invoker = true) AS
SELECT
  p.account_id,
  p.username,
  p.character_id,
  p.cash::text AS cash,
  p.scrap::text AS scrap,
  p.gold::text AS gold,
  p.electric::text AS electric,
  p.lifetime_currency::text AS lifetime,
  p.research::text AS research,
  p.highest_night,
  p.monsters_killed,
  p.bosses_killed,
  p.play_seconds,
  p.prestige,
  p.verified,
  p.legacy,
  p.created_at,
  p.updated_at,
  p.cash AS cash_sort,
  p.scrap AS scrap_sort,
  p.gold AS gold_sort,
  p.electric AS electric_sort,
  p.lifetime_currency AS lifetime_sort,
  p.research AS research_sort,
  p.highest_night AS night_sort,
  p.monsters_killed AS kills_sort,
  p.bosses_killed AS bosses_sort,
  p.play_seconds AS playtime_sort,
  p.prestige AS prestige_sort,
  lower(p.username) AS username_lower
FROM public.hauntehall_profiles p;

REVOKE ALL ON public.hauntehall_profiles_text FROM anon, authenticated;
GRANT SELECT ON public.hauntehall_profiles_text TO service_role;

-- ---- Rank history for movement arrows ----
CREATE TABLE IF NOT EXISTS public.hauntehall_profile_ranks (
  account_id bigint NOT NULL REFERENCES public.hauntehall_accounts(id) ON DELETE CASCADE,
  category text NOT NULL,
  rank integer NOT NULL CHECK (rank >= 1),
  prev_rank integer,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, category)
);

ALTER TABLE public.hauntehall_profile_ranks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hauntehall_profile_ranks FROM anon, authenticated;

-- ---- Server-issued run sessions for validated progress ----
CREATE TABLE IF NOT EXISTS public.hauntehall_sessions (
  id uuid PRIMARY KEY,
  account_id bigint NOT NULL REFERENCES public.hauntehall_accounts(id) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'solo',
  map_id text NOT NULL DEFAULT 'blackwood',
  survivor_id text,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '6 hours',
  submitted_at timestamptz,
  status text NOT NULL DEFAULT 'open',
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS hauntehall_sessions_account_idx ON public.hauntehall_sessions (account_id, status);

ALTER TABLE public.hauntehall_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hauntehall_sessions FROM anon, authenticated;

-- ---- Leaderboard reward milestones ----
CREATE TABLE IF NOT EXISTS public.hauntehall_milestones (
  account_id bigint NOT NULL REFERENCES public.hauntehall_accounts(id) ON DELETE CASCADE,
  milestone_id text NOT NULL,
  category text,
  reward_echoes integer NOT NULL DEFAULT 0 CHECK (reward_echoes >= 0),
  earned_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  PRIMARY KEY (account_id, milestone_id)
);

ALTER TABLE public.hauntehall_milestones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hauntehall_milestones FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.hauntehall_profiles, public.hauntehall_profile_ranks,
  public.hauntehall_sessions, public.hauntehall_milestones TO service_role;

-- ---- Atomic, validated run credit (the only way ranked totals grow) ----
CREATE OR REPLACE FUNCTION public.hauntehall_credit_run(
  p_account bigint,
  p_username text,
  p_character text,
  p_cash numeric,
  p_scrap numeric,
  p_gold numeric,
  p_electric numeric,
  p_research numeric,
  p_night integer,
  p_kills bigint,
  p_bosses bigint,
  p_play bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_character text := coalesce(nullif(p_character, ''), 'mara');
  v_cash numeric := greatest(coalesce(p_cash, 0), 0);
  v_scrap numeric := greatest(coalesce(p_scrap, 0), 0);
  v_gold numeric := greatest(coalesce(p_gold, 0), 0);
  v_electric numeric := greatest(coalesce(p_electric, 0), 0);
  v_research numeric := greatest(coalesce(p_research, 0), 0);
  v_lifetime numeric := v_cash + v_scrap + v_gold + v_electric;
  v_night integer := greatest(coalesce(p_night, 0), 0);
  v_kills bigint := greatest(coalesce(p_kills, 0), 0);
  v_bosses bigint := greatest(coalesce(p_bosses, 0), 0);
  v_play bigint := greatest(coalesce(p_play, 0), 0);
  v_row public.hauntehall_profiles%ROWTYPE;
BEGIN
  INSERT INTO public.hauntehall_profiles (
    account_id, username, character_id, cash, scrap, gold, electric, lifetime_currency,
    research, highest_night, monsters_killed, bosses_killed, play_seconds, prestige,
    verified, legacy, created_at, updated_at
  )
  VALUES (
    p_account, p_username, v_character, v_cash, v_scrap, v_gold, v_electric, v_lifetime,
    v_research, v_night, v_kills, v_bosses, v_play, 0,
    true, false, now(), now()
  )
  ON CONFLICT (account_id) DO UPDATE SET
    username = excluded.username,
    character_id = excluded.character_id,
    cash = public.hauntehall_profiles.cash + excluded.cash,
    scrap = public.hauntehall_profiles.scrap + excluded.scrap,
    gold = public.hauntehall_profiles.gold + excluded.gold,
    electric = public.hauntehall_profiles.electric + excluded.electric,
    lifetime_currency = public.hauntehall_profiles.lifetime_currency + excluded.lifetime_currency,
    research = public.hauntehall_profiles.research + excluded.research,
    highest_night = greatest(public.hauntehall_profiles.highest_night, excluded.highest_night),
    monsters_killed = public.hauntehall_profiles.monsters_killed + excluded.monsters_killed,
    bosses_killed = public.hauntehall_profiles.bosses_killed + excluded.bosses_killed,
    play_seconds = public.hauntehall_profiles.play_seconds + excluded.play_seconds,
    verified = true,
    updated_at = now()
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'account_id', v_row.account_id,
    'username', v_row.username,
    'character_id', v_row.character_id,
    'cash', v_row.cash::text,
    'scrap', v_row.scrap::text,
    'gold', v_row.gold::text,
    'electric', v_row.electric::text,
    'lifetime_currency', v_row.lifetime_currency::text,
    'research', v_row.research::text,
    'highest_night', v_row.highest_night,
    'monsters_killed', v_row.monsters_killed,
    'bosses_killed', v_row.bosses_killed,
    'play_seconds', v_row.play_seconds,
    'prestige', v_row.prestige,
    'verified', v_row.verified,
    'legacy', v_row.legacy,
    'updated_at', v_row.updated_at
  );
END;
$$;

-- ---- Overall ranking: percentile points across the 10 ranked categories ----
-- Each category gives up to 1000 points scaled by rank position, for a
-- maximum of 10000 points. Overall is never stored: it is computed on read.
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

CREATE OR REPLACE FUNCTION public.hauntehall_overall_board(p_limit integer DEFAULT 100, p_offset integer DEFAULT 0)
RETURNS TABLE(account_id bigint, username text, character_id text, points integer, rnk bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH scored AS (
    SELECT s.account_id AS sid, round(s.points)::integer AS pts
    FROM public.hauntehall_overall_scores() AS s
  ),
  ranked AS (
    SELECT sc.sid AS aid, p.username AS uname, p.character_id AS cid, sc.pts AS pts,
           rank() OVER (ORDER BY sc.pts DESC, sc.sid ASC) AS rnk
    FROM scored sc
    JOIN public.hauntehall_profiles p ON p.account_id = sc.sid
  )
  SELECT r.aid AS account_id, r.uname AS username, r.cid AS character_id, r.pts AS points, r.rnk AS rnk
  FROM ranked r
  ORDER BY r.rnk ASC, r.aid ASC
  LIMIT greatest(1, least(100, coalesce(p_limit, 100)))
  OFFSET greatest(0, coalesce(p_offset, 0));
$$;

CREATE OR REPLACE FUNCTION public.hauntehall_overall_rank(p_account bigint)
RETURNS TABLE(rnk bigint, points integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH scored AS (
    SELECT s.account_id AS sid, round(s.points)::integer AS pts
    FROM public.hauntehall_overall_scores() AS s
  ),
  ranked AS (
    SELECT sc.sid AS aid, sc.pts AS pts, rank() OVER (ORDER BY sc.pts DESC, sc.sid ASC) AS rnk
    FROM scored sc
  )
  SELECT r.rnk AS rnk, r.pts AS points
  FROM ranked r
  WHERE r.aid = p_account;
$$;

REVOKE ALL ON FUNCTION public.hauntehall_credit_run(bigint, text, text, numeric, numeric, numeric, numeric, numeric, integer, bigint, bigint, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hauntehall_overall_scores() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hauntehall_overall_board(integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hauntehall_overall_rank(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hauntehall_credit_run(bigint, text, text, numeric, numeric, numeric, numeric, numeric, integer, bigint, bigint, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.hauntehall_overall_scores() TO service_role;
GRANT EXECUTE ON FUNCTION public.hauntehall_overall_board(integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.hauntehall_overall_rank(bigint) TO service_role;

-- ---- One-time seed of existing accounts as grandfathered legacy rows ----
-- Their old profile-board totals stay on the new board; all new ranking
-- growth comes only from verified runs. Existing accounts are never changed.
INSERT INTO public.hauntehall_profiles (
  account_id, username, character_id, cash, research, prestige, lifetime_currency, legacy, verified
)
SELECT a.id, a.username, 'mara', a.cash_total, a.research_total, a.prestige, a.cash_total, true, false
FROM public.hauntehall_accounts a
ON CONFLICT (account_id) DO NOTHING;
