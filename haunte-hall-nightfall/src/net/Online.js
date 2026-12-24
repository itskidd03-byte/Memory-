/**
 * Online.js — client for the stand-alone Haunte Hall online API.
 * API: Supabase Edge Function `hauntehall-api` (public, no secret in the client).
 * Covers real co-op rooms (host runs the dorm, each guest controls their own
 * survivor), cloud saves and leaderboards.
 * Every call fails soft when offline; the rest of the game keeps working.
 */
import { SURVIVORS, MONSTERS, STRUCTURES } from '../data/content.js';
import { Big } from '../core/BigNum.js';

export const DEFAULT_API = 'https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api';
export const PUBLIC_SITE = 'https://itskidd03-byte.github.io/Memory-/';
const KEY_SLOT = 'hauntehall.player.v1';
const NAME_SLOT = 'hauntehall.playername.v1';
const ROOM_SLOT = 'hauntehall.room.v1';
const HOST_SLOT = 'hauntehall.hostroom.v1';
const TAB_KEY_SLOT = 'hauntehall.tabkey.v1';
const ACCOUNT_SLOT = 'hauntehall.account.v1';
const RUN_QUEUE_SLOT = 'hauntehall.runqueue.v1';
const RUN_QUEUE_MAX = 25;

/** Plain non-negative digit string (max `maxDigits` digits) for validated run payloads. */
function plainDigits(v, maxDigits = 60) {
  try {
    if (v === null || v === undefined || v === '') return '0';
    const b = Big.from(v);
    if (b.sign <= 0) return '0';
    const s = b.floor().toString();
    if (!/^\d+$/.test(s)) return '0';
    const trimmed = s.replace(/^0+(?=\d)/, '');
    return trimmed.length > maxDigits ? trimmed.slice(0, maxDigits) : trimmed;
  } catch { return '0'; }
}

/** Exact lifetime total for accounts: a number while safe, else a plain digit string. */
function exactTotal(v) {
  try {
    if (v === null || v === undefined || v === '') return 0;
    const b = Big.from(v);
    if (b.sign <= 0) return 0;
    const f = b.floor();
    if (Big.compare(f, Big.from(9007199254740991)) <= 0) return f.toNumber();
    const s = f.toString();
    return /^\d+$/.test(s) && s.length <= 5000 ? s : 0;
  } catch { return 0; }
}

function plainCount(v, max = 1000000000) {
  const n = Math.floor(Number(v) || 0);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, n);
}

function cleanRunName(v) {
  const s = String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  return s || 'Survivor';
}
const POLL_EVERY = 1.5;
const COOP_POLL_EVERY = 0.3;
const PUBLISH_EVERY = 1.25;
const COOP_PUBLISH_EVERY = 0.3;
const COOP_SYNC_EVERY = 0.2;
const INPUT_EVERY = 0.18;
export const STATE_LIMIT = 15000;

export const SURVIVOR_IDS = SURVIVORS.map((s) => s.id);
export const MONSTER_IDS = MONSTERS.map((m) => m.id);
export const STRUCT_IDS = Object.keys(STRUCTURES);

export function makePlayerKey() {
  try {
    if (globalThis.crypto?.randomUUID) return `hh-${globalThis.crypto.randomUUID()}`;
  } catch { /* use the fallback below */ }
  const rnd = () => Math.random().toString(36).slice(2, 10);
  return `hh-${Date.now().toString(36)}-${rnd()}${rnd()}`;
}

export function cleanCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

/** A player key can be shown as a backup code and typed on another device. */
export function cleanBackupCode(code) {
  const s = String(code || '').trim();
  return /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : '';
}

/** Read a room code from an invite URL. */
export function roomFromSearch(search = '') {
  try {
    return cleanCode(new URLSearchParams(search).get('room'));
  } catch {
    return '';
  }
}

/** Build a link that opens the game with the room code filled in. */
export function buildInviteLink(code, loc = globalThis.location) {
  const c = cleanCode(code);
  if (c.length !== 6) return '';
  try {
    const native = Boolean(globalThis.Capacitor?.isNativePlatform?.());
    const host = loc?.hostname || '';
    const proto = loc?.protocol || '';
    const local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    if (!native && !local && (proto === 'http:' || proto === 'https:')) {
      const path = loc?.pathname ? loc.pathname.replace(/\/?$/, '/') : '';
      const base = loc?.origin && path
        ? `${loc.origin}${path}`
        : new URL(import.meta.env?.BASE_URL || '/', loc.href).href;
      return `${base}?room=${c}`;
    }
  } catch { /* use the public site below */ }
  return `${PUBLIC_SITE}?room=${c}`;
}

const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const pct = (hp, max) => Math.max(0, Math.min(100, Math.round(((Number(hp) || 0) / (Number(max) || 1)) * 100)));
const flags = (s) => (s?.sleeping ? 1 : 0) | (s?.hidden ? 2 : 0) | (s?.alive === false ? 4 : 0);
const idxOf = (list, id) => {
  const i = list.indexOf(id);
  return i >= 0 ? i : 0;
};

/**
 * Live snapshot of the host match for the guest view. The host owns the
 * simulation; this snapshot carries everything the guest needs to draw the
 * same dorm and keep the second survivor in sync. Fits the API state limit.
 */
