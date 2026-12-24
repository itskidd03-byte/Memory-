import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEADERBOARD_CATEGORIES, DEFAULT_MILESTONES, formatPlaytime, formatCategoryScore,
  avatarColor, renderLeaderboard, leaderboardSig
} from '../src/ui/LeaderboardUI.js';

function entry(rank, username, score, extra = {}) {
  return {
    rank, username, character: 'mara', score, movement: 0,
    verified: true, legacy: false, you: false, ...extra
  };
}

function sampleState(overrides = {}) {
  const top = [
    entry(1, 'Alpha', '9000000000000000'),
    entry(2, 'Bravo', '460', { verified: false, legacy: true, movement: 2 }),
    entry(3, 'Charlie', '120', { you: true, movement: -1 }),
    entry(4, 'Delta', '50', { character: 'shawn', movement: 1 })
  ];
  return {
    tab: 'online',
    category: 'cash',
    loading: false,
    error: '',
    offline: false,
    online: {
      top,
      featured: top.slice(0, 3),
      total: 4,
      updatedAt: '2026-12-22T00:00:00.000Z',
      searchResults: [],
      me: {
        rank: 3, username: 'Charlie', character: 'mara', score: '120', movement: -1, verified: true, legacy: false, you: true,
        stats: {
          cash: '120', scrap: '5', gold: '0', electric: '30', lifetime: '200', research: '12',
          highestNight: 3, monstersKilled: 14, bossesKilled: 1, playSeconds: 3725, prestige: 1
        },
        milestones: [
          { ...DEFAULT_MILESTONES[0], reached: true, earned: true, claimed: false, category: 'cash' },
          { ...DEFAULT_MILESTONES[1], reached: true, earned: true, claimed: true, category: 'kills' },
          { ...DEFAULT_MILESTONES[2], reached: false, earned: false, claimed: false },
          { ...DEFAULT_MILESTONES[3], reached: false, earned: false, claimed: false }
        ],
        pendingRewards: 1
      }
    },
    local: {
      top: [
        entry(1, 'Charlie', '120', { you: true, verified: false, local: true, character: 'mara' }),
        entry(2, 'Other', '40', { verified: false, local: true })
      ],
      me: entry(1, 'Charlie', '120', { you: true, verified: false, local: true, character: 'mara' }),
      total: 2
    },
    search: '',
    notice: { text: '', bad: false },
    account: { username: 'Charlie' },
    sync: { pending: 0, syncing: false },
    refreshIn: 12,
    multiplier: { label: 'x4', survivorId: 'shawn', character: 2, doublers: 2, total: 4 },
    ...overrides
  };
}

test('leaderboard categories: all 12 ids in order', () => {
  assert.deepEqual(LEADERBOARD_CATEGORIES.map((c) => c.id), [
    'overall', 'cash', 'scrap', 'gold', 'electric', 'lifetime', 'research', 'night', 'kills', 'bosses', 'playtime', 'prestige'
  ]);
  for (const c of LEADERBOARD_CATEGORIES) {
    assert.ok(c.label && c.short && c.group, `category ${c.id} has label, short and group`);
  }
});

test('formatPlaytime and formatCategoryScore', () => {
  assert.equal(formatPlaytime(0), '0m');
  assert.equal(formatPlaytime(45), '45s');
  assert.equal(formatPlaytime(90), '1m 30s');
  assert.equal(formatPlaytime(120), '2m');
  assert.equal(formatPlaytime(3725), '1h 2m');
  assert.equal(formatPlaytime(90000), '1d 1h');
  assert.equal(formatCategoryScore('playtime', 3725), '1h 2m');
  assert.equal(formatCategoryScore('cash', '460'), '460');
  assert.equal(formatCategoryScore('cash', '1500000'), 'one point five million');
  assert.equal(formatCategoryScore('cash', '1' + '0'.repeat(100)), 'one googol');
  assert.equal(formatCategoryScore('cash', '1' + '0'.repeat(103)), 'one thousand googol');
  assert.equal(formatCategoryScore('cash', '1' + '0'.repeat(106)), 'one million googol');
  assert.equal(formatCategoryScore('cash', '1' + '0'.repeat(200)), 'one googol googol');
  assert.equal(formatCategoryScore('cash', '9' + '0'.repeat(200)), 'nine googol googol');
  assert.equal(formatCategoryScore('cash', '9000000000000000'), 'nine quadrillion');
  assert.equal(formatCategoryScore('research', '9' + '0'.repeat(200)), 'nine googol googol');
  assert.equal(formatCategoryScore('research', '9000000000000000'), 'nine quadrillion');
  assert.equal(formatCategoryScore('research', '9007199254740991'), 'nine quadrillion seven trillion one hundred ninety nine billion two hundred fifty four million seven hundred forty thousand nine hundred ninety one');
  assert.equal(formatCategoryScore('cash', '1' + '0'.repeat(99)), 'one duotrigintillion');
  assert.equal(formatCategoryScore('prestige', 5), '5');
  assert.equal(formatCategoryScore('kills', '1234'), 'one thousand two hundred thirty four');
  assert.equal(formatCategoryScore('night', 9), '9');
});

