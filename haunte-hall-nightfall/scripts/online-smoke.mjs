// Smoke test for the stand-alone Haunte Hall online API (hauntehall-api).
// Usage: node scripts/online-smoke.mjs
// Uses random player keys and cleans up its room and its test board entry.
const API = process.env.ONLINE_API || 'https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api';

const post = async (action, body = {}) => {
  const res = await fetch(`${API}?action=${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...body })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} failed (${res.status}): ${data.error || 'bad response'}`);
  return data;
};
const check = (cond, label) => {
  if (!cond) throw new Error(`FAIL: ${label}`);
  console.log(`ok - ${label}`);
};
const rnd = () => Math.random().toString(36).slice(2, 10);

const health = await (await fetch(`${API}?action=health`)).json();
check(health.ok === true && health.service === 'hauntehall-api', 'public health (no key needed)');

const hostKey = `host_${rnd()}${rnd()}`;
const guestKey = `guest_${rnd()}${rnd()}`;
const tag = `Smoke${rnd().slice(0, 4)}`;

const created = await post('room.create', { playerKey: hostKey, name: `${tag} Host`, mapId: 'chapel', mode: 'solo' });
check(created.room && /^[A-Z0-9]{6}$/.test(created.room.code), `room created with code ${created.room.code}`);
check(created.room.host_key === undefined, 'host key is not leaked');
const code = created.room.code;

const joined = await post('room.join', { playerKey: guestKey, name: `${tag} Guest`, code });
check(joined.players.length === 2 && joined.you.role === 'guest', 'guest joined the lobby');

const updated = await post('room.update', { playerKey: hostKey, code, status: 'playing', state: { night: 2, phase: 'night', timer: 42.5, door: 80, cash: 300, host: 'H', hp: 75 } });
check(updated.room.status === 'playing' && updated.room.seq === 1, 'host published match state');

const ev = await post('room.event', { playerKey: guestKey, code, kind: 'ping', payload: { text: 'Help at the east door!' } });
check(ev.ok && ev.id > 0, 'guest sent an event');

const polled = await post('room.poll', { playerKey: hostKey, code, after: 0 });
check(polled.room.state.night === 2 && polled.events.length === 1 && polled.events[0].kind === 'ping', 'host sees live state and guest event');
check(polled.players[0].online === true, 'players show online');

let rejected = false;
try { await post('room.update', { playerKey: guestKey, code, status: 'ended' }); } catch { rejected = true; }
check(rejected, 'guest cannot change room state');

await post('save.put', { playerKey: hostKey, profile: { v: 2, profile: { name: tag, xp: 123 } } });
const got = await post('save.get', { playerKey: hostKey });
check(got.save && got.save.profile.profile.xp === 123, 'cloud save round-trip');
const empty = await post('save.get', { playerKey: `nobody_${rnd()}${rnd()}` });
check(empty.save === null, 'missing cloud save returns null');

await post('run.submit', { playerKey: hostKey, name: tag, board: 'endless', mode: 'endless', mapId: 'chapel', survivorId: 'mara', nights: 7, score: 7 });
await post('run.submit', { playerKey: hostKey, name: tag, board: 'daily', mode: 'solo', mapId: 'blackwood', survivorId: 'mara', nights: 5, score: 5 });
const board = await post('run.board', { board: 'endless', limit: 25 });
check(board.runs.some((r) => r.name === tag && r.score === 7), 'endless leaderboard lists the run');
const daily = await post('run.board', { board: 'daily', limit: 25 });
check(daily.runs.some((r) => r.name === tag && r.score === 5), 'daily leaderboard lists the run');

const bad = await fetch(`${API}?action=nope`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"nope"}' });
check(bad.status === 404, 'unknown action is rejected');

await post('room.leave', { playerKey: guestKey, code });
const left = await post('room.leave', { playerKey: hostKey, code });
check(left.closed === true, 'host leave closes the room');
console.log(JSON.stringify({ ok: true, tag, code }));
