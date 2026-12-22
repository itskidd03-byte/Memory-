import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OnlineClient, buildCoopSnapshot, cleanCode, cleanInput, cleanCommand, cleanBackupCode, roomFromSearch, buildInviteLink,
  DEFAULT_API, PUBLIC_SITE, STATE_LIMIT, STRUCT_IDS
} from '../src/net/Online.js';
import { Big } from '../src/core/BigNum.js';

function mockFetch(handler) {
  const calls = [];
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ action: body.action, body, url, method: init.method });
    const out = await handler(body.action, body);
    if (out instanceof Error) throw out;
    const status = out?.status || 200;
    const data = out?.data ?? out;
    return { ok: status >= 200 && status < 300, status, json: async () => data };
  };
  return { fetch, calls };
}

test('online helpers: code cleaning, input and command cleaning, default API', () => {
  assert.equal(cleanCode(' ab-c12 3 '), 'ABC123');
  assert.equal(cleanCode('abcdefg'), 'ABCDEF');
  assert.match(DEFAULT_API, /^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/hauntehall-api$/);
  assert.deepEqual(cleanInput({ mx: 2, mz: '-0.456', sp: true }), { mx: 1, mz: -0.46, sp: 1 });
  assert.deepEqual(cleanInput(null), { mx: 0, mz: 0, sp: 0 });
  assert.deepEqual(cleanCommand({ act: 'build', kind: 'turret', slot: '3.7', extra: 'x' }), { act: 'build', kind: 'turret', slot: 3 });
  assert.deepEqual(cleanCommand({ act: 'attack' }), { act: 'attack' });
  assert.deepEqual(cleanCommand({ act: 'upgrade', slot: -5 }), { act: 'upgrade', slot: 0 });
  assert.deepEqual(cleanCommand({ act: 'toggleSwitch', slot: '1.9', on: 1, extra: 'x' }), { act: 'toggleSwitch', slot: 1, on: 1 });
  assert.deepEqual(cleanCommand({ act: 'build', kind: 'diamondSwitch', slot: 2, prestige: '3' }), { act: 'build', kind: 'diamondSwitch', slot: 2, prestige: 3 });
});

test('invite links and backup codes', () => {
  assert.equal(roomFromSearch('?room=ab-c234'), 'ABC234');
  assert.equal(roomFromSearch(''), '');
  assert.equal(buildInviteLink('bad', {}), '');
  assert.equal(
    buildInviteLink('abc234', { hostname: 'localhost', protocol: 'http:', href: 'http://localhost:5173/', origin: 'http://localhost:5173', pathname: '/' }),
    `${PUBLIC_SITE}?room=ABC234`
  );
  assert.equal(
    buildInviteLink('abc234', {
      hostname: 'itskidd03-byte.github.io', protocol: 'https:', href: 'https://itskidd03-byte.github.io/Memory-/',
      origin: 'https://itskidd03-byte.github.io', pathname: '/Memory-/'
    }),
    'https://itskidd03-byte.github.io/Memory-/?room=ABC234'
  );
  assert.equal(cleanBackupCode(' hh-abc_DEF-123 '), 'hh-abc_DEF-123');
  assert.equal(cleanBackupCode('bad key'), '');
});

function fakeGame() {
  const slot = { x: 4, z: 4, structure: null };
  const room = {
    index: 0, owner: 'player', expanded: false, slots: [slot],
    door: { hp: 120.5, maxHp: 200, level: 2, broken: false },
    structures: [{
      kind: 'turret', level: 2, hp: 80, maxHp: 160, built: true, dead: false,
      disabledUntil: 5, slot
    }]
  };
  const scrap = [{ taken: true }, { taken: false }];
  const monster = { alive: true, isClone: false, def: { id: 'stalker' }, x: 12.34, z: -3.21, facing: 1.234, hp: 80, maxHp: 160 };
  const bot = { alive: true, def: { id: 'sable' }, x: 3, z: 4, facing: 0.5 };
  const player = { hp: 74.6, maxHp: 100, x: 1.234, z: 2.345, facing: 0.5, alive: true, sleeping: false, hidden: false };
  const coopPlayer = { name: 'Guest One', def: { id: 'ellis' }, hp: 90, maxHp: 100, x: 5.678, z: 6.789, facing: -1, alive: true, sleeping: false, hidden: true };
  return {
    mapDef: { id: 'chapel' }, mode: 'solo', endless: true, night: 3, maxNights: 5, phase: 'night', timer: 41.2, phaseLen: 78,
    time: 3, player, coopPlayer, coopGuestName: 'Guest One', coopGuestDef: { id: 'ellis' }, coopDownIn: 0,
    survivorDef: { id: 'mara' }, online: { you: { name: 'Host One' } },
    resources: { cash: 320.4, scrap: 15.6, power: 4.2, gold: 1, research: 0 },
    matchStats: { kills: 6 }, playerRoom: room, world: { rooms: [room], scrap },
    monsters: [monster], aiSurvivors: [bot], structures: room.structures
  };
}

