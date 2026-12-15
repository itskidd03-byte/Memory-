/**
 * Online.js — client for the stand-alone Haunte Hall online API.
 * API: Supabase Edge Function `hauntehall-api` (public, no secret in the client).
 * Covers co-op rooms with a live match link, cloud saves and leaderboards.
 * Every call fails soft when offline; the rest of the game keeps working.
 */
export const DEFAULT_API = 'https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api';
const KEY_SLOT = 'hauntehall.player.v1';
const NAME_SLOT = 'hauntehall.playername.v1';
const POLL_EVERY = 1.5;
const PUBLISH_EVERY = 1.25;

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

/** Small live snapshot of the host match. Fits the API's 6 KB state limit. */
export function buildCoopSnapshot(game) {
  const p = game?.player;
  const room = game?.playerRoom;
  return {
    mapId: game?.mapDef?.id || '',
    mode: game?.mode || 'solo',
    endless: Boolean(game?.endless),
    night: game?.night || 1,
    maxNights: game?.maxNights || 1,
    phase: game?.phase || 'prep',
    timer: Math.max(0, Math.ceil(game?.timer || 0)),
    hp: p ? Math.round(p.hp) : 0,
    maxHp: p ? Math.round(p.maxHp || 100) : 100,
    cash: Math.round(game?.resources?.cash || 0),
    scrap: Math.round(game?.resources?.scrap || 0),
    power: Math.round(game?.resources?.power || 0),
    kills: game?.matchStats?.kills || 0,
    door: room?.door
      ? { hp: Math.round(room.door.hp), maxHp: Math.round(room.door.maxHp || 1), level: room.door.level || 1 }
      : null,
    ended: false,
    win: null,
    at: Date.now()
  };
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
    this.onEvent = null;
    this.onChange = null;
    this._pollIn = 0;
    this._pubIn = 0;
    this._polling = false;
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
    this._changed();
    return res;
  }

  stop() {
    this._pollIn = 0;
    this._pubIn = 0;
    this._polling = false;
  }

  async leaveRoom() {
    const room = this.room;
    this.stop();
    this.room = null;
    this.you = null;
    this.players = [];
    this.feed = [];
    this.lastEventId = 0;
    this.status = 'idle';
    this.notice = '';
    this._closed = false;
    this._fails = 0;
    if (room) {
      try { await this.call('room.leave', { code: room.code, playerKey: this.playerKey }); } catch { /* room may already be gone */ }
    }
    this._changed();
  }

  /** Called from the game loop. Polls the room and, for the host, publishes match snapshots. */
  tick(dt) {
    if (!this.room || this._closed) return;
    const d = Math.min(Number(dt) || 0, 0.1);
    this._pollIn -= d;
    if (this._pollIn <= 0) {
      this._pollIn = POLL_EVERY;
      this.poll();
    }
    if (this.isHost && this.room.status === 'playing' && this.game?.state === 'playing' && !this.game.paused) {
      this._pubIn -= d;
      if (this._pubIn <= 0) {
        this._pubIn = PUBLISH_EVERY;
        this.publishState(buildCoopSnapshot(this.game));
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
    try {
      const res = await this.call('room.poll', { code: this.room.code, playerKey: this.playerKey, after: this.lastEventId });
      if (res.you) this.you = res.you;
      if (res.players) this.players = res.players;
      this._syncRoom(res.room);
      this._fails = 0;
      for (const ev of res.events || []) {
        this.lastEventId = Math.max(this.lastEventId, ev.id || 0);
        if (ev.mine) continue;
        this.feed = [...this.feed.slice(-11), ev];
        try { this.onEvent?.(ev); } catch (err) { console.warn('online event', err); }
      }
      if (this._sig() !== before) this._changed();
    } catch (err) {
      if (err.status === 403 || err.status === 404) {
        this._closed = true;
        this.stop();
        this.room = null;
        this.players = [];
        this.status = 'closed';
        this.notice = this.you?.role === 'guest' ? 'The host closed the room.' : 'The room closed.';
        this._changed();
      } else {
        this._fails++;
        this.notice = err.message || 'The online API is not reachable.';
        if (this._fails === 1) this._changed();
      }
    } finally {
      this._polling = false;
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
