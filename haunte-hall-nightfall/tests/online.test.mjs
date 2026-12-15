import test from 'node:test';
import assert from 'node:assert/strict';
import { OnlineClient, buildCoopSnapshot, cleanCode, DEFAULT_API } from '../src/net/Online.js';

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

test('online helpers: code cleaning, snapshot and default API', () => {
  assert.equal(cleanCode(' ab-c12 3 '), 'ABC123');
  assert.equal(cleanCode('abcdefg'), 'ABCDEF');
  assert.match(DEFAULT_API, /^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/hauntehall-api$/);
  const game = {
    mapDef: { id: 'chapel' }, mode: 'solo', endless: true, night: 3, maxNights: 5, phase: 'night', timer: 41.2,
    player: { hp: 74.6, maxHp: 100 }, resources: { cash: 320.4, scrap: 15.6, power: 4.2 },
    matchStats: { kills: 6 }, playerRoom: { door: { hp: 120.5, maxHp: 200, level: 2 } }
  };
  const snap = buildCoopSnapshot(game);
  assert.equal(snap.mapId, 'chapel');
  assert.equal(snap.timer, 42);
  assert.equal(snap.hp, 75);
  assert.equal(snap.cash, 320);
  assert.equal(snap.scrap, 16);
  assert.equal(snap.door.hp, 121);
  assert.equal(snap.ended, false);
  const bare = buildCoopSnapshot({});
  assert.equal(bare.door, null);
  assert.equal(bare.night, 1);
});

test('online rooms: create, join, poll and live state', async () => {
  const room = { code: 'ABC234', hostName: 'Host', mode: 'solo', mapId: 'chapel', status: 'lobby', state: {}, seq: 0 };
  const { fetch, calls } = mockFetch((action, body) => {
    if (action === 'room.create') return { you: { name: body.name, role: 'host' }, room, players: [{ name: 'Host', role: 'host', online: true }] };
    if (action === 'room.join') return { you: { name: body.name, role: 'guest' }, room, players: [{ name: 'Host', role: 'host', online: true }, { name: 'Guest', role: 'guest', online: true }] };
    if (action === 'room.poll') return { you: { name: 'Guest', role: 'guest' }, room: { ...room, status: 'playing', seq: 2, state: { night: 2, at: 5 } }, players: [], events: [{ id: 9, name: 'Host', kind: 'ping', payload: { text: 'Run!' }, mine: false }] };
    if (action === 'room.update') return { ok: true, room: { ...room, status: body.status || 'playing', state: body.state || room.state, seq: 1 } };
    return { ok: true };
  });
  const host = new OnlineClient(null, { fetch, api: 'https://example.test/api' });
  host.setPlayerName('Host Player');
  assert.equal(host.setPlayerName('  Ho<>st  '), 'Host');
  await host.createRoom({ mapId: 'chapel' });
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

  const seen = [];
  guest.onEvent = (ev) => seen.push(ev);
  let changed = 0;
  guest.onChange = () => { changed++; };
  await guest.poll();
  assert.equal(guest.status, 'live');
  assert.equal(guest.room.state.night, 2);
  assert.equal(seen.length, 1);
  assert.equal(guest.feed.length, 1);
  assert.equal(guest.lastEventId, 9);
  assert.ok(changed >= 1);
  assert.equal(await guest.publishState({ night: 3 }), false);

  assert.equal(await host.publishState({ night: 1 }), true);
  const upd = calls.at(-1);
  assert.equal(upd.action, 'room.update');
  assert.equal(upd.body.playerKey, host.playerKey);

  await guest.sendEvent('ping', { text: 'Cheer!' });
  assert.equal(guest.feed.length, 2);
  assert.equal(guest.feed.at(-1).mine, true);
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
  await host.poll();
  assert.equal(host.status, 'closed');
  assert.equal(host.inRoom, false);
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
