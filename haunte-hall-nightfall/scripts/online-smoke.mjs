// Smoke test for the stand-alone Haunte Hall online API (hauntehall-api).
// Usage: node scripts/online-smoke.mjs
// Uses random player keys and cleans up its room, its test save and its board rows.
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
check(health.ok === true && health.service === 'hauntehall-api' && health.version === 3, 'public health (no key needed), API v3');

const hostKey = `host_${rnd()}${rnd()}`;
const guestKey = `guest_${rnd()}${rnd()}`;
const tag = `Smoke${rnd().slice(0, 4)}`;

const created = await post('room.create', { playerKey: hostKey, name: `${tag} Host`, mapId: 'chapel', mode: 'solo' });
check(created.room && /^[A-Z0-9]{6}$/.test(created.room.code), `room created with code ${created.room.code}`);
check(created.room.host_key === undefined, 'host key is not leaked');
check(/^p[0-9a-f]{16}$/.test(created.you.id), 'public player id is issued');
check(!JSON.stringify(created).includes(hostKey), 'raw player key is not in the response');
const code = created.room.code;

const joined = await post('room.join', { playerKey: guestKey, name: `${tag} Guest`, code });
check(joined.players.length === 2 && joined.you.role === 'guest', 'guest joined the lobby');
check(joined.you.id !== created.you.id && joined.players.some((p) => p.id === joined.you.id), 'each guest has a distinct public id');

// A co-op snapshot can be larger than the old 6 KB link state.
const bigState = { v: 3, night: 2, phase: 'night', timer: 42.5, cash: 300, hp: 75, guests: [{ id: joined.you.id, survivorId: 'ellis' }], pad: 'x'.repeat(9000) };
const updated = await post('room.update', { playerKey: hostKey, code, status: 'playing', state: bigState });
check(updated.room.status === 'playing' && updated.room.seq === 1 && updated.room.state.v === 3, 'host published a v3 co-op state over 6 KB');

const late = await post('room.join', { playerKey: guestKey, name: `${tag} Guest`, code });
check(late.you.role === 'guest' && late.room.status === 'playing', 'existing guest can rejoin a playing room');
let lateBlocked = false;
try { await post('room.join', { playerKey: `late_${rnd()}${rnd()}`, name: 'Late', code }); } catch { lateBlocked = true; }
check(lateBlocked, 'a new guest cannot join a playing room');

const ev = await post('room.event', { playerKey: guestKey, code, kind: 'ping', payload: { text: 'Help at the east door!' } });
check(ev.ok && ev.id > 0, 'guest sent a ping event');

const in1 = await post('room.event', { playerKey: guestKey, code, kind: 'input', payload: { mx: 1, mz: 0, sp: 0 } });
const in2 = await post('room.event', { playerKey: guestKey, code, kind: 'input', payload: { mx: 0, mz: 1, sp: 1 } });
const cmd = await post('room.event', { playerKey: guestKey, code, kind: 'cmd', payload: { act: 'build', kind: 'turret', slot: 2 } });
check(in1.ok && in2.ok && cmd.ok, 'guest sent move input and a build command');

const polled = await post('room.poll', { playerKey: hostKey, code, after: 0 });
const kinds = polled.events.map((e) => e.kind);
check(polled.room.state.v === 3 && polled.room.state.night === 2, 'host sees the v3 co-op state');
check(polled.you.id === created.you.id && polled.events.some((e) => e.playerId === joined.you.id), 'poll carries public player ids');
check(kinds.filter((k) => k === 'input').length === 1 && polled.events.some((e) => e.kind === 'input' && e.payload.mz === 1), 'newest guest input replaces the older input');
check(polled.events.some((e) => e.kind === 'cmd' && e.payload.act === 'build' && e.payload.slot === 2), 'host sees the guest build command');
check(polled.events.some((e) => e.kind === 'ping'), 'host still sees guest pings');
check(polled.players[0].online === true, 'players show online');

let rejected = false;
try { await post('room.update', { playerKey: guestKey, code, status: 'ended' }); } catch { rejected = true; }
check(rejected, 'guest cannot change room state');

let badKind = false;
try { await post('room.event', { playerKey: guestKey, code, kind: 'hack', payload: {} }); } catch { badKind = true; }
check(badKind, 'unknown event kind is rejected');