export function buildCoopSnapshot(game) {
  const p = game?.player;
  const partners = Array.isArray(game?.coopPlayers)
    ? game.coopPlayers
    : (game?.coopPlayer ? [game.coopPlayer] : []);
  const room = game?.playerRoom;
  const res = game?.resources || {};
  const rooms = [];
  const structs = [];
  const world = game?.world;
  if (world?.rooms) {
    for (const r of world.rooms) {
      const owner = r.owner === 'player' ? 2 : r.owner === 'bot' ? 1 : 0;
      rooms.push([
        r.index, owner, Math.round(r.door.hp), Math.round(r.door.maxHp),
        r.door.level || 1, r.door.broken ? 1 : 0, r.expanded ? 1 : 0,
        Number(r.expandLevel) || (r.expanded ? 1 : 0), r.ownerDead ? 1 : 0, r.door.diamond ? 1 : 0
      ]);
      for (const s of r.structures || []) {
        if (s.dead) continue;
        const slotIdx = r.slots.indexOf(s.slot);
        if (slotIdx < 0) continue;
        structs.push([
          r.index, slotIdx, idxOf(STRUCT_IDS, s.kind), s.level || 1,
          s.built ? 1 : 0, pct(s.hp, s.maxHp),
          game.time < (s.disabledUntil || 0) ? 1 : 0,
          s.on ? 1 : 0
        ]);
      }
    }
  }
  const monsters = [];
  for (const m of game?.monsters || []) {
    if (!m.alive || m.isClone) continue;
    monsters.push([idxOf(MONSTER_IDS, m.def?.id || m.modelDef?.id), r1(m.x), r1(m.z), r1(m.facing), pct(m.hp, m.maxHp)]);
  }
  const bots = [];
  for (const b of game?.aiSurvivors || []) {
    bots.push([idxOf(SURVIVOR_IDS, b.def?.id), r1(b.x), r1(b.z), r1(b.facing), b.alive ? 1 : 0]);
  }
  const scrapTaken = [];
  for (let i = 0; i < (world?.scrap || []).length; i++) {
    if (world.scrap[i].taken) scrapTaken.push(i);
  }

  const guests = partners.map((gp, i) => ({
    id: gp.coopId || `guest-${i}`,
    name: gp.name || 'Guest',
    survivorId: gp.def?.id || '',
    x: r1(gp.x), z: r1(gp.z), facing: r2(gp.facing), hp: Math.round(gp.hp), maxHp: Math.round(gp.maxHp || 100),
    sleeping: Boolean(gp.sleeping), hidden: Boolean(gp.hidden), alive: gp.alive !== false,
    down: Math.ceil(gp.downIn || 0)
  }));
  const reward = game?.lastCoopReward;
  const snap = {
    v: 3,
    mapId: game?.mapDef?.id || '',
    mode: game?.mode || 'solo',
    endless: Boolean(game?.endless),
    daily: game?.daily?.date || null,
    night: game?.night || 1,
    maxNights: game?.maxNights || 1,
    phase: game?.phase || 'prep',
    timer: Math.max(0, Math.ceil(game?.timer || 0)),
    timerExact: r1(game?.timer),
    phaseLen: Math.round(game?.phaseLen || 0),
    hp: p ? Math.round(p.hp) : 0,
    maxHp: p ? Math.round(p.maxHp || 100) : 100,
    cash: Math.round(res.cash || 0),
    scrap: Math.round(res.scrap || 0),
    power: Math.round(res.power || 0),
    kills: game?.matchStats?.kills || 0,
    elapsed: Math.round(game?.time || 0),
    xp: Math.round(reward?.xp || 0),
    echoes: Math.round(reward?.echoes || 0),
    door: room?.door
      ? { hp: Math.round(room.door.hp), maxHp: Math.round(room.door.maxHp || 1), level: room.door.level || 1 }
      : null,
    res: [Math.round(res.cash || 0), Math.round(res.scrap || 0), Math.round(res.power || 0), Math.round(res.gold || 0), Math.round(res.research || 0)],
    research: Math.round(res.research || 0),
    host: {
      name: game?.online?.you?.name || 'Host',
      survivorId: game?.survivorDef?.id || '',
      x: r1(p?.x), z: r1(p?.z), facing: r2(p?.facing), hp: p ? Math.round(p.hp) : 0,
      maxHp: p ? Math.round(p.maxHp || 100) : 100, sleeping: Boolean(p?.sleeping), hidden: Boolean(p?.hidden), alive: p ? p.alive !== false : true
    },
    guests,
    // Kept for older clients and tests: the first guest is also the legacy single guest.
    guest: guests[0] || null,
    sharedRoom: room ? world?.rooms?.indexOf(room) ?? -1 : -1,
    rooms,
    adjoining: (world?.adjoiningDoors || [])
      .map((d) => [world.rooms.indexOf(d.a), world.rooms.indexOf(d.b)])
      .filter(([a, b]) => a >= 0 && b >= 0),
    structs,
    monsters,
    bots,
    scrapTaken,
    ended: false,
    win: null,
    at: Date.now()
  };

  // Keep the state inside the API limit on very large late-game boards.
  const size = () => JSON.stringify(snap).length;
  if (size() > STATE_LIMIT) snap.bots = [];
  if (size() > STATE_LIMIT) snap.scrapTaken = [];
  while (size() > STATE_LIMIT && snap.structs.length) snap.structs.pop();
  return snap;
}

/** Read an input payload from a guest: normalized world move + sprint. */
export function cleanInput(payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const clampAxis = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(-1, Math.min(1, Math.round(n * 100) / 100)) : 0;
  };
  return { mx: clampAxis(p.mx), mz: clampAxis(p.mz), sp: (p.sp ?? p.sprint) ? 1 : 0 };
}

