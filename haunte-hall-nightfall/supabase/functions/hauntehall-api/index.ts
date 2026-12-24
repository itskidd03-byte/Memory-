// HAUNTE HALL — Nightfall online API (standalone).
// Public endpoint: https://<project-ref>.supabase.co/functions/v1/hauntehall-api
// Only uses hauntehall_* tables. All table access happens here with the service
// role; RLS blocks direct anon access to the tables.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const db = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
);

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 4;
const BOARDS = new Set(['endless', 'daily']);
const STATUSES = new Set(['lobby', 'playing', 'ended']);
const EVENT_KINDS = new Set(['ping', 'msg', 'ready', 'input', 'cmd']);
const MAP_IDS = new Set(['blackwood', 'hollowcreek', 'ashwood', 'chapel']);
const MODES = new Set(['solo', 'endless', 'monster', 'daily']);
const WAYNE_MODES = new Set(['solo', 'endless']);
const SURVIVOR_IDS = new Set(['mara', 'ellis', 'ivo', 'sable', 'juno', 'theo', 'vera', 'bram', 'nia', 'kestrel', 'wayne', 'shawn', 'tiff', 'jess']);
const STANDARD_SURVIVOR_IDS = ['mara', 'ellis', 'ivo', 'sable', 'juno', 'theo', 'vera', 'bram', 'nia', 'kestrel'];
const MONSTER_IDS = new Set(['stalker', 'brute', 'phantom', 'screamer', 'butcher', 'nightmare', 'warden']);
const FEEDBACK_KINDS = new Set(['bug', 'idea', 'other']);
const USAGE_EVENTS = new Set(['open', 'run_start', 'run_end', 'error']);
const MIN_SECONDS_PER_NIGHT = 20;
const STATE_MAX = 16000;
const REQUEST_MAX = 220000;
const LIMITS = {
  roomsPerHour: 8,
  joinsPerMinute: 12,
  eventsPer10s: 600,
  savesPerHour: 30,
  runsPerHour: 12,
  runsPerDay: 40,
  runStartsPerHour: 60,
  feedbackPerHour: 10,
  statsPerHour: 240,
  accountsPerHour: 6,
  loginsPerMinute: 12,
  syncsPerMinute: 60,
  saveBytes: 200000,
};
const BLOCKED_WORDS = [
  'fuck', 'fucker', 'fucking', 'fucked', 'fuckface',
  'shit', 'shitty', 'bitch', 'bitching', 'cunt',
  'nigger', 'nigga', 'niggas', 'faggot', 'asshole', 'retard', 'retarded',
  'whore', 'slut', 'sluts', 'rape', 'rapist', 'kys', 'porn',
];
const LEET_MAP: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };
const rateHits = new Map<string, number[]>();

/** Simple per-isolate sliding-window limiter for hot paths. */
function rateLimited(scope: string, id: string, limit: number, windowMs: number) {
  const now = Date.now();
  const key = `${scope}:${id}`;
  const hits = (rateHits.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    rateHits.set(key, hits);
    return true;
  }
  hits.push(now);
  rateHits.set(key, hits);
  if (rateHits.size > 4000) {
    for (const [k, list] of rateHits) {
      if (!list.length || now - list[list.length - 1] > 600000) rateHits.delete(k);
    }
  }
  return false;
}

/** Stable public id for a player key. The key itself never leaves the server. */
function publicId(key: string) {
  const hash = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  };
  return `p${hash(2166136261)}${hash(3735928559)}`;
}

async function countSince(table: string, column: string, value: string, sinceIso: string) {
  const { count } = await db.from(table).select('id', { count: 'exact', head: true }).eq(column, value).gte('created_at', sinceIso);
  return count ?? 0;
}

async function cleanupExpiredRooms() {
  const { data } = await db.from('hauntehall_rooms').select('code').lt('expires_at', nowIso()).limit(50);
  const codes = (data ?? []).map((r: any) => r.code);
  if (!codes.length) return;
  await db.from('hauntehall_events').delete().in('room_code', codes);
  await db.from('hauntehall_players').delete().in('room_code', codes);
  await db.from('hauntehall_rooms').delete().in('code', codes);
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
const nowIso = () => new Date().toISOString();
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const playerKey = (v: unknown) => {
  const s = txt(v, 64);
  return /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : '';
};
const clampInt = (v: unknown, lo: number, hi: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo;
};
const makeCode = () =>
  Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
const cleanDisplay = (v: unknown, max = 24) => (typeof v === 'string'
  ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
  : '');
const safeName = (v: unknown, fallback: string) => cleanDisplay(v, 24).replace(/[^\w .\-!?]/g, '') || fallback;
function nameBlocked(v: unknown) {
  const raw = cleanDisplay(v, 80).toLowerCase();
  if (!raw) return false;
  const normalized = raw
    .replace(/[013457@$]/g, (c) => LEET_MAP[c] || c)
    .replace(/[^a-z]+/g, ' ')
    .trim();
  if (!normalized) return false;
  const words = normalized.split(/\s+/);
  return BLOCKED_WORDS.some((bad) => words.some((word) => word === bad || (bad.length >= 5 && word.includes(bad))));
}
const plainObject = (v: unknown): Record<string, unknown> | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;

// ---- Player accounts (username + password) and public cash/research/prestige board ----
const MAX_PRESTIGE_POINTS = 100_000;
const ACCOUNT_SESSION_DAYS = 30;
const USERNAME_RE = /^[A-Za-z0-9_.-]{3,20}$/;
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 72;
const PBKDF2_ITERATIONS = 120000;

const toHex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (bytes = 24) => {
  const arr = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
};
const sha256Hex = async (value: string) =>
  toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
async function passwordHash(password: string, saltHex: string) {
  const salt = new Uint8Array(saltHex.match(/../g)?.map((h) => parseInt(h, 16)) ?? []);
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, key, 256,
  );
  return toHex(bits);
}
function sameHash(a: string, b: string) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
const accountToken = (v: unknown) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return /^[0-9a-f]{64}$/i.test(s) ? s : '';
};
const ACCOUNT_TOTAL_DIGITS = 5000;
const MAX_SAFE_BIG = 9007199254740991n;
/** Exact account total: a JSON number while safe, else a plain digit string. */
function numOrText(v: unknown): number | string {
  const s = decimalString(v, ACCOUNT_TOTAL_DIGITS);
  if (s === null) return 0;
  const b = BigInt(s);
  return b <= MAX_SAFE_BIG ? Number(b) : s;
}
const accountOut = (row: any) => ({
  username: row.username,
  cash: numOrText(row.cash_text ?? row.cash_total),
  research: numOrText(row.research_text ?? row.research_total),
  prestige: Math.max(0, Number(row.prestige) || 0),
});
async function accountTextOut(row: any) {
  const { data, error } = await db
    .from('hauntehall_accounts_text')
    .select('username, cash_text, research_text, prestige')
    .eq('id', row.id)
    .maybeSingle();
  if (error) throw error;
  return accountOut(data || row);
}
const scorePoints = (v: unknown, max: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
async function accountFromToken(token: string) {
  if (!token) return null;
  const hash = await sha256Hex(token);
  const { data, error } = await db
    .from('hauntehall_accounts')
    .select('*')
    .eq('session_hash', hash)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (!data.session_expires_at || Date.parse(data.session_expires_at) <= Date.now()) return null;
  return data;
}
async function startAccountSession(accountId: number) {
  const token = randomHex(32);
  const hash = await sha256Hex(token);
  const expires = new Date(Date.now() + ACCOUNT_SESSION_DAYS * 24 * 3600 * 1000).toISOString();
  const { data, error } = await db
    .from('hauntehall_accounts')
    .update({ session_hash: hash, session_expires_at: expires, updated_at: nowIso() })
    .eq('id', accountId)
    .select('*')
    .single();
  if (error) throw error;
  return { token, row: data };
}
function parseRunFields(body: any): any {
  const board = txt(body.board, 12);
  if (!BOARDS.has(board)) return { error: 'Unknown board.' };
  const mode = txt(body.mode, 16) || 'solo';
  const mapId = txt(body.mapId, 32) || 'blackwood';
  const survivorId = txt(body.survivorId, 24) || null;
  const monsterId = txt(body.monsterId, 24) || null;
  if (!MODES.has(mode)) return { error: 'Bad game mode.' };
  if (!MAP_IDS.has(mapId)) return { error: 'Bad map.' };
  if (survivorId && !SURVIVOR_IDS.has(survivorId)) return { error: 'Bad survivor.' };
  if (survivorId === 'wayne' && !WAYNE_MODES.has(mode)) return { error: 'Wayne only plays solo or endless.' };
  if (monsterId && !MONSTER_IDS.has(monsterId)) return { error: 'Bad monster.' };
  return { board, mode, mapId, survivorId, monsterId };
}

function roomOut(r: any) {
  return {
    code: r.code,
    hostName: r.host_name,
    mode: r.mode,
    mapId: r.map_id,
    status: r.status,
    state: r.state ?? {},
    seq: r.seq,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
function playersOut(rows: any[]) {
  return rows.map((p, i) => ({
    id: publicId(p.player_key || ''),
    seat: i,
    name: p.name,
    role: p.role,
    joinedAt: p.joined_at,
    online: Date.now() - new Date(p.last_seen).getTime() < 20000,
  }));
}

async function findRoom(code: string) {
  const { data, error } = await db.from('hauntehall_rooms').select('*').eq('code', code).maybeSingle();
  if (error) throw error;
  return data;
}
async function listPlayers(code: string) {
  const { data, error } = await db
    .from('hauntehall_players')
    .select('player_key, name, role, joined_at, last_seen')
    .eq('room_code', code)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}
async function membership(room: any, key: string) {
  if (room.host_key === key) return { name: room.host_name, role: 'host', last_seen: null };
  const { data } = await db
    .from('hauntehall_players')
    .select('name, role, last_seen')
    .eq('room_code', room.code)
    .eq('player_key', key)
    .maybeSingle();
  return data ?? null;
}

/** Clean a guest stick input for the combined room.sync action. */
function cleanInputPayload(raw: any) {
  const p = plainObject(raw) || {};
  const axis = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(-1, Math.min(1, Math.round(n * 100) / 100)) : 0;
  };
  return { mx: axis(p.mx), mz: axis(p.mz), sp: (p.sp || p.sprint) ? 1 : 0 };
}

// ---- Global leaderboard (API v6): server-validated profiles ----
// The client never sends totals for ranking. Ranked totals grow only from
// per-run deltas in progress.submit, checked against elapsed wall-clock time.
const LEADERBOARD_CATEGORIES = ['overall', 'cash', 'scrap', 'gold', 'electric', 'lifetime', 'research', 'night', 'kills', 'bosses', 'playtime', 'prestige'];
const RANKED_CATEGORIES = ['cash', 'scrap', 'gold', 'electric', 'lifetime', 'research', 'night', 'kills', 'bosses', 'playtime', 'prestige'];
/** Category -> numeric base column used for ordering and rank counts. */
const CATEGORY_SORT_BASE: Record<string, string> = {
  cash: 'cash', scrap: 'scrap', gold: 'gold', electric: 'electric', lifetime: 'lifetime_currency', research: 'research',
  night: 'highest_night', kills: 'monsters_killed', bosses: 'bosses_killed', playtime: 'play_seconds', prestige: 'prestige',
};
/** Category -> exact text column in the hauntehall_profiles_text view. */
const CATEGORY_VIEW_FIELD: Record<string, string> = {
  cash: 'cash', scrap: 'scrap', gold: 'gold', electric: 'electric', lifetime: 'lifetime', research: 'research',
  night: 'highest_night', kills: 'monsters_killed', bosses: 'bosses_killed', playtime: 'play_seconds', prestige: 'prestige',
};
/** Category -> numeric sort column exposed by the hauntehall_profiles_text view. */
const CATEGORY_SORT_VIEW: Record<string, string> = {
  cash: 'cash_sort', scrap: 'scrap_sort', gold: 'gold_sort', electric: 'electric_sort', lifetime: 'lifetime_sort', research: 'research_sort',
  night: 'night_sort', kills: 'kills_sort', bosses: 'bosses_sort', playtime: 'playtime_sort', prestige: 'prestige_sort',
};
const PROFILE_TEXT_COLS = 'account_id, username, character_id, cash, scrap, gold, electric, lifetime, research, highest_night, monsters_killed, bosses_killed, play_seconds, prestige, verified, legacy, created_at, updated_at';
const MILESTONES = [
  { id: 'top100', label: 'Top 100 in any category', maxRank: 100, echoes: 500 },
  { id: 'top10', label: 'Top 10 in any category', maxRank: 10, echoes: 2500 },
  { id: 'top3', label: 'Top 3 in any category', maxRank: 3, echoes: 6000 },
  { id: 'rank1', label: 'Rank 1 in any category', maxRank: 1, echoes: 15000 },
];
const PRESTIGE_RESEARCH_COST = 10_000_000_000_000n;
const PROGRESS_MODES = new Set(['solo', 'endless', 'daily']);
const PROGRESS_LIMITS = { sessionsPerHour: 60, submitsPerHour: 60, leaderboardPerMinute: 120 };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Non-negative integer as a canonical decimal string, or null when invalid. */
function decimalString(v: unknown, maxDigits = 60): string | null {
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || !Number.isInteger(v) || v < 0 || v > Number.MAX_SAFE_INTEGER) return null;
    return BigInt(v).toString();
  }
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!/^\d+$/.test(s)) return null;
  const d = s.replace(/^0+/, '') || '0';
  if (d.length > maxDigits) return null;
  return d;
}