test('co-op snapshot carries shared dorm state and trims to the API limit', () => {
  const snap = buildCoopSnapshot(fakeGame());
  assert.equal(snap.v, 3);
  assert.equal(snap.mapId, 'chapel');
  assert.equal(snap.timer, 42);
  assert.equal(snap.timerExact, 41.2);
  assert.equal(snap.hp, 75);
  assert.equal(snap.cash, 320);
  assert.equal(snap.scrap, 16);
  assert.equal(snap.door.hp, 121);
  assert.equal(snap.ended, false);
  assert.deepEqual(snap.res, [320, 16, 4, 1, 0]);
  assert.equal(snap.sharedRoom, 0);
  assert.equal(snap.host.name, 'Host One');
  assert.equal(snap.host.survivorId, 'mara');
  assert.equal(snap.guest.name, 'Guest One');
  assert.equal(snap.guest.x, 5.7);
  assert.equal(snap.guest.hidden, true);
  assert.equal(snap.guests.length, 1);
  assert.equal(snap.guests[0].name, 'Guest One');
  assert.equal(snap.guests[0].survivorId, 'ellis');
  assert.equal(snap.xp, 0);
  assert.equal(snap.echoes, 0);
  assert.equal(snap.rooms.length, 1);
  assert.deepEqual(snap.rooms[0], [0, 2, 121, 200, 2, 0, 0, 0, 0, 0]);
  assert.deepEqual(snap.adjoining, []);
  assert.equal(snap.structs.length, 1);
  assert.equal(snap.structs[0][0], 0);
  assert.equal(snap.structs[0][1], 0);
  assert.equal(snap.structs[0][4], 1);
  assert.equal(snap.structs[0][5], 50);
  assert.equal(snap.structs[0][6], 1);
  assert.equal(snap.structs[0][7], 0);
  assert.equal(snap.monsters.length, 1);
  assert.equal(snap.monsters[0][1], 12.3);
  assert.equal(snap.monsters[0][4], 50);
  assert.equal(snap.bots.length, 1);
  assert.deepEqual(snap.scrapTaken, [0]);

  const bare = buildCoopSnapshot({});
  assert.equal(bare.door, null);
  assert.equal(bare.night, 1);
  assert.equal(bare.guest, null);
  assert.deepEqual(bare.guests, []);

  // Several guests each keep their own survivor and reward data.
  const multi = fakeGame();
  multi.coopPlayers = [
    { ...multi.coopPlayer, coopId: 'p-guest-a', name: 'Guest A', def: { id: 'ellis' } },
    { ...multi.coopPlayer, coopId: 'p-guest-b', name: 'Guest B', def: { id: 'sable' }, x: 9.87, hidden: false }
  ];
  multi.lastCoopReward = { xp: 420, echoes: 105 };
  const ms = buildCoopSnapshot(multi);
  assert.equal(ms.guests.length, 2);
  assert.equal(ms.guest.id, 'p-guest-a');
  assert.equal(ms.guests[1].id, 'p-guest-b');
  assert.equal(ms.guests[1].survivorId, 'sable');
  assert.equal(ms.guests[1].x, 9.9);
  assert.equal(ms.xp, 420);
  assert.equal(ms.echoes, 105);

  // A huge late-game board must still fit under the API state limit.
  const big = fakeGame();
  const room = big.playerRoom;
  for (let i = 0; i < 1400; i++) {
    const s = { x: i, z: 0, structure: null };
    room.slots.push(s);
    room.structures.push({ kind: 'barricade', level: 1, hp: 1, maxHp: 1, built: true, dead: false, disabledUntil: 0, slot: s });
  }
  const trimmed = buildCoopSnapshot(big);
  assert.ok(JSON.stringify(trimmed).length <= STATE_LIMIT);
  assert.ok(trimmed.structs.length > 0);
});

test('co-op snapshot syncs the Toggle Switch state and its Diamond Doors', () => {
  const game = fakeGame();
  const room = game.playerRoom;
  const slot = { x: 6, z: 4, structure: null };
  room.slots.push(slot);
  const sw = {
    kind: 'diamondSwitch', level: 1, hp: 140, maxHp: 140, built: true, dead: false,
    disabledUntil: 0, on: true, slot
  };
  slot.structure = sw;
  room.structures.push(sw);
  room.door.diamond = true;
  const switchIdx = STRUCT_IDS.indexOf('diamondSwitch');
  assert.ok(switchIdx >= 0, 'Toggle Switch has a snapshot kind index');

  const snap = buildCoopSnapshot(game);
  const row = snap.structs.find((s) => s[2] === switchIdx);
  assert.ok(row, 'snapshot carries the Toggle Switch row');
  assert.equal(row[4], 1, 'built');
  assert.equal(row[7], 1, 'on');
  assert.equal(snap.rooms[0][9], 1, 'owned room door is a Diamond Door');

  // Turning the switch off clears both the structure flag and the door flag.
  sw.on = false;
  room.door.diamond = false;
  const off = buildCoopSnapshot(game);
  const rowOff = off.structs.find((s) => s[2] === switchIdx);
  assert.equal(rowOff[7], 0);
  assert.equal(off.rooms[0][9], 0);

  // Guest toggle commands keep only the slot and an on/off flag.
  assert.deepEqual(cleanCommand({ act: 'toggleSwitch', slot: 4.8, on: 1, kind: 'bed' }), { act: 'toggleSwitch', slot: 4, on: 1 });
  assert.deepEqual(cleanCommand({ act: 'toggleSwitch', slot: -3, on: 0 }), { act: 'toggleSwitch', slot: 0, on: 0 });
});