await post('save.put', { playerKey: hostKey, profile: { v: 2, profile: { name: tag, xp: 123 } } });
const got = await post('save.get', { playerKey: hostKey });
check(got.save && got.save.profile.profile.xp === 123, 'cloud save round-trip');
const restored = await post('save.get', { playerKey: hostKey });
check(restored.save && restored.save.profile.profile.xp === 123, 'backup code can read the same cloud save');
const empty = await post('save.get', { playerKey: `nobody_${rnd()}${rnd()}` });
check(empty.save === null, 'missing cloud save returns null');

await post('run.submit', { playerKey: hostKey, name: tag, board: 'endless', mode: 'endless', mapId: 'chapel', survivorId: 'mara', nights: 7, score: 7 });
await post('run.submit', { playerKey: hostKey, name: `${tag}W`, board: 'endless', mode: 'endless', mapId: 'chapel', survivorId: 'wayne', nights: 6, score: 6 });
await post('run.submit', { playerKey: hostKey, name: tag, board: 'daily', mode: 'solo', mapId: 'blackwood', survivorId: 'mara', nights: 5, score: 5 });
const wayneSolo = await post('run.submit', { playerKey: hostKey, name: `${tag}WS`, board: 'endless', mode: 'solo', mapId: 'chapel', survivorId: 'wayne', nights: 3, score: 3 });
check(wayneSolo.ok, 'Wayne run in solo mode is accepted');
const shawnRun = await post('run.submit', { playerKey: hostKey, name: `${tag}S`, board: 'endless', mode: 'solo', mapId: 'blackwood', survivorId: 'shawn', nights: 4, score: 4 });
const tiffRun = await post('run.submit', { playerKey: hostKey, name: `${tag}T`, board: 'endless', mode: 'endless', mapId: 'chapel', survivorId: 'tiff', nights: 4, score: 4 });
const jessRun = await post('run.submit', { playerKey: hostKey, name: `${tag}J`, board: 'daily', mode: 'solo', mapId: 'hollowcreek', survivorId: 'jess', nights: 4, score: 4 });
check(shawnRun.ok && tiffRun.ok && jessRun.ok, 'runs with shawn, tiff and jess are accepted');
const board = await post('run.board', { board: 'endless', limit: 25 });
check(board.runs.some((r) => r.name === tag && r.score === 7), 'endless leaderboard lists the run');
check(board.runs.some((r) => r.name === `${tag}W` && r.survivorId === 'wayne' && r.score === 6), 'endless leaderboard lists the Wayne run');
const daily = await post('run.board', { board: 'daily', limit: 25 });
check(daily.runs.some((r) => r.name === tag && r.score === 5), 'daily leaderboard lists the run');

let badScore = false;
try { await post('run.submit', { playerKey: hostKey, name: tag, board: 'endless', mode: 'endless', mapId: 'chapel', nights: 5, score: 50000 }); } catch { badScore = true; }
check(badScore, 'run with score not equal to nights is rejected');
let badMap = false;
try { await post('run.submit', { playerKey: hostKey, name: tag, board: 'endless', mode: 'endless', mapId: 'nowhere', nights: 5, score: 5 }); } catch { badMap = true; }
check(badMap, 'run with an unknown map is rejected');
let badSurvivor = false;
try { await post('run.submit', { playerKey: hostKey, name: tag, board: 'endless', mode: 'endless', mapId: 'chapel', survivorId: 'nobody', nights: 5, score: 5 }); } catch { badSurvivor = true; }
check(badSurvivor, 'run with an unknown survivor is rejected');
let wayneMonster = false;
try { await post('run.submit', { playerKey: hostKey, name: tag, board: 'endless', mode: 'monster', mapId: 'chapel', survivorId: 'wayne', nights: 5, score: 5 }); } catch { wayneMonster = true; }
check(wayneMonster, 'Wayne run in monster mode is rejected');
let wayneDaily = false;
try { await post('run.submit', { playerKey: hostKey, name: tag, board: 'daily', mode: 'daily', mapId: 'blackwood', survivorId: 'wayne', nights: 5, score: 5 }); } catch { wayneDaily = true; }
check(wayneDaily, 'Wayne run in daily mode is rejected');

const usage = await post('usage', { playerKey: hostKey });
check(usage.ok && usage.usage.runsLastHour >= 7 && usage.limits.runsPerHour === 12 && /^p[0-9a-f]{16}$/.test(usage.playerId), 'usage shows limits and recent runs');

const bad = await fetch(`${API}?action=nope`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"nope"}' });
check(bad.status === 404, 'unknown action is rejected');

await post('room.leave', { playerKey: guestKey, code });
const left = await post('room.leave', { playerKey: hostKey, code });
check(left.closed === true, 'host leave closes the room');
console.log(JSON.stringify({ ok: true, tag, code }));
