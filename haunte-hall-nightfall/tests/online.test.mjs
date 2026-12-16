import test from 'node:test';
import assert from 'node:assert/strict';
import { OnlineClient, buildCoopSnapshot, cleanCode, cleanInput, cleanCommand, DEFAULT_API, STATE_LIMIT } from '../src/net/Online.js';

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
  const coopPlayer = { hp: 90, maxHp: 100, x: 5.678, z: 6.789, facing: -1, alive: true, sleeping: false, hidden: true };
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
  assert.equal(snap.v, 2);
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
  assert.equal(snap.rooms.length, 1);
  assert.deepEqual(snap.rooms[0], [0, 2, 121, 200, 2, 0, 0]);
  assert.equal(snap.structs.length, 1);
  assert.equal(snap.structs[0][0], 0);
  assert.equal(snap.structs[0][1], 0);
  assert.equal(snap.structs[0][4], 1);
  assert.equal(snap.structs[0][5], 50);
  assert.equal(snap.structs[0][6], 1);
  assert.equal(snap.monsters.length, 1);
  assert.equal(snap.monsters[0][1], 12.3);
  assert.equal(snap.monsters[0][4], 50);
  assert.equal(snap.bots.length, 1);
  assert.deepEqual(snap.scrapTaken, [0]);

  const bare = buildCoopSnapshot({});
  assert.equal(bare.door, null);
  assert.equal(bare.night, 1);
  assert.equal(bare.guest, null);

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
});