/** Exact text score for a view row and category. */
function categoryScore(row: any, category: string): string {
  const field = CATEGORY_VIEW_FIELD[category];
  if (!field) return '0';
  const v = row?.[field];
  return v === undefined || v === null ? '0' : String(v);
}

function profileTextOut(row: any) {
  return {
    username: row.username,
    character: row.character_id || 'mara',
    cash: String(row.cash ?? '0'),
    scrap: String(row.scrap ?? '0'),
    gold: String(row.gold ?? '0'),
    electric: String(row.electric ?? '0'),
    lifetime: String(row.lifetime ?? '0'),
    research: String(row.research ?? '0'),
    highestNight: Number(row.highest_night) || 0,
    monstersKilled: Number(row.monsters_killed) || 0,
    bossesKilled: Number(row.bosses_killed) || 0,
    playSeconds: Number(row.play_seconds) || 0,
    prestige: Number(row.prestige) || 0,
    verified: Boolean(row.verified),
    legacy: Boolean(row.legacy),
    updatedAt: row.updated_at,
  };
}

async function readProfileText(accountId: number) {
  const { data, error } = await db
    .from('hauntehall_profiles_text')
    .select(PROFILE_TEXT_COLS)
    .eq('account_id', accountId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

function entryOut(row: any, category: string, rank: number, movement: number | null, viewerId: number | null, scoreOverride: string | null = null) {
  return {
    rank,
    username: row.username,
    character: row.character_id || 'mara',
    score: scoreOverride !== null ? scoreOverride : categoryScore(row, category),
    verified: Boolean(row.verified),
    legacy: Boolean(row.legacy),
    movement: movement === null || movement === undefined ? null : Number(movement),
    you: viewerId !== null && Number(row.account_id) === Number(viewerId),
    stats: {
      cash: String(row.cash ?? '0'),
      scrap: String(row.scrap ?? '0'),
      gold: String(row.gold ?? '0'),
      electric: String(row.electric ?? '0'),
      lifetime: String(row.lifetime ?? '0'),
      research: String(row.research ?? '0'),
      highestNight: Number(row.highest_night) || 0,
      monstersKilled: Number(row.monsters_killed) || 0,
      bossesKilled: Number(row.bosses_killed) || 0,
      playSeconds: Number(row.play_seconds) || 0,
      prestige: Number(row.prestige) || 0,
    },
  };
}

/** Rank of one profile row in a category (view row with text values). */
async function rankForProfile(profile: any, category: string): Promise<{ rank: number; score: string } | null> {
  const accountId = Number(profile?.account_id);
  if (!accountId) return null;
  if (category === 'overall') {
    const { data, error } = await db.rpc('hauntehall_overall_rank', { p_account: accountId });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.rnk === null || row.rnk === undefined) return null;
    return { rank: Number(row.rnk), score: String(row.points ?? 0) };
  }
  const col = CATEGORY_SORT_BASE[category];
  if (!col) return null;
  const value = categoryScore(profile, category);
  const greater = await db.from('hauntehall_profiles').select('account_id', { count: 'exact', head: true }).gt(col, value);
  if (greater.error) throw greater.error;
  const earlier = await db.from('hauntehall_profiles').select('account_id', { count: 'exact', head: true }).eq(col, value).lt('account_id', accountId);
  if (earlier.error) throw earlier.error;
  return { rank: 1 + (greater.count ?? 0) + (earlier.count ?? 0), score: value };
}

/**
 * Load the stored rank for each listed account in one category, return the
 * movement (positive = moved up, negative = moved down, null = new/first
 * sighting) and store the changed ranks. Only changed rows are written.
 */
async function applyRankMovement(category: string, rows: Array<{ account_id: number; rank: number }>) {
  const movement = new Map<number, number | null>();
  const ids = rows.map((r) => Number(r.account_id));
  if (!ids.length) return movement;
  const { data: stored, error } = await db
    .from('hauntehall_profile_ranks')
    .select('account_id, category, rank, prev_rank')
    .eq('category', category)
    .in('account_id', ids);
  if (error) throw error;
  const byId = new Map((stored ?? []).map((r: any) => [Number(r.account_id), r]));
  const upserts: any[] = [];
  const at = nowIso();
  for (const row of rows) {
    const id = Number(row.account_id);
    const rank = Number(row.rank);
    const prev: any = byId.get(id);
    if (!prev) {
      movement.set(id, null);
      upserts.push({ account_id: id, category, rank, prev_rank: null, updated_at: at });
    } else if (Number(prev.rank) === rank) {
      movement.set(id, prev.prev_rank === null || prev.prev_rank === undefined ? null : Number(prev.prev_rank) - rank);
    } else {
      movement.set(id, Number(prev.rank) - rank);
      upserts.push({ account_id: id, category, rank, prev_rank: Number(prev.rank), updated_at: at });
    }
  }
  if (upserts.length) {
    const { error: upErr } = await db.from('hauntehall_profile_ranks').upsert(upserts, { onConflict: 'account_id,category' });
    if (upErr) throw upErr;
  }
  return movement;
}

/** Record any milestone reached at this rank. Missing rows only; never duplicates. */
async function refreshMilestones(accountId: number, category: string, rank: number) {
  if (!(rank > 0)) return;
  const hits = MILESTONES.filter((m) => rank <= m.maxRank);
  if (!hits.length) return;
  const { data: existing, error } = await db
    .from('hauntehall_milestones')
    .select('milestone_id')
    .eq('account_id', accountId);
  if (error) throw error;
  const have = new Set((existing ?? []).map((r: any) => r.milestone_id));
  const rows = hits.filter((m) => !have.has(m.id)).map((m) => ({
    account_id: accountId,
    milestone_id: m.id,
    category,
    reward_echoes: m.echoes,
  }));
  if (!rows.length) return;
  const { error: insErr } = await db.from('hauntehall_milestones').upsert(rows, { onConflict: 'account_id,milestone_id', ignoreDuplicates: true });
  if (insErr) throw insErr;
}

async function milestonesFor(accountId: number, currentCategory: string, currentRank: number) {
  const { data, error } = await db
    .from('hauntehall_milestones')
    .select('milestone_id, category, reward_echoes, earned_at, claimed_at')
    .eq('account_id', accountId);
  if (error) throw error;
  const byId = new Map((data ?? []).map((r: any) => [r.milestone_id, r]));
  let pendingRewards = 0;
  const milestones = MILESTONES.map((m) => {
    const row: any = byId.get(m.id);
    const earned = Boolean(row);
    const claimed = Boolean(row?.claimed_at);
    const reached = earned || (currentRank > 0 && currentRank <= m.maxRank);
    if (earned && !claimed) pendingRewards += Number(row.reward_echoes ?? m.echoes) || 0;
    return {
      id: m.id,
      label: m.label,
      maxRank: m.maxRank,
      echoes: m.echoes,
      reached,
      earned,
      claimed,
      category: row?.category ?? (reached ? currentCategory : null),
      earnedAt: row?.earned_at ?? null,
      claimedAt: row?.claimed_at ?? null,
    };
  });
  return { milestones, pendingRewards };
}

async function handle(action: string, body: any): Promise<Response> {
  if (action === 'health') {
    return json({ ok: true, service: 'hauntehall-api', version: 6, time: nowIso() });
  }

  if (action === 'usage') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
    const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { data: save } = await db.from('hauntehall_saves').select('updated_at').eq('player_key', key).maybeSingle();
    const { count: savesLastHour } = await db.from('hauntehall_saves').select('player_key', { count: 'exact', head: true }).eq('player_key', key).gte('updated_at', hourAgo);
    return json({
      ok: true,
      playerId: publicId(key),
      limits: LIMITS,
      usage: {
        roomsLastHour: await countSince('hauntehall_rooms', 'host_key', key, hourAgo),
        runsLastHour: await countSince('hauntehall_runs', 'player_key', key, hourAgo),
        runsLastDay: await countSince('hauntehall_runs', 'player_key', key, dayAgo),
        savesLastHour: savesLastHour ?? 0,
        hasCloudSave: Boolean(save),
      },
      serverTime: nowIso(),
    });
  }

  if (action === 'room.create') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    if (rateLimited('room.create', key, LIMITS.roomsPerHour, 3600 * 1000)) {
      return json({ error: 'Too many rooms. Wait a few minutes and try again.' }, 429);
    }
    const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
    if ((await countSince('hauntehall_rooms', 'host_key', key, hourAgo)) >= LIMITS.roomsPerHour) {
      return json({ error: 'Too many rooms. Wait a few minutes and try again.' }, 429);
    }
    if (nameBlocked(body.name)) return json({ error: 'Pick a different name.' }, 400);
    const name = safeName(body.name, 'Host');
    const mapId = txt(body.mapId, 32) || 'blackwood';
    const mode = txt(body.mode, 16) || 'solo';
    if (!MAP_IDS.has(mapId) || !MODES.has(mode)) return json({ error: 'Bad map or mode.' }, 400);
    await cleanupExpiredRooms();
    let code = '';
    for (let i = 0; i < 6; i++) {
      const candidate = makeCode();
      const { data } = await db.from('hauntehall_rooms').select('code').eq('code', candidate).maybeSingle();
      if (!data) { code = candidate; break; }
    }
    if (!code) return json({ error: 'Could not make a room code. Try again.' }, 503);
    const { data: room, error } = await db
      .from('hauntehall_rooms')
      .insert({ code, host_key: key, host_name: name, map_id: mapId, mode })
      .select('*')
      .single();
    if (error) throw error;
    await db.from('hauntehall_players').insert({ room_code: code, player_key: key, name, role: 'host' });
    return json({ you: { id: publicId(key), name, role: 'host' }, room: roomOut(room), players: playersOut(await listPlayers(code)) });
  }

  if (action === 'room.join') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    if (rateLimited('room.join', key, LIMITS.joinsPerMinute, 60 * 1000)) {
      return json({ error: 'Too many join tries. Wait a minute and try again.' }, 429);
    }
    const code = txt(body.code, 8).toUpperCase();
    if (code.length !== 6) return json({ error: 'Enter a 6-letter room code.' }, 400);
    await cleanupExpiredRooms();
    const room = await findRoom(code);
    if (!room) return json({ error: 'Room not found.' }, 404);
    const players = await listPlayers(code);
    // The host key must never be inserted as a guest row: that overwrites the host player row.
    if (room.host_key === key) {
      return json({ error: 'You are the host of this room. Open the invite link in another browser or device.' }, 409);
    }
    const me = await membership(room, key);
    const already = me && me.role === 'guest' ? me : null;
    // New guests can drop in while a match is running. Ended rooms are closed.
    if (room.status === 'ended' && !already) return json({ error: 'This room already ended.' }, 409);
    if (!already && players.length >= MAX_PLAYERS) return json({ error: 'Room is full.' }, 409);
    if (nameBlocked(body.name)) return json({ error: 'Pick a different name.' }, 400);
    const name = safeName(body.name, 'Guest');
    const { error } = await db.from('hauntehall_players').upsert(
      { room_code: code, player_key: key, name, role: 'guest', last_seen: nowIso() },
      { onConflict: 'room_code,player_key' },
    );
    if (error) throw error;
    const { error: touchErr } = await db
      .from('hauntehall_rooms')
      .update({ updated_at: nowIso() })
      .eq('code', code);
    if (touchErr) throw touchErr;
    return json({ you: { id: publicId(key), name, role: 'guest' }, room: roomOut(room), players: playersOut(await listPlayers(code)) });
  }

  if (action === 'room.poll') {
    const key = playerKey(body.playerKey);
    const code = txt(body.code, 8).toUpperCase();
    const room = await findRoom(code);
    if (!room) return json({ error: 'Room closed.' }, 404);
    const me = await membership(room, key);
    if (!me) return json({ error: 'You are not in this room.' }, 403);
    // Presence only needs to refresh every few seconds. Polls stay read-only most of the time.
    const seenAt = me.last_seen ? new Date(me.last_seen).getTime() : 0;
    if (Date.now() - seenAt > 8000) {
      await db.from('hauntehall_players').update({ last_seen: nowIso() }).eq('room_code', code).eq('player_key', key);
    }
    const after = clampInt(body.after, 0, 1e15);
    const { data: events, error } = await db
      .from('hauntehall_events')
      .select('id, name, player_key, kind, payload, created_at')
      .eq('room_code', code)
      .gt('id', after)
      .order('id', { ascending: true })
      .limit(60);
    if (error) throw error;
    const out: any = roomOut(room);
    // Skip sending the big match state when the client already has this sequence.
    if (body.noState || (body.seq !== undefined && Number(body.seq) === Number(room.seq))) delete out.state;
    return json({
      you: { id: publicId(key), name: me.name, role: me.role },
      room: out,
      players: playersOut(await listPlayers(code)),
      events: (events ?? []).map((e: any) => ({
        id: e.id,
        playerId: publicId(e.player_key || ''),
        name: e.name,
        kind: e.kind,
        payload: e.payload ?? {},
        mine: e.player_key === key,
        createdAt: e.created_at,
      })),
      serverTime: nowIso(),
    });
  }

  // Combined live co-op step: the host sends its state and receives guest inputs,
  // a guest sends its stick input and receives the newest state, all in one request.
  if (action === 'room.sync') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    const code = txt(body.code, 8).toUpperCase();
    const room = await findRoom(code);
    if (!room) return json({ error: 'Room closed.' }, 404);
    const isHost = room.host_key === key;
    let me: any = isHost ? { name: room.host_name, role: 'host', last_seen: null } : await membership(room, key);
    if (!me) return json({ error: 'You are not in this room.' }, 403);
    if (rateLimited('room.sync', `${code}:${key}`, 400, 10 * 1000)) {
      return json({ error: 'Too many sync calls. Slow down.' }, 429);
    }
    const now = nowIso();
    let seq = Number(room.seq || 0);
    let roomState = room.state;
    let status = room.status;
    const updates: Record<string, unknown> = {};
    if (isHost && plainObject(body.state)) {
      const encoded = JSON.stringify(body.state);
      if (encoded.length > STATE_MAX) return json({ error: 'State is too large.' }, 413);
      updates.state = body.state;
      updates.seq = seq + 1;
      roomState = body.state;
      seq += 1;
    }
    if (isHost && body.status !== undefined) {
      const nextStatus = txt(body.status, 8);
      if (STATUSES.has(nextStatus)) { updates.status = nextStatus; status = nextStatus; }
    }
    if (Object.keys(updates).length) {
      updates.updated_at = now;
      updates.expires_at = new Date(Date.now() + 6 * 3600 * 1000).toISOString();
      const { error } = await db.from('hauntehall_rooms').update(updates).eq('code', code);
      if (error) throw error;
    }
    if (!isHost && plainObject(body.input)) {
      const payload = cleanInputPayload(body.input);
      const { error: delErr } = await db
        .from('hauntehall_events')
        .delete()
        .eq('room_code', code)
        .eq('player_key', key)
        .eq('kind', 'input');
      if (delErr) throw delErr;
      const { error: insErr } = await db
        .from('hauntehall_events')
        .insert({ room_code: code, player_key: key, name: me.name, kind: 'input', payload });
      if (insErr) throw insErr;
    }
    if (!isHost) {
      const seenAt = me.last_seen ? new Date(me.last_seen).getTime() : 0;
      if (Date.now() - seenAt > 8000) {
        await db.from('hauntehall_players').update({ last_seen: now }).eq('room_code', code).eq('player_key', key);
      }
    }
    const after = clampInt(body.after, 0, 1e15);
    const [eventsRes, playersRes] = await Promise.all([
      db.from('hauntehall_events').select('id, name, player_key, kind, payload, created_at')
        .eq('room_code', code).gt('id', after).order('id', { ascending: true }).limit(60),
      db.from('hauntehall_players').select('player_key, name, role, joined_at, last_seen')
        .eq('room_code', code).order('joined_at', { ascending: true }),
    ]);
    if (eventsRes.error) throw eventsRes.error;
    if (playersRes.error) throw playersRes.error;
    const out: any = {
      code: room.code, hostName: room.host_name, mode: room.mode, mapId: room.map_id,
      status, seq, createdAt: room.created_at, updatedAt: now,
    };
    if (!isHost && Number(body.seq) !== seq) out.state = roomState;
    return json({
      ok: true,
      you: { id: publicId(key), name: me.name, role: me.role || 'guest' },
      room: out,
      players: playersOut(playersRes.data ?? []),
      events: (eventsRes.data ?? []).map((e: any) => ({
        id: e.id,
        playerId: publicId(e.player_key || ''),
        name: e.name,
        kind: e.kind,
        payload: e.payload ?? {},
        mine: e.player_key === key,
        createdAt: e.created_at,
      })),
      serverTime: nowIso(),
    });
  }

  if (action === 'room.update') {
    const key = playerKey(body.playerKey);
    const code = txt(body.code, 8).toUpperCase();
    const room = await findRoom(code);
    if (!room) return json({ error: 'Room closed.' }, 404);
    if (room.host_key !== key) return json({ error: 'Only the host can change the room.' }, 403);
    const patch: Record<string, unknown> = { updated_at: nowIso(), expires_at: new Date(Date.now() + 6 * 3600 * 1000).toISOString() };
    if (body.status !== undefined) {
      const status = txt(body.status, 8);
      if (!STATUSES.has(status)) return json({ error: 'Bad room status.' }, 400);
      patch.status = status;
    }
    if (body.state !== undefined) {
      if (!body.state || typeof body.state !== 'object' || Array.isArray(body.state)) {
        return json({ error: 'Bad state.' }, 400);
      }
      const encoded = JSON.stringify(body.state);
      if (encoded.length > STATE_MAX) return json({ error: 'State is too large.' }, 413);
      patch.state = body.state;
      patch.seq = Number(room.seq || 0) + 1;
    }
    const { data, error } = await db.from('hauntehall_rooms').update(patch).eq('code', code).select('*').single();
    if (error) throw error;
    const out: any = roomOut(data);
    // The host already has the state it just sent. Do not echo it back.
    delete out.state;
    return json({ ok: true, room: out });
  }

  if (action === 'room.event') {
    const key = playerKey(body.playerKey);
    const code = txt(body.code, 8).toUpperCase();
    const room = await findRoom(code);
    if (!room) return json({ error: 'Room closed.' }, 404);
    const me = await membership(room, key);
    if (!me) return json({ error: 'You are not in this room.' }, 403);
    if (rateLimited('room.event', `${code}:${key}`, LIMITS.eventsPer10s, 10 * 1000)) {
      return json({ error: 'Too many events. Slow down.' }, 429);
    }
    const kind = txt(body.kind, 8);
    if (!EVENT_KINDS.has(kind)) return json({ error: 'Bad event kind.' }, 400);
    const rawPayload = body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload) ? body.payload : {};
    const payload: Record<string, unknown> = {};
    let fields = 0;
    for (const [k, v] of Object.entries(rawPayload)) {
      if (fields >= 12) break;
      if (!/^[A-Za-z0-9_]{1,24}$/.test(k)) continue;
      if (typeof v === 'string') { payload[k] = v.trim().slice(0, k === 'text' ? 90 : 120); fields++; }
      else if (typeof v === 'number' && Number.isFinite(v)) { payload[k] = v; fields++; }
      else if (typeof v === 'boolean') { payload[k] = v; fields++; }
    }
    if (JSON.stringify(payload).length > 400) return json({ error: 'Event is too large.' }, 413);
    // Move input replaces the player's last input so the table stays small and the host
    // always reads the newest stick direction. Discrete commands stay as events.
    if (kind === 'input') {
      await db
        .from('hauntehall_events')
        .delete()
        .eq('room_code', code)
        .eq('player_key', key)
        .eq('kind', 'input');
    }
    const { data, error } = await db
      .from('hauntehall_events')
      .insert({ room_code: code, player_key: key, name: me.name, kind, payload })
      .select('id')
      .single();
    if (error) throw error;
    return json({ ok: true, id: data.id });
  }

  if (action === 'room.leave') {
    const key = playerKey(body.playerKey);
    const code = txt(body.code, 8).toUpperCase();
    const room = await findRoom(code);
    if (!room) return json({ ok: true, closed: true });
    if (room.host_key === key) {
      // In the lobby the oldest guest becomes host so the room stays open.
      if (room.status === 'lobby') {
        const { data: guests, error: guestErr } = await db
          .from('hauntehall_players')
          .select('player_key, name')
          .eq('room_code', code)
          .neq('player_key', key)
          .eq('role', 'guest')
          .order('joined_at', { ascending: true })
          .limit(1);
        if (guestErr) throw guestErr;
        const nextHost = guests?.[0];
        if (nextHost) {
          const { error: promoteErr } = await db
            .from('hauntehall_rooms')
            .update({ host_key: nextHost.player_key, host_name: nextHost.name, updated_at: nowIso() })
            .eq('code', code)
            .eq('host_key', key);
          if (promoteErr) throw promoteErr;
          await db.from('hauntehall_players').update({ role: 'host' }).eq('room_code', code).eq('player_key', nextHost.player_key);
          await db.from('hauntehall_players').delete().eq('room_code', code).eq('player_key', key);
          return json({ ok: true, closed: false, newHost: true });
        }
      }
      await db.from('hauntehall_rooms').delete().eq('code', code).eq('host_key', key);
      return json({ ok: true, closed: true });
    }
    await db.from('hauntehall_events').delete().eq('room_code', code).eq('player_key', key);
    await db.from('hauntehall_players').delete().eq('room_code', code).eq('player_key', key);
    return json({ ok: true, closed: false });
  }

  if (action === 'save.put') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    if (rateLimited('save.put', key, LIMITS.savesPerHour, 3600 * 1000)) {
      return json({ error: 'Too many uploads. Wait a few minutes and try again.' }, 429);
    }
    const profile = body.profile;
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return json({ error: 'Bad save data.' }, 400);
    const encoded = JSON.stringify(profile);
    if (encoded.length > 200000) return json({ error: 'Save is too large (200 KB max).' }, 413);
    const { data, error } = await db
      .from('hauntehall_saves')
      .upsert({ player_key: key, profile, updated_at: nowIso() }, { onConflict: 'player_key' })
      .select('updated_at')
      .single();
    if (error) throw error;
    return json({ ok: true, updatedAt: data.updated_at, bytes: encoded.length });
  }

  if (action === 'save.get') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    const { data, error } = await db
      .from('hauntehall_saves')
      .select('profile, updated_at')
      .eq('player_key', key)
      .maybeSingle();
    if (error) throw error;
    if (!data) return json({ ok: true, save: null });
    return json({ ok: true, save: { profile: data.profile, updatedAt: data.updated_at } });
  }

  if (action === 'save.delete') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    const { data, error } = await db.from('hauntehall_saves').delete().eq('player_key', key).select('player_key');
    if (error) throw error;
    return json({ ok: true, deleted: (data ?? []).length > 0 });
  }

  if (action === 'account.register') {
    const username = cleanDisplay(body.username, 32);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!USERNAME_RE.test(username)) {
      return json({ error: 'Username must be 3-20 letters, numbers, _ . or -.' }, 400);
    }
    if (nameBlocked(username)) return json({ error: 'Pick a different username.' }, 400);
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
      return json({ error: `Password must be ${PASSWORD_MIN}-${PASSWORD_MAX} characters.` }, 400);
    }
    const usernameKey = username.toLowerCase();
    if (rateLimited('account.register', usernameKey, LIMITS.accountsPerHour, 3600 * 1000)) {
      return json({ error: 'Too many sign-up tries. Wait a few minutes and try again.' }, 429);
    }
    const { data: existing, error: existingErr } = await db
      .from('hauntehall_accounts')
      .select('id')
      .eq('username_key', usernameKey)
      .maybeSingle();
    if (existingErr) throw existingErr;
    if (existing) return json({ error: 'That username is taken.' }, 409);
    const salt = randomHex(16);
    const hash = await passwordHash(password, salt);
    const { data: row, error } = await db
      .from('hauntehall_accounts')
      .insert({
        username,
        username_key: usernameKey,
        password_hash: hash,
        password_salt: salt,
        cash_total: decimalString(body.cash ?? 0, ACCOUNT_TOTAL_DIGITS) ?? '0',
        research_total: decimalString(body.research ?? 0, ACCOUNT_TOTAL_DIGITS) ?? '0',
        prestige: scorePoints(body.prestige, MAX_PRESTIGE_POINTS),
      })
      .select('*')
      .single();
    if (error) {
      if ((error as any).code === '23505') return json({ error: 'That username is taken.' }, 409);
      throw error;
    }
    const session = await startAccountSession(row.id);
    return json({
      ok: true,
      token: session.token,
      account: await accountTextOut(session.row),
      expiresAt: session.row.session_expires_at,
    });
  }

  if (action === 'account.login') {
    const username = cleanDisplay(body.username, 32);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password) return json({ error: 'Enter your username and password.' }, 400);
    const usernameKey = username.toLowerCase();
    if (rateLimited('account.login', usernameKey, LIMITS.loginsPerMinute, 60 * 1000)) {
      return json({ error: 'Too many login tries. Wait a minute and try again.' }, 429);
    }
    const { data: row, error } = await db
      .from('hauntehall_accounts')
      .select('*')
      .eq('username_key', usernameKey)
      .maybeSingle();
    if (error) throw error;
    if (!row) return json({ error: 'Wrong username or password.' }, 401);
    const hash = await passwordHash(password, row.password_salt);
    if (!sameHash(hash, row.password_hash)) {
      return json({ error: 'Wrong username or password.' }, 401);
    }
    const session = await startAccountSession(row.id);
    return json({
      ok: true,
      token: session.token,
      account: await accountTextOut(session.row),
      expiresAt: session.row.session_expires_at,
    });
  }

  if (action === 'account.me') {
    const token = accountToken(body.token);
    const row = await accountFromToken(token);
    if (!row) return json({ error: 'Login expired. Log in again.' }, 401);
    return json({ ok: true, account: await accountTextOut(row) });
  }

  if (action === 'account.sync') {
    const token = accountToken(body.token);
    if (!token) return json({ error: 'Log in first.' }, 401);
    const row = await accountFromToken(token);
    if (!row) return json({ error: 'Login expired. Log in again.' }, 401);
    if (rateLimited('account.sync', String(row.id), LIMITS.syncsPerMinute, 60 * 1000)) {
      return json({ error: 'Too many score updates. Slow down.' }, 429);
    }
    const cash = decimalString(body.cash ?? 0, ACCOUNT_TOTAL_DIGITS) ?? '0';
    // Research is the exact current balance. Missing research keeps the stored total.
    const research = body.research === undefined || body.research === null
      ? null
      : (decimalString(body.research, ACCOUNT_TOTAL_DIGITS) ?? '0');
    const prestige = scorePoints(body.prestige, MAX_PRESTIGE_POINTS);
    const { error } = await db.rpc('hauntehall_sync_legacy_totals', {
      p_account: row.id, p_cash: cash, p_research: research, p_prestige: prestige,
    });
    if (error) throw error;
    const { data: fresh } = await db.from('hauntehall_accounts').select('*').eq('id', row.id).maybeSingle();
    return json({ ok: true, account: await accountTextOut(fresh ?? row) });
  }

  if (action === 'account.logout') {
    const token = accountToken(body.token);
    if (!token) return json({ ok: true });
    const hash = await sha256Hex(token);
    const { error } = await db
      .from('hauntehall_accounts')
      .update({ session_hash: null, session_expires_at: null })
      .eq('session_hash', hash);
    if (error) throw error;
    return json({ ok: true });
  }

  if (action === 'account.delete') {
    const token = accountToken(body.token);
    const row = await accountFromToken(token);
    if (!row) return json({ error: 'Login expired. Log in again.' }, 401);
    const password = typeof body.password === 'string' ? body.password : '';
    const hash = await passwordHash(password, row.password_salt);
    if (!sameHash(hash, row.password_hash)) {
      return json({ error: 'Wrong username or password.' }, 401);
    }
    const { error } = await db.from('hauntehall_accounts').delete().eq('id', row.id);
    if (error) throw error;
    return json({ ok: true, deleted: true });
  }

  if (action === 'account.board') {
    const sortRaw = txt(body.sort, 10);
    const sort = sortRaw === 'prestige' ? 'prestige' : sortRaw === 'research' ? 'research' : 'cash';
    const limit = body.limit === undefined ? 10 : clampInt(body.limit, 1, 25);
    let query = db
      .from('hauntehall_accounts_text')
      .select('username, cash_text, research_text, prestige, cash_sort, research_sort, prestige_sort');
    if (sort === 'prestige') {
      query = query.order('prestige_sort', { ascending: false }).order('cash_sort', { ascending: false }).order('research_sort', { ascending: false });
    } else if (sort === 'research') {
      query = query.order('research_sort', { ascending: false }).order('cash_sort', { ascending: false }).order('prestige_sort', { ascending: false });
    } else {
      query = query.order('cash_sort', { ascending: false }).order('research_sort', { ascending: false }).order('prestige_sort', { ascending: false });
    }
    const { data, error } = await query.order('created_at', { ascending: true }).limit(limit);
    if (error) throw error;
    return json({
      ok: true,
      sort,
      accounts: (data ?? []).map((r: any, i: number) => ({
        rank: i + 1,
        username: r.username,
        cash: numOrText(r.cash_text),
        research: numOrText(r.research_text),
        prestige: Math.max(0, Number(r.prestige) || 0),
      })),
    });
  }

  // ---- Global leaderboard: validated progress, boards and rewards ----
  if (action === 'progress.start') {
    const row = await accountFromToken(accountToken(body.token));
    if (!row) return json({ error: 'Login expired. Log in again.' }, 401);
    const mode = txt(body.mode, 16) || 'solo';
    const mapId = txt(body.mapId, 32) || 'blackwood';
    const survivorId = txt(body.survivorId, 24) || null;
    const character = txt(body.character, 24) || survivorId || 'mara';
    if (!PROGRESS_MODES.has(mode)) return json({ error: 'Bad game mode.' }, 400);
    if (!MAP_IDS.has(mapId)) return json({ error: 'Bad map.' }, 400);
    if (survivorId && !SURVIVOR_IDS.has(survivorId)) return json({ error: 'Bad survivor.' }, 400);
    if (!SURVIVOR_IDS.has(character)) return json({ error: 'Bad survivor.' }, 400);
    if (rateLimited('progress.start', String(row.id), PROGRESS_LIMITS.sessionsPerHour, 3600 * 1000)) {
      return json({ error: 'Too many runs. Wait a few minutes and try again.' }, 429);
    }
    const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
    const { count, error: countErr } = await db
      .from('hauntehall_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', row.id)
      .gte('started_at', hourAgo);
    if (countErr) throw countErr;
    if ((count ?? 0) >= PROGRESS_LIMITS.sessionsPerHour) {
      return json({ error: 'Too many runs. Wait a few minutes and try again.' }, 429);
    }
    const now = nowIso();
    await db.from('hauntehall_sessions').update({ status: 'expired' }).eq('account_id', row.id).eq('status', 'open').lt('expires_at', now);
    const id = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 6 * 3600 * 1000).toISOString();
    const { error } = await db.from('hauntehall_sessions').insert({
      id,
      account_id: row.id,
      mode,
      map_id: mapId,
      survivor_id: survivorId || character,
      started_at: now,
      expires_at: expiresAt,
      status: 'open',
    });
    if (error) throw error;
    return json({ ok: true, sessionId: id, startedAt: now, expiresAt, minSecondsPerNight: MIN_SECONDS_PER_NIGHT });
  }

  if (action === 'progress.submit') {
    const row = await accountFromToken(accountToken(body.token));
    if (!row) return json({ error: 'Login expired. Log in again.' }, 401);
    if (rateLimited('progress.submit', String(row.id), PROGRESS_LIMITS.submitsPerHour, 3600 * 1000)) {
      return json({ error: 'Too many score updates. Slow down.' }, 429);
    }
    const sessionId = txt(body.sessionId, 64);
    if (!UUID_RE.test(sessionId)) return json({ error: 'Run session not found. Start the run first.' }, 400);
    const { data: session, error: sessErr } = await db
      .from('hauntehall_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('account_id', row.id)
      .maybeSingle();
    if (sessErr) throw sessErr;
    if (!session) return json({ error: 'Run session not found. Start the run first.' }, 404);
    if (session.status !== 'open') return json({ error: 'That run was already posted.' }, 409);
    if (Date.parse(session.expires_at) <= Date.now()) return json({ error: 'This run token has expired. Start a new run.' }, 400);
    const mode = txt(body.mode, 16) || 'solo';
    const mapId = txt(body.mapId, 32) || 'blackwood';
    const survivorId = txt(body.survivorId, 24) || null;
    const same = (a: unknown, b: unknown) => String(a ?? '') === String(b ?? '');
    if (!same(session.mode, mode) || !same(session.map_id, mapId) ||
        (survivorId && session.survivor_id && !same(session.survivor_id, survivorId))) {
      return json({ error: 'Run data does not match the run start.' }, 400);
    }
    const character = txt(body.character, 24) || session.survivor_id || survivorId || 'mara';
    if (!SURVIVOR_IDS.has(character)) return json({ error: 'Bad survivor.' }, 400);
    const nights = clampInt(body.nights, 0, 10000);
    const kills = clampInt(body.kills, 0, 1_000_000_000);
    const bossKills = clampInt(body.bossKills, 0, 1_000_000);
    const playSeconds = clampInt(body.playSeconds, 0, 86400);
    const cash = decimalString(body.cash ?? '0', 60);
    const scrap = decimalString(body.scrap ?? '0', 60);
    const gold = decimalString(body.gold ?? '0', 60);
    const electric = decimalString(body.electric ?? '0', 60);
    const research = decimalString(body.research ?? '0', 60);
    if (cash === null || scrap === null || gold === null || electric === null || research === null) {
      return json({ error: 'Bad run data.' }, 400);
    }
    // Wall-clock bounds: a run can only claim what its elapsed time allows.
    const elapsed = Math.max(0, (Date.now() - Date.parse(session.started_at)) / 1000);
    const caps: Record<string, bigint> = {
      nights: BigInt(Math.min(10000, 1 + Math.floor(elapsed / MIN_SECONDS_PER_NIGHT))),
      playSeconds: BigInt(Math.ceil(elapsed) + 5),
      kills: BigInt(5 + Math.floor(elapsed * 2)),
      bossKills: BigInt(1 + Math.floor(elapsed / 15)),
      cash: BigInt(5000 + Math.floor(elapsed * 25000)),
      scrap: BigInt(500 + Math.floor(elapsed * 500)),
      gold: BigInt(100 + Math.floor(elapsed * 250)),
      electric: BigInt(100 + Math.floor(elapsed * 500)),
      research: BigInt(100 + Math.floor(elapsed * 250)),
    };
    const claimed: Record<string, bigint> = {
      nights: BigInt(nights),
      playSeconds: BigInt(playSeconds),
      kills: BigInt(kills),
      bossKills: BigInt(bossKills),
      cash: BigInt(cash),
      scrap: BigInt(scrap),
      gold: BigInt(gold),
      electric: BigInt(electric),
      research: BigInt(research),
    };
    const reasons = Object.keys(caps).filter((k) => claimed[k] > caps[k]);
    if (reasons.length) {
      // Invalid run: it stays out of the competitive totals.
      const { error: flagErr } = await db
        .from('hauntehall_sessions')
        .update({ status: 'flagged', submitted_at: nowIso(), detail: { reasons } })
        .eq('id', sessionId)
        .eq('status', 'open');
      if (flagErr) throw flagErr;
      return json({ ok: true, verified: false, flagged: true, reasons, credited: null });
    }
    const lifetime = (BigInt(cash) + BigInt(scrap) + BigInt(gold) + BigInt(electric)).toString();
    const { error: creditErr } = await db.rpc('hauntehall_credit_run', {
      p_account: row.id,
      p_username: row.username,
      p_character: character,
      p_cash: cash,
      p_scrap: scrap,
      p_gold: gold,
      p_electric: electric,
      p_research: research,
      p_night: nights,
      p_kills: kills,
      p_bosses: bossKills,
      p_play: playSeconds,
    });
    if (creditErr) throw creditErr;
    const { error: accErr } = await db
      .from('hauntehall_sessions')
      .update({ status: 'accepted', submitted_at: nowIso(), detail: { nights, kills, bossKills, playSeconds, cash, scrap, gold, electric, research } })
      .eq('id', sessionId)
      .eq('status', 'open');
    if (accErr) throw accErr;
    const fresh = await readProfileText(row.id);
    if (fresh) {
      for (const cat of RANKED_CATEGORIES) {
        const r = await rankForProfile(fresh, cat);
        if (r) await refreshMilestones(row.id, cat, r.rank);
      }
    }
    return json({
      ok: true,
      verified: true,
      flagged: false,
      reasons: [],
      credited: { cash, scrap, gold, electric, lifetime, research, nights, kills, bossKills, playSeconds },
      profile: fresh ? profileTextOut(fresh) : null,
      session: { id: sessionId, status: 'accepted' },
    });
  }

  if (action === 'progress.prestige') {
    const row = await accountFromToken(accountToken(body.token));
    if (!row) return json({ error: 'Login expired. Log in again.' }, 401);
    const prestige = clampInt(body.prestige, 0, 1_000_000);
    const profile = await readProfileText(row.id);
    if (!profile) return json({ error: 'No verified runs yet.' }, 404);
    if (prestige <= Number(profile.prestige || 0)) {
      return json({ ok: true, verified: false, profile: profileTextOut(profile) });
    }
    // Each prestige level needs PRESTIGE_RESEARCH_COST of lifetime research.
    const research = BigInt(decimalString(profile.research, 200) ?? '0');
    if (BigInt(prestige) * PRESTIGE_RESEARCH_COST > research) {
      return json({ ok: true, verified: false, reason: 'Not enough lifetime research for that prestige.', profile: profileTextOut(profile) });
    }
    const { error: upErr } = await db.from('hauntehall_profiles').update({ prestige, updated_at: nowIso() }).eq('account_id', row.id);
    if (upErr) throw upErr;
    const next = await readProfileText(row.id);
    if (next) {
      const r = await rankForProfile(next, 'prestige');
      if (r) await refreshMilestones(row.id, 'prestige', r.rank);
    }
    return json({ ok: true, verified: true, profile: next ? profileTextOut(next) : null });
  }

  if (action === 'leaderboard.get') {
    const category = txt(body.category, 24) || 'overall';
    if (!LEADERBOARD_CATEGORIES.includes(category)) return json({ error: 'Unknown leaderboard category.' }, 400);
    const limit = clampInt(body.limit === undefined ? 100 : body.limit, 1, 100);
    let viewer: any = null;
    const viewerToken = accountToken(body.token);
    if (viewerToken) {
      try { viewer = await accountFromToken(viewerToken); } catch { viewer = null; }
    }
    const viewerId: number | null = viewer ? Number(viewer.id) : null;
    if (rateLimited('leaderboard.get', viewerId ? `a${viewerId}` : 'anon', PROGRESS_LIMITS.leaderboardPerMinute, 60 * 1000)) {
      return json({ error: 'Too many leaderboard refreshes. Slow down.' }, 429);
    }
    const totalRes = await db.from('hauntehall_profiles').select('account_id', { count: 'exact', head: true });
    if (totalRes.error) throw totalRes.error;
    const total = totalRes.count ?? 0;
    let entries: any[] = [];

    if (category === 'overall') {
      const { data: board, error: boardErr } = await db.rpc('hauntehall_overall_board', { p_limit: limit, p_offset: 0 });
      if (boardErr) throw boardErr;
      const rows = Array.isArray(board) ? board : [];
      const ids = rows.map((r: any) => Number(r.account_id));
      const byId = new Map<number, any>();
      if (ids.length) {
        const { data: profs, error: pErr } = await db.from('hauntehall_profiles_text').select(PROFILE_TEXT_COLS).in('account_id', ids);
        if (pErr) throw pErr;
        for (const p of profs ?? []) byId.set(Number((p as any).account_id), p);
      }
      const moved = await applyRankMovement('overall', rows.map((r: any) => ({ account_id: Number(r.account_id), rank: Number(r.rnk) })));
      entries = rows.map((r: any) => {
        const id = Number(r.account_id);
        const prof = byId.get(id) || {
          account_id: id, username: r.username, character_id: r.character_id,
          cash: '0', scrap: '0', gold: '0', electric: '0', lifetime: '0', research: '0',
          highest_night: 0, monsters_killed: 0, bosses_killed: 0, play_seconds: 0, prestige: 0,
          verified: false, legacy: false,
        };
        return entryOut(prof, 'overall', Number(r.rnk), moved.get(id) ?? null, viewerId, String(r.points ?? '0'));
      });
    } else {
      const sortCol = CATEGORY_SORT_VIEW[category];
      const { data, error } = await db
        .from('hauntehall_profiles_text')
        .select(PROFILE_TEXT_COLS)
        .order(sortCol, { ascending: false })
        .order('account_id', { ascending: true })
        .limit(limit);
      if (error) throw error;
      const rows = data ?? [];
      const moved = await applyRankMovement(category, rows.map((r: any, i: number) => ({ account_id: Number(r.account_id), rank: i + 1 })));
      entries = rows.map((r: any, i: number) => entryOut(r, category, i + 1, moved.get(Number(r.account_id)) ?? null, viewerId));
    }

    let me: any = null;
    if (viewerId) {
      const vProfile = await readProfileText(viewerId);
      if (vProfile) {
        const r = await rankForProfile(vProfile, category);
        if (r) {
          let movement: number | null = null;
          const inTop = entries.find((e) => e.you);
          if (inTop) {
            movement = inTop.movement;
          } else {
            const moved = await applyRankMovement(category, [{ account_id: viewerId, rank: r.rank }]);
            movement = moved.get(viewerId) ?? null;
          }
          await refreshMilestones(viewerId, category, r.rank);
          const ms = await milestonesFor(viewerId, category, r.rank);
          const entry = entryOut(vProfile, category, r.rank, movement, viewerId, category === 'overall' ? r.score : null);
          me = { ...entry, milestones: ms.milestones, pendingRewards: ms.pendingRewards };
        }
      }
    }

    let searchResults: any[] = [];
    const q = cleanDisplay(body.search, 24).toLowerCase().replace(/[%_\\]/g, ' ').trim();
    if (q.length >= 1) {
      const sortCol = category === 'overall' ? 'lifetime_sort' : CATEGORY_SORT_VIEW[category];
      const { data: found, error: sErr } = await db
        .from('hauntehall_profiles_text')
        .select(PROFILE_TEXT_COLS)
        .ilike('username_lower', `%${q}%`)
        .order(sortCol, { ascending: false })
        .order('account_id', { ascending: true })
        .limit(10);
      if (sErr) throw sErr;
      const rows = found ?? [];
      const scored = await Promise.all(rows.map(async (r: any) => ({ row: r, rk: await rankForProfile(r, category) })));
      const ok = scored.filter((x) => x.rk);
      const moved = await applyRankMovement(category, ok.map((x) => ({ account_id: Number(x.row.account_id), rank: x.rk!.rank })));
      searchResults = ok.map((x) => entryOut(x.row, category, x.rk!.rank, moved.get(Number(x.row.account_id)) ?? null, viewerId, category === 'overall' ? x.rk!.score : null));
    }

    return json({
      ok: true,
      category,
      updatedAt: nowIso(),
      total,
      top: entries,
      featured: entries.slice(0, 10),
      me,
      searchResults,
    });
  }

  if (action === 'leaderboard.claim') {
    const row = await accountFromToken(accountToken(body.token));
    if (!row) return json({ error: 'Login expired. Log in again.' }, 401);
    const id = txt(body.id, 24);
    const def = MILESTONES.find((m) => m.id === id);
    if (!def) return json({ error: 'Unknown reward.' }, 400);
    const { data: ms, error: msErr } = await db
      .from('hauntehall_milestones')
      .select('milestone_id, reward_echoes, claimed_at')
      .eq('account_id', row.id)
      .eq('milestone_id', id)
      .maybeSingle();
    if (msErr) throw msErr;
    if (!ms) return json({ error: 'Reach this milestone first.' }, 404);
    if (ms.claimed_at) return json({ error: 'Reward already claimed.' }, 409);
    const { data: claimed, error: upErr } = await db
      .from('hauntehall_milestones')
      .update({ claimed_at: nowIso() })
      .eq('account_id', row.id)
      .eq('milestone_id', id)
      .is('claimed_at', null)
      .select('milestone_id')
      .maybeSingle();
    if (upErr) throw upErr;
    if (!claimed) return json({ error: 'Reward already claimed.' }, 409);
    return json({ ok: true, id, echoes: Number(ms.reward_echoes) || def.echoes });
  }

  if (action === 'run.start') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    if (rateLimited('run.start', key, LIMITS.runStartsPerHour, 3600 * 1000)) {
      return json({ error: 'Too many runs. Wait a few minutes and try again.' }, 429);
    }
    const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
    if ((await countSince('hauntehall_run_tokens', 'player_key', key, hourAgo)) >= LIMITS.runStartsPerHour) {
      return json({ error: 'Too many runs. Wait a few minutes and try again.' }, 429);
    }
    const fields = parseRunFields(body);
    if (fields.error) return json({ error: fields.error }, 400);
    // Drop old unused tokens so the table stays small.
    await db.from('hauntehall_run_tokens').delete().lt('expires_at', nowIso());
    const token = crypto.randomUUID();
    const issuedAt = nowIso();
    const expiresAt = new Date(Date.now() + 6 * 3600 * 1000).toISOString();
    const { error } = await db.from('hauntehall_run_tokens').insert({
      token,
      player_key: key,
      board: fields.board,
      mode: fields.mode,
      map_id: fields.mapId,
      survivor_id: fields.survivorId,
      monster_id: fields.monsterId,
      issued_at: issuedAt,
      expires_at: expiresAt,
    });
    if (error) throw error;
    return json({ ok: true, token, minSecondsPerNight: MIN_SECONDS_PER_NIGHT, issuedAt });
  }

  if (action === 'run.submit') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    if (rateLimited('run.submit', key, LIMITS.runsPerHour, 3600 * 1000)) {
      return json({ error: 'Too many runs. Wait a few minutes and try again.' }, 429);
    }
    const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
    const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    if ((await countSince('hauntehall_runs', 'player_key', key, hourAgo)) >= LIMITS.runsPerHour ||
        (await countSince('hauntehall_runs', 'player_key', key, dayAgo)) >= LIMITS.runsPerDay) {
      return json({ error: 'Too many runs. Wait a few minutes and try again.' }, 429);
    }
    const fields = parseRunFields(body);
    if (fields.error) return json({ error: fields.error }, 400);
    const { board, mode, mapId, survivorId, monsterId } = fields;
    const nights = Number(body.nights);
    const score = Number(body.score);
    if (!Number.isInteger(nights) || nights < 1 || nights > 999) return json({ error: 'Nights must be a whole number from 1 to 999.' }, 400);
    if (!Number.isInteger(score) || score !== nights) return json({ error: 'Score must equal nights.' }, 400);
    if (nameBlocked(body.name)) return json({ error: 'Pick a different name.' }, 400);
    const meta = body.meta && typeof body.meta === 'object' && !Array.isArray(body.meta) ? body.meta : {};
    if (JSON.stringify(meta).length > 1500) return json({ error: 'Run data is too large.' }, 413);
    const runToken = txt(body.runToken, 64);
    if (!runToken || !/^[0-9a-f-]{36}$/i.test(runToken)) return json({ error: 'Missing run token. Start a run first.' }, 400);
    const { data: tokenRow, error: tokenErr } = await db
      .from('hauntehall_run_tokens')
      .select('token, player_key, board, mode, map_id, survivor_id, monster_id, issued_at, expires_at, used_at')
      .eq('token', runToken)
      .eq('player_key', key)
      .maybeSingle();
    if (tokenErr) throw tokenErr;
    if (!tokenRow) return json({ error: 'Missing run token. Start a run first.' }, 400);
    if (tokenRow.used_at) return json({ error: 'That run was already posted.' }, 409);
    if (Date.parse(tokenRow.expires_at) <= Date.now()) return json({ error: 'This run token has expired. Start a new run.' }, 400);
    const same = (a: unknown, b: unknown) => String(a ?? '') === String(b ?? '');
    if (!same(tokenRow.board, board) || !same(tokenRow.mode, mode) || !same(tokenRow.map_id, mapId) ||
        !same(tokenRow.survivor_id, survivorId) || !same(tokenRow.monster_id, monsterId)) {
      return json({ error: 'Run data does not match the run start.' }, 400);
    }
    const elapsedSec = Math.max(0, (Date.now() - Date.parse(tokenRow.issued_at)) / 1000);
    const maxNights = Math.min(999, 1 + Math.floor(elapsedSec / MIN_SECONDS_PER_NIGHT));
    if (nights > maxNights) return json({ error: 'Run ended too fast for that many nights.' }, 400);
    const { data: claimed, error: claimErr } = await db
      .from('hauntehall_run_tokens')
      .update({ used_at: nowIso() })
      .eq('token', runToken)
      .is('used_at', null)
      .select('token')
      .maybeSingle();
    if (claimErr) throw claimErr;
    if (!claimed) return json({ error: 'That run was already posted.' }, 409);
    const row = {
      player_key: key,
      name: safeName(body.name, 'Survivor'),
      board,
      mode,
      map_id: mapId,
      survivor_id: survivorId,
      monster_id: monsterId,
      nights,
      score: nights,
      meta,
    };
    const { data, error } = await db.from('hauntehall_runs').insert(row).select('id').single();
    if (error) throw error;
    return json({ ok: true, id: data.id });
  }

  if (action === 'run.delete') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    const id = clampInt(body.id, 0, 1e15);
    if (!id) return json({ error: 'Missing run id.' }, 400);
    const { data, error } = await db.from('hauntehall_runs').delete().eq('id', id).eq('player_key', key).select('id');
    if (error) throw error;
    return json({ ok: true, deleted: (data ?? []).length > 0 });
  }

  if (action === 'feedback.submit') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    if (rateLimited('feedback.submit', key, LIMITS.feedbackPerHour, 3600 * 1000)) {
      return json({ error: 'Too many feedback messages. Wait a few minutes and try again.' }, 429);
    }
    const kind = txt(body.kind, 12) || 'other';
    if (!FEEDBACK_KINDS.has(kind)) return json({ error: 'Bad feedback kind.' }, 400);
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (rawText.length < 3) return json({ error: 'Write a short message first.' }, 400);
    if (rawText.length > 2000) return json({ error: 'Feedback is too long.' }, 413);
    if (body.name !== undefined && nameBlocked(body.name)) return json({ error: 'Pick a different name.' }, 400);
    const name = safeName(body.name, '');
    let details: Record<string, unknown> = {};
    if (body.details !== undefined) {
      const obj = plainObject(body.details);
      if (!obj) return json({ error: 'Bad details.' }, 400);
      details = obj;
    }
    if (JSON.stringify(details).length > 6000) return json({ error: 'Details are too large.' }, 413);
    const appVersion = txt(body.appVersion, 32) || null;
    const platform = txt(body.platform, 100) || null;
    const { data, error } = await db.from('hauntehall_feedback').insert({
      player_id: publicId(key),
      name,
      kind,
      message: rawText.slice(0, 2000),
      details,
      app_version: appVersion,
      platform,
    }).select('id').single();
    if (error) throw error;
    return json({ ok: true, id: data.id });
  }

  if (action === 'stats.submit') {
    const key = playerKey(body.playerKey);
    if (!key) return json({ error: 'Missing player key.' }, 400);
    if (!Array.isArray(body.events) || body.events.length < 1) return json({ error: 'No usage events.' }, 400);
    if (body.events.length > 20) return json({ error: 'Too many usage events.' }, 413);
    const appVersion = txt(body.appVersion, 32) || null;
    const platform = txt(body.platform, 100) || null;
    const playerId = publicId(key);
    const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
    if ((await countSince('hauntehall_usage', 'player_id', playerId, hourAgo)) + body.events.length > LIMITS.statsPerHour) {
      return json({ error: 'Too many usage events. Slow down.' }, 429);
    }
    const rows: Array<Record<string, unknown>> = [];
    for (const raw of body.events) {
      const ev = plainObject(raw);
      if (!ev) return json({ error: 'Bad usage event.' }, 400);
      const name = txt(ev.name, 24);
      if (!USAGE_EVENTS.has(name)) return json({ error: 'Bad usage event.' }, 400);
      const detail = ev.detail === undefined ? {} : plainObject(ev.detail);
      if (!detail) return json({ error: 'Bad usage detail.' }, 400);
      if (JSON.stringify(detail).length > 600) return json({ error: 'Usage detail is too large.' }, 413);
      rows.push({
        player_id: playerId,
        app_version: appVersion,
        platform,
        event: name,
        detail,
      });
    }
    const { data, error } = await db.from('hauntehall_usage').insert(rows).select('id');
    if (error) throw error;
    return json({ ok: true, stored: data?.length ?? rows.length });
  }

  if (action === 'run.board') {
    const board = txt(body.board, 12) || 'endless';
    if (!BOARDS.has(board)) return json({ error: 'Unknown board.' }, 400);
    const filter = txt(body.filter, 24) || 'all';
    if (filter !== 'all' && filter !== 'standard' && !SURVIVOR_IDS.has(filter)) {
      return json({ error: 'Bad board filter.' }, 400);
    }
    const limit = clampInt(body.limit, 1, 25);
    let query = db
      .from('hauntehall_runs')
      .select('id, name, board, mode, map_id, survivor_id, monster_id, nights, score, created_at')
      .eq('board', board);
    if (filter === 'standard') query = query.in('survivor_id', STANDARD_SURVIVOR_IDS);
    else if (filter !== 'all') query = query.eq('survivor_id', filter);
    if (board === 'daily') {
      const day = new Date();
      day.setUTCHours(0, 0, 0, 0);
      query = query.gte('created_at', day.toISOString());
    }
    const { data, error } = await query.order('score', { ascending: false }).order('created_at', { ascending: true }).limit(limit);
    if (error) throw error;
    return json({
      ok: true,
      board,
      filter,
      runs: (data ?? []).map((r: any) => ({
        id: r.id,
        name: r.name,
        board: r.board,
        mode: r.mode,
        mapId: r.map_id,
        survivorId: r.survivor_id,
        monsterId: r.monster_id,
        nights: r.nights,
        score: r.score,
        createdAt: r.created_at,
      })),
    });
  }

  return json({ error: 'Unknown action.' }, 404);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'GET' && req.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405);
  try {
    const url = new URL(req.url);
    let action = url.searchParams.get('action') ?? '';
    let body: any = {};
    if (req.method === 'POST') {
      const raw = await req.text();
      if (raw.length > REQUEST_MAX) return json({ error: 'Request is too large.' }, 413);
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          return json({ error: 'Body must be JSON.' }, 400);
        }
      }
      if (body && typeof body === 'object' && typeof body.action === 'string') action = body.action;
    }
    if (req.method === 'GET' && !action) action = 'health';
    return await handle(action.trim(), body && typeof body === 'object' ? body : {});
  } catch (err) {
    console.error('hauntehall-api error', err);
    return json({ error: 'Server error. Try again.' }, 500);
  }
});
