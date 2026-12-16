/**
 * Online.js — client for the stand-alone Haunte Hall online API.
 * API: Supabase Edge Function `hauntehall-api` (public, no secret in the client).
 * Covers real co-op rooms (host runs the dorm, guest controls a second
 * survivor), cloud saves and leaderboards.
 * Every call fails soft when offline; the rest of the game keeps working.
 */
import { SURVIVORS, MONSTERS, STRUCTURES } from '../data/content.js';

export const DEFAULT_API = 'https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api';
const KEY_SLOT = 'hauntehall.player.v1';
const NAME_SLOT = 'hauntehall.playername.v1';
const POLL_EVERY = 1.5;
const COOP_POLL_EVERY = 0.3;
const PUBLISH_EVERY = 1.25;
const COOP_PUBLISH_EVERY = 0.3;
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
  const gp = game?.coopPlayer;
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
        r.door.level || 1, r.door.broken ? 1 : 0, r.expanded ? 1 : 0
      ]);
      for (const s of r.structures || []) {
        if (s.dead) continue;
        const slotIdx = r.slots.indexOf(s.slot);
        if (slotIdx < 0) continue;
        structs.push([
          r.index, slotIdx, idxOf(STRUCT_IDS, s.kind), s.level || 1,
          s.built ? 1 : 0, pct(s.hp, s.maxHp),
          game.time < (s.disabledUntil || 0) ? 1 : 0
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

  const snap = {
    v: 2,
    mapId: game?.mapDef?.id || '',
    mode: game?.mode || 'solo',
    endless: Boolean(game?.endless),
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
    door: room?.door
      ? { hp: Math.round(room.door.hp), maxHp: Math.round(room.door.maxHp || 1), level: room.door.level || 1 }
      : null,
    res: [Math.round(res.cash || 0), Math.round(res.scrap || 0), Math.round(res.power || 0), Math.round(res.gold || 0), Math.round(res.research || 0)],
    host: {
      name: game?.online?.you?.name || 'Host',
      survivorId: game?.survivorDef?.id || '',
      x: r1(p?.x), z: r1(p?.z), facing: r2(p?.facing), hp: p ? Math.round(p.hp) : 0,
      maxHp: p ? Math.round(p.maxHp || 100) : 100, sleeping: Boolean(p?.sleeping), hidden: Boolean(p?.hidden), alive: p ? p.alive !== false : true
    },
    guest: gp ? {
      name: game?.coopGuestName || 'Guest',
      survivorId: game?.coopGuestDef?.id || '',
      x: r1(gp.x), z: r1(gp.z), facing: r2(gp.facing), hp: Math.round(gp.hp), maxHp: Math.round(gp.maxHp || 100),
      sleeping: Boolean(gp.sleeping), hidden: Boolean(gp.hidden), alive: gp.alive !== false,
      down: Math.ceil(game?.coopDownIn || 0)
    } : null,
    sharedRoom: room ? world?.rooms?.indexOf(room) ?? -1 : -1,
    rooms,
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
  } else if (act === 'upgrade' || act === 'repair' || act === 'salvage') {
    out.slot = Math.max(0, Math.min(999, Math.floor(Number(p.slot) || 0)));
  }
  return out;
}

export class OnlineClient {
  constructor(game, opts = {}) {
    this.game = game;
    this.api = opts.api || globalThis.__ONLINE_API__ || DEFAULT_API;
    this._fetch = opts.fetch || ((...args) => fetch(...args));
    this.playerKey = this._load(KEY_SLOT) || makePlayerKey();
    this._store(KEY_SLOT, this.playerKey);
    this.name = this._load(NAME_SLOT) || game?.save?.data?.profile?.name || 'Survivor';
    this.room = null;
    this.you = null;
    this.players = [];
    this.feed = [];
    this.lastEventId = 0;
    this.status = 'idle'; // idle | lobby | live | ended | closed
    this.notice = '';
    this.busy = false;
    this.onEvent = null;   // pings and chat from other players
    this.onInput = null;   // continuous move input from a guest (host side)
    this.onCommand = null; // discrete actions from a guest (host side)
    this.onState = null;   // room state/status changed (guest side)
    this.onChange = null;
    this._pollIn = 0;
    this._pubIn = 0;
    this._polling = false;
    this._pubBusy = false;
    this._inputBusy = false;
    this._pendingInput = null;
    this._lastInputAt = 0;
    this._seq = -1;
    this._leaveToken = 0;
    this._fails = 0;
    this._closed = false;
  }

  _load(key) {
    try { return globalThis.localStorage?.getItem(key) || ''; } catch { return ''; }
  }
  _store(key, value) {
    try { globalThis.localStorage?.setItem(key, value); } catch { /* private mode */ }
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
    this.room = room || null;
    if (!this.room) return;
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
    const res = await this.call('room.create', { playerKey: this.playerKey, name: this.name || 'Survivor', mapId, mode });
    this.you = res.you;
    this.players = res.players || [];
    this.feed = [];
    this.lastEventId = 0;
    this.notice = '';
    this._closed = false;
    this._fails = 0;
    this._pollIn = 0.4;
    this._syncRoom(res.room);
    this._seq = Number(res.room?.seq || 0);
    this._changed();
    return res;
  }

  async joinRoom(code) {
    const clean = cleanCode(code);
    if (clean.length !== 6) throw new Error('Enter a 6-letter room code.');
    const res = await this.call('room.join', { playerKey: this.playerKey, name: this.name || 'Guest', code: clean });
    this.you = res.you;
    this.players = res.players || [];
    this.feed = [];
    this.lastEventId = 0;
    this.notice = '';
    this._closed = false;
    this._fails = 0;
    this._pollIn = 0.4;
    this._syncRoom(res.room);
    this._seq = Number(res.room?.seq || 0);
    this._changed();
    return res;
  }

  stop() {
    this._pollIn = 0;
    this._pubIn = 0;
    this._polling = false;
    this._pubBusy = false;
    this._pendingInput = null;
  }

  async leaveRoom() {
    const room = this.room;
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
    this._seq = -1;
    if (room) {
      try { await this.call('room.leave', { code: room.code, playerKey: this.playerKey }); } catch { /* room may already be gone */ }
    }
    this._changed();
  }

  /** Called from the game loop. Polls the room and keeps the host state fresh. */
  tick(dt) {
    if (!this.room || this._closed) return;
    const d = Math.min(Number(dt) || 0, 0.1);
    const coop = Boolean(this.game?.coop || this.game?.coopGuest);
    const playing = this.room.status === 'playing';
    const pollEvery = coop ? COOP_POLL_EVERY : playing ? 0.7 : POLL_EVERY;
    this._pollIn -= d;
    if (this._pollIn <= 0) {
      this._pollIn = pollEvery;
      this.poll();
    }
    if (this.isHost && playing && this.game?.state === 'playing' && !this.game.paused && !this._pubBusy) {
      this._pubIn -= d;
      if (this._pubIn <= 0) {
        this._pubIn = coop ? COOP_PUBLISH_EVERY : PUBLISH_EVERY;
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
      const res = await this.call('room.poll', { code: this.room.code, playerKey: this.playerKey, after: this.lastEventId });
      // The player left while this poll was in flight: ignore the stale answer.
      if (token !== this._leaveToken || !this.room) return;
      if (res.you) this.you = res.you;
      if (res.players) this.players = res.players;
      this._syncRoom(res.room);
      this._fails = 0;
      for (const ev of res.events || []) {
        this.lastEventId = Math.max(this.lastEventId, ev.id || 0);
        if (ev.mine) continue;
        if (ev.kind === 'input') {
          try { this.onInput?.(ev.payload || {}); } catch (err) { console.warn('online input', err); }
          continue;
        }
        if (ev.kind === 'cmd') {
          try { this.onCommand?.(ev.payload || {}); } catch (err) { console.warn('online cmd', err); }
          continue;
        }
        this.feed = [...this.feed.slice(-11), ev];
        try { this.onEvent?.(ev); } catch (err) { console.warn('online event', err); }
      }
      if (this._sig() !== before) this._changed();
      const seq = Number(this.room?.seq || 0);
      if (this.room && (seq !== prevSeq || this.room.status !== prevStatus)) this._emitState();
    } catch (err) {
      if (token !== this._leaveToken) return;
      if (err.status === 403 || err.status === 404) {
        this._closed = true;
        this.stop();
        this.room = null;
        this.players = [];
        this.status = 'closed';
        this.notice = this.you?.role === 'guest' ? 'The host closed the room.' : 'The room closed.';
        this._changed();
        try { this.onState?.(null, 'closed'); } catch { /* ignore */ }
      } else {
        this._fails++;
        this.notice = err.message || 'The online API is not reachable.';
        if (this._fails === 1) this._changed();
      }
    } finally {
      if (token === this._leaveToken) this._polling = false;
    }
  }

  async publishState(state) {
    if (!this.room || !this.isHost) return false;
    try {
      const res = await this.call('room.update', { code: this.room.code, playerKey: this.playerKey, state });
      if (res.room) this.room.state = res.room.state;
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
    if (res.room) this._syncRoom({ ...this.room, ...res.room });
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

  /** Guest move input. Only the newest input is kept; older ones are replaced on the server. */
  sendInput(input) {
    if (!this.room || this._closed) return;
    const now = Date.now();
    if (now - this._lastInputAt < INPUT_EVERY * 500) return;
    this._pendingInput = cleanInput(input);
    if (this._inputBusy) return;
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

  async uploadSave(profile) {
    return this.call('save.put', { playerKey: this.playerKey, profile });
  }

  async downloadSave() {
    const res = await this.call('save.get', { playerKey: this.playerKey });
    return res.save || null;
  }

  async submitRun(run) {
    return this.call('run.submit', { playerKey: this.playerKey, ...run });
  }

  async fetchBoard(board = 'endless') {
    const res = await this.call('run.board', { board, limit: 10 });
    return res.runs || [];
  }
}