test('avatarColor is deterministic', () => {
  assert.equal(avatarColor('shawn'), avatarColor('shawn'));
  assert.match(avatarColor('mara'), /^hsl\(\d+ 42% 36%\)$/);
});

test('online leaderboard renders tabs, podium order, rows, personal card, claim and search', () => {
  const html = renderLeaderboard(sampleState());
  assert.match(html, /^<div class="lb-root">/);
  assert.ok(html.includes('data-lb-tab="online"') && html.includes('data-lb-tab="local"'));
  assert.ok(html.includes('LEADERBOARDS'));
  assert.ok(html.includes('data-lb-refresh'));
  assert.ok(html.includes('REFRESH · 12s'));
  assert.ok(html.includes('data-lb-close'));
  for (const c of LEADERBOARD_CATEGORIES) assert.ok(html.includes(`data-lb-cat="${c.id}"`), `category button ${c.id}`);
  assert.ok(html.includes('CURRENCY') && html.includes('COMBAT'));
  assert.ok(html.includes('TOTAL CASH'));
  assert.ok(renderLeaderboard(sampleState({ category: 'research' })).includes('TOTAL RESEARCH'));

  // Podium order: 2nd, 1st, 3rd.
  const podium = html.slice(html.indexOf('<div class="lb-podium">'), html.indexOf('lb-list-head'));
  const iBravo = podium.indexOf('Bravo');
  const iAlpha = podium.indexOf('Alpha');
  const iCharlie = podium.indexOf('Charlie');
  assert.ok(iBravo >= 0 && iAlpha >= 0 && iCharlie >= 0, 'all top 3 on the podium');
  assert.ok(iBravo < iAlpha && iAlpha < iCharlie, 'podium order is 2nd, 1st, 3rd');
  assert.ok(/class="lb-podium-slot lb-rank-1 first"/.test(podium), 'first place slot has amber first class');

  // Viewer row highlighted with me class and (you).
  assert.match(html, /class="lb-row[^"]*\bme\b[^"]*"[^>]*data-rank="3"/);
  assert.ok(html.includes('(you)'));

  // Movement arrows.
  assert.ok(html.includes('▲2'));
  assert.ok(html.includes('▼1'));

  // Badges.
  assert.ok(html.includes('VERIFIED'));
  assert.ok(html.includes('LEGACY'));

  // Personal rank card.
  assert.ok(html.includes('YOUR RANKING'));
  assert.ok(html.includes('#3'));
  assert.ok(html.includes('Highest night'));
  assert.ok(html.includes('1h 2m'));

  // Claim buttons only for earned + unclaimed milestones.
  assert.ok(html.includes('data-lb-claim="top100"'));
  assert.ok(!html.includes('data-lb-claim="top10"'));
  assert.ok(html.includes('CLAIMED'));
  assert.ok(html.includes('CLAIM +500 ECHOES'));
  assert.ok(html.includes('Not reached'));
  assert.ok(html.includes('1 ready to claim'));
  assert.ok(html.includes('MILESTONE REWARDS'));

  // Multiplier, search.
  assert.ok(html.includes('CURRENCY MULTIPLIER SHAWN x4'));
  assert.ok(html.includes('id="lb-search"'));
  assert.ok(html.includes('Search username'));
  assert.ok(html.includes('TOP 10 FEATURED'));
});

