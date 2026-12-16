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
const MONSTER_IDS = new Set(['stalker', 'brute', 'phantom', 'screamer', 'butcher', 'nightmare', 'warden']);
const STATE_MAX = 16000;
const REQUEST_MAX = 220000;
const LIMITS = {
  roomsPerHour: 8,
  joinsPerMinute: 12,
  eventsPer10s: 600,
  savesPerHour: 30,
  runsPerHour: 12,
  runsPerDay: 40,
  saveBytes: 200000,
};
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
const safeName = (v: unknown, fallback: string) => txt(v, 24).replace(/[^\w .\-!?]/g, '') || fallback;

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
  if (room.host_key === key) return { name: room.host_name, role: 'host' };
  const { data } = await db
    .from('hauntehall_players')
    .select('name, role')
    .eq('room_code', room.code)
    .eq('player_key', key)
    .maybeSingle();
  return data ?? null;
}

async function handle(action: string, body: any): Promise<Response> {
  if (action === 'health') {
    return json({ ok: true, service: 'hauntehall-api', version: 3, time: nowIso() });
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
    const already = players.some((p: any) => p.role === 'guest') ? await membership(room, key) : null;
    if (room.status !== 'lobby' && !already) return json({ error: 'This room already started.' }, 409);
    if (!already && players.length >= MAX_PLAYERS) return json({ error: 'Room is full.' }, 409);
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
    await db.from('hauntehall_players').update({ last_seen: nowIso() }).eq('room_code', code).eq('player_key', key);
    const after = clampInt(body.after, 0, 1e15);
    const { data: events, error } = await db
      .from('hauntehall_events')
      .select('id, name, player_key, kind, payload, created_at')
      .eq('room_code', code)
      .gt('id', after)
      .order('id', { ascending: true })
      .limit(60);
    if (error) throw error;
    return json({
      you: { id: publicId(key), ...me },
      room: roomOut(room),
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
    return json({ ok: true, room: roomOut(data) });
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
    const board = txt(body.board, 12);
    if (!BOARDS.has(board)) return json({ error: 'Unknown board.' }, 400);
    const nights = Number(body.nights);
    const score = Number(body.score);
    if (!Number.isInteger(nights) || nights < 1 || nights > 999) return json({ error: 'Nights must be a whole number from 1 to 999.' }, 400);
    if (!Number.isInteger(score) || score !== nights) return json({ error: 'Score must equal nights.' }, 400);
    const mode = txt(body.mode, 16) || 'solo';
    const mapId = txt(body.mapId, 32) || 'blackwood';
    const survivorId = txt(body.survivorId, 24) || null;
    const monsterId = txt(body.monsterId, 24) || null;
    if (!MODES.has(mode)) return json({ error: 'Bad game mode.' }, 400);
    if (!MAP_IDS.has(mapId)) return json({ error: 'Bad map.' }, 400);
    if (survivorId && !SURVIVOR_IDS.has(survivorId)) return json({ error: 'Bad survivor.' }, 400);
    if (survivorId === 'wayne' && !WAYNE_MODES.has(mode)) return json({ error: 'Wayne only plays solo or endless.' }, 400);
    if (monsterId && !MONSTER_IDS.has(monsterId)) return json({ error: 'Bad monster.' }, 400);
    const meta = body.meta && typeof body.meta === 'object' && !Array.isArray(body.meta) ? body.meta : {};
    if (JSON.stringify(meta).length > 1500) return json({ error: 'Run data is too large.' }, 413);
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

  if (action === 'run.board') {
    const board = txt(body.board, 12) || 'endless';
    if (!BOARDS.has(board)) return json({ error: 'Unknown board.' }, 400);
    const limit = clampInt(body.limit, 1, 25);
    let query = db
      .from('hauntehall_runs')
      .select('id, name, board, mode, map_id, survivor_id, monster_id, nights, score, created_at')
      .eq('board', board);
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