test('online rooms: create, join, poll, guest input/commands and live state', async () => {
  const room = { code: 'ABC234', hostName: 'Host', mode: 'solo', mapId: 'chapel', status: 'lobby', state: {}, seq: 0 };
  let pollEvents = [];
  let hostPK = '';
  const { fetch, calls } = mockFetch((action, body) => {
    if (action === 'room.create') return { you: { name: body.name, role: 'host' }, room, players: [{ name: 'Host', role: 'host', online: true }] };
    if (action === 'room.join') return { you: { name: body.name, role: 'guest' }, room, players: [{ name: 'Host', role: 'host', online: true }, { name: 'Guest', role: 'guest', online: true }] };
    if (action === 'room.poll') {
      const isHostPoller = body.playerKey === hostPK;
      const events = isHostPoller
        ? [
            { id: 7, name: 'Guest', kind: 'input', payload: { mx: 1, mz: 0, sp: 0 }, mine: false },
            { id: 8, name: 'Guest', kind: 'cmd', payload: { act: 'interact' }, mine: false }
          ]
        : pollEvents;
      const you = isHostPoller ? { name: 'Host', role: 'host' } : { name: 'Guest', role: 'guest' };
      return { you, room: { ...room, status: 'playing', seq: 2, state: { night: 2, v: 2, at: 5 } }, players: [], events };
    }
    if (action === 'room.update') return { ok: true, room: { ...room, status: body.status || 'playing', state: body.state || room.state, seq: 3 } };
    if (action === 'room.event') return { ok: true, id: 12 };
    return { ok: true };
  });
  const host = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  host.setPlayerName('Host Player');
  assert.equal(host.setPlayerName('  Ho<>st  '), 'Host');
  await host.createRoom({ mapId: 'chapel' });
  hostPK = host.playerKey;
  assert.equal(host.status, 'lobby');
  assert.equal(host.isHost, true);
  assert.equal(host.room.code, 'ABC234');
  assert.equal(calls[0].url, 'https://example.test/api?action=room.create');
  assert.equal(calls[0].method, 'POST');

  const guest = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  guest.setPlayerName('Guest');
  await guest.joinRoom('abc234');
  assert.equal(guest.isHost, false);
  assert.equal(guest.players.length, 2);
  assert.equal(guest.guestCount, 1);
  assert.equal(host.guestCount, 0);

  const seen = [];
  const inputs = [];
  const cmds = [];
  const states = [];
  guest.onEvent = (ev) => seen.push(ev);
  guest.onInput = (p) => inputs.push(p);
  guest.onCommand = (p) => cmds.push(p);
  guest.onState = (st, status) => states.push([st, status]);
  guest.onChange = () => {};
  pollEvents = [
    { id: 7, name: 'Host', kind: 'input', payload: { mx: 1, mz: 0, sp: 0 }, mine: false },
    { id: 8, name: 'Host', kind: 'cmd', payload: { act: 'interact' }, mine: false },
    { id: 9, name: 'Host', kind: 'ping', payload: { text: 'Run!' }, mine: false },
    { id: 10, name: 'Guest', kind: 'input', payload: { mx: 0, mz: 1, sp: 1 }, mine: true }
  ];
  await guest.poll();
  assert.equal(guest.status, 'live');
  assert.equal(guest.room.state.night, 2);
  assert.equal(seen.length, 1);
  assert.equal(inputs.length, 1);
  assert.equal(cmds.length, 1);
  assert.equal(guest.feed.length, 1);
  assert.equal(guest.lastEventId, 10);
  assert.equal(states.length, 1);
  assert.equal(states[0][1], 'live');
  assert.equal(states[0][0].v, 2);
  assert.equal(await guest.publishState({ night: 3 }), false);

  const hostInputs = [];
  const hostCmds = [];
  host.onInput = (p) => hostInputs.push(p);
  host.onCommand = (p) => hostCmds.push(p);
  await host.poll();
  assert.equal(hostInputs.length, 1);
  assert.equal(hostInputs[0].mx, 1);
  assert.equal(hostCmds[0].act, 'interact');

  assert.equal(await host.publishState({ night: 1 }), true);
  const upd = calls.at(-1);
  assert.equal(upd.action, 'room.update');
  assert.equal(upd.body.playerKey, host.playerKey);

  await guest.sendEvent('ping', { text: 'Cheer!' });
  assert.equal(guest.feed.length, 2);
  assert.equal(guest.feed.at(-1).mine, true);

  guest.sendInput({ mx: 0.5, mz: -0.5, sprint: true });
  await new Promise((r) => setTimeout(r, 5));
  const inputCall = calls.find((c) => c.action === 'room.event' && c.body.kind === 'input');
  assert.ok(inputCall);
  assert.deepEqual(inputCall.body.payload, { mx: 0.5, mz: -0.5, sp: 1 });

  await guest.sendCommand({ act: 'build', kind: 'turret', slot: 2 });
  const cmdCall = calls.find((c) => c.action === 'room.event' && c.body.kind === 'cmd');
  assert.ok(cmdCall);
  assert.deepEqual(cmdCall.body.payload, { act: 'build', kind: 'turret', slot: 2 });
});

test('online errors: short code, API error, closed room and network failure', async () => {
  const { fetch } = mockFetch((action) => {
    if (action === 'room.join') return { status: 404, data: { error: 'Room not found.' } };
    if (action === 'room.poll') return { status: 404, data: { error: 'Room closed.' } };
    if (action === 'room.create') return { you: { name: 'H', role: 'host' }, room: { code: 'XYZ789', status: 'lobby', state: {}, seq: 0, hostName: 'H', mapId: 'blackwood' }, players: [] };
    return new TypeError('fetch failed');
  });
  const c = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  await assert.rejects(() => c.joinRoom('abc'), /6-letter room code/);
  await assert.rejects(() => c.joinRoom('zzzzzz'), /Room not found/);
  await c.createRoom({});
  const host = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  await host.createRoom({});
  let closedStatus = '';
  host.onState = (st, status) => { closedStatus = status; };
  await host.poll();
  assert.equal(host.status, 'closed');
  assert.equal(host.inRoom, false);
  assert.equal(closedStatus, 'closed');
  assert.match(host.notice, /closed/i);
  await assert.rejects(() => c.uploadSave({}), /Cannot reach the online API/);
});

