// Smoke test for the stand-alone Haunte Hall online API (hauntehall-api, v6).
// Usage: node scripts/online-smoke.mjs
// Creates random rooms, a test save, test runs and a test account, then deletes all of them.
const API = process.env.ONLINE_API || 'https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api';

const post = async (action, body = {}) => {
  const res = await fetch(`${API}?action=${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...body })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`${action} failed (${res.status}): ${data.error || 'bad response'}`);
    err.status = res.status;
    throw err;
  }
  return data;
};
const check = (cond, label) => {
  if (!cond) throw new Error(`FAIL: ${label}`);
  console.log(`ok - ${label}`);
};
const mustFail = async (action, body, label, match = null) => {
  let message = '';
  try { await post(action, body); } catch (err) { message = err.message || 'failed'; }
  check(Boolean(message), label);
  if (match && message) check(match.test(message), `${label} (correct error)`);
};
const rnd = () => Math.random().toString(36).slice(2, 10);
const STANDARD_IDS = ['mara', 'ellis', 'ivo', 'sable', 'juno', 'theo', 'vera', 'bram', 'nia', 'kestrel'];

const runIds = [];
const roomCleanups = [];
const accountCleanups = [];
let tag = '';

try {
  const health = await (await fetch(`${API}?action=health`)).json();
  check(health.ok === true && health.service === 'hauntehall-api' && health.version === 6, 'public health (no key needed), API v6');

  const hostKey = `host_${rnd()}${rnd()}`;
  const guestKey = `guest_${rnd()}${rnd()}`;
  tag = `Smoke${rnd().slice(0, 4)}`;

  // Blocked names are rejected before a room is made.
  await mustFail('room.create', { playerKey: hostKey, name: 'asshole', mapId: 'chapel', mode: 'solo' }, 'blocked room name is rejected', /Pick a different name/);

  const created = await post('room.create', { playerKey: hostKey, name: `${tag} Host`, mapId: 'chapel', mode: 'solo' });
  check(created.room && /^[A-Z0-9]{6}$/.test(created.room.code), `room created with code ${created.room.code}`);
  check(created.room.host_key === undefined, 'host key is not leaked');
  check(/^p[0-9a-f]{16}$/.test(created.you.id), 'public player id is issued');
  check(!JSON.stringify(created).includes(hostKey), 'raw player key is not in the response');
  const code = created.room.code;
  roomCleanups.push(async () => { try { await post('room.leave', { playerKey: hostKey, code }); } catch { /* room may be gone */ } });

  const joined = await post('room.join', { playerKey: guestKey, name: `${tag} Guest`, code });
  check(joined.players.length === 2 && joined.you.role === 'guest', 'guest joined the lobby');
  check(joined.you.id !== created.you.id && joined.players.some((p) => p.id === joined.you.id), 'each guest has a distinct public id');

  // A co-op snapshot can be larger than the old 6 KB link state.
  const bigState = { v: 3, night: 2, phase: 'night', timer: 42.5, cash: 300, hp: 75, guests: [{ id: joined.you.id, survivorId: 'ellis' }], pad: 'x'.repeat(9000) };
  const updated = await post('room.update', { playerKey: hostKey, code, status: 'playing', state: bigState });
  check(updated.room.status === 'playing' && updated.room.seq === 1, 'host published a v3 co-op state over 6 KB');

  const late = await post('room.join', { playerKey: guestKey, name: `${tag} Guest`, code });
  check(late.you.role === 'guest' && late.room.status === 'playing', 'existing guest can rejoin a playing room');

  const dropInKey = `late_${rnd()}${rnd()}`;
  const dropIn = await post('room.join', { playerKey: dropInKey, name: `${tag} DropIn`, code });
  check(dropIn.you.role === 'guest' && dropIn.room.status === 'playing' && dropIn.players.length === 3, 'a new guest can drop in while the room is playing');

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
  check(polled.players.some((p) => p.name === `${tag} DropIn` && p.role === 'guest'), 'drop-in guest appears in the player list');

  await mustFail('room.update', { playerKey: guestKey, code, status: 'ended' }, 'guest cannot change room state');
  await mustFail('room.event', { playerKey: guestKey, code, kind: 'hack', payload: {} }, 'unknown event kind is rejected');

  await post('room.update', { playerKey: hostKey, code, status: 'ended', state: { v: 3, ended: true } });
  await mustFail('room.join', { playerKey: `after_${rnd()}${rnd()}`, name: 'Late', code }, 'a new guest cannot join an ended room', /already ended/);

  // Lobby host transfer: the oldest guest becomes host when the host leaves.
  const host2 = `xh_${rnd()}${rnd()}`;
  const guest2 = `xg_${rnd()}${rnd()}`;
  const created2 = await post('room.create', { playerKey: host2, name: `${tag} Host2`, mapId: 'chapel', mode: 'solo' });
  const code2 = created2.room.code;
  roomCleanups.push(async () => { try { await post('room.leave', { playerKey: host2, code: code2 }); } catch { /* room may be gone */ } });
  roomCleanups.push(async () => { try { await post('room.leave', { playerKey: guest2, code: code2 }); } catch { /* room may be gone */ } });
  await post('room.join', { playerKey: guest2, name: `${tag} Guest2`, code: code2 });
  const leftLobby = await post('room.leave', { playerKey: host2, code: code2 });
  check(leftLobby.closed === false && leftLobby.newHost === true, 'lobby host leave promotes the oldest guest');
  const polled2 = await post('room.poll', { playerKey: guest2, code: code2, after: 0 });
  check(polled2.you.role === 'host' && polled2.room.hostName === `${tag} Guest2` && polled2.players.some((p) => p.role === 'host'), 'promoted guest sees the host role and room');
  const upd2 = await post('room.update', { playerKey: guest2, code: code2, status: 'ended' });
  check(upd2.room.status === 'ended', 'promoted host can update the room');
  const closed2 = await post('room.leave', { playerKey: guest2, code: code2 });
  check(closed2.closed === true, 'promoted host closes the room when no guests remain');

  // Cloud save round-trip and owner delete.
  await post('save.put', { playerKey: hostKey, profile: { v: 2, profile: { name: tag, xp: 123 } } });
  const got = await post('save.get', { playerKey: hostKey });
  check(got.save && got.save.profile.profile.xp === 123, 'cloud save round-trip');
  const restored = await post('save.get', { playerKey: hostKey });
  check(restored.save && restored.save.profile.profile.xp === 123, 'backup code can read the same cloud save');
  const empty = await post('save.get', { playerKey: `nobody_${rnd()}${rnd()}` });
  check(empty.save === null, 'missing cloud save returns null');
  const saveDel = await post('save.delete', { playerKey: hostKey });
  check(saveDel.deleted === true, 'owner can delete the cloud save');
  const saveGone = await post('save.get', { playerKey: hostKey });
  check(saveGone.save === null, 'cloud save is gone after delete');

  // Runs need a matching server-issued run token and enough time per night.
  const startRun = (fields) => post('run.start', { playerKey: hostKey, ...fields });
  const submitRun = (fields, token, extra = {}) => post('run.submit', { playerKey: hostKey, ...fields, ...extra, runToken: token });
  const trackRun = async (fields, label) => {
    const st = await startRun(fields);
    const res = await submitRun(fields, st.token, { name: `${tag}${label}`, nights: 1, score: 1 });
    runIds.push({ key: hostKey, id: res.id });
    return res;
  };

  const fMara = { board: 'endless', mode: 'endless', mapId: 'chapel', survivorId: 'mara' };
  const fWayneSolo = { board: 'endless', mode: 'solo', mapId: 'chapel', survivorId: 'wayne' };
  const fWayneEndless = { board: 'endless', mode: 'endless', mapId: 'chapel', survivorId: 'wayne' };
  const fDailyMara = { board: 'daily', mode: 'solo', mapId: 'blackwood', survivorId: 'mara' };
  const fShawn = { board: 'endless', mode: 'solo', mapId: 'blackwood', survivorId: 'shawn' };
  const fTiff = { board: 'endless', mode: 'endless', mapId: 'chapel', survivorId: 'tiff' };
  const fJess = { board: 'daily', mode: 'solo', mapId: 'hollowcreek', survivorId: 'jess' };

  const tokenMara = (await startRun(fMara)).token;
  const maraRun = await submitRun(fMara, tokenMara, { name: `${tag}Mara`, nights: 1, score: 1 });
  runIds.push({ key: hostKey, id: maraRun.id });
  check(maraRun.ok, 'mara endless run accepted with a token');

  check((await trackRun(fWayneSolo, 'WayneSolo')).ok, 'Wayne run in solo mode is accepted');
  check((await trackRun(fWayneEndless, 'WayneEndless')).ok, 'Wayne run in endless mode is accepted');
  check((await trackRun(fDailyMara, 'DailyMara')).ok, 'daily mara run accepted');
  check((await trackRun(fShawn, 'Shawn')).ok, 'shawn run accepted');
  check((await trackRun(fTiff, 'Tiff')).ok, 'tiff run accepted');
  check((await trackRun(fJess, 'Jess')).ok, 'jess daily run accepted');

  const board = await post('run.board', { board: 'endless', limit: 25 });
  check(Array.isArray(board.runs) && board.runs.some((r) => r.name === `${tag}Mara` && r.score === 1), 'endless leaderboard lists the run');
  check(board.runs.some((r) => r.survivorId === 'wayne' && r.name?.startsWith(tag)), 'endless leaderboard lists the Wayne runs');
  const daily = await post('run.board', { board: 'daily', limit: 25 });
  check(daily.runs.some((r) => r.survivorId === 'jess' && r.name === `${tag}Jess`), 'daily leaderboard lists the runs');

  const stdBoard = await post('run.board', { board: 'endless', filter: 'standard', limit: 25 });
  check(stdBoard.filter === 'standard' && stdBoard.runs.some((r) => r.name === `${tag}Mara`) && !stdBoard.runs.some((r) => r.name === `${tag}Shawn`), 'standard filter shows mara and hides shawn');
  check(stdBoard.runs.every((r) => r.survivorId === null || STANDARD_IDS.includes(r.survivorId)), 'standard filter only returns original survivors');
  const shawnBoard = await post('run.board', { board: 'endless', filter: 'shawn', limit: 25 });
  check(shawnBoard.runs.some((r) => r.name === `${tag}Shawn`) && !shawnBoard.runs.some((r) => r.name === `${tag}Mara`), 'shawn filter shows shawn and hides mara');
  const wayneBoard = await post('run.board', { board: 'endless', filter: 'wayne', limit: 25 });
  check(wayneBoard.runs.some((r) => r.survivorId === 'wayne' && r.name?.startsWith(tag)), 'wayne filter shows Wayne runs');
  await mustFail('run.board', { board: 'endless', filter: 'nobody', limit: 25 }, 'unknown board filter is rejected', /Bad board filter/);

  // Rejected submits use a second key so the first key stays under the 12/hour run limit.
  const rejKey = `rej_${rnd()}${rnd()}`;
  const startRej = (fields) => post('run.start', { playerKey: rejKey, ...fields });
  const validSubmit = { playerKey: rejKey, name: tag, board: 'endless', mode: 'endless', mapId: 'chapel', survivorId: 'mara', nights: 1, score: 1 };
  await mustFail('run.submit', validSubmit, 'run without a token is rejected', /token/i);

  const tokenTooFast = (await startRej(fMara)).token;
  await mustFail('run.submit', { playerKey: rejKey, ...fMara, name: tag, nights: 30, score: 30, runToken: tokenTooFast }, 'too many nights for the elapsed time is rejected', /too fast/);

  const tokenBadScore = (await startRej(fMara)).token;
  await mustFail('run.submit', { playerKey: rejKey, ...fMara, name: tag, nights: 5, score: 50000, runToken: tokenBadScore }, 'run with score not equal to nights is rejected', /Score must equal nights/);

  const tokenMismatch = (await startRej(fMara)).token;
  await mustFail('run.submit', { playerKey: rejKey, ...fMara, mapId: 'blackwood', name: tag, nights: 1, score: 1, runToken: tokenMismatch }, 'run data that does not match the token is rejected', /does not match/);

  await mustFail('run.submit', { playerKey: hostKey, ...fMara, name: tag, nights: 1, score: 1, runToken: tokenMara }, 'a run token cannot be posted twice', /already posted/);

  const tokenBlocked = (await startRej(fMara)).token;
  await mustFail('run.submit', { playerKey: rejKey, ...fMara, name: 'sh1t head', nights: 1, score: 1, runToken: tokenBlocked }, 'blocked leaderboard name is rejected', /Pick a different name/);

  await mustFail('run.start', { playerKey: rejKey, board: 'endless', mode: 'endless', mapId: 'nowhere', survivorId: 'mara' }, 'run.start with an unknown map is rejected', /Bad map/);
  await mustFail('run.start', { playerKey: rejKey, board: 'endless', mode: 'endless', mapId: 'chapel', survivorId: 'nobody' }, 'run.start with an unknown survivor is rejected', /Bad survivor/);
  await mustFail('run.start', { playerKey: rejKey, board: 'endless', mode: 'monster', mapId: 'chapel', survivorId: 'wayne' }, 'Wayne run in monster mode is rejected at run.start', /Wayne only plays solo or endless/);
  await mustFail('run.start', { playerKey: rejKey, board: 'daily', mode: 'daily', mapId: 'blackwood', survivorId: 'wayne' }, 'Wayne run in daily mode is rejected at run.start', /Wayne only plays solo or endless/);

  // Username/password accounts and the public cash/research/prestige board.
  const acctName = `Acc${rnd()}${rnd()}`.slice(0, 19);
  const acctPass = `Pw_${rnd()}${rnd()}`;
  const acct = await post('account.register', { username: acctName, password: acctPass, cash: 123, research: 456, prestige: 0 });
  check(acct.ok && acct.account.username === acctName && acct.account.cash === 123 && acct.account.research === 456 && /^[0-9a-f]{64}$/.test(acct.token), 'account created with a session token');
  check(!JSON.stringify(acct).includes(acctPass), 'password is not in the account response');
  accountCleanups.push({ username: acctName, password: acctPass });
  await mustFail('account.register', { username: acctName.toLowerCase(), password: acctPass }, 'duplicate username is rejected', /taken/);
  await mustFail('account.register', { username: 'ab', password: acctPass }, 'short username is rejected', /Username must be/);
  await mustFail('account.register', { username: `New${rnd().slice(0, 4)}`, password: '123' }, 'short password is rejected', /Password must be/);
  await mustFail('account.register', { username: 'asshole', password: acctPass }, 'blocked username is rejected', /Pick a different/);
  await mustFail('account.login', { username: acctName, password: 'wrong-password' }, 'wrong password is rejected', /Wrong username or password/);
  const acctLogin = await post('account.login', { username: acctName.toLowerCase(), password: acctPass });
  check(acctLogin.ok && acctLogin.account.cash === 123 && acctLogin.account.research === 456 && acctLogin.token !== acct.token, 'login works with any username case and gives a fresh token');
  await mustFail('account.me', { token: acct.token }, 'the older session token is closed after a new login', /Login expired/);
  const me = await post('account.me', { token: acctLogin.token });
  check(me.ok && me.account.username === acctName && me.account.cash === 123 && me.account.research === 456, 'session token reads the account');
  const synced = await post('account.sync', { token: acctLogin.token, cash: 500000, research: 1234567, prestige: 2 });
  check(synced.ok && synced.account.cash === 500000 && synced.account.research === 1234567 && synced.account.prestige === 2, 'score sync stores cash, research and prestige');
  const syncedLower = await post('account.sync', { token: acctLogin.token, cash: 5, research: 5, prestige: 1 });
  check(syncedLower.account.cash === 500000 && syncedLower.account.research === 5 && syncedLower.account.prestige === 2, 'score sync keeps cash/prestige high and sets current research');
  const cashBoard = await post('account.board', { sort: 'cash', limit: 25 });
  const cashRow = cashBoard.accounts.find((r) => r.username === acctName);
  check(cashRow && cashRow.cash === 500000 && cashRow.research === 5 && cashRow.prestige === 2, 'public cash board shows username, cash, current research and prestige');
  check(cashRow && Object.keys(cashRow).sort().join(',') === 'cash,prestige,rank,research,username', 'public board returns only username and scores');
  const researchBoard = await post('account.board', { sort: 'research', limit: 25 });
  check(researchBoard.accounts.every((r, i, a) => i === 0 || a[i - 1].research >= r.research), 'public research board is ordered by research');
  check(researchBoard.sort === 'research', 'public research board reports its sort');
  const prestigeBoard = await post('account.board', { sort: 'prestige', limit: 25 });
  check(prestigeBoard.accounts.every((r, i, a) => i === 0 || a[i - 1].prestige >= r.prestige), 'public prestige board is ordered by prestige');
  check(prestigeBoard.sort === 'prestige', 'public prestige board reports its sort');
  const hugeCash = '9' + '0'.repeat(150);
  const hugeResearch = '1' + '2'.repeat(120);
  const hugeSync = await post('account.sync', { token: acctLogin.token, cash: hugeCash, research: hugeResearch, prestige: 2 });
  check(hugeSync.ok && hugeSync.account.cash === hugeCash && hugeSync.account.research === hugeResearch, 'score sync keeps exact Googol-scale totals');
  const hugeMe = await post('account.me', { token: acctLogin.token });
  check(hugeMe.ok && hugeMe.account.cash === hugeCash && hugeMe.account.research === hugeResearch, 'account.me keeps exact Googol-scale totals');
  const hugeBoard = await post('account.board', { sort: 'cash', limit: 25 });
  const hugeRow = hugeBoard.accounts.find((r) => r.username === acctName);
  check(hugeRow && hugeRow.cash === hugeCash && hugeRow.research === hugeResearch, 'public board keeps exact Googol-scale totals');
  await mustFail('account.sync', { token: '0'.repeat(64), cash: 1, research: 1, prestige: 1 }, 'score sync with a bad token is rejected', /Login expired/);
  const loggedOut = await post('account.logout', { token: acctLogin.token });
  check(loggedOut.ok, 'account logout closes the session');
  await mustFail('account.me', { token: acctLogin.token }, 'logged-out token is rejected', /Login expired/);

  // Global leaderboard v6: server-validated run progress, boards, search, rewards.
  const lbName = `Lb${rnd()}${rnd()}`.slice(0, 19);
  const lbPass = `Pw_${rnd()}${rnd()}`;
  const lbAcct = await post('account.register', { username: lbName, password: lbPass });
  check(lbAcct.ok && /^[0-9a-f]{64}$/.test(lbAcct.token), 'leaderboard test account created');
  accountCleanups.push({ username: lbName, password: lbPass });
  const lbToken = lbAcct.token;
  await mustFail('progress.start', { token: '0'.repeat(64), mode: 'solo', mapId: 'blackwood' }, 'progress.start with a bad token is rejected', /Login expired/);
  await mustFail('progress.start', { token: lbToken, mode: 'monster', mapId: 'blackwood' }, 'progress.start with a bad mode is rejected', /Bad game mode/);
  const sess1 = await post('progress.start', { token: lbToken, mode: 'solo', mapId: 'blackwood', survivorId: 'mara' });
  check(sess1.ok && /^[0-9a-f-]{36}$/i.test(sess1.sessionId) && sess1.minSecondsPerNight === 20, 'progress.start issues a run session');
  const goodRun = { token: lbToken, sessionId: sess1.sessionId, mode: 'solo', mapId: 'blackwood', survivorId: 'mara', character: 'mara', nights: 0, kills: 1, bossKills: 0, cash: '10', scrap: '2', gold: '0', electric: '0', research: '0', playSeconds: 2, win: false };
  const run1 = await post('progress.submit', goodRun);
  check(run1.ok && run1.verified === true && run1.flagged === false, 'valid run is verified');
  check(run1.profile && run1.profile.cash === '10' && run1.profile.scrap === '2' && run1.profile.lifetime === '12' && run1.profile.verified === true && run1.profile.legacy === false, 'verified run credits exact totals to the profile');
  check(run1.credited && run1.credited.lifetime === '12' && run1.credited.nights === 0 && run1.credited.kills === 1, 'progress.submit reports the credited run');
  await mustFail('progress.submit', goodRun, 'a run session cannot be posted twice', /already posted/);
  await mustFail('progress.submit', { ...goodRun, sessionId: '00000000-0000-4000-8000-000000000000' }, 'unknown run session is rejected', /Run session not found/);
  const sess2 = await post('progress.start', { token: lbToken, mode: 'solo', mapId: 'blackwood', survivorId: 'mara' });
  await mustFail('progress.submit', { ...goodRun, sessionId: sess2.sessionId, mode: 'endless' }, 'run data that does not match the session is rejected', /does not match/);
  const cheatRun = await post('progress.submit', { ...goodRun, sessionId: sess2.sessionId, nights: 5, kills: 200, playSeconds: 9999, cash: '99999999999999999999' });
  check(cheatRun.ok && cheatRun.verified === false && cheatRun.flagged === true && Array.isArray(cheatRun.reasons) && cheatRun.reasons.includes('cash') && cheatRun.credited === null, 'cheating run is flagged and not credited');
  await mustFail('progress.submit', { ...goodRun, sessionId: sess2.sessionId }, 'a flagged run session cannot be posted again', /already posted/);
  const sess3 = await post('progress.start', { token: lbToken, mode: 'solo', mapId: 'blackwood', survivorId: 'mara' });
  await mustFail('progress.submit', { ...goodRun, sessionId: sess3.sessionId, cash: '-5' }, 'negative currency is rejected', /Bad run data/);
  const lbAnon = await post('leaderboard.get', { category: 'cash' });
  check(lbAnon.ok && lbAnon.category === 'cash' && Array.isArray(lbAnon.top) && Array.isArray(lbAnon.featured) && typeof lbAnon.total === 'number', 'public leaderboard is readable without a login');
  check(lbAnon.featured.length <= 10 && lbAnon.top.every((e, i, a) => i === 0 || BigInt(a[i - 1].score) >= BigInt(e.score)), 'leaderboard is ordered by score and featured has at most 10 rows');
  check(lbAnon.top.every((e) => typeof e.rank === 'number' && typeof e.username === 'string' && typeof e.score === 'string' && e.stats && typeof e.stats.cash === 'string' && typeof e.verified === 'boolean' && typeof e.legacy === 'boolean'), 'leaderboard rows carry exact text scores, stats and verified flags');
  const lbResearch = await post('leaderboard.get', { category: 'research', limit: 10 });
  check(lbResearch.ok && lbResearch.category === 'research' && Array.isArray(lbResearch.top) && lbResearch.top.every((e, i, a) => i === 0 || BigInt(a[i - 1].score) >= BigInt(e.score)) && lbResearch.top.every((e) => typeof e.stats.research === 'string'), 'research leaderboard ranks exact research totals');
  const lbDefault = await post('leaderboard.get', {});
  check(lbDefault.ok && lbDefault.category === 'overall' && Array.isArray(lbDefault.top), 'leaderboard defaults to overall ranking');
  await mustFail('leaderboard.get', { category: 'nope' }, 'unknown leaderboard category is rejected', /Unknown leaderboard category/);
  const lbMe = await post('leaderboard.get', { category: 'cash', token: lbToken });
  const rowMe = lbMe.top.find((e) => e.you);
  check(lbMe.ok && lbMe.me && lbMe.me.username === lbName && lbMe.me.stats.cash === '10' && lbMe.me.stats.lifetime === '12' && lbMe.me.verified === true && rowMe && rowMe.username === lbName, 'leaderboard shows the viewer rank, stats and highlighted row');
  check(Array.isArray(lbMe.me.milestones) && lbMe.me.milestones.length === 4 && typeof lbMe.me.pendingRewards === 'number' && lbMe.me.milestones.every((m) => typeof m.reached === 'boolean' && typeof m.earned === 'boolean' && typeof m.claimed === 'boolean'), 'leaderboard returns milestone states for the viewer');
  const lbSearch = await post('leaderboard.get', { category: 'cash', token: lbToken, search: lbName.toLowerCase() });
  check(Array.isArray(lbSearch.searchResults) && lbSearch.searchResults.some((e) => e.username === lbName && e.you === true), 'leaderboard search finds the player by username');
  const legacySync = await post('account.sync', { token: lbToken, cash: 99999999, research: 0, prestige: 0 });
  check(legacySync.ok && legacySync.account.cash === 99999999, 'legacy account.sync still updates the old profile totals');
  const lbAfterSync = await post('leaderboard.get', { category: 'cash', token: lbToken });
  check(lbAfterSync.me && lbAfterSync.me.stats.cash === '10' && lbAfterSync.me.stats.lifetime === '12', 'legacy account.sync never changes the verified leaderboard totals');
  const badPrestige = await post('progress.prestige', { token: lbToken, prestige: 3 });
  check(badPrestige.ok === true && badPrestige.verified === false && badPrestige.profile && badPrestige.profile.prestige === 0, 'prestige above earned lifetime research is rejected');
  await mustFail('leaderboard.claim', { token: lbToken, id: 'nope' }, 'unknown reward is rejected', /Unknown reward/);
  const earnedReward = (lbMe.me.milestones || []).find((m) => m.earned && !m.claimed);
  if (earnedReward) {
    const claimed = await post('leaderboard.claim', { token: lbToken, id: earnedReward.id });
    check(claimed.ok && claimed.id === earnedReward.id && claimed.echoes > 0, `milestone reward ${earnedReward.id} can be claimed`);
    await mustFail('leaderboard.claim', { token: lbToken, id: earnedReward.id }, 'a claimed milestone reward cannot be claimed again', /already claimed/);
  } else {
    const unearned = (lbMe.me.milestones || []).find((m) => !m.earned) || { id: 'rank1' };
    await mustFail('leaderboard.claim', { token: lbToken, id: unearned.id }, 'an unreached milestone reward cannot be claimed', /Reach this milestone first/);
  }
  await mustFail('leaderboard.claim', { token: '0'.repeat(64), id: 'top100' }, 'reward claim with a bad token is rejected', /Login expired/);

  // Feedback and usage actions exist and validate without adding smoke rows.
  await mustFail('feedback.submit', { playerKey: hostKey, kind: 'nope', text: 'hello' }, 'bad feedback kind is rejected');
  await mustFail('stats.submit', { playerKey: hostKey, events: [{ name: 'nope' }] }, 'bad usage event is rejected');

  const usage = await post('usage', { playerKey: hostKey });
  check(usage.ok && usage.usage.runsLastHour >= 7 && usage.limits.runsPerHour === 12 && usage.limits.runStartsPerHour === 60 && usage.limits.feedbackPerHour === 10 && usage.limits.statsPerHour === 240 && /^p[0-9a-f]{16}$/.test(usage.playerId), 'usage shows limits and recent runs');

  const bad = await fetch(`${API}?action=nope`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"nope"}' });
  check(bad.status === 404, 'unknown action is rejected');
} catch (err) {
  console.error(err.message || err);
  process.exitCode = 1;
} finally {
  // Always remove test board rows, saves and rooms.
  for (const { key, id } of runIds) {
    try {
      const res = await post('run.delete', { playerKey: key, id });
      if (!res.deleted) {
        console.error(`Cleanup failed: run ${id} was not deleted.`);
        process.exitCode = 1;
      }
    } catch (err) {
      console.error(`Cleanup failed for run ${id}: ${err.message}`);
      process.exitCode = 1;
    }
  }
  for (const cleanup of roomCleanups) await cleanup();
  for (const acct of accountCleanups) {
    try {
      const login = await post('account.login', { username: acct.username, password: acct.password });
      const del = await post('account.delete', { token: login.token, password: acct.password });
      if (!del.deleted) {
        console.error(`Cleanup failed: account ${acct.username} was not deleted.`);
        process.exitCode = 1;
      }
    } catch (err) {
      console.error(`Cleanup failed for account ${acct.username}: ${err.message}`);
      process.exitCode = 1;
    }
  }
  if (!process.exitCode) console.log(JSON.stringify({ ok: true, tag, cleanedRuns: runIds.length, cleanedAccounts: accountCleanups.length }));
}
