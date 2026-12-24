/**
 * LeaderboardUI.js — pure render helpers for the global / local leaderboard
 * screen. No DOM access here: UI.js injects the HTML into #leaderboard-body
 * and binds clicks by delegation with the data-lb-* attributes produced here.
 */
import { Big, formatBig } from '../core/BigNum.js';

export const LEADERBOARD_CATEGORIES = [
  { id: 'overall', label: 'OVERALL RANKING', short: 'OVERALL', group: 'overall' },
  { id: 'cash', label: 'TOTAL CASH', short: 'CASH', group: 'currency' },
  { id: 'scrap', label: 'TOTAL SCRAP', short: 'SCRAP', group: 'currency' },
  { id: 'gold', label: 'TOTAL GOLD', short: 'GOLD', group: 'currency' },
  { id: 'electric', label: 'TOTAL ELECTRIC', short: 'ELECTRIC', group: 'currency' },
  { id: 'lifetime', label: 'LIFETIME CURRENCY EARNED', short: 'LIFETIME', group: 'currency' },
  { id: 'research', label: 'TOTAL RESEARCH', short: 'RESEARCH', group: 'currency' },
  { id: 'night', label: 'HIGHEST NIGHT SURVIVED', short: 'NIGHTS', group: 'combat' },
  { id: 'kills', label: 'MONSTERS KILLED', short: 'KILLS', group: 'combat' },
  { id: 'bosses', label: 'BOSSES KILLED', short: 'BOSSES', group: 'combat' },
  { id: 'playtime', label: 'TOTAL PLAYTIME', short: 'PLAYTIME', group: 'combat' },
  { id: 'prestige', label: 'HIGHEST PRESTIGE', short: 'PRESTIGE', group: 'combat' }
];

const CATEGORY_IDS = LEADERBOARD_CATEGORIES.map((c) => c.id);

export const DEFAULT_MILESTONES = [
  { id: 'top100', label: 'Top 100 in any category', maxRank: 100, echoes: 500 },
  { id: 'top10', label: 'Top 10 in any category', maxRank: 10, echoes: 2500 },
  { id: 'top3', label: 'Top 3 in any category', maxRank: 3, echoes: 6000 },
  { id: 'rank1', label: 'Rank 1 in any category', maxRank: 1, echoes: 15000 }
];

const CHARACTER_NAMES = {
  mara: 'Mara', ellis: 'Ellis', ivo: 'Ivo', sable: 'Sable', juno: 'Juno', theo: 'Theo',
  vera: 'Vera', bram: 'Bram', nia: 'Nia', kestrel: 'Kestrel', wayne: 'Wayne',
  shawn: 'Shawn', tiff: 'Tiff', jess: 'Jess'
};

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

function characterName(id) {
  const key = String(id || '').toLowerCase();
  if (CHARACTER_NAMES[key]) return CHARACTER_NAMES[key];
  const clean = String(id || '').replace(/[_-]+/g, ' ').trim();
  return clean ? clean[0].toUpperCase() + clean.slice(1) : 'Survivor';
}

function initialOf(name) {
  const m = /[A-Za-z0-9]/.exec(String(name || ''));
  return m ? m[0].toUpperCase() : '?';
}