test('online cloud save and leaderboards call the right actions', async () => {
  const { fetch, calls } = mockFetch((action) => {
    if (action === 'save.put') return { ok: true, bytes: 2048, updatedAt: '2026-12-15T22:00:00.000Z' };
    if (action === 'save.get') return { ok: true, save: { profile: { profile: { name: 'A' } }, updatedAt: '2026-12-15T22:00:00.000Z' } };
    if (action === 'run.submit') return { ok: true, id: 3 };
    if (action === 'run.board') return { ok: true, board: 'daily', runs: [{ id: 3, name: 'A', score: 5, nights: 5, mapId: 'blackwood' }] };
    return { ok: true };
  });
  const c = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  const up = await c.uploadSave({ profile: { name: 'A' } });
  assert.equal(up.bytes, 2048);
  const save = await c.downloadSave();
  assert.equal(save.profile.profile.name, 'A');
  const sub = await c.submitRun({ name: 'A', board: 'daily', nights: 5, score: 5 });
  assert.equal(sub.id, 3);
  const board = await c.fetchBoard('daily');
  assert.equal(board.length, 1);
  assert.equal(board[0].score, 5);
  const actions = calls.map((x) => x.action);
  assert.deepEqual(actions, ['save.put', 'save.get', 'run.submit', 'run.board']);
  assert.equal(calls[2].body.playerKey, c.playerKey);
  assert.equal(calls[3].body.limit, 10);
  assert.equal(calls[3].body.filter, 'all');
  assert.match(c.backupCode(), /^hh-/);
  const restored = await c.restoreSaveWithCode('hh-other_key_12345');
  assert.equal(restored.playerKey, 'hh-other_key_12345');
  assert.equal(c.backupCode(), 'hh-other_key_12345');
  await assert.rejects(() => c.restoreSaveWithCode('bad key'), /valid backup code/);
});