test('status strip shows sync, offline, loading and error', () => {
  const html = renderLeaderboard(sampleState({
    loading: false, offline: true, error: 'Cannot reach the online API.',
    sync: { pending: 2, syncing: false },
    notice: { text: 'Two runs are queued.', bad: false }
  }));
  assert.ok(html.includes('OFFLINE — showing last data'));
  assert.ok(html.includes('2 runs waiting to sync'));
  assert.ok(html.includes('Cannot reach the online API.'));
  assert.ok(html.includes('Two runs are queued.'));
  const syncing = renderLeaderboard(sampleState({ sync: { pending: 1, syncing: true }, loading: true }));
  assert.ok(syncing.includes('Syncing 1 run…'));
  assert.ok(syncing.includes('Loading rankings…'));
  assert.ok(/data-lb-refresh[^>]*disabled/.test(syncing));
});

test('local tab shows LOCAL badge, local note and no online search', () => {
  const html = renderLeaderboard(sampleState({ tab: 'local', category: 'cash' }));
  assert.ok(html.includes('LOCAL'));
  assert.ok(/data-lb-tab="local"/);
  assert.match(html, /class="lb-tab primary" data-lb-tab="local"/);
  assert.ok(html.includes('stored on this device'));
  assert.ok(html.includes('never uploaded as verified global scores'));
  assert.ok(!html.includes('id="lb-search"'));
  assert.match(html, /class="lb-row[^"]*\bme\b[^"]*local\b|\bme\b[^"]*"[^>]*data-rank="1"/);
  assert.ok(html.includes('2 local player') || html.includes('2 local players'));
});

test('logged-out online tab shows the login note and empty local note', () => {
  const html = renderLeaderboard(sampleState({ account: null, online: { top: [], featured: [], total: 0, searchResults: [], me: null } }));
  assert.ok(html.includes('Log in in PLAY ONLINE or PROFILE'));
  assert.ok(html.includes('No ranked players yet'));
  const local = renderLeaderboard(sampleState({ tab: 'local', local: { top: [], me: null, total: 0 } }));
  assert.ok(local.includes('No local runs yet'));
});

test('search results render or show no-match text', () => {
  const none = renderLeaderboard(sampleState({ search: 'zz' }));
  assert.ok(none.includes('No player found with that name.'));
  assert.ok(none.includes('data-lb-search-clear'));
  const found = renderLeaderboard(sampleState({
    search: 'al',
    online: { ...sampleState().online, searchResults: [entry(1, 'Alpha', '9000000000000000')] }
  }));
  assert.ok(found.includes('lb-search-results'));
  assert.ok(found.includes('Alpha'));
});

test('escaping: dangerous usernames never appear as raw HTML', () => {
  const evil = '<img src=x onerror=1>';
  const st = sampleState();
  st.online.top = [entry(1, evil, '5', { character: '<b>x</b>' })];
  st.online.featured = st.online.top;
  st.online.me = { ...st.online.me, username: evil };
  st.account = { username: evil };
  st.search = '"><script>';
  const html = renderLeaderboard(st);
  assert.ok(html.includes('&lt;img src=x onerror=1&gt;'));
  assert.ok(!html.includes('<img'));
  assert.ok(!html.includes('<script'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('leaderboardSig changes when tab, category, top or me changes', () => {
  const a = sampleState();
  const base = leaderboardSig(a);
  assert.equal(leaderboardSig(sampleState()), base);
  assert.notEqual(leaderboardSig({ ...a, tab: 'local' }), base);
  assert.notEqual(leaderboardSig({ ...a, category: 'kills' }), base);
  const changedTop = sampleState();
  changedTop.online.top = [entry(1, 'Alpha', '9000000000000001'), ...changedTop.online.top.slice(1)];
  assert.notEqual(leaderboardSig(changedTop), base);
  const changedMe = sampleState();
  changedMe.online.me = { ...changedMe.online.me, rank: 9 };
  assert.notEqual(leaderboardSig(changedMe), base);
  const claimed = sampleState();
  claimed.online.me.milestones = claimed.online.me.milestones.map((m) => (m.id === 'top100' ? { ...m, claimed: true } : m));
  assert.notEqual(leaderboardSig(claimed), base);
});