/** Read a command payload from a guest. Only known actions pass. */
export function cleanCommand(payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const act = String(p.act || '').slice(0, 16);
  const out = { act };
  if (act === 'build') {
    out.kind = String(p.kind || '').slice(0, 24);
    out.slot = Math.max(0, Math.min(999, Math.floor(Number(p.slot) || 0)));
    if (p.prestige !== undefined) out.prestige = Math.max(0, Math.min(9999, Math.floor(Number(p.prestige) || 0)));
  } else if (act === 'upgrade' || act === 'repair' || act === 'salvage') {
    out.slot = Math.max(0, Math.min(999, Math.floor(Number(p.slot) || 0)));
  } else if (act === 'toggleSwitch') {
    out.slot = Math.max(0, Math.min(999, Math.floor(Number(p.slot) || 0)));
    out.on = p.on ? 1 : 0;
  }
  return out;
}

export class OnlineClient {
  constructor(game, opts = {}) {
    this.game = game;
    this.api = opts.api || globalThis.__ONLINE_API__ || DEFAULT_API;
    this._fetch = opts.fetch || ((...args) => fetch(...args));
    this._basePlayerKey = this._load(KEY_SLOT) || makePlayerKey();
    this.playerKey = this._basePlayerKey;
    this._store(KEY_SLOT, this.playerKey);
    this.name = this._load(NAME_SLOT) || game?.save?.data?.profile?.name || 'Survivor';
    this.account = this._readAccount();
    this.room = null;
    this.you = null;
    this.players = [];
    this.feed = [];
    this.lastEventId = 0;
    this.status = 'idle'; // idle | lobby | live | ended | closed
    this.notice = '';
    this.busy = false;
    this.onEvent = null;    // pings and chat from other players
    this.onInput = null;    // continuous move input from a guest (host side)
    this.onCommand = null;  // discrete actions from a guest (host side)
    this.onState = null;    // room state/status changed (guest side)
    this.onChange = null;
    this.onReconnect = null; // called with true when the link drops, false when it returns
    this.inviteCode = roomFromSearch(globalThis.location?.search || '');
    this._pollIn = 0;
    this._pubIn = 0;
    this._polling = false;
    this._pubBusy = false;
    this._inputBusy = false;
    this._pendingInput = null;
    this._lastInputAt = 0;
    this._inputTimer = 0;
    // Combined co-op sync state: one request per tick carries state + input + events.
    this._syncIn = 0;
    this._syncBusy = false;
    this._syncUnsupported = false;
    this._pendingMove = null;
    this._syncInputMoving = false;
    this._seq = -1;
    this._leaveToken = 0;
    this._fails = 0;
    this._offline = false;
    this._closed = false;
    // Server-validated run queue for the global leaderboard (works offline).
    this.runQueue = this._loadRunQueue();
    this._flushing = false;
    this.onProgressCredited = null; // (item, response) => void
    this.onProgressRejected = null; // (item, reasons) => void
    this.onQueueChange = null;      // (pending) => void
    // A guest on a phone or browser can come back after an app switch, a short
    // network drop or a page reload. Poll again as soon as the page is visible.
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this._wake();
      });
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('online', () => {
        this._wake();
        this.flushRunQueue().catch(() => {});
      });
    }
  }

  _load(key) {
    try { return globalThis.localStorage?.getItem(key) || ''; } catch { return ''; }
  }
  _readAccount() {
    try {
      const raw = this._load(ACCOUNT_SLOT);
      if (!raw) return null;
      const data = JSON.parse(raw);
      const username = String(data?.username || '');
      const token = String(data?.token || '');
      if (!username || !/^[0-9a-f]{32,128}$/i.test(token)) return null;
      return {
        username,
        token,
        cash: exactTotal(data?.cash),
        research: exactTotal(data?.research),
        prestige: Math.max(0, Number(data?.prestige) || 0)
      };
    } catch { return null; }
  }
  _setAccount(token, account) {
    if (!token || !account?.username) {
      this._clearAccount();
      return;
    }
    this.account = {
      username: String(account.username),
      token: String(token),
      cash: exactTotal(account.cash),
      research: exactTotal(account.research),
      prestige: Math.max(0, Number(account.prestige) || 0)
    };
    this._store(ACCOUNT_SLOT, JSON.stringify(this.account));
    this._changed();
  }
  _clearAccount() {
    this.account = null;
    this._remove(ACCOUNT_SLOT);
    this._changed();
  }
  _store(key, value) {
    try { globalThis.localStorage?.setItem(key, value); } catch { /* private mode */ }
  }
  _remove(key) {
    try { globalThis.localStorage?.removeItem(key); } catch { /* private mode */ }
  }
  _loadSession(key) {
    try { return globalThis.sessionStorage?.getItem(key) || ''; } catch { return ''; }
  }
  _storeSession(key, value) {
    try { globalThis.sessionStorage?.setItem(key, value); } catch { /* private mode */ }
  }
  _savedRoom() {
    try {
      const raw = globalThis.localStorage?.getItem(ROOM_SLOT);
      if (!raw) return null;
      const data = JSON.parse(raw);
      const code = cleanCode(data?.code);
      if (code.length !== 6 || data?.role !== 'guest') return null;
      const key = String(data?.key || '');
      return key ? { code, role: 'guest', key } : { code, role: 'guest' };
    } catch { return null; }
  }
  _saveRoom(code, role = 'guest', key = '') {
    try {
      if (role === 'guest') this._store(ROOM_SLOT, JSON.stringify({ code: cleanCode(code), role: 'guest', key: String(key || '') }));
    } catch { /* private mode */ }
  }
  _clearSavedRoom() { this._remove(ROOM_SLOT); }
  _markHost(code) {
    try { this._store(HOST_SLOT, JSON.stringify({ code: cleanCode(code), at: Date.now() })); } catch { /* private mode */ }
  }
  _clearHost(code = '') {
    try {
      const raw = this._load(HOST_SLOT);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!code || cleanCode(data?.code) === cleanCode(code)) this._remove(HOST_SLOT);
    } catch { /* private mode */ }
  }
  _hostHere(code) {
    try {
      const raw = this._load(HOST_SLOT);
      if (!raw) return false;
      const data = JSON.parse(raw);
      return cleanCode(data?.code) === cleanCode(code) && Date.now() - Number(data?.at || 0) < 6 * 3600 * 1000;
    } catch { return false; }
  }
  _tabGuestKey(fresh = false) {
    if (!fresh) {
      const saved = this._loadSession(TAB_KEY_SLOT);
      if (saved) return saved;
    }
    const key = makePlayerKey();
    this._storeSession(TAB_KEY_SLOT, key);
    return key;
  }

  _wake() {
    if (!this.room || this._closed || this._polling) return;
    this._pollIn = 0;
    this.poll();
  }

  inviteLink() {
    return this.room?.code ? buildInviteLink(this.room.code) : '';
  }

  get isHost() { return Boolean(this.room && this.you?.role === 'host'); }
  get inRoom() { return Boolean(this.room); }
  get guestCount() { return this.players.filter((p) => p.role === 'guest').length; }

  setPlayerName(name) {
    const n = String(name || '').trim().replace(/[^\w .\-!?]/g, '').slice(0, 24) || 'Survivor';
    this.name = n;
    this._store(NAME_SLOT, n);
    return n;
  }

  async call(action, body = {}) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
    try {
      const res = await this._fetch(`${this.api}?action=${encodeURIComponent(action)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...body }),
        signal: ctrl?.signal
      });
      let data = null;
      try { data = await res.json(); } catch { data = null; }
      if (!res.ok || !data || data.error) {
        const err = new Error(data?.error || `Online API error (${res.status}).`);
        err.status = res.status;
        throw err;
      }
      return data;
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error('The online API did not answer in time.');
      if (err instanceof TypeError) throw new Error('Cannot reach the online API. Check your internet connection.');
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  _syncRoom(room) {
    const prevState = this.room?.state;
    this.room = room || null;
    if (!this.room) return;
    // A light room row has no state when the sequence did not change. Keep the cached snapshot.
    if (this.room.state === undefined && prevState !== undefined) this.room.state = prevState;
    this.status = room.status === 'lobby' ? 'lobby' : room.status === 'playing' ? 'live' : 'ended';
  }

  _changed() {
    try { this.onChange?.(); } catch (err) { console.warn('online change', err); }
  }

  _emitState() {
    if (!this.room) return;
    this._seq = Number(this.room.seq || 0);
    try { this.onState?.(this.room.state || {}, this.status); } catch (err) { console.warn('online state', err); }
  }

  async health() {
    return this.call('health');
  }

  async createRoom({ mapId = 'blackwood', mode = 'solo' } = {}) {
    // A host always uses the profile key, never a tab guest key.
    if (this._basePlayerKey) this.playerKey = this._basePlayerKey;
    const res = await this.call('room.create', { playerKey: this.playerKey, name: this.name || 'Survivor', mapId, mode });
    this.you = res.you;
    this.players = res.players || [];
    this.feed = [];
    this.lastEventId = 0;
    this.notice = '';
    this._closed = false;
    this._fails = 0;
    this._offline = false;
    this.inviteCode = '';
    this._pollIn = 0.4;
    this._syncRoom(res.room);
    this._seq = Number(res.room?.seq || 0);
    if (this.room?.code) this._markHost(this.room.code);
    this._changed();
    return res;
  }

  async joinRoom(code) {
    const clean = cleanCode(code);
    if (clean.length !== 6) throw new Error('Enter a 6-letter room code.');
    // A second tab in the same browser shares localStorage with the host tab.
    // Give that guest its own tab key so it never overwrites the host player row.
    let key = this._hostHere(clean) ? this._tabGuestKey() : this.playerKey;
    let res = await this.call('room.join', { playerKey: key, name: this.name || 'Guest', code: clean });
    const conflict = res?.you?.role !== 'guest'
      || ((res?.players || []).length > 0 && !(res.players || []).some((p) => p.role === 'host'));
    if (conflict) {
      key = this._tabGuestKey(true);
      res = await this.call('room.join', { playerKey: key, name: this.name || 'Guest', code: clean });
    }
    this.playerKey = key;
    this.you = res.you;
    this.players = res.players || [];
    this.feed = [];
    this.lastEventId = 0;
    this.notice = '';
    this._closed = false;
    this._fails = 0;
    this._offline = false;
    this.inviteCode = '';
    this._pollIn = 0.4;
    this._syncRoom(res.room);
    this._seq = Number(res.room?.seq || 0);
    this._saveRoom(clean, 'guest', key === this._basePlayerKey ? '' : key);
    if (this.status === 'live') this._emitState();
    this._changed();
    return res;
  }

  /**
   * A guest can come back to the same room after a reload or app restart.
   * The API lets an existing guest rejoin a playing room with the same player key.
   */
  async resumeRoom() {
    if (this.room) return { ok: true, status: this.status, room: this.room };
    if (this.busy) return { ok: false };
    const saved = this._savedRoom();
    if (!saved) return { ok: false };
    if (saved.key) this.playerKey = saved.key;
    this.busy = true;
    try {
      const res = await this.call('room.join', { playerKey: this.playerKey, name: this.name || 'Guest', code: saved.code });
      if (!res.room || res.room.status === 'ended') {
        this._clearSavedRoom();
        try { await this.call('room.leave', { code: saved.code, playerKey: this.playerKey }); } catch { /* room may already be gone */ }
        return { ok: false, ended: true };
      }
      this.you = res.you;
      this.players = res.players || [];
      this.feed = [];
      this.lastEventId = 0;
      this.notice = '';
      this._closed = false;
      this._fails = 0;
      this._offline = false;
      this._pollIn = 0.3;
      this._syncRoom(res.room);
      this._seq = Number(res.room?.seq || 0);
      this._saveRoom(saved.code, 'guest', this.playerKey);
      this._changed();
      if (this.status === 'live') this._emitState();
      return { ok: true, status: this.status, room: this.room };
    } catch (err) {
      if ([400, 403, 404, 409].includes(Number(err?.status))) this._clearSavedRoom();
      return { ok: false, reason: err.message || '' };
    } finally {
      this.busy = false;
    }
  }

  stop() {
    this._pollIn = 0;
    this._pubIn = 0;
    this._polling = false;
    this._pubBusy = false;
    this._syncBusy = false;
    this._pendingInput = null;
    this._pendingMove = null;
    this._syncInputMoving = false;
    if (this._inputTimer) { clearTimeout(this._inputTimer); this._inputTimer = 0; }
  }

  async leaveRoom() {
    const room = this.room;
    const leaveKey = this.playerKey;
    this._leaveToken++;
    this.stop();
    this._inputBusy = false;
    this.room = null;
    this.you = null;
    this.players = [];
    this.feed = [];
    this.lastEventId = 0;
    this.status = 'idle';
    this.notice = '';
    this._closed = false;
    this._fails = 0;
    this._offline = false;
    this._seq = -1;
    this._clearSavedRoom();
    if (room) {
      try { await this.call('room.leave', { code: room.code, playerKey: leaveKey }); } catch { /* room may already be gone */ }
      this._clearHost(room.code);
    }
    if (this._basePlayerKey) this.playerKey = this._basePlayerKey;
    this._changed();
  }

  /** Called from the game loop. Polls the room and keeps the host state fresh. */
  tick(dt) {
    if (!this.room || this._closed) return;
    const d = Math.min(Number(dt) || 0, 0.1);
    const inMatch = Boolean(this.game?.coop || this.game?.coopGuest);
    const playing = this.room.status === 'playing';
    // Live co-op: one combined room.sync request replaces poll + publish + input events.
    if (inMatch && playing && this.game?.state === 'playing' && !this._syncUnsupported) {
      this._syncIn -= d;
      if (this._syncIn <= 0 && !this._syncBusy) {
        this._syncIn = COOP_SYNC_EVERY;
        this._syncBusy = true;
        this.syncCoop().finally(() => { this._syncBusy = false; });
      }
      return;
    }
    const pollEvery = inMatch ? 1.0 : playing ? 0.7 : POLL_EVERY;
    this._pollIn -= d;
    if (this._pollIn <= 0) {
      this._pollIn = pollEvery;
      this.poll();
    }
    // Only the legacy shared-dorm co-op publishes live snapshots. Online rooms
    // with friends now run separate games, so the host sends no match state.
    if (inMatch && this.isHost && playing && this.game?.state === 'playing' && !this._pubBusy) {
      this._pubIn -= d;
      if (this._pubIn <= 0) {
        this._pubIn = COOP_PUBLISH_EVERY;
        this._pubBusy = true;
        this.publishState(buildCoopSnapshot(this.game)).finally(() => { this._pubBusy = false; });
      }
    }
  }

  _sig() {
    if (!this.room) return 'none';
    return JSON.stringify([
      this.room.code, this.room.status, this.room.seq, this.room.state?.at || 0,
      this.players.map((p) => `${p.name}:${p.role}:${p.online ? 1 : 0}`)
    ]);
  }

  async poll() {
    if (!this.room || this._polling || this._closed) return;
    this._polling = true;
    const before = this._sig();
    const prevSeq = this._seq;
    const prevStatus = this.room?.status;
    const token = this._leaveToken;
    try {
      const body = {
        code: this.room.code, playerKey: this.playerKey, after: this.lastEventId,
        seq: Number(this.room.seq || 0),
      };
      if (this.isHost) body.noState = 1;
      const res = await this.call('room.poll', body);
      // The player left while this poll was in flight: ignore the stale answer.
      if (token !== this._leaveToken || !this.room) return;
      this._applyResponse(res, { before, prevSeq, prevStatus, emitState: !this.isHost });
    } catch (err) {
      if (token !== this._leaveToken) return;
      this._handlePollError(err);
    } finally {
      if (token === this._leaveToken) this._polling = false;
    }
  }

  /** Apply a poll or sync answer: room, players, events and state change signal. */
  _applyResponse(res, { before, prevSeq, prevStatus, emitState = true }) {
    if (res.you) this.you = res.you;
    if (res.players) this.players = res.players;
    this._syncRoom(res.room);
    if (!this.room) return;
    this._fails = 0;
    if (this._offline) {
      this._offline = false;
      try { this.onReconnect?.(false); } catch { /* ignore */ }
    }
    for (const ev of res.events || []) {
      this.lastEventId = Math.max(this.lastEventId, ev.id || 0);
      if (ev.mine) continue;
      if (ev.kind === 'input') {
        try { this.onInput?.(ev.payload || {}, ev); } catch (err) { console.warn('online input', err); }
        continue;
      }
      if (ev.kind === 'cmd') {
        try { this.onCommand?.(ev.payload || {}, ev); } catch (err) { console.warn('online cmd', err); }
        continue;
      }
      this.feed = [...this.feed.slice(-11), ev];
      try { this.onEvent?.(ev); } catch (err) { console.warn('online event', err); }
    }
    if (this._sig() !== before) this._changed();
    const seq = Number(this.room?.seq || 0);
    if (emitState && (seq !== prevSeq || this.room.status !== prevStatus)) this._emitState();
  }

  _handlePollError(err) {
    if (err?.status === 403 || err?.status === 404) {
      this._closed = true;
      this.stop();
      this._clearSavedRoom();
      this.room = null;
      this.players = [];
      this.status = 'closed';
      this.notice = this.you?.role === 'guest' ? 'The host closed the room.' : 'The room closed.';
      this._changed();
      try { this.onState?.(null, 'closed'); } catch { /* ignore */ }
    } else {
      this._fails++;
      this.notice = err?.message || 'The online API is not reachable.';
      if (!this._offline) {
        this._offline = true;
        try { this.onReconnect?.(true, err); } catch { /* ignore */ }
        this._changed();
      }
    }
  }

  /**
   * One combined live co-op request. Hosts send the snapshot and get events/players back.
   * Guests send their latest stick input and get the new state only when the sequence changed.
   */
  async syncCoop() {
    if (!this.room || this._closed) return;
    const isHost = this.isHost;
    const body = {
      code: this.room.code, playerKey: this.playerKey,
      after: this.lastEventId, seq: Number(this.room.seq || 0),
    };
    let sentInput = null;
    if (isHost) {
      body.state = buildCoopSnapshot(this.game);
    } else {
      sentInput = this._peekSyncInput();
      if (sentInput) body.input = sentInput;
    }
    const before = this._sig();
    const prevSeq = this._seq;
    const prevStatus = this.room?.status;
    const token = this._leaveToken;
    try {
      const res = await this.call('room.sync', body);
      if (token !== this._leaveToken || !this.room) return;
      if (sentInput) this._markSyncInputSent(sentInput);
      this._applyResponse(res, { before, prevSeq, prevStatus, emitState: !isHost });
      if (isHost && res.room) {
        this.room.seq = Number(res.room.seq || this.room.seq || 0);
        if (body.state) this.room.state = body.state;
      }
    } catch (err) {
      if (token !== this._leaveToken) return;
      const unknown = Number(err?.status) === 404 && /unknown action/i.test(err?.message || '');
      if (unknown) {
        // Older API without room.sync: use the separate poll, update and input event calls.
        this._syncUnsupported = true;
        this._syncBusy = false;
        return;
      }
      this._handlePollError(err);
    }
  }

  _peekSyncInput() {
    const inp = this._pendingMove;
    if (!inp) return null;
    const moving = Boolean(inp.mx || inp.mz || inp.sp);
    if (!moving && !this._syncInputMoving) {
      this._pendingMove = null;
      return null;
    }
    return inp;
  }

  _markSyncInputSent(inp) {
    const moving = Boolean(inp.mx || inp.mz || inp.sp);
    this._syncInputMoving = moving;
    if (!moving && this._pendingMove === inp) this._pendingMove = null;
  }

  async publishState(state) {
    if (!this.room || !this.isHost) return false;
    try {
      const res = await this.call('room.update', { code: this.room.code, playerKey: this.playerKey, state });
      if (this.room) {
        this.room.state = state;
        if (res.room?.seq !== undefined) this.room.seq = Number(res.room.seq) || this.room.seq;
      }
      this._fails = 0;
      return true;
    } catch (err) {
      this._fails++;
      if (this._fails === 1) this.notice = err.message || 'Could not send the live match state.';
      return false;
    }
  }

  async setStatus(status, state) {
    if (!this.room || !this.isHost) return null;
    const body = { code: this.room.code, playerKey: this.playerKey, status };
    if (state) body.state = state;
    const res = await this.call('room.update', body);
    if (res.room) {
      this._syncRoom({ ...this.room, ...res.room, ...(state ? { state } : {}) });
      if (res.room.seq !== undefined) this.room.seq = Number(res.room.seq) || this.room.seq;
    }
    this._changed();
    return res.room;
  }

  async sendEvent(kind, payload = {}) {
    if (!this.room) throw new Error('You are not in a room.');
    const res = await this.call('room.event', { code: this.room.code, playerKey: this.playerKey, kind, payload });
    this.feed = [...this.feed.slice(-11), { id: res.id || 0, name: this.you?.name || 'You', kind, payload, mine: true }];
    this._changed();
    return res;
  }

  /** Guest move input. In live co-op it rides on the next room.sync request; otherwise it uses an input event. */
  sendInput(input) {
    if (!this.room || this._closed) return;
    const clean = cleanInput(input);
    if (this.game?.coopGuest && this.room.status === 'playing' && !this._syncUnsupported) {
      this._pendingMove = clean;
      return;
    }
    this._pendingInput = clean;
    if (this._inputBusy) return;
    const now = Date.now();
    const wait = INPUT_EVERY * 1000 - (now - this._lastInputAt);
    if (wait > 0) {
      if (!this._inputTimer) {
        this._inputTimer = setTimeout(() => {
          this._inputTimer = 0;
          if (this._pendingInput && !this._inputBusy && this.room && !this._closed) this._flushInput();
        }, wait);
      }
      return;
    }
    this._flushInput();
  }

  async _flushInput() {
    if (!this.room || this._closed) { this._pendingInput = null; return; }
    const payload = this._pendingInput;
    this._pendingInput = null;
    if (!payload) return;
    this._inputBusy = true;
    this._lastInputAt = Date.now();
    try {
      await this.call('room.event', { code: this.room.code, playerKey: this.playerKey, kind: 'input', payload });
    } catch { /* soft fail: the next tick sends a fresh input */ }
    finally {
      this._inputBusy = false;
      if (this._pendingInput && !this._closed && this.room) this._flushInput();
    }
  }

  /** Guest action (interact, attack, build, upgrade, repair, salvage, door). */
  async sendCommand(payload) {
    if (!this.room) throw new Error('You are not in a room.');
    const body = cleanCommand(payload);
    const res = await this.call('room.event', { code: this.room.code, playerKey: this.playerKey, kind: 'cmd', payload: body });
    return res;
  }

  get loggedIn() { return Boolean(this.account?.token && this.account?.username); }

  async registerAccount(username, password) {
    const res = await this.call('account.register', { username, password });
    this._setAccount(res.token, res.account);
    return res;
  }

  async loginAccount(username, password) {
    const res = await this.call('account.login', { username, password });
    this._setAccount(res.token, res.account);
    return res;
  }

  /** Check the saved session on the server and refresh the stored scores. */
  async resumeAccount() {
    const cur = this.account;
    if (!cur?.token) return null;
    try {
      const res = await this.call('account.me', { token: cur.token });
      this._setAccount(cur.token, res.account);
      return res.account || null;
    } catch (err) {
      if (Number(err?.status) === 401) this._clearAccount();
      return null;
    }
  }

  async logoutAccount() {
    const token = this.account?.token || '';
    this._clearAccount();
    if (!token) return { ok: true };
    try {
      return await this.call('account.logout', { token });
    } catch { return { ok: false }; }
  }

  /** Send lifetime cash, research and prestige. The server keeps the highest totals. */
  async syncAccount(progress = {}) {
    const cur = this.account;
    if (!cur?.token) return null;
    const cash = exactTotal(progress.cash);
    const research = exactTotal(progress.research);
    const prestige = Math.max(0, Math.floor(Number(progress.prestige) || 0));
    const res = await this.call('account.sync', { token: cur.token, cash, research, prestige });
    this._setAccount(cur.token, res.account);
    return res.account || null;
  }

  /** Public board: every player can read it without an account. */
  async fetchAccountBoard(sort = 'cash', limit = 10) {
    const s = sort === 'prestige' ? 'prestige' : sort === 'research' ? 'research' : 'cash';
    const res = await this.call('account.board', { sort: s, limit });
    return Array.isArray(res.accounts) ? res.accounts : [];
  }

  /* ------------------ validated leaderboard (API v6) ------------------ */

  _cleanRunItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const rnd = Math.random().toString(36).slice(2, 10);
    return {
      id: String(raw.id || `run-${Date.now().toString(36)}-${rnd}`).slice(0, 64),
      token: typeof raw.token === 'string' ? raw.token.slice(0, 128) : '',
      sessionId: typeof raw.sessionId === 'string' ? raw.sessionId.slice(0, 64) : '',
      mode: String(raw.mode || 'solo').slice(0, 16),
      mapId: String(raw.mapId || 'blackwood').slice(0, 32),
      survivorId: String(raw.survivorId || '').slice(0, 24),
      character: String(raw.character || raw.survivorId || '').slice(0, 24),
      name: cleanRunName(raw.name),
      nights: plainCount(raw.nights),
      kills: plainCount(raw.kills),
      bossKills: plainCount(raw.bossKills),
      cash: plainDigits(raw.cash),
      scrap: plainDigits(raw.scrap),
      gold: plainDigits(raw.gold),
      electric: plainDigits(raw.electric),
      research: plainDigits(raw.research),
      playSeconds: plainCount(raw.playSeconds),
      win: Boolean(raw.win),
      queuedAt: plainCount(raw.queuedAt, 9000000000000000)
    };
  }

  _loadRunQueue() {
    try {
      const raw = this._load(RUN_QUEUE_SLOT);
      if (!raw) return [];
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      return list.slice(0, RUN_QUEUE_MAX).map((x) => this._cleanRunItem(x)).filter(Boolean);
    } catch { return []; }
  }

  _saveRunQueue() {
    try { this._store(RUN_QUEUE_SLOT, JSON.stringify(this.runQueue.slice(0, RUN_QUEUE_MAX))); } catch { /* private mode */ }
  }

  /** Number of finished runs waiting to be validated by the server. */
  pendingRuns() { return this.runQueue.length; }

  /**
   * Open a server-side session for one regular-mode run. The server issues the
   * session id and timestamps it, so the run can later be validated against
   * wall-clock time. Fails soft: returns null when logged out or offline.
   */
  async beginProgressRun({ mode = 'solo', mapId = 'blackwood', survivorId = '', character = '', delayMs = 0 } = {}) {
    const token = this.account?.token || '';
    if (!token) return null;
    const run = async () => {
      try {
        const res = await this.call('progress.start', {
          token, mode, mapId,
          survivorId: survivorId || '',
          character: character || survivorId || ''
        });
        if (!res?.sessionId) return null;
        return { sessionId: String(res.sessionId), startedAt: res.startedAt || '', expiresAt: res.expiresAt || '' };
      } catch { return null; }
    };
    if (Number(delayMs) > 0) {
      return new Promise((resolve) => setTimeout(() => { run().then(resolve); }, Number(delayMs)));
    }
    return run();
  }

  /**
   * Queue one finished run for server validation. Runs need a session id from
   * beginProgressRun() and a logged-in account. A queued run is sent right
   * away; when offline it stays queued and is sent when the link returns.
   */
  queueRunSummary(summary = {}) {
    const token = this.account?.token || '';
    const sessionId = typeof summary.sessionId === 'string' ? summary.sessionId : '';
    if (!token || !sessionId) return { queued: false, reason: 'no-session', flushed: Promise.resolve(null) };
    const item = this._cleanRunItem({ ...summary, token, sessionId });
    if (!item) return { queued: false, reason: 'bad-run', flushed: Promise.resolve(null) };
    this.runQueue = this.runQueue.filter((x) => !(x.sessionId === item.sessionId && x.token === item.token));
    this.runQueue.push(item);
    if (this.runQueue.length > RUN_QUEUE_MAX) this.runQueue = this.runQueue.slice(-RUN_QUEUE_MAX);
    this._saveRunQueue();
    try { this.onQueueChange?.(this.runQueue.length); } catch { /* ignore */ }
    return { queued: true, item, flushed: this.flushRunQueue() };
  }

  /**
   * Send queued runs to progress.submit. Verified or flagged runs leave the
   * queue; network errors keep them for a later try.
   */
  async flushRunQueue() {
    const token = this.account?.token || '';
    const stats = { sent: 0, verified: 0, rejected: 0, pending: this.runQueue.length };
    if (this._flushing || !token) return stats;
    this._flushing = true;
    let changed = false;
    try {
      // Runs queued under another login can never be credited to this account.
      const before = this.runQueue.length;
      this.runQueue = this.runQueue.filter((item) => item.token === token);
      if (this.runQueue.length !== before) changed = true;
      for (const item of [...this.runQueue]) {
        if (item.token !== token) {
          this.runQueue = this.runQueue.filter((x) => x.id !== item.id);
          changed = true;
          continue;
        }
        stats.sent++;
        try {
          const res = await this.call('progress.submit', {
            token, sessionId: item.sessionId, mode: item.mode, mapId: item.mapId,
            survivorId: item.survivorId, character: item.character, name: item.name,
            nights: item.nights, kills: item.kills, bossKills: item.bossKills,
            cash: item.cash, scrap: item.scrap, gold: item.gold, electric: item.electric,
            research: item.research, playSeconds: item.playSeconds, win: item.win
          });
          this.runQueue = this.runQueue.filter((x) => x.id !== item.id);
          changed = true;
          if (res?.verified === true) {
            stats.verified++;
            try { this.onProgressCredited?.(item, res); } catch { /* ignore */ }
          } else {
            stats.rejected++;
            try { this.onProgressRejected?.(item, Array.isArray(res?.reasons) ? res.reasons : []); } catch { /* ignore */ }
          }
        } catch (err) {
          const status = Number(err?.status);
          if ([400, 404, 409].includes(status)) {
            this.runQueue = this.runQueue.filter((x) => x.id !== item.id);
            changed = true;
            stats.rejected++;
            try { this.onProgressRejected?.(item, [err?.message || 'Run rejected.']); } catch { /* ignore */ }
            continue;
          }
          // Network error, expired login, rate limit or server error: keep it and try later.
          break;
        }
      }
    } finally {
      this._flushing = false;
      if (changed) {
        this._saveRunQueue();
        try { this.onQueueChange?.(this.runQueue.length); } catch { /* ignore */ }
      }
      stats.pending = this.runQueue.length;
    }
    return stats;
  }

  /**
   * Report a new prestige level. The server accepts it only when the account's
   * lifetime research covers PRESTIGE_COST for every prestige level.
   */
  async syncPrestige(prestige) {
    const token = this.account?.token || '';
    if (!token) return null;
    const level = Math.max(0, Math.floor(Number(prestige) || 0));
    try {
      const res = await this.call('progress.prestige', { token, prestige: level });
      return {
        verified: res?.verified === true,
        profile: res?.profile || null,
        reason: res?.reason || ''
      };
    } catch { return null; }
  }

  /** Global leaderboard: category, top list, featured top 10, personal rank and search. */
  async fetchLeaderboard({ category = 'overall', limit = 100, search = '' } = {}) {
    const body = { category, limit, search };
    if (this.account?.token) body.token = this.account.token;
    return this.call('leaderboard.get', body);
  }

  /** Claim one earned leaderboard milestone reward (echoes). */
  async claimLeaderboardReward(id) {
    const token = this.account?.token || '';
    if (!token) throw new Error('Log in first.');
    const res = await this.call('leaderboard.claim', { token, id: String(id || '') });
    return {
      ok: res?.ok === true,
      id: res?.id || String(id || ''),
      echoes: Math.max(0, Math.floor(Number(res?.echoes) || 0))
    };
  }

  async uploadSave(profile) {
    return this.call('save.put', { playerKey: this.playerKey, profile });
  }

  async downloadSave() {
    const res = await this.call('save.get', { playerKey: this.playerKey });
    return res.save || null;
  }

  backupCode() { return this.playerKey; }

  /** Save from another device, then make its backup code this device's key. */
  async restoreSaveWithCode(code) {
    const key = cleanBackupCode(code);
    if (!key) throw new Error('Enter a valid backup code.');
    if (this.room) throw new Error('Close your room before you restore a save.');
    const res = await this.call('save.get', { playerKey: key });
    if (!res.save || !res.save.profile) throw new Error('No cloud save for that backup code.');
    this.playerKey = key;
    this._store(KEY_SLOT, key);
    return { save: res.save, playerKey: key };
  }

  async startRun(run) {
    return this.call('run.start', { playerKey: this.playerKey, ...run });
  }

  async submitRun(run) {
    return this.call('run.submit', { playerKey: this.playerKey, ...run });
  }

  async fetchBoard(board = 'endless', filter = 'all') {
    const res = await this.call('run.board', { board, filter, limit: 10 });
    return res.runs || [];
  }

  async sendFeedback(feedback = {}) {
    return this.call('feedback.submit', { playerKey: this.playerKey, ...feedback });
  }

  async sendStats(events = [], meta = {}) {
    return this.call('stats.submit', {
      playerKey: this.playerKey,
      appVersion: meta.appVersion || '',
      platform: meta.platform || '',
      events
    });
  }
}