test('saved guest room can resume after a reload', async () => {
  const store = new Map();
  const fakeLS = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  const prev = globalThis.localStorage;
  globalThis.localStorage = fakeLS;
  try {
    const room = { code: 'ABC234', hostName: 'Host', mode: 'solo', mapId: 'blackwood', status: 'playing', state: { v: 3, night: 2, at: 9 }, seq: 4 };
    const { fetch, calls } = mockFetch((action) => {
      if (action === 'room.join') return { you: { id: 'p-guest-a', name: 'Guest', role: 'guest' }, room, players: [] };
      if (action === 'room.leave') return { ok: true, closed: false };
      return { ok: true };
    });
    const first = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
    await first.joinRoom('abc234');
    assert.deepEqual(first._savedRoom(), { code: 'ABC234', role: 'guest' });
    const second = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
    assert.equal(second.playerKey, first.playerKey);
    let gotState = null;
    second.onState = (st) => { gotState = st; };
    const res = await second.resumeRoom();
    assert.equal(res.ok, true);
    assert.equal(res.status, 'live');
    assert.equal(gotState.v, 3);
    assert.ok(calls.filter((c) => c.action === 'room.join').length === 2);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('run tokens, filtered boards, feedback and usage reports call the right actions', async () => {
  const { fetch, calls } = mockFetch((action, body) => {
    if (action === 'run.start') return { ok: true, token: 'run-tok-1', minSecondsPerNight: 20, issuedAt: '2026-12-17T12:00:00.000Z' };
    if (action === 'run.board') return { ok: true, board: body.board, filter: body.filter, runs: [{ id: 9, name: 'A', nights: 6, score: 6, survivorId: 'shawn' }] };
    if (action === 'feedback.submit') return { ok: true, id: 12 };
    if (action === 'stats.submit') return { ok: true, stored: body.events.length };
    return { ok: true };
  });
  const c = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  const started = await c.startRun({ board: 'endless', mode: 'endless', mapId: 'blackwood', survivorId: 'shawn' });
  assert.equal(started.token, 'run-tok-1');
  assert.equal(calls[0].action, 'run.start');
  assert.equal(calls[0].body.playerKey, c.playerKey);
  assert.equal(calls[0].body.survivorId, 'shawn');

  const board = await c.fetchBoard('endless', 'standard');
  assert.equal(board.length, 1);
  assert.equal(calls[1].action, 'run.board');
  assert.equal(calls[1].body.board, 'endless');
  assert.equal(calls[1].body.filter, 'standard');
  assert.equal(calls[1].body.limit, 10);

  const fb = await c.sendFeedback({ kind: 'idea', text: 'More maps', name: 'A', appVersion: '1.4.0', platform: 'web' });
  assert.equal(fb.id, 12);
  assert.equal(calls[2].action, 'feedback.submit');
  assert.equal(calls[2].body.kind, 'idea');
  assert.equal(calls[2].body.playerKey, c.playerKey);

  const events = [{ name: 'run_start', detail: { mode: 'solo' } }];
  const st = await c.sendStats(events, { appVersion: '1.4.0', platform: 'android' });
  assert.equal(st.stored, 1);
  assert.equal(calls[3].action, 'stats.submit');
  assert.equal(calls[3].body.appVersion, '1.4.0');
  assert.equal(calls[3].body.platform, 'android');
  assert.deepEqual(calls[3].body.events, events);
});

test('joining a playing room emits live state for drop-in guests', async () => {
  const room = {
    code: 'ABC234', hostName: 'Host', mode: 'solo', mapId: 'chapel', status: 'playing', seq: 5,
    state: { v: 3, night: 2, at: 5, guests: [{ id: 'pguest', name: 'Guest', survivorId: 'ellis' }] }
  };
  const { fetch } = mockFetch((action) => {
    if (action === 'room.join') return {
      you: { id: 'pguest', name: 'Guest', role: 'guest' }, room,
      players: [{ id: 'phost', name: 'Host', role: 'host', online: true }]
    };
    if (action === 'room.leave') return { ok: true };
    return { ok: true };
  });
  const c = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  let got = null;
  c.onState = (state, status) => { got = { state, status }; };
  await c.joinRoom('ABC234');
  assert.equal(c.status, 'live');
  assert.equal(c.you.id, 'pguest');
  assert.ok(got);
  assert.equal(got.status, 'live');
  assert.equal(got.state.v, 3);
  assert.equal(got.state.guests[0].id, 'pguest');
});

test('live co-op sync batches state, input and events in one request', async () => {
  const base = { code: 'ABC234', hostName: 'Host', mode: 'solo', mapId: 'chapel', status: 'playing' };
  let serverSeq = 0;
  let serverState = { v: 3, night: 1, at: 0, guests: [] };
  const { fetch, calls } = mockFetch((action, body) => {
    if (action === 'room.create') {
      return { you: { id: 'phost', name: 'Host', role: 'host' }, room: { ...base, status: 'lobby', seq: 0, state: {} }, players: [] };
    }
    if (action === 'room.join') {
      return {
        you: { id: 'pguest', name: 'Guest', role: 'guest' },
        room: { ...base, seq: serverSeq, state: serverState },
        players: [{ id: 'phost', name: 'Host', role: 'host', online: true }, { id: 'pguest', name: 'Guest', role: 'guest', online: true }]
      };
    }
    if (action === 'room.sync') {
      if (body.state) {
        serverState = body.state;
        serverSeq += 1;
        return { ok: true, room: { ...base, seq: serverSeq }, players: [], events: [] };
      }
      return {
        ok: true,
        room: { ...base, seq: serverSeq, ...(Number(body.seq) !== serverSeq ? { state: serverState } : {}) },
        players: [], events: []
      };
    }
    return { ok: true };
  });

  // Host: one sync sends the snapshot and takes the new sequence without an echoed state.
  const host = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  host.game = { ...fakeGame(), coop: true, state: 'playing' };
  await host.createRoom({ mapId: 'chapel' });
  host.room.status = 'playing';
  await host.syncCoop();
  const hostCall = calls.at(-1);
  assert.equal(hostCall.action, 'room.sync');
  assert.equal(hostCall.body.state.v, 3);
  assert.equal(host.room.seq, 1);
  assert.equal(host.room.state.v, 3);
  assert.equal(await host.publishState({ v: 3, night: 2 }), true);

  // Guest: input rides in room.sync; unchanged sequence keeps the cached state.
  const guest = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  const guestGame = { coopGuest: true, state: 'playing' };
  guest.game = guestGame;
  const states = [];
  guest.onState = (st, status) => states.push([st, status]);
  guest.onChange = () => {};
  await guest.joinRoom('ABC234');
  assert.equal(guest.room.seq, 1);
  states.length = 0;
  const cached = guest.room.state;
  const beforeInputCalls = calls.length;
  guest.sendInput({ mx: 0.5, mz: 0, sprint: true });
  await guest.syncCoop();
  const guestCall = calls.slice(beforeInputCalls).find((c) => c.action === 'room.sync');
  assert.ok(guestCall);
  assert.deepEqual(guestCall.body.input, { mx: 0.5, mz: 0, sp: 1 });
  assert.equal(guest.room.seq, 1);
  assert.equal(guest.room.state, cached);
  assert.equal(states.length, 0);
  assert.ok(!calls.slice(beforeInputCalls).some((c) => c.action === 'room.event' || c.action === 'room.poll'));

  // Host publishes a new snapshot (seq 2), then the guest sync brings the state and input.
  host.game.resources.cash = 999;
  await host.syncCoop();
  assert.equal(serverSeq, 2);
  guest.sendInput({ mx: 0, mz: 0, sprint: false });
  await guest.syncCoop();
  assert.equal(guest.room.seq, 2);
  assert.equal(guest.room.state.res[0], 999);
  assert.equal(states.length, 1);
  assert.equal(states[0][1], 'live');

  // Tick routes live co-op to sync only.
  const beforeTick = calls.length;
  guest.tick(0.25);
  await new Promise((r) => setTimeout(r, 10));
  const tickCalls = calls.slice(beforeTick);
  assert.ok(tickCalls.some((c) => c.action === 'room.sync'));
  assert.ok(!tickCalls.some((c) => c.action === 'room.poll' || c.action === 'room.event'));
});

test('co-op sync falls back to the separate calls on an older API', async () => {
  const base = { code: 'ABC234', hostName: 'Host', mode: 'solo', mapId: 'chapel', status: 'playing' };
  const { fetch, calls } = mockFetch((action, body) => {
    if (action === 'room.sync') return { status: 404, data: { error: 'Unknown action.' } };
    if (action === 'room.create') {
      return { you: { id: 'phost', name: 'Host', role: 'host' }, room: { ...base, status: 'lobby', seq: 0, state: {} }, players: [] };
    }
    if (action === 'room.update') return { ok: true, room: { ...base, seq: 1, state: body.state } };
    if (action === 'room.poll') return { you: { name: 'Host', role: 'host' }, room: { ...base, seq: 1, state: body.state || { at: 0 } }, players: [], events: [] };
    if (action === 'room.event') return { ok: true, id: 1 };
    return { ok: true };
  });
  const host = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  host.game = { coop: true, state: 'playing' };
  await host.createRoom({ mapId: 'chapel' });
  host.room.status = 'playing';
  await host.syncCoop();
  assert.equal(host._syncUnsupported, true);
  const n = calls.length;
  for (let i = 0; i < 5; i++) host.tick(0.1);
  await new Promise((r) => setTimeout(r, 10));
  const tickCalls = calls.slice(n);
  assert.ok(!tickCalls.some((c) => c.action === 'room.sync'));
  assert.ok(tickCalls.some((c) => c.action === 'room.poll'));
  assert.ok(tickCalls.some((c) => c.action === 'room.update'));

  // Guests on the old API send input events again.
  const guest = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  guest.room = { ...base, seq: 1, state: { at: 0 } };
  guest.game = { coopGuest: true, state: 'playing' };
  guest._syncUnsupported = true;
  guest.sendInput({ mx: 1, mz: 0, sprint: false });
  await new Promise((r) => setTimeout(r, 10));
  const inputCall = calls.find((c) => c.action === 'room.event' && c.body.kind === 'input');
  assert.ok(inputCall);
  assert.equal(inputCall.body.payload.mx, 1);
});

test('accounts: register, login, stored session, score sync and public board', async () => {
  const local = new Map();
  const fake = {
    getItem: (k) => (local.has(k) ? local.get(k) : null),
    setItem: (k, v) => local.set(k, String(v)),
    removeItem: (k) => local.delete(k)
  };
  const prevLS = globalThis.localStorage;
  globalThis.localStorage = fake;
  try {
    let meToken = 'b'.repeat(64);
    const { fetch, calls } = mockFetch((action, body) => {
      if (action === 'account.register') {
        if (body.username !== 'NewPlayer') return { status: 400, data: { error: 'Username must be 3-20 letters, numbers, _ . or -.' } };
        return { ok: true, token: 'a'.repeat(64), account: { username: body.username, cash: 0, research: 0, prestige: 0 } };
      }
      if (action === 'account.login') {
        if (body.password !== 'secret1') return { status: 401, data: { error: 'Wrong username or password.' } };
        return { ok: true, token: meToken, account: { username: 'Mara', cash: 1200, research: 300, prestige: 2 } };
      }
      if (action === 'account.me') {
        if (body.token !== meToken) return { status: 401, data: { error: 'Login expired. Log in again.' } };
        return { ok: true, account: { username: 'Mara', cash: 1500, research: 400, prestige: 3 } };
      }
      if (action === 'account.sync') {
        return { ok: true, account: { username: 'Mara', cash: Math.max(1500, body.cash), research: Math.max(400, body.research), prestige: Math.max(3, body.prestige) } };
      }
      if (action === 'account.board') {
        return {
          ok: true, sort: body.sort,
          accounts: [
            { rank: 1, username: 'Mara', cash: 5000, research: 900, prestige: 4 },
            { rank: 2, username: 'NewPlayer', cash: 1200, research: 100, prestige: 0 }
          ]
        };
      }
      if (action === 'account.logout') return { ok: true };
      return { ok: true };
    });

    const c = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
    assert.equal(c.account, null);
    assert.equal(c.loggedIn, false);
    await assert.rejects(() => c.registerAccount('bad name!', 'secret1'), /Username must be/);
    const reg = await c.registerAccount('NewPlayer', 'secret1');
    assert.equal(reg.token, 'a'.repeat(64));
    assert.equal(c.account.username, 'NewPlayer');
    assert.equal(c.loggedIn, true);
    assert.equal(JSON.parse(local.get('hauntehall.account.v1')).token, 'a'.repeat(64));

    const out = await c.logoutAccount();
    assert.equal(out.ok, true);
    assert.equal(c.account, null);
    assert.equal(local.has('hauntehall.account.v1'), false);

    await assert.rejects(() => c.loginAccount('Mara', 'wrong'), /Wrong username or password/);
    const login = await c.loginAccount('Mara', 'secret1');
    assert.equal(login.account.cash, 1200);
    assert.equal(c.account.token, meToken);

    // A reload keeps the session and resumes it.
    const c2 = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
    assert.equal(c2.account.username, 'Mara');
    const resumed = await c2.resumeAccount();
    assert.equal(resumed.cash, 1500);
    assert.equal(resumed.research, 400);
    assert.equal(c2.account.prestige, 3);

    const synced = await c2.syncAccount({ cash: 5000, research: 900, prestige: 4 });
    assert.equal(synced.cash, 5000);
    assert.equal(synced.research, 900);
    assert.equal(synced.prestige, 4);
    assert.ok(calls.some((call) => call.action === 'account.sync' && call.body.cash === 5000 && call.body.research === 900 && call.body.prestige === 4));
    const googol = '9' + '0'.repeat(200);
    await c2.syncAccount({ cash: googol, research: googol, prestige: 4 });
    const bigCall = calls.filter((call) => call.action === 'account.sync').pop();
    assert.equal(bigCall.body.cash, googol, 'exact huge cash is sent as a decimal string');
    assert.equal(bigCall.body.research, googol, 'exact huge research is sent as a decimal string');
    assert.equal(c2.account.cash, googol, 'the saved account keeps the exact total');

    const board = await c2.fetchAccountBoard('prestige', 10);
    assert.equal(board[0].username, 'Mara');
    assert.equal(board[0].prestige, 4);
    assert.equal(board[0].research, 900);
    assert.ok(calls.some((call) => call.action === 'account.board' && call.body.sort === 'prestige' && call.body.limit === 10));
    await c2.fetchAccountBoard('research', 10);
    assert.ok(calls.some((call) => call.action === 'account.board' && call.body.sort === 'research' && call.body.limit === 10));
    await c2.fetchAccountBoard('unknown', 10);
    assert.ok(calls.some((call, i) => i === calls.length - 1 && call.action === 'account.board' && call.body.sort === 'cash'));

    // A rejected session clears the stored login.
    meToken = 'c'.repeat(64);
    assert.equal(await c2.resumeAccount(), null);
    assert.equal(c2.account, null);
    assert.equal(local.has('hauntehall.account.v1'), false);

    // Logged-out sync does not call the API.
    const count = calls.length;
    assert.equal(await c2.syncAccount({ cash: 10, research: 10, prestige: 1 }), null);
    assert.equal(calls.length, count);
  } finally {
    if (prevLS === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLS;
  }
});

test('a second tab in the host browser joins with its own guest key', async () => {
  const local = new Map();
  const session = new Map();
  const fake = (m) => ({
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k)
  });
  const prevLS = globalThis.localStorage;
  const prevSS = globalThis.sessionStorage;
  globalThis.localStorage = fake(local);
  globalThis.sessionStorage = fake(session);
  try {
    local.set('hauntehall.hostroom.v1', JSON.stringify({ code: 'ABC234', at: Date.now() }));
    const joins = [];
    const { fetch } = mockFetch((action, body) => {
      if (action === 'room.join') {
        joins.push(body.playerKey);
        return {
          you: { id: 'p-guest', name: 'Guest', role: 'guest' },
          room: { code: 'ABC234', hostName: 'Host', status: 'lobby', state: {}, seq: 1 },
          players: [{ name: 'Host', role: 'host' }, { name: 'Guest', role: 'guest' }]
        };
      }
      return { ok: true };
    });
    const c = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
    await c.joinRoom('ABC234');
    assert.notEqual(joins[0], c._basePlayerKey);
    assert.notEqual(joins[0], local.get('hauntehall.player.v1'));
    assert.equal(c._savedRoom().key, joins[0]);
    assert.equal(c.you.role, 'guest');
    // A new tab has an empty sessionStorage, so it gets a different guest key.
    session.clear();
    const c2 = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
    await c2.joinRoom('ABC234');
    assert.notEqual(joins[1], joins[0]);
    // Reload resume uses the saved tab key.
    const c3 = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
    c3.joinRoom = c3.joinRoom;
    const res = await c3.resumeRoom();
    assert.equal(res.ok, true);
    assert.equal(c3.you.role, 'guest');
  } finally {
    if (prevLS === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLS;
    if (prevSS === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = prevSS;
  }
});

test('validated leaderboard: progress runs are queued, submitted and credited', async () => {
  const local = new Map();
  const fake = {
    getItem: (k) => (local.has(k) ? local.get(k) : null),
    setItem: (k, v) => local.set(k, String(v)),
    removeItem: (k) => local.delete(k)
  };
  const prevLS = globalThis.localStorage;
  globalThis.localStorage = fake;
  try {
    const token = 'd'.repeat(64);
    let submitMode = 'ok';
    let startFails = false;
    const { fetch, calls } = mockFetch((action, body) => {
      if (action === 'account.login') return { ok: true, token, account: { username: 'Runner', cash: 0, research: 0, prestige: 0 } };
      if (action === 'account.logout') return { ok: true };
      if (action === 'progress.start') {
        if (startFails) return { status: 500, data: { error: 'Server error. Try again.' } };
        return { ok: true, sessionId: 'sess-1', startedAt: '2026-12-22T00:00:00.000Z', expiresAt: '2026-12-22T06:00:00.000Z', minSecondsPerNight: 20 };
      }
      if (action === 'progress.submit') {
        if (submitMode === 'throw') throw new TypeError('offline');
        if (submitMode === 'flag') return { ok: true, verified: false, flagged: true, reasons: ['nights'], credited: null };
        return { ok: true, verified: true, flagged: false, credited: { cash: body.cash, scrap: body.scrap }, profile: { cash: body.cash }, session: { id: body.sessionId, status: 'accepted' } };
      }
      if (action === 'progress.prestige') {
        const ok = body.prestige <= 1;
        return { ok: true, verified: ok, profile: { prestige: body.prestige }, reason: ok ? '' : 'Not enough lifetime research for that prestige.' };
      }
      if (action === 'leaderboard.get') return { ok: true, category: body.category, updatedAt: '', total: 1, top: [], featured: [], me: null, searchResults: [] };
      if (action === 'leaderboard.claim') return { ok: true, id: body.id, echoes: 500 };
      return { ok: true };
    });
    const c = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
    // Logged out: no session and nothing queued.
    assert.equal(await c.beginProgressRun({ mode: 'solo', mapId: 'blackwood', survivorId: 'mara' }), null);
    assert.equal(c.queueRunSummary({ sessionId: 'x' }).queued, false);
    assert.equal(c.pendingRuns(), 0);

    await c.loginAccount('Runner', 'secret1');
    const started = await c.beginProgressRun({ mode: 'solo', mapId: 'blackwood', survivorId: 'mara', character: 'mara' });
    assert.equal(started.sessionId, 'sess-1');
    assert.equal(typeof started.expiresAt, 'string');
    const startCall = calls.find((x) => x.action === 'progress.start');
    assert.equal(startCall.body.token, token);
    assert.equal(startCall.body.mode, 'solo');
    assert.equal(startCall.body.mapId, 'blackwood');
    assert.equal(startCall.body.survivorId, 'mara');
    assert.equal(startCall.body.character, 'mara');
    // A delayed token still resolves; an API error fails soft to null.
    const slow = await c.beginProgressRun({ mode: 'solo', mapId: 'blackwood', survivorId: 'mara', delayMs: 5 });
    assert.equal(slow.sessionId, 'sess-1');
    startFails = true;
    assert.equal(await c.beginProgressRun({ mode: 'solo' }), null);
    startFails = false;

    const credited = [];
    const rejected = [];
    c.onProgressCredited = (item, res) => credited.push({ item, res });
    c.onProgressRejected = (item, reasons) => rejected.push({ item, reasons });

    // Offline: the run stays queued and is saved.
    submitMode = 'throw';
    const queued = c.queueRunSummary({ sessionId: started.sessionId, mode: 'solo', mapId: 'blackwood', survivorId: 'mara', character: 'mara', name: 'Runner', nights: 2, kills: 3, bossKills: 0, cash: 460.9, scrap: 12.1, gold: 0, electric: 4, research: 12, playSeconds: 90, win: false });
    assert.equal(queued.queued, true);
    const first = await queued.flushed;
    assert.equal(first.pending, 1);
    assert.equal(first.verified, 0);
    assert.equal(c.pendingRuns(), 1);
    const stored = JSON.parse(local.get('hauntehall.runqueue.v1'));
    assert.equal(stored.length, 1);
    assert.equal(stored[0].token, token);

    // A reload keeps the queue.
    const c2 = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
    assert.equal(c2.pendingRuns(), 1);

    // Back online: the queued run is verified and leaves the queue.
    submitMode = 'ok';
    let queueCount = -1;
    c2.onQueueChange = (n) => { queueCount = n; };
    c2.onProgressCredited = c.onProgressCredited;
    c2.onProgressRejected = c.onProgressRejected;
    const second = await c2.flushRunQueue();
    assert.equal(second.verified, 1);
    assert.equal(second.pending, 0);
    assert.equal(queueCount, 0);
    assert.equal(credited.length, 1);
    assert.equal(credited[0].item.nights, 2);
    const submit = calls.find((x) => x.action === 'progress.submit');
    assert.equal(submit.body.token, token);
    assert.equal(submit.body.sessionId, 'sess-1');
    assert.equal(submit.body.cash, '460');
    assert.equal(submit.body.scrap, '12');
    assert.equal(submit.body.electric, '4');
    assert.equal(submit.body.playSeconds, 90);

    // A flagged run is removed and reported.
    submitMode = 'flag';
    const flagged = c2.queueRunSummary({ sessionId: 'sess-2', mode: 'solo', mapId: 'blackwood', survivorId: 'mara', nights: 50, kills: 0, cash: '1000', playSeconds: 30 });
    await flagged.flushed;
    assert.equal(rejected.length, 1);
    assert.deepEqual(rejected[0].reasons, ['nights']);
    assert.equal(c2.pendingRuns(), 0);

    // A permanent 400/404/409 rejection also removes the run.
    const bad = c2.queueRunSummary({ sessionId: 'sess-2b', mode: 'solo', mapId: 'blackwood', survivorId: 'mara', nights: 1, playSeconds: 30 });
    submitMode = 'gone';
    c2.call = ((orig) => async (action, body) => {
      if (action === 'progress.submit' && submitMode === 'gone') { const e = new Error('That run was already posted.'); e.status = 409; throw e; }
      return orig.call(c2, action, body);
    })(c2.call);
    await bad.flushed;
    assert.equal(rejected.length, 2);
    assert.equal(c2.pendingRuns(), 0);

    // Big currency values are sent as plain digit strings.
    submitMode = 'ok';
    const bigRun = c2.queueRunSummary({ sessionId: 'sess-3', mode: 'solo', mapId: 'blackwood', survivorId: 'shawn', nights: 1, kills: 1, cash: Big.from('12345678901234567890'), research: Big.from(2).mul('1e30'), playSeconds: 60 });
    await bigRun.flushed;
    const bigSubmit = calls.filter((x) => x.action === 'progress.submit').pop();
    assert.equal(bigSubmit.body.cash, '12345678901234567890');
    assert.equal(bigSubmit.body.research, '2000000000000000000000000000000');

    // A different account never submits the previous account's queued run.
    c2.runQueue = [c2._cleanRunItem({ sessionId: 'sess-old', token, mode: 'solo', mapId: 'blackwood', name: 'Runner', nights: 1 })];
    c2._saveRunQueue();
    c2.account = { ...c2.account, token: 'e'.repeat(64) };
    const before = calls.length;
    const other = await c2.flushRunQueue();
    assert.equal(other.sent, 0);
    assert.equal(c2.pendingRuns(), 0);
    assert.equal(calls.length, before);

    // Prestige, leaderboard reads and reward claims.
    c2._setAccount(token, { username: 'Runner' });
    const pres = await c2.syncPrestige(1);
    assert.equal(pres.verified, true);
    const presBad = await c2.syncPrestige(500);
    assert.equal(presBad.verified, false);
    assert.match(presBad.reason, /Not enough/);
    const board = await c2.fetchLeaderboard({ category: 'kills', limit: 100, search: 'run' });
    assert.equal(board.category, 'kills');
    const getCall = calls.filter((x) => x.action === 'leaderboard.get').pop();
    assert.equal(getCall.body.category, 'kills');
    assert.equal(getCall.body.limit, 100);
    assert.equal(getCall.body.search, 'run');
    assert.equal(getCall.body.token, token);
    const claim = await c2.claimLeaderboardReward('top100');
    assert.deepEqual(claim, { ok: true, id: 'top100', echoes: 500 });

    // Logged out: no progress.start call, nothing queued or flushed.
    c2.logoutAccount();
    const n = calls.length;
    assert.equal(await c2.beginProgressRun({ mode: 'solo' }), null);
    assert.equal(await c2.syncPrestige(2), null);
    await assert.rejects(() => c2.claimLeaderboardReward('top100'), /Log in first/);
    assert.equal(c2.flushRunQueue && (await c2.flushRunQueue()).sent, 0);
    assert.equal(calls.length, n);
  } finally {
    if (prevLS === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLS;
  }
});