/** Compact playtime: 0m, 45s, 1m 30s, 1h 2m, 1d 1h. */
export function formatPlaytime(seconds) {
  let s = Math.max(0, Math.floor(Number(seconds) || 0));
  if (s <= 0) return '0m';
  if (s < 60) return `${s}s`;
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

/** Score text for a category: playtime as a duration, everything else with formatBig. */
export function formatCategoryScore(category, value) {
  if (category === 'playtime') return formatPlaytime(value);
  // Research always shows the full exact number (with commas), never a short form like 9Qa.
  if (category === 'research') return exactScoreText('research', value);
  if (value === null || value === undefined || value === '') return '0';
  const n = Number(value);
  if (typeof value === 'number' && Number.isFinite(n) && n < 100000) return String(Math.max(0, Math.floor(n)));
  return formatBig(value);
}

/** Exact grouped digits for the score tooltip (for example 9,000,000,000,000,000). */
export function exactScoreText(category, value) {
  if (category === 'playtime') return formatPlaytime(value);
  try {
    const b = Big.from(value ?? 0);
    if (b.sign <= 0) return '0';
    return b.floor().toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  } catch { return '0'; }
}

/** Deterministic color (hsl string) for a username or character id. */
export function avatarColor(name) {
  const s = String(name || 'survivor');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const hue = h % 360;
  return `hsl(${hue} 42% 36%)`;
}

function normalizeCategory(cat) {
  return CATEGORY_IDS.includes(cat) ? cat : 'overall';
}

function movementHtml(movement) {
  const m = Number(movement);
  if (!Number.isFinite(m) || m === 0 || movement === null || movement === undefined) {
    return '<span class="lb-move flat" title="No rank change">•</span>';
  }
  if (m > 0) return `<span class="lb-move up" title="Moved up ${Math.round(m)}">▲${Math.round(m)}</span>`;
  return `<span class="lb-move down" title="Moved down ${Math.round(-m)}">▼${Math.round(-m)}</span>`;
}

function badgesHtml(entry) {
  const out = [];
  if (entry.verified && !entry.legacy) out.push('<span class="lb-badge lb-verified">VERIFIED</span>');
  if (entry.legacy) out.push('<span class="lb-badge lb-legacy">LEGACY</span>');
  if (entry.local) out.push('<span class="lb-badge lb-local">LOCAL</span>');
  return out.join('');
}

function avatarHtml(entry) {
  const color = avatarColor(entry.character || entry.username);
  return `<span class="lb-avatar" style="background:${esc(color)}" aria-hidden="true">${esc(initialOf(entry.username))}</span>`;
}

function podiumSlot(entry, rank, category) {
  if (!entry) {
    return `<div class="lb-podium-slot lb-podium-empty lb-rank-${rank}" data-rank="${rank}"><span class="lb-podium-rank">#${rank}</span><span class="muted small">—</span></div>`;
  }
  const cls = ['lb-podium-slot', `lb-rank-${rank}`];
  if (rank === 1) cls.push('first');
  if (entry.you) cls.push('me');
  return `<div class="${cls.join(' ')}" data-rank="${rank}">
    <span class="lb-podium-rank">#${rank}</span>
    ${avatarHtml(entry)}
    <span class="lb-podium-name"><b>${esc(entry.username)}</b>${entry.you ? ' <em>(you)</em>' : ''}</span>
    <span class="lb-char">${esc(characterName(entry.character))}</span>
    <span class="lb-podium-score" title="${esc(exactScoreText(category, entry.score))}">${esc(formatCategoryScore(category, entry.score))}</span>
    ${movementHtml(entry.movement)}
  </div>`;
}

function podiumHtml(featured, category) {
  const byRank = new Map();
  for (const e of Array.isArray(featured) ? featured : []) {
    const r = Math.floor(Number(e?.rank) || 0);
    if (r >= 1 && r <= 3 && !byRank.has(r)) byRank.set(r, e);
  }
  if (!byRank.size) return '';
  return `<div class="lb-podium">${podiumSlot(byRank.get(2), 2, category)}${podiumSlot(byRank.get(1), 1, category)}${podiumSlot(byRank.get(3), 3, category)}</div>`;
}

function rowHtml(entry, category, extra = '') {
  const rank = Math.max(0, Math.floor(Number(entry?.rank) || 0));
  const cls = ['lb-row'];
  if (extra) cls.push(extra);
  if (entry?.you) cls.push('me');
  if (entry?.local) cls.push('local');
  if (rank >= 1 && rank <= 3) cls.push('top3');
  else if (rank >= 1 && rank <= 10) cls.push('featured');
  if (entry?.verified && !entry?.legacy) cls.push('verified');
  return `<div class="${cls.join(' ')}" data-rank="${rank}">
    <span class="lb-rank">#${rank || '—'}</span>
    ${movementHtml(entry?.movement)}
    ${avatarHtml(entry || {})}
    <span class="lb-who"><b class="lb-name">${esc(entry?.username)}</b>${entry?.you ? ' <em>(you)</em>' : ''} <span class="lb-char">${esc(characterName(entry?.character))}</span> ${badgesHtml(entry || {})}</span>
    <b class="lb-score" title="${esc(exactScoreText(category, entry?.score))}">${esc(formatCategoryScore(category, entry?.score))}</b>
  </div>`;
}

function statGridHtml(stats) {
  const st = stats && typeof stats === 'object' ? stats : {};
  const big = (v) => esc(formatBig(v ?? 0));
  const num = (v) => esc(Math.max(0, Math.floor(Number(v) || 0)));
  const rows = [
    ['Cash', big(st.cash)],
    ['Scrap', big(st.scrap)],
    ['Gold', big(st.gold)],
    ['Electric', big(st.electric)],
    ['Lifetime earned', big(st.lifetime)],
    ['Research', esc(exactScoreText('research', st.research))],
    ['Highest night', num(st.highestNight)],
    ['Monsters killed', num(st.monstersKilled)],
    ['Bosses killed', num(st.bossesKilled)],
    ['Playtime', esc(formatPlaytime(st.playSeconds))],
    ['Prestige', num(st.prestige)]
  ];
  return `<div class="lb-me-stats">${rows.map(([label, value]) => `<div class="lb-stat"><span>${esc(label)}</span><b>${value}</b></div>`).join('')}</div>`;
}

function milestonesHtml(me) {
  const list = Array.isArray(me?.milestones) && me.milestones.length
    ? me.milestones
    : DEFAULT_MILESTONES.map((m) => ({ ...m, reached: false, earned: false, claimed: false }));
  const pending = Math.max(0, Math.floor(Number(me?.pendingRewards) || 0));
  const items = list.map((m) => {
    const reward = Number(m.echoes) || Number(m.reward_echoes) || 0;
    const label = m.label || `Top ${m.maxRank || '?'} in any category`;
    let stateHtml;
    let stateCls;
    if (m.earned && !m.claimed) {
      stateHtml = `<button type="button" class="primary lb-claim" data-lb-claim="${esc(m.id)}">CLAIM +${esc(formatBig(reward))} ECHOES</button>`;
      stateCls = 'ready';
    } else if (m.claimed) {
      stateHtml = '<span class="lb-ms-state claimed">CLAIMED</span>';
      stateCls = 'claimed';
    } else {
      stateHtml = '<span class="lb-ms-state locked">Not reached</span>';
      stateCls = 'locked';
    }
    return `<div class="lb-ms ${stateCls}">
      <span class="lb-ms-info"><b>${esc(label)}</b> <span class="muted small">+${esc(formatBig(reward))} echoes${m.category ? ` · ${esc(categoryLabel(m.category))}` : ''}</span></span>
      ${stateHtml}
    </div>`;
  }).join('');
  return `<div class="lb-milestones">
    <div class="lb-sub-head"><span>MILESTONE REWARDS</span>${pending > 0 ? `<span class="lb-pending">${pending} ready to claim</span>` : ''}</div>
    ${items}
    <p class="muted small">Reach a leaderboard milestone to earn echoes. Rewards are paid in echoes and claimed on this device.</p>
  </div>`;
}

function categoryLabel(id) {
  return LEADERBOARD_CATEGORIES.find((c) => c.id === id)?.label || String(id || '').toUpperCase();
}

function categoryTabsHtml(active) {
  const btn = (c) => `<button type="button" class="lb-cat${c.id === active ? ' primary' : ''}" data-lb-cat="${esc(c.id)}">${esc(c.short)}</button>`;
  const overall = LEADERBOARD_CATEGORIES.find((c) => c.id === 'overall');
  const currency = LEADERBOARD_CATEGORIES.filter((c) => c.group === 'currency');
  const combat = LEADERBOARD_CATEGORIES.filter((c) => c.group === 'combat');
  return `<div class="lb-cats">
    <div class="lb-cat-row">${btn(overall)}</div>
    <div class="lb-cat-group"><span class="lb-group-label">CURRENCY</span><div class="lb-cat-row">${currency.map(btn).join('')}</div></div>
    <div class="lb-cat-group"><span class="lb-group-label">COMBAT</span><div class="lb-cat-row">${combat.map(btn).join('')}</div></div>
  </div>`;
}

function headerHtml(state, tab) {
  const loading = Boolean(state.loading);
  const refreshIn = Number(state.refreshIn);
  const refreshText = loading
    ? 'REFRESHING…'
    : (Number.isFinite(refreshIn) ? `REFRESH · ${Math.max(0, Math.round(refreshIn))}s` : 'REFRESH');
  return `<div class="lb-head">
    <h3 class="lb-title">LEADERBOARDS</h3>
    <div class="lb-head-actions">
      <button type="button" class="lb-tab${tab === 'online' ? ' primary' : ''}" data-lb-tab="online">ONLINE</button>
      <button type="button" class="lb-tab${tab === 'local' ? ' primary' : ''}" data-lb-tab="local">LOCAL</button>
      <button type="button" class="lb-refresh" data-lb-refresh${loading ? ' disabled' : ''}>${esc(refreshText)}</button>
      <button type="button" class="ghost lb-close" data-lb-close>CLOSE</button>
    </div>
  </div>`;
}

function statusHtml(state, tab) {
  const bits = [];
  if (state.loading) bits.push('<span class="lb-status loading">Loading rankings…</span>');
  if (state.error) bits.push(`<span class="lb-status error">${esc(state.error)}</span>`);
  if (state.offline) {
    bits.push(`<span class="lb-status offline">OFFLINE — ${tab === 'local' ? 'local board only' : 'showing last data'}</span>`);
  }
  const pending = Math.max(0, Math.floor(Number(state.sync?.pending) || 0));
  if (pending > 0) {
    bits.push(state.sync?.syncing
      ? `<span class="lb-status sync">Syncing ${pending} run${pending === 1 ? '' : 's'}…</span>`
      : `<span class="lb-status sync">${pending} run${pending === 1 ? '' : 's'} waiting to sync</span>`);
  }
  const mult = state.multiplier && typeof state.multiplier === 'object' ? state.multiplier : null;
  const label = mult?.label ? String(mult.label) : 'x1';
  const charPart = mult && Number(mult.character) > 1
    ? `${characterName(mult.survivorId).toUpperCase()} ${label}`
    : label;
  bits.push(`<span class="lb-badge lb-mult" title="Current currency multiplier">CURRENCY MULTIPLIER ${esc(charPart)}</span>`);
  return `<div class="lb-status-strip">${bits.join('')}</div>`;
}

function noticeHtml(notice) {
  if (!notice || !notice.text) return '';
  return `<p class="online-note lb-notice" style="color:${notice.bad ? 'var(--blood)' : 'var(--teal)'}">${esc(notice.text)}</p>`;
}

function onlineAccountHtml(state, category) {
  if (!state.account || !state.account.username) {
    return `<div class="lb-me lb-login-note"><p class="muted small">Log in in PLAY ONLINE or PROFILE to join the online board and track your rank.</p></div>`;
  }
  const me = state.online?.me;
  if (!me) {
    return `<div class="lb-me"><p class="muted small">Signed in as <b>${esc(state.account.username)}</b>. No verified run yet. Finish a regular run to get your first rank.</p></div>`;
  }
  const rank = Math.floor(Number(me.rank) || 0);
  const rankText = rank > 0 ? `#${rank}` : 'UNRANKED';
  return `<div class="lb-me${me.you ? ' me' : ''}">
    <div class="lb-sub-head"><span>YOUR RANKING</span><span class="muted small">${esc(categoryLabel(category))}</span></div>
    <div class="lb-me-head">
      <span class="lb-me-rank">${esc(rankText)}</span>
      ${avatarHtml(me)}
      <span class="lb-who"><b class="lb-name">${esc(me.username || state.account.username)}</b> <em>(you)</em> <span class="lb-char">${esc(characterName(me.character))}</span> ${badgesHtml(me)}</span>
      <span class="lb-me-score"><b title="${esc(exactScoreText(category, me.score))}">${esc(formatCategoryScore(category, me.score))}</b>${movementHtml(me.movement)}</span>
    </div>
    ${statGridHtml(me.stats)}
    ${milestonesHtml(me)}
  </div>`;
}

function localAccountHtml(state, category) {
  const me = state.local?.me;
  const total = Math.max(0, Math.floor(Number(state.local?.total) || 0));
  if (!me) {
    return `<div class="lb-me lb-local-note">
      <div class="lb-sub-head"><span>THIS DEVICE</span><span class="muted small">${total} local player${total === 1 ? '' : 's'}</span></div>
      <p class="muted small">No local runs yet. Finish a run on this device to enter the local board. Runs started and finished offline stay on this device only and are not verified global scores.</p>
    </div>`;
  }
  const rank = Math.floor(Number(me.rank) || 0);
  return `<div class="lb-me lb-local-note">
    <div class="lb-sub-head"><span>THIS DEVICE</span><span class="muted small">${total} local player${total === 1 ? '' : 's'}</span></div>
    <div class="lb-me-head">
      <span class="lb-me-rank">${esc(rank > 0 ? `#${rank}` : 'UNRANKED')}</span>
      ${avatarHtml(me)}
      <span class="lb-who"><b class="lb-name">${esc(me.username)}</b> <em>(you)</em> <span class="lb-char">${esc(characterName(me.character))}</span> <span class="lb-badge lb-local">LOCAL</span></span>
      <span class="lb-me-score"><b>${esc(formatCategoryScore(category, me.score))}</b>${movementHtml(me.movement)}</span>
    </div>
    ${statGridHtml(me.stats)}
    <p class="muted small">Local board: stored on this device, works offline, and shows only records from this device. Local records are never uploaded as verified global scores.</p>
  </div>`;
}

function listHtml(state, tab, category) {
  const data = tab === 'local' ? state.local : state.online;
  const top = Array.isArray(data?.top) ? data.top : [];
  const label = categoryLabel(category);
  const hasFeatured = top.some((e) => Number(e?.rank) >= 1 && Number(e?.rank) <= 10);
  const head = `<div class="lb-list-head"><span>${esc(label)}</span>${hasFeatured ? '<span class="lb-featured-tag">TOP 10 FEATURED</span>' : ''}</div>`;
  if (!top.length) {
    const empty = tab === 'local'
      ? 'No local records yet. Finish a run on this device to start the local board.'
      : 'No ranked players yet. Be the first on the board.';
    return `<div class="lb-list">${head}<p class="muted small lb-empty">${empty}</p></div>`;
  }
  return `<div class="lb-list">${head}<div class="lb-rows">${top.map((e) => rowHtml(e, category)).join('')}</div></div>`;
}

function searchHtml(state) {
  const q = String(state.search || '');
  const trimmed = q.trim();
  const results = Array.isArray(state.online?.searchResults) ? state.online.searchResults : [];
  let resultsHtml = '';
  if (trimmed.length >= 2) {
    if (state.loading && !results.length) {
      resultsHtml = '<p class="muted small lb-empty">Searching…</p>';
    } else if (!results.length) {
      resultsHtml = '<p class="muted small lb-empty">No player found with that name.</p>';
    } else {
      resultsHtml = `<div class="lb-rows lb-search-results">${results.map((e) => rowHtml(e, state.category, 'search')).join('')}</div>`;
    }
  }
  return `<div class="lb-search">
    <label class="online-label" for="lb-search">SEARCH PLAYERS</label>
    <div class="lb-search-row">
      <input id="lb-search" class="online-input" type="search" maxlength="24" placeholder="Search username" value="${esc(q)}" autocomplete="off" autocapitalize="none" spellcheck="false" />
      ${q ? '<button type="button" class="ghost" data-lb-search-clear>CLEAR</button>' : ''}
    </div>
    ${resultsHtml}
  </div>`;
}

/** Full HTML for #leaderboard-body. */
export function renderLeaderboard(state) {
  const s = state && typeof state === 'object' ? state : {};
  const tab = s.tab === 'local' ? 'local' : 'online';
  const category = normalizeCategory(s.category);
  const data = tab === 'local' ? s.local : s.online;
  const top = Array.isArray(data?.top) ? data.top : [];
  const featured = Array.isArray(data?.featured) && data.featured.length ? data.featured : top.slice(0, 10);
  const sections = [
    headerHtml(s, tab),
    statusHtml(s, tab),
    noticeHtml(s.notice),
    categoryTabsHtml(category),
    `<div class="lb-content">`,
    podiumHtml(featured, category),
    listHtml(s, tab, category),
    tab === 'local' ? localAccountHtml(s, category) : onlineAccountHtml(s, category),
    tab === 'online' ? searchHtml(s) : '',
    `</div>`
  ];
  return `<div class="lb-root">${sections.join('')}</div>`;
}

/** Short signature that changes when the rendered output changes. */
export function leaderboardSig(state) {
  const s = state && typeof state === 'object' ? state : {};
  const slim = (e) => (e ? [e.rank, e.username, e.character, e.score, e.movement, e.verified ? 1 : 0, e.legacy ? 1 : 0, e.you ? 1 : 0, e.local ? 1 : 0] : null);
  const me = s.online?.me;
  const lme = s.local?.me;
  return JSON.stringify([
    s.tab || 'online', normalizeCategory(s.category), s.loading ? 1 : 0, s.error || '', s.offline ? 1 : 0,
    s.search || '', s.notice?.text || '', s.notice?.bad ? 1 : 0, s.account?.username || '',
    s.sync?.pending || 0, s.sync?.syncing ? 1 : 0,
    Number.isFinite(Number(s.refreshIn)) ? Math.round(Number(s.refreshIn)) : null,
    s.multiplier?.label || '', s.multiplier?.character || 1,
    (s.online?.top || []).map(slim), (s.online?.featured || []).map(slim), (s.online?.searchResults || []).map(slim),
    s.online?.total || 0,
    me ? [me.rank, me.username, me.character, me.score, me.movement, me.verified ? 1 : 0, me.legacy ? 1 : 0,
      (me.milestones || []).map((m) => `${m.id}:${m.earned ? 1 : 0}:${m.claimed ? 1 : 0}`), me.pendingRewards || 0,
      ['cash', 'scrap', 'gold', 'electric', 'lifetime', 'research', 'highestNight', 'monstersKilled', 'bossesKilled', 'playSeconds', 'prestige'].map((k) => me.stats?.[k] ?? '')] : null,
    (s.local?.top || []).map(slim), lme ? [lme.rank, lme.username, lme.score, lme.movement] : null, s.local?.total || 0
  ]);
}
