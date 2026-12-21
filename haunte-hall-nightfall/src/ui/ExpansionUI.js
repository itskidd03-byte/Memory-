/**
 * ExpansionUI.js — Lore Archive, Research Lab, Codex, Contracts, Mastery,
 * Cosmetics, Titles, Relationship Web, Curse Origins quest, Relic Gear,
 * Expedition, Corruption Mode and Boss Rush screens.
 * Installed on the existing UI instance (one UI object, DOM based).
 */
import { SURVIVORS, MONSTERS } from '../data/content.js';
import {
  LORE_ENTRIES, LORE_BY_ID, LORE_SETS, LORE_CATEGORIES, MATERIALS, MATERIAL_KEYS,
  RESEARCH_TREE, RESEARCH_BY_ID, RESEARCH_TIER_NAMES, CODEX_THRESHOLDS, CODEX_BOSS_THRESHOLDS, CODEX_TIER_NAMES,
  MUTATIONS, MASTERY_MAX, MASTERY_REWARDS, TITLES, EXPANSION_ACHIEVEMENTS, THEME_INFO,
  EQUIPMENT, EQUIPMENT_BY_ID, EQUIPMENT_UPGRADE_MAX, EQUIPMENT_COLLECTION_BONUS, EQUIPMENT_CATEGORIES,
  EXPEDITION_TIERS, EXPEDITION_PATHS, BOSS_RUSH_TIERS, QUEST_STEPS, RELATIONSHIPS,
  CORRUPTION_TREE, CORRUPTION_BY_ID, HIDDEN_ROOM_VARIANTS, SECRET_BOSSES, CURSED_TIERS, CURSED_DIFFICULTY_DEFS
} from '../data/expansionData.js';
import {
  getExp, loreCount, loreCompletion, loreSetClaimedStatus, researchTier, researchQueueState,
  canStartResearch, startResearch, tickResearch, CODEX_CATALOG, codexState, contractsView, claimContract,
  characterSkins, allCosmetics, cosmeticsByKind, selectedCharacterCosmetic, selectedStructureCosmetic,
  selectCosmetic, isCosmeticUnlocked, ownedTitles, lockedTitles, selectedTitle, selectTitle, titleDisplayName,
  allRelationships, questState, questAction, masteryXpInfo, masteryLevel, masteryPerkCount, charChallenges,
  challengeProgress, toggleEquip, upgradeEquipment, equipmentMods, expeditionTierUnlocked, expeditionTierDef,
  bossRushTierUnlocked, bossRushTierDef, bossRushRuns, buyCorruptionNode, corruptionMods, hiddenVariantsFound,
  secretBossCount, difficultyUnlocked, questState as readQuestState, loreUnlockedByStory
} from '../core/Expansion.js';

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtN = (n) => Math.floor(Number(n) || 0).toLocaleString();

const TABS = [
  ['lore', 'LORE'], ['quest', 'CURSE ORIGINS'], ['research', 'RESEARCH LAB'], ['codex', 'CODEX'],
  ['contracts', 'CONTRACTS'], ['mastery', 'MASTERY'], ['equipment', 'RELIC GEAR'], ['cosmetics', 'COSMETICS'],
  ['titles', 'TITLES'], ['relationships', 'RELATIONSHIPS'], ['expeditions', 'EXPEDITION'], ['bossrush', 'BOSS RUSH'],
  ['records', 'RECORDS'], ['corruption', 'CORRUPTION'], ['achievements', 'ACHIEVEMENTS']
];

function costText(cost = {}) {
  const parts = Object.entries(cost).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${MATERIALS[k]?.name || k}`);
  return parts.length ? parts.join(', ') : 'Free';
}
function rewardText(reward = {}) {
  const parts = [];
  if (reward.xp) parts.push(`${fmtN(reward.xp)} XP`);
  if (reward.research) parts.push(`${fmtN(reward.research)} research`);
  if (reward.mastery) parts.push(`${reward.mastery} mastery`);
  if (reward.title) parts.push(`Title: ${titleDisplayName(reward.title)}`);
  if (reward.cosmetic) parts.push(`Skin: ${reward.cosmetic}`);
  if (reward.cosmetics) parts.push(`Skins: ${reward.cosmetics.map((id) => id).join(', ')}`);
  if (reward.equipment) parts.push(`Gear: ${[].concat(reward.equipment).map((id) => EQUIPMENT_BY_ID[id]?.name || id).join(', ')}`);
  if (reward.materials) for (const [k, n] of Object.entries(reward.materials)) if (n > 0) parts.push(`${n} ${MATERIALS[k]?.name || k}`);
  return parts.join(' · ') || 'Permanent progress';
}
function themeName(theme) {
  return THEME_INFO[theme]?.name || { default: 'Default', exclusive: 'Exclusive', mastery: 'Mastery', prestige: 'Prestige' }[theme] || theme;
}
function bar(pct, cls = '') {
  return `<span class="exp-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span>`;
}

/** Character model preview built from the skin colours. */
function charPreview(def, cos) {
  const c = cos?.colors || {};
  const skin = c.skin || def.skin || '#c99b76';
  const hair = c.hair || def.hair || '#2c2320';
  const shirt = c.shirt || def.shirt || '#4a4f5c';
  const accent = c.accent || def.accent || '#e8a743';
  const metal = c.metal || shirt;
  const trim = c.trim || accent;
  const overlay = cos?.overlay || 'none';
  let extra = '';
  if (overlay === 'gothic') extra = `<path d="M48 8l4 10-4 5-4-5z" fill="${trim}"/><path d="M30 70h36M34 60h28" stroke="${trim}" stroke-width="1.5" opacity="0.8"/>`;
  else if (overlay === 'tactical') extra = `<rect x="30" y="66" width="36" height="8" rx="2" fill="${metal}" stroke="${trim}"/><circle cx="63" cy="63" r="3" fill="${trim}"/>`;
  else if (overlay === 'demonic') extra = `<path d="M30 30c-6-10-2-18 4-20 0 7 3 11 6 15zM66 30c6-10 2-18-4-20 0 7-3 11-6 15z" fill="${trim}"/><circle cx="48" cy="76" r="5" fill="${trim}" opacity="0.85"/>`;
  else if (overlay === 'heavenly') extra = `<circle cx="48" cy="16" r="14" fill="none" stroke="${trim}" stroke-width="2.5" opacity="0.9"/><path d="M48 2v6M30 20l4 3M66 20l-4 3" stroke="${trim}" stroke-width="2"/>`;
  else if (overlay === 'mastery') extra = `<path d="M48 4l5 9 9 2-7 6 1 10-8-5-8 5 1-10-7-6 9-2z" fill="${trim}" opacity="0.9"/><path d="M24 90h48" stroke="${trim}" stroke-width="2"/>`;
  else if (overlay === 'prestige') extra = `<circle cx="48" cy="72" r="9" fill="none" stroke="${trim}" stroke-width="2"/><path d="M48 66v12M42 72h12" stroke="${trim}" stroke-width="1.6"/>`;
  return `<svg viewBox="0 0 96 120" class="exp-char-svg" aria-hidden="true">
    <rect width="96" height="120" rx="10" fill="#0d0c12"/>
    <circle cx="48" cy="52" r="40" fill="${accent}" fill-opacity="0.12"/>
    <path d="M10 120c3-30 17-46 38-46s35 16 38 46z" fill="${shirt}"/>
    <path d="M38 74l10 16 10-16-10-6z" fill="${accent}" fill-opacity="0.85"/>
    <path d="M28 76l6 26M68 76l-6 26" stroke="${metal}" stroke-width="4" stroke-linecap="round" opacity="0.8"/>
    <ellipse cx="48" cy="48" rx="17" ry="20" fill="${skin}"/>
    <path d="M30 46c-1-17 9-28 20-28 13 0 22 11 19 30-3-8-8-13-15-15-7 7-15 10-24 13z" fill="${hair}"/>
    <circle cx="42" cy="50" r="2" fill="#1b1414"/><circle cx="55" cy="50" r="2" fill="#1b1414"/>
    <path d="M43 60c4 2 8 2 11 0" fill="none" stroke="#3a2424" stroke-width="1.6" stroke-linecap="round"/>
    ${extra}
  </svg>`;
}

function skinCard(skin, ctx) {
  const selected = Boolean(skin.selected);
  return `<button type="button" class="exp-skin${selected ? ' selected' : ''}${skin.unlocked ? '' : ' locked'}" data-cosmetic-pick="${esc(skin.id)}" data-cosmetic-kind="${ctx.kind}" data-cosmetic-owner="${esc(ctx.owner)}">
    <span class="exp-skin-top"><b>${esc(skin.name)}</b><em>${esc(themeName(skin.theme))}</em></span>
    <span class="exp-skin-desc">${esc(skin.desc)}</span>
    <span class="exp-skin-req">${skin.unlocked ? (selected ? '✓ SELECTED' : 'UNLOCKED') : `🔒 ${esc(skin.req)}`}</span>
  </button>`;
}

/* ============================== tab renderers ============================== */
/* ============================== lore archive ============================== */
const LORE_KIND = { medical: 'report', diary: 'diary', audio: 'audio', blueprint: 'report', letter: 'journal', photo: 'evidence', report: 'report', cursed: 'cursed', origin: 'origin', journal: 'journal', evidence: 'evidence', haunted: 'haunted' };

/** IDs of discovered lore entries, in archive order. Used by the page reader. */
export function lorePageOrder(save) {
  const e = getExp(save);
  return LORE_ENTRIES.filter((x) => Boolean(e.lore[x.id])).map((x) => x.id);
}

const loreReader = { ui: null, id: null, zoom: false, fresh: false, queue: [], shown: new Set() };

function loreCategoryName(id) { return LORE_CATEGORIES.find((c) => c.id === id)?.name || id || 'record'; }
function loreSetsLabel(x) { return (x.sets || []).map((id) => LORE_SETS[id]?.name || id).join(' · '); }
function loreMetaLine(x) {
  return [x.mode ? `Mode: ${x.mode}` : '', x.location ? `Location: ${x.location}` : '', x.chapter || '', (x.character && x.character !== '—' ? `Subject: ${x.character}` : ''), (x.monster && x.monster !== '—' ? `Entity: ${x.monster}` : '')].filter(Boolean).join(' · ');
}

function loreTab(save, ui) {
  const comp = loreCompletion(save);
  const sets = loreSetClaimedStatus(save);
  const e = getExp(save);
  const activeSet = ui._loreSet || 'all';
  const visible = LORE_ENTRIES.filter((x) => {
    if (activeSet === 'all') return true;
    if (activeSet === 'found') return Boolean(e.lore[x.id]);
    return x.sets.includes(activeSet);
  });
  const setById = Object.fromEntries(sets.map((s) => [s.id, s]));
  const shelves = [];
  const shelfIndex = new Map();
  for (const x of visible) {
    const sid = (x.sets || []).find((id) => setById[id]) || '_loose';
    if (!shelfIndex.has(sid)) {
      const set = setById[sid] || { id: '_loose', name: 'Loose Leaves', desc: 'Records not yet bound into a collection.', complete: false, unlock: '' };
      shelfIndex.set(sid, { set, items: [] });
      shelves.push(shelfIndex.get(sid));
    }
    shelfIndex.get(sid).items.push(x);
  }
  const order = lorePageOrder(save);
  return `<div class="lore-library">
    <div class="lore-library-head">
      <div class="lore-library-title">
        <span class="lore-library-sigil" aria-hidden="true">✦</span>
        <div><b>THE FORBIDDEN LIBRARY</b><small>Every page recovered from the halls is kept here. Open a volume to read its pages.</small></div>
        <span class="lore-library-sigil" aria-hidden="true">✦</span>
      </div>
      <div class="lore-library-stats">
        <span>Pages recovered <b>${comp.found} / ${comp.total}</b></span>
        <span>Complete volumes <b>${sets.filter((s) => s.complete).length} / ${sets.length}</b></span>
        <span>Relics released <b>${sets.filter((s) => s.claimed).length}</b></span>
      </div>
      ${bar(comp.pct)}
    </div>
    <div class="exp-chip-row lore-shelf-tabs">
      <button type="button" class="exp-chip${activeSet === 'all' ? ' active' : ''}" data-lore-set="all">ALL SHELVES (${comp.total})</button>
      <button type="button" class="exp-chip${activeSet === 'found' ? ' active' : ''}" data-lore-set="found">RECOVERED (${comp.found})</button>
      ${sets.map((s) => `<button type="button" class="exp-chip${activeSet === s.id ? ' active' : ''}" data-lore-set="${s.id}">${esc(s.name)} ${s.found}/${s.total}</button>`).join('')}
    </div>
    ${shelves.map(({ set, items }) => `<section class="lore-shelf">
      <div class="lore-shelf-rail"><span>${esc(set.name)}</span><em>${esc(set.desc || '')}${set.complete ? ` · ${esc(set.unlock || '')}` : ''}</em></div>
      <div class="lore-books">
        ${items.map((x) => {
          const found = Boolean(e.lore[x.id]);
          const cat = loreCategoryName(x.category);
          if (found) {
            const idx = order.indexOf(x.id);
            const text = (x.text || x.desc || '').trim();
            const excerpt = text.length > 150 ? `${text.slice(0, 150).trim()}…` : text;
            return `<article class="lore-book found" data-lore-open="${esc(x.id)}" tabindex="0" role="button" aria-label="Open page: ${esc(x.name)}">
              <div class="lore-book-spine"><span>${esc(cat)}</span></div>
              <div class="lore-book-face">
                <div class="exp-card-head"><b>${esc(x.name)}</b><em>Page ${idx + 1} / ${order.length}</em></div>
                <p class="lore-book-excerpt">${esc(excerpt)}</p>
                <p class="small muted">${esc(cat)}${x.chapter ? ` · ${esc(x.chapter)}` : ''}${x.location ? ` · ${esc(x.location)}` : ''}</p>
                <button type="button" class="lore-open-btn" data-lore-read="${esc(x.id)}">OPEN PAGE</button>
              </div>
            </article>`;
          }
          return `<article class="lore-book sealed">
            <div class="lore-book-spine"><span>${esc(cat)}</span></div>
            <div class="lore-book-face">
              <div class="exp-card-head"><b>??? — undiscovered record</b><em>${esc(cat)} · LOCKED</em></div>
              <p class="small"><b>Mode:</b> ${esc(x.mode || '—')} · <b>Location:</b> ${esc(x.location || '—')}</p>
              <p class="small"><b>Unlock:</b> ${esc(x.req || '—')}</p>
              <p class="small muted">${esc([x.character && x.character !== '—' ? `Character: ${x.character}` : '', x.monster && x.monster !== '—' ? `Monster: ${x.monster}` : ''].filter(Boolean).join(' · ') || 'Recover this record in gameplay to read it.')}</p>
            </div>
          </article>`;
        }).join('')}
      </div>
    </section>`).join('') || '<p class="muted lore-library-note">No records on this shelf yet. Search the halls to recover them.</p>'}
  </div>`;
}

/* ---------------------- collectible ancient page reader ---------------------- */
function renderLorePage(keepScroll = false) {
  const reader = $('lore-reader');
  const page = $('lore-page');
  const body = $('lore-page-body');
  const x = LORE_BY_ID[loreReader.id];
  if (!reader || !page || !body || !x) return;
  const save = loreReader.ui?.game?.save;
  const order = save ? lorePageOrder(save) : [x.id];
  const idx = Math.max(0, order.indexOf(x.id));
  const st = keepScroll ? body.scrollTop : 0;
  page.dataset.kind = LORE_KIND[x.category] || 'haunted';
  page.classList.toggle('fresh', loreReader.fresh);
  $('lore-page-title').textContent = x.name;
  $('lore-page-kicker').textContent = `${loreCategoryName(x.category)} · ${loreSetsLabel(x) || 'Archive page'}`;
  $('lore-page-meta').textContent = loreMetaLine(x);
  body.textContent = x.text || x.desc || 'No text survived on this page.';
  body.scrollTop = st;
  $('lore-page-status').textContent = `Page ${idx + 1} of ${order.length} recovered · Press arrow keys to turn pages`;
  $('lore-page-count').textContent = `RECOVERED PAGE ${idx + 1} / ${order.length}`;
  $('lore-prev').disabled = order.length < 2;
  $('lore-next').disabled = order.length < 2;
  $('lore-zoom').setAttribute('aria-pressed', loreReader.zoom ? 'true' : 'false');
  $('lore-zoom').textContent = loreReader.zoom ? 'ZOOM OUT' : 'ZOOM IN';
  reader.classList.toggle('zoomed', loreReader.zoom);
}

function openLorePage(id, opts = {}) {
  const x = LORE_BY_ID[id];
  const reader = $('lore-reader');
  if (!x || !reader) return false;
  const save = loreReader.ui?.game?.save;
  if (!opts.force && save && save.data && !getExp(save).lore[id]) return false;
  loreReader.id = id;
  loreReader.zoom = false;
  loreReader.fresh = Boolean(opts.fresh);
  reader.classList.remove('hidden');
  renderLorePage();
  loreReader.ui?.game?.audio?.play?.('click');
  $('lore-close')?.focus({ preventScroll: true });
  return true;
}

function closeLorePage() {
  const reader = $('lore-reader');
  if (!reader || reader.classList.contains('hidden')) return false;
  reader.classList.add('hidden');
  reader.classList.remove('zoomed');
  loreReader.id = null;
  loreReader.zoom = false;
  loreReader.fresh = false;
  return true;
}

function stepLorePage(dir) {
  const x = loreReader.id ? LORE_BY_ID[loreReader.id] : null;
  const save = loreReader.ui?.game?.save;
  if (!x || !save) return;
  const order = lorePageOrder(save);
  if (order.length < 2) return;
  const idx = Math.max(0, order.indexOf(x.id));
  loreReader.id = order[(idx + dir + order.length) % order.length];
  loreReader.fresh = false;
  renderLorePage();
  loreReader.ui?.game?.audio?.play?.('click');
}

function toggleLoreZoom() {
  loreReader.zoom = !loreReader.zoom;
  renderLorePage(true);
  loreReader.ui?.game?.audio?.play?.('click');
}

/** Called when lore is discovered in gameplay. Shows the page once the menu opens. */
function queueLoreCollectible(id) {
  if (!LORE_BY_ID[id] || loreReader.queue.includes(id)) return;
  loreReader.queue.push(id);
  drainLoreCollectibles();
}

/** Open the next queued collectible page when the player is in the menu or archive. */
function drainLoreCollectibles() {
  const ui = loreReader.ui;
  if (!ui || !loreReader.queue.length) return false;
  const reader = $('lore-reader');
  if (reader && !reader.classList.contains('hidden')) return false;
  if (ui.currentScreen !== 'menu' && ui.currentScreen !== 'expansion-screen') return false;
  let id = null;
  while (loreReader.queue.length && !id) {
    const next = loreReader.queue.shift();
    if (LORE_BY_ID[next] && !loreReader.shown.has(next)) id = next;
  }
  if (!id) return false;
  loreReader.shown.add(id);
  return openLorePage(id, { fresh: true, force: true });
}

function questTab(save, ui) {
  const q = questState(save);
  const e = getExp(save);
  const pct = Math.round((q.step / Math.max(1, q.total)) * 100);
  return `<div class="exp-summary">
      <div><span>QUEST STATUS</span><b>${q.complete ? 'COMPLETE' : `STEP ${q.step + 1} / ${q.total}`}</b>${bar(pct)}</div>
      <div><span>HIDDEN LAB FOUND</span><b>${e.hiddenRooms.variants.expedition_lab ? 'YES' : 'NO'}</b></div>
      <div><span>MEDICAL BAY</span><b>${q.flags.medicalBay ? 'UNLOCKED' : 'SEALED'}</b></div>
      <div><span>CURSE ORIGIN</span><b>${e.counters.curseOriginDefeated ? 'DEFEATED' : 'WAITING'}</b></div>
    </div>
    <div class="exp-list">
      ${QUEST_STEPS.map((s, i) => {
        const done = i < q.step;
        const cur = i === q.step;
        let action = '';
        if (cur && s.action) {
          const label = s.actionLabel || s.action;
          action = `<button type="button" class="primary exp-action-btn" data-quest-action="${esc(s.action)}">${esc(label)}</button>`;
        }
        return `<div class="exp-quest-step${done ? ' done' : ''}${cur ? ' current' : ''}">
          <span class="exp-step-num">${done ? '✓' : i + 1}</span>
          <div><b>${esc(s.title)}</b><p class="small muted">${esc(s.desc)} · Mode: ${esc(s.mode)}</p></div>
          ${action}
        </div>`;
      }).join('')}
    </div>
    <p class="small muted">Quest progress is permanent and resumes from this tracker. Each step also unlocks its lore record in the Lore Archive.</p>`;
}

function researchTab(save, now) {
  const e = getExp(save);
  const q = researchQueueState(save, now);
  const tier = researchTier(save);
  return `<div class="exp-summary">
      <div><span>LAB TIER</span><b>${tier} / 5 · ${esc(RESEARCH_TIER_NAMES[tier] || 'No lab')}</b></div>
      <div><span>PROJECTS DONE</span><b>${q.done.length} / ${RESEARCH_TREE.length}</b></div>
      <div><span>ACTIVE</span><b>${q.active ? `${esc(RESEARCH_BY_ID[q.active.id]?.name || q.active.id)} · ${q.active.remaining}s` : 'IDLE'}</b>${q.active ? bar(q.active.pct) : ''}</div>
      <div><span>QUEUE</span><b>${q.queue.length} / 3</b></div>
    </div>
    <div class="exp-materials">
      ${MATERIAL_KEYS.map((k) => `<span class="exp-mat" title="${esc(MATERIALS[k]?.desc || '')}"><b>${fmtN(e.materials[k])}</b><small>${esc(MATERIALS[k]?.name || k)}</small></span>`).join('')}
    </div>
    <div class="exp-grid">
      ${RESEARCH_TREE.map((n) => {
        const done = e.research.done.includes(n.id);
        const active = e.research.active?.id === n.id;
        const queued = e.research.queue.includes(n.id);
        const check = canStartResearch(save, n.id, now);
        const blockedByChoice = done ? false : (n.choice && RESEARCH_TREE.some((o) => o.choice === n.choice && o.id !== n.id && e.research.done.includes(o.id)));
        return `<div class="exp-card${done ? ' done' : ''}${active ? ' active' : ''}">
          <div class="exp-card-head"><b>${esc(n.name)}</b><em>T${n.tier}${n.choice ? ` · ${n.choice === 'curse_focus' ? 'CURSE FOCUS' : 'WEAPON FOCUS'}` : ''}</em></div>
          <p class="small muted">${esc(n.desc)}</p>
          <p class="small">${(n.requires || []).length ? `Needs: ${n.requires.map((r) => RESEARCH_BY_ID[r]?.name || r).join(', ')}` : 'No prerequisite'}</p>
          <p class="small"><b>Cost:</b> ${esc(costText(n.cost))} · ${n.seconds}s</p>
          <button type="button" class="${done ? '' : 'primary'}" data-research="${n.id}" ${done || active || queued || !check.ok ? 'disabled' : ''}>${done ? 'COMPLETE' : active ? `RUNNING · ${q.active?.remaining}s` : queued ? 'QUEUED' : blockedByChoice ? 'LOCKED BY CHOICE' : check.ok ? 'START RESEARCH' : esc(check.reason)}</button>
        </div>`;
      }).join('')}
    </div>
    <p class="small muted">Research keeps running while you play or wait. Tier 5 requires projects that unlock the Legendary Lab (machine tier 5). Projects with a choice lock out the other project in the same focus.</p>`;
}

function codexTab(save, ui) {
  const e = getExp(save);
  const filter = ui._codexGroup || 'all';
  const list = CODEX_CATALOG.filter((c) => filter === 'all' || c.kind === filter || c.group === filter);
  const totalKills = Object.values(e.codex.kills || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  return `<div class="exp-summary">
      <div><span>CODEX KILLS</span><b>${fmtN(totalKills)}</b></div>
      <div><span>ENTRIES</span><b>${CODEX_CATALOG.length}</b></div>
      <div><span>MUTATIONS SEEN</span><b>${Object.keys(e.codex.mutations || {}).length} / ${MUTATIONS.length}</b></div>
      <div><span>SECRET BOSSES</span><b>${secretBossCount(save)} / ${Object.keys(SECRET_BOSSES).length}</b></div>
    </div>
    <div class="exp-chip-row">
      ${[['all', 'ALL'], ['zombie', 'ZOMBIES'], ['monster', 'MONSTERS'], ['boss', 'BOSSES'], ['secret', 'SECRET BOSSES']].map(([id, label]) => `<button type="button" class="exp-chip${filter === id ? ' active' : ''}" data-codex-group="${id}">${label}</button>`).join('')}
    </div>
    <div class="exp-chip-row">
      ${MUTATIONS.map((m) => `<span class="exp-chip exp-mut${e.codex.mutations?.[m.id] ? ' active' : ''}" title="${esc(m.desc)}" style="border-color:${m.color}">${esc(m.name)}${e.codex.mutations?.[m.id] ? ` ×${e.codex.mutations[m.id]}` : ''}</span>`).join('')}
    </div>
    <div class="exp-grid">
      ${list.map((entry) => {
        const st = codexState(save, entry);
        const seen = st.kills > 0;
        return `<div class="exp-card${seen ? '' : ' locked-card'}${entry.boss ? ' boss-card' : ''}">
          <div class="exp-card-head"><b>${seen ? esc(entry.name) : 'Unseen enemy'}</b><em>${esc(entry.kind)} · RANK ${st.tier}/4</em></div>
          <p class="small muted">${seen ? esc(entry.desc) : 'Encounter this enemy to open its entry.'}</p>
          ${seen ? `<p class="small"><b>Origin:</b> ${esc(entry.origin)}<br><b>Health:</b> ${fmtN(entry.hp)} · <b>Attack:</b> ${fmtN(entry.damage)}<br><b>Abilities:</b> ${esc(entry.abilities)}<br><b>Weakness:</b> ${st.tier >= 3 ? esc(entry.weakness) : 'Revealed at research tier 3'}<br><b>Drops:</b> ${esc(entry.drops)}<br><b>Found in:</b> ${entry.kind === 'zombie' ? 'Endless, Zombie Horde, Gladiator, Expedition, Story' : entry.secret ? 'Hidden rooms, Boss Rush, Curse Origins' : 'Solo, Endless, Story, Boss Rush, Expedition'}</p>` : ''}
          <p class="small"><b>Kills:</b> ${fmtN(st.kills)} · <b>${esc(st.tierName)}</b>${st.next ? ` · next at ${st.next}` : ''}</p>
          ${bar(st.pct)}
          <ul class="exp-rewards-list">
            ${st.rewards.map((r) => `<li class="${r.earned ? 'done' : ''}">${r.earned ? '✓' : '○'} ${esc(r.label)} (${r.threshold} kills) — ${esc(r.desc)}</li>`).join('')}
          </ul>
        </div>`;
      }).join('')}
    </div>`;
}

function contractsTab(save) {
  const view = contractsView(save);
  const block = (title, list) => `<h4 class="exp-h4">${title}</h4>
    <div class="exp-grid">
      ${list.map((c) => `<div class="exp-card${c.claimed || c.progress >= c.goal ? ' done' : ''}">
        <div class="exp-card-head"><b>${esc(c.name)}</b><em>${Math.min(c.goal, c.progress)} / ${c.goal}</em></div>
        <p class="small muted">${esc(c.desc)}</p>
        ${bar((c.progress / Math.max(1, c.goal)) * 100)}
        <p class="small"><b>Reward:</b> ${esc(rewardText(c.reward))}</p>
        <button type="button" class="${c.progress >= c.goal && !c.claimed ? 'primary' : ''}" data-claim-contract="${esc(c.key)}" ${c.claimed || c.progress < c.goal ? 'disabled' : ''}>${c.claimed ? 'CLAIMED' : c.progress >= c.goal ? 'CLAIM REWARD' : 'IN PROGRESS'}</button>
      </div>`).join('')}
    </div>`;
  return `<p class="small muted">Daily contracts reset each UTC day (${esc(view.day)}). Weekly contracts reset each ISO week (${esc(view.week)}). Long-term contracts stay until claimed.</p>
    ${block('DAILY CONTRACTS', view.daily)}
    ${block('WEEKLY CONTRACTS', view.weekly)}
    ${block('LONG-TERM CONTRACTS', view.longTerm)}`;
}

function masteryTab(save) {
  return `<p class="small muted">Mastery is earned by playing a character in real gameplay: kills, waves, bosses, repairs, building, healing, missions and challenges. Level ${MASTERY_MAX} is the maximum.</p>
    <div class="exp-grid">
      ${SURVIVORS.map((s) => {
        const info = masteryXpInfo(save, s.id);
        const perks = masteryPerkCount(save, s.id);
        const chs = charChallenges(save, s.id);
        return `<div class="exp-card">
          <div class="exp-card-head"><b>${esc(s.name)}</b><em>MASTERY ${info.level} / ${MASTERY_MAX}</em></div>
          <p class="small muted">${esc(s.role)} · ${esc(s.perk)}</p>
          ${bar(info.pct)}
          <p class="small">${info.level >= MASTERY_MAX ? 'MAX LEVEL' : `${fmtN(info.xp)} XP · ${fmtN(info.need)} XP to level ${info.level + 1}`} · Perk Insight ×${perks} (+${perks * 5}% perk strength)</p>
          <ul class="exp-rewards-list">
            ${chs.map((c) => `<li class="${c.done ? 'done' : ''}">${c.done ? '✓' : '○'} ${esc(c.desc)} (${c.progress}/${c.goal})</li>`).join('')}
          </ul>
        </div>`;
      }).join('')}
    </div>
    <h4 class="exp-h4">MASTERY REWARD TRACK (EVERY CHARACTER)</h4>
    <div class="exp-grid exp-grid-small">
      ${MASTERY_REWARDS.map((r) => `<div class="exp-card"><div class="exp-card-head"><b>${esc(r.name)}</b><em>LEVEL ${r.level}</em></div><p class="small muted">${esc(r.desc)}${r.amount ? ` ×${r.amount}` : ''}</p></div>`).join('')}
    </div>`;
}

function equipmentTab(save) {
  const e = getExp(save);
  const mods = equipmentMods(save);
  const owned = EQUIPMENT.filter((it) => e.equipment.owned[it.id]).length;
  const bonus = [...EQUIPMENT_COLLECTION_BONUS].reverse().find((b) => owned >= b.count);
  return `<div class="exp-summary">
      <div><span>RELICS OWNED</span><b>${owned} / ${EQUIPMENT.length}</b></div>
      <div><span>EQUIPPED</span><b>${e.equipment.equipped.length} / 2</b></div>
      <div><span>COLLECTION BONUS</span><b>×${(mods.collectionMult || 1).toFixed(2)}${bonus ? ` · ${esc(bonus.text)}` : ''}</b></div>
      <div><span>NEXT BONUS</span><b>${EQUIPMENT_COLLECTION_BONUS.find((b) => owned < b.count)?.text || 'All bonuses active'}</b></div>
    </div>
    <p class="small muted">Legendary gear drops from bosses, hidden rooms, Expeditions, research milestones, mastery, prestige, the Curse Origins quest and challenges. Equip up to 2 items. Upgrade with research and duplicate shards.</p>
    ${EQUIPMENT_CATEGORIES.map((cat) => `<h4 class="exp-h4">${cat.toUpperCase()}</h4>
      <div class="exp-grid">
        ${EQUIPMENT.filter((it) => it.category === cat).map((it) => {
          const has = Boolean(e.equipment.owned[it.id]);
          const eq = e.equipment.equipped.includes(it.id);
          const lvl = Math.max(1, Number(e.equipment.levels[it.id]) || 1);
          const shards = Number(e.equipment.shards[it.id]) || 0;
          return `<div class="exp-card${has ? '' : ' locked-card'}${eq ? ' equipped' : ''}">
            <div class="exp-card-head"><b>${it.icon} ${has ? esc(it.name) : 'Undiscovered relic'}</b><em>${esc(it.rarity)}${has ? ` · T${lvl}` : ''}</em></div>
            <p class="small muted">${esc(it.desc)}</p>
            <p class="small"><b>Source:</b> ${esc(it.source)}${has ? ` · Shards: ${shards}` : ''}</p>
            ${has ? `<div class="exp-row-btns"><button type="button" class="${eq ? 'primary' : ''}" data-equip="${it.id}">${eq ? 'UNEQUIP' : 'EQUIP'}</button><button type="button" data-upgrade-equip="${it.id}" ${lvl >= EQUIPMENT_UPGRADE_MAX ? 'disabled' : ''}>${lvl >= EQUIPMENT_UPGRADE_MAX ? 'MAX TIER' : `UPGRADE · ${fmtN(2500 * lvl)} research + ${lvl} shard${lvl > 1 ? 's' : ''}`}</button></div>` : ''}
          </div>`;
        }).join('')}
      </div>`).join('')}`;
}

function cosmeticsTab(save) {
  const turret = selectedStructureCosmetic(save, 'turret');
  const bed = selectedStructureCosmetic(save, 'bed');
  const e = getExp(save);
  const unlockedCount = Object.values(e.cosmetics.unlocked).filter(Boolean).length;
  const all = allCosmetics();
  return `<div class="exp-summary">
      <div><span>SKINS UNLOCKED</span><b>${unlockedCount} / ${all.length}</b></div>
      <div><span>TURRET SKIN</span><b>${esc(turret?.name || 'Default')}</b></div>
      <div><span>BED SKIN</span><b>${esc(bed?.name || 'Default')}</b></div>
      <div><span>THEMES</span><b>Gothic · Tactical · Demonic · Heavenly</b></div>
    </div>
    <p class="small muted">Skins are cosmetic only. Choose turret and bed skins here or on the character screen for characters. Unlock requirements are shown for locked skins.</p>
    <h4 class="exp-h4">TURRET SKINS</h4>
    <div class="exp-grid">
      <div class="exp-card${!turret ? ' equipped' : ''}"><div class="exp-card-head"><b>Default Turret</b><em>Default</em></div><p class="small muted">Standard hall turret.</p><button type="button" data-structure-cosmetic="turret:default" data-structure-kind="turret">${!turret ? '✓ SELECTED' : 'SELECT'}</button></div>
      ${cosmeticsByKind('turret').map((s) => `<div class="exp-card${isCosmeticUnlocked(save, s.id) ? '' : ' locked-card'}${turret?.id === s.id ? ' equipped' : ''}">
        <div class="exp-card-head"><b>${esc(s.name)}</b><em>${esc(themeName(s.theme))}</em></div>
        <p class="small muted">${esc(s.desc)}</p>
        <p class="small">${isCosmeticUnlocked(save, s.id) ? 'UNLOCKED' : `🔒 ${esc(s.req)}`}</p>
        <button type="button" data-structure-cosmetic="${s.id}" data-structure-kind="turret" ${isCosmeticUnlocked(save, s.id) ? '' : 'disabled'}>${turret?.id === s.id ? '✓ SELECTED' : isCosmeticUnlocked(save, s.id) ? 'SELECT' : 'LOCKED'}</button>
      </div>`).join('')}
    </div>
    <h4 class="exp-h4">BED SKINS</h4>
    <div class="exp-grid">
      <div class="exp-card${!bed ? ' equipped' : ''}"><div class="exp-card-head"><b>Default Bed</b><em>Default</em></div><p class="small muted">Standard safe bed.</p><button type="button" data-structure-cosmetic="bed:default" data-structure-kind="bed">${!bed ? '✓ SELECTED' : 'SELECT'}</button></div>
      ${cosmeticsByKind('bed').map((s) => `<div class="exp-card${isCosmeticUnlocked(save, s.id) ? '' : ' locked-card'}${bed?.id === s.id ? ' equipped' : ''}">
        <div class="exp-card-head"><b>${esc(s.name)}</b><em>${esc(themeName(s.theme))}</em></div>
        <p class="small muted">${esc(s.desc)}</p>
        <p class="small">${isCosmeticUnlocked(save, s.id) ? 'UNLOCKED' : `🔒 ${esc(s.req)}`}</p>
        <button type="button" data-structure-cosmetic="${s.id}" data-structure-kind="bed" ${isCosmeticUnlocked(save, s.id) ? '' : 'disabled'}>${bed?.id === s.id ? '✓ SELECTED' : isCosmeticUnlocked(save, s.id) ? 'SELECT' : 'LOCKED'}</button>
      </div>`).join('')}
    </div>
    <h4 class="exp-h4">CHARACTER SKINS — FULL COLLECTION</h4>
    ${SURVIVORS.map((s) => {
      const skins = characterSkins(save, s.id).map((x) => ({ ...x, selected: x.selected }));
      return `<div class="exp-char-collection">
        <div class="exp-card-head"><b>${esc(s.name)}</b><em>${esc(s.role)} · MASTERY ${masteryLevel(save, s.id)}</em></div>
        <div class="exp-skin-row">${skins.map((x) => skinCard(x, { kind: 'character', owner: s.id })).join('')}</div>
      </div>`;
    }).join('')}`;
}

function titlesTab(save) {
  const owned = ownedTitles(save);
  const locked = lockedTitles(save);
  const cur = selectedTitle(save);
  const card = (t, has) => `<div class="exp-card${has ? '' : ' locked-card'}${cur === t.id ? ' equipped' : ''}">
    <div class="exp-card-head"><b>${esc(t.name)}</b><em>${has ? 'UNLOCKED' : 'LOCKED'}</em></div>
    <p class="small muted">${has || !t.hidden ? esc(t.desc) : 'Hidden title — discover it in gameplay.'}</p>
    ${has ? `<button type="button" class="${cur === t.id ? 'primary' : ''}" data-title="${esc(t.id)}">${cur === t.id ? '✓ SHOWN ON PROFILE' : 'SELECT TITLE'}</button>` : `<p class="small">🔒 ${t.hidden ? 'Hidden achievement' : esc(t.desc)}</p>`}
  </div>`;
  return `<div class="exp-summary">
      <div><span>SELECTED TITLE</span><b>${cur ? esc(titleDisplayName(cur)) : 'None'}</b></div>
      <div><span>TITLES OWNED</span><b>${owned.length} / ${owned.length + locked.length}</b></div>
    </div>
    <div class="panel-actions left"><button type="button" data-title="">SHOW NO TITLE</button></div>
    <h4 class="exp-h4">OWNED TITLES</h4>
    <div class="exp-grid">${owned.map((t) => card(t, true)).join('') || '<p class="muted">No titles yet.</p>'}</div>
    <h4 class="exp-h4">LOCKED TITLES</h4>
    <div class="exp-grid">${locked.map((t) => card(t, false)).join('') || '<p class="muted">Every title is unlocked.</p>'}</div>`;
}

function relationshipsTab(save) {
  const list = allRelationships(save);
  return `<p class="small muted">Relationship entries appear as you play each survivor's story and raise their mastery. Complete a survivor's chain to unlock their Gothic skin, a title and bonus mastery. The full conspiracy stays hidden until you earn it.</p>
    <div class="exp-grid">
      ${list.map((r) => `<div class="exp-card${r.complete ? ' done' : ''}">
        <div class="exp-card-head"><b>${esc(r.name)}</b><em>${r.found} / ${r.total}${r.complete ? ' · COMPLETE' : ''}</em></div>
        ${bar((r.found / Math.max(1, r.total)) * 100)}
        <ul class="exp-rewards-list">
          ${r.entries.map((en) => `<li class="${en.unlocked ? 'done' : ''}">${en.unlocked ? '✓' : '🔒'} <b>${esc(en.label)}:</b> ${en.unlocked ? esc(en.text) : `Locked — ${esc(en.req)}`}</li>`).join('')}
        </ul>
        <p class="small muted">Chain reward: ${esc(rewardText(r.reward || {}))}</p>
      </div>`).join('')}
    </div>`;
}

function expeditionsTab(save) {
  const e = getExp(save);
  const mgr = save.__mgr || null;
  const best = Number(e.expedition.bestDepth) || 0;
  return `<div class="exp-summary">
      <div><span>BEST DEPTH</span><b>${best}</b></div>
      <div><span>EXTRACTIONS</span><b>${fmtN(e.expedition.extracted)}</b></div>
      <div><span>RUNS</span><b>${fmtN(e.expedition.runs)}</b></div>
      <div><span>BEST TIER</span><b>${esc(expeditionTierDef(e.expedition.bestTier).name)}</b></div>
    </div>
    <p class="small muted">You start with an Iron Pipe and limited cash and scrap. Clear each room, then pick one of two random room paths, go deeper, or extract. Death loses temporary loot, but keeps research, lore, mastery and permanent milestones. The Hidden Laboratory path advances the Curse Origins quest at depth 2 or deeper.</p>
    <div class="exp-grid">
      ${EXPEDITION_TIERS.map((t) => {
        const unlocked = expeditionTierUnlocked(save, t.id);
        return `<div class="exp-card${unlocked ? '' : ' locked-card'}">
          <div class="exp-card-head"><b>${esc(t.name)}</b><em>HP ×${t.hpMult} · REWARDS ×${t.rewardMult}</em></div>
          <p class="small muted">${esc(t.desc)}</p>
          <p class="small">${unlocked ? 'UNLOCKED' : '🔒 Locked — reach the required extraction depth.'}</p>
          <button type="button" class="primary" data-exp-start="${t.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? 'START EXPEDITION' : 'LOCKED'}</button>
        </div>`;
      }).join('')}
    </div>
    <h4 class="exp-h4">ROOM PATHS</h4>
    <div class="exp-grid exp-grid-small">
      ${EXPEDITION_PATHS.map((p) => `<div class="exp-card"><div class="exp-card-head"><b>${esc(p.name)}</b></div><p class="small muted">${esc(p.desc)}</p></div>`).join('')}
    </div>`;
}

function corruptionTab(save) {
  const e = getExp(save);
  const mods = corruptionMods(save);
  return `<div class="exp-summary">
      <div><span>CURSE ESSENCE</span><b>${fmtN(e.corruption.essence)}</b></div>
      <div><span>BEST NIGHT</span><b>${e.corruption.nightBest || 0}</b></div>
      <div><span>CONVERTED TOTAL</span><b>${fmtN(e.corruption.converted)}</b></div>
      <div><span>ROOMS CLAIMED</span><b>${fmtN(e.corruption.rooms)}</b></div>
    </div>
    <p class="small muted">Play as Wayne with his cursed-node mechanics. Claim rooms, build turrets in your territory, convert survivors, and protect your cursed nodes from raiders. Survivors must physically break the nodes; turrets cannot damage them. Each held night gives curse essence for this tree.</p>
    <div class="panel-actions left"><button type="button" class="primary" id="btn-start-corruption" data-start-corruption="1">START CORRUPTION MODE</button></div>
    <p class="small">Active bonuses: nodes +${Math.round((mods.nodeHp || 0) * 100)}% health · convert cooldown -${Math.round((mods.convertCooldown || 0) * 100)}% · guardian +${mods.guardianCharges || 0} · raiders ${mods.raiderDelta || 0} · wave cash +${Math.round((mods.waveGain || 0) * 100)}% · allies +${Math.round((mods.allyHp || 0) * 100)}% HP / +${Math.round((mods.allyDamage || 0) * 100)}% damage · essence +${Math.round((mods.essenceGain || 0) * 100)}%</p>
    <div class="exp-grid">
      ${CORRUPTION_TREE.map((n) => {
        const has = Boolean(e.corruption.tree[n.id]);
        const reqOk = (n.requires || []).every((r) => e.corruption.tree[r]);
        const can = !has && reqOk && e.corruption.essence >= n.cost;
        return `<div class="exp-card${has ? ' done' : ''}">
          <div class="exp-card-head"><b>${esc(n.name)}</b><em>${has ? 'UNLOCKED' : `${n.cost} ESSENCE`}</em></div>
          <p class="small muted">${esc(n.desc)}</p>
          ${(n.requires || []).length ? `<p class="small">Requires: ${n.requires.map((r) => CORRUPTION_BY_ID[r]?.name || r).join(', ')}</p>` : ''}
          <button type="button" class="${can ? 'primary' : ''}" data-corruption-buy="${n.id}" ${can ? '' : 'disabled'}>${has ? 'UNLOCKED' : reqOk ? (e.corruption.essence >= n.cost ? 'UNLOCK CURSE' : 'NOT ENOUGH ESSENCE') : 'LOCKED'}</button>
        </div>`;
      }).join('')}
    </div>`;
}

function bossRushTab(save) {
  const e = getExp(save);
  const runs = bossRushRuns(save);
  return `<div class="exp-summary">
      <div><span>BEST STREAK</span><b>${fmtN(e.bossRush.bestStreak)} bosses</b></div>
      <div><span>TIERS CLEARED</span><b>${BOSS_RUSH_TIERS.filter((t) => e.bossRush.tiers[t.id]?.cleared).length} / ${BOSS_RUSH_TIERS.length}</b></div>
      <div><span>RUNS RECORDED</span><b>${runs.length}</b></div>
    </div>
    <p class="small muted">Bosses arrive back to back with no ordinary survival waves between them. Only a short prep pause separates packs. Rewards include boss mastery XP, materials, trophies, cosmetics and titles.</p>
    <div class="exp-grid">
      ${BOSS_RUSH_TIERS.map((t, i) => {
        const unlocked = bossRushTierUnlocked(save, t.id);
        const rec = e.bossRush.tiers[t.id] || {};
        return `<div class="exp-card${rec.cleared ? ' done' : ''}${unlocked ? '' : ' locked-card'}">
          <div class="exp-card-head"><b>${esc(t.name)}</b><em>${Number.isFinite(t.bosses) ? `${t.bosses} BOSSES` : 'ENDLESS'} · HP ×${t.hpMult}</em></div>
          <p class="small muted">${esc(t.desc)}</p>
          <p class="small">${unlocked ? (rec.cleared ? `✓ CLEARED · best time ${rec.bestTime}s` : 'NOT CLEARED YET') : `🔒 Locked — clear ${esc(BOSS_RUSH_TIERS[i - 1]?.name || 'the previous tier')}.`}</p>
          <button type="button" class="primary" data-bossrush-start="${t.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? (rec.cleared ? 'RUN AGAIN' : 'START BOSS RUSH') : 'LOCKED'}</button>
        </div>`;
      }).join('')}
    </div>
    <h4 class="exp-h4">BOSS RUSH LEADERBOARD</h4>
    <div class="exp-list">
      ${runs.length ? runs.map((r, i) => `<div class="exp-lore found"><div class="exp-card-head"><b>#${i + 1} · ${esc(bossRushTierDef(r.tierId).name)}</b><em>${r.win ? 'CLEARED' : 'FAILED'} · ${r.time}s</em></div><p class="small">Streak: ${r.streak} bosses · Difficulty: ${esc(CURSED_DIFFICULTY_DEFS[r.difficulty]?.name || r.difficulty || 'Normal')} · Damage score: ${fmtN(r.damage)}</p></div>`).join('') : '<p class="muted">No runs yet. Clear a Boss Rush to enter the leaderboard.</p>'}
    </div>`;
}

function recordsTab(save) {
  const e = getExp(save);
  const runs = bossRushRuns(save);
  const stats = save?.data?.stats || {};
  const glad = save?.data?.gladiator || {};
  const story = save?.data?.story || {};
  const comp = loreCompletion(save);
  const tiersCleared = BOSS_RUSH_TIERS.filter((t) => e.bossRush.tiers[t.id]?.cleared);
  const clearedRuns = runs.filter((r) => r.win).length;
  const records = [
    ['Boss Rush best streak', `${fmtN(e.bossRush.bestStreak)} bosses`],
    ['Boss Rush tiers cleared', `${tiersCleared.length} / ${BOSS_RUSH_TIERS.length}`],
    ['Boss Rush runs', `${fmtN(runs.length)} recorded · ${fmtN(clearedRuns)} cleared`],
    ['Story campaigns complete', `${fmtN(story.completedCampaigns || 0)} / 11`],
    ['Solo best night', `${fmtN(stats.bestNight || 0)}`],
    ['Endless best night', `${fmtN(stats.bestEndless || 0)}`],
    ['Gladiator best wave', `${fmtN(Math.max(glad.standardBest || 0, glad.endlessBest || 0, stats.bestGladiator || 0))}`],
    ['Expedition best depth', `${fmtN(e.expedition.bestDepth)} · ${fmtN(e.expedition.extracted)} extractions`],
    ['Corruption best night', `${fmtN(e.corruption.nightBest)}`],
    ['Lore discovered', `${fmtN(comp.found)} / ${fmtN(comp.total)}`]
  ];
  return `<div class="exp-summary">
      <div><span>BEST BOSS STREAK</span><b>${fmtN(e.bossRush.bestStreak)} bosses</b></div>
      <div><span>BOSS RUSH TIERS CLEARED</span><b>${tiersCleared.length} / ${BOSS_RUSH_TIERS.length}</b></div>
      <div><span>RUNS RECORDED</span><b>${fmtN(runs.length)}</b></div>
      <div><span>LORE DISCOVERED</span><b>${fmtN(comp.found)} / ${fmtN(comp.total)}</b></div>
    </div>
    <h4 class="exp-h4">ENDGAME RECORDS</h4>
    <div class="exp-grid">
      ${records.map(([label, value]) => `<div class="exp-card"><div class="exp-card-head"><b>${esc(label)}</b><em>${esc(value)}</em></div></div>`).join('')}
    </div>
    <h4 class="exp-h4">BOSS RUSH TIER RECORDS</h4>
    <div class="exp-grid">
      ${BOSS_RUSH_TIERS.map((t) => {
        const rec = e.bossRush.tiers[t.id] || {};
        const unlocked = bossRushTierUnlocked(save, t.id);
        return `<div class="exp-card${rec.cleared ? ' done' : ''}${unlocked ? '' : ' locked-card'}">
          <div class="exp-card-head"><b>${esc(t.name)}</b><em>${rec.cleared ? '✓ CLEARED' : unlocked ? 'OPEN' : 'LOCKED'}</em></div>
          <p class="small muted">${Number.isFinite(t.bosses) ? `${t.bosses} bosses` : 'Endless'} · Best time: ${rec.cleared ? `${fmtN(rec.bestTime)}s` : '—'} · Best streak: ${fmtN(rec.bestStreak || 0)}</p>
        </div>`;
      }).join('')}
    </div>
    <h4 class="exp-h4">ENDGAME LEADERBOARD</h4>
    <p class="small muted">Your best Boss Rush runs, ranked by clear, tier, streak and clear time. New runs enter this board after every Boss Rush attempt.</p>
    <div class="exp-list">
      ${runs.length ? runs.map((r, i) => `<div class="exp-lore found"><div class="exp-card-head"><b>#${i + 1} · ${esc(bossRushTierDef(r.tierId).name)}</b><em>${r.win ? 'CLEARED' : 'FAILED'} · ${fmtN(r.time)}s</em></div><p class="small">Streak: ${fmtN(r.streak)} bosses · Difficulty: ${esc(CURSED_DIFFICULTY_DEFS[r.difficulty]?.name || r.difficulty || 'Normal')} · Damage score: ${fmtN(r.damage)}</p></div>`).join('') : '<p class="muted">No endgame runs yet. Clear a Boss Rush to enter the leaderboard.</p>'}
    </div>
    <div class="panel-actions left"><button type="button" class="primary" data-exp-tab="bossrush">OPEN BOSS RUSH</button></div>`;
}

function achievementsTab(save) {
  const e = getExp(save);
  const got = EXPANSION_ACHIEVEMENTS.filter((a) => e.achievements[a.id]).length;
  return `<div class="exp-summary"><div><span>EXPANSION ACHIEVEMENTS</span><b>${got} / ${EXPANSION_ACHIEVEMENTS.length}</b></div>${bar((got / EXPANSION_ACHIEVEMENTS.length) * 100)}</div>
    <div class="exp-grid">
      ${EXPANSION_ACHIEVEMENTS.map((a) => {
        const has = Boolean(e.achievements[a.id]);
        return `<div class="exp-card${has ? ' done' : ' locked-card'}">
          <div class="exp-card-head"><b>${has || !a.hidden ? esc(a.name) : 'Hidden achievement'}</b><em>${has ? '✓ EARNED' : a.hidden ? 'HIDDEN' : 'LOCKED'}</em></div>
          <p class="small muted">${has || !a.hidden ? esc(a.desc) : 'Discover this achievement through gameplay.'}${a.title ? ` · Title: ${esc(titleDisplayName(a.title))}` : ''}</p>
        </div>`;
      }).join('')}
    </div>`;
}

/* ============================== install ============================== */
export function installExpansionUI(ui) {
  ui._expTab = 'lore';
  ui._loreSet = 'all';
  ui._codexGroup = 'all';

  ui.showExpansion = function showExpansion(tab) {
    if (tab) this._expTab = tab;
    const save = this.game.save;
    if (this._expTab === 'lore' && !loreUnlockedByStory(save)) this._expTab = 'records';
    if (save) { tickResearch(save, Date.now(), this.game); save.save?.(); }
    this.showScreen('expansion-screen');
    this.renderExpansion();
    this.drainLoreCollectibles?.();
  };

  ui.renderExpansion = function renderExpansion() {
    const save = this.game.save;
    if (!save) return;
    const e = getExp(save);
    const loreOpen = loreUnlockedByStory(save);
    if (this._expTab === 'lore' && !loreOpen) this._expTab = 'records';
    if (!TABS.some(([id]) => id === this._expTab) || (this._expTab === 'lore' && !loreOpen)) this._expTab = 'records';
    const tabs = $('expansion-tabs');
    if (tabs) {
      tabs.innerHTML = TABS.filter(([id]) => id !== 'lore' || loreOpen).map(([id, label]) => `<button type="button" class="exp-tab${this._expTab === id ? ' active' : ''}" data-exp-tab="${id}">${esc(label)}</button>`).join('');
    }
    const titles = { lore: 'LORE ARCHIVE', quest: 'CURSE ORIGINS QUEST', research: 'RESEARCH LAB', codex: 'MONSTER CODEX', contracts: 'CONTRACTS', mastery: 'CHARACTER MASTERY', equipment: 'LEGENDARY RELIC GEAR', cosmetics: 'COSMETIC COLLECTION', titles: 'TITLES', relationships: 'RELATIONSHIP WEB', expeditions: 'ROGUELIKE EXPEDITION', bossrush: 'BOSS RUSH', records: 'ENDGAME RECORDS', corruption: 'CORRUPTION MODE', achievements: 'EXPANSION ACHIEVEMENTS' };
    const titleEl = $('expansion-title');
    if (titleEl) titleEl.textContent = titles[this._expTab] || 'ENDGAME & LORE';
    // Compact material wallet is shown in every tab header line.
    const msg = $('expansion-msg');
    if (msg) msg.textContent = `Materials: ${MATERIAL_KEYS.map((k) => `${MATERIALS[k]?.name || k} ${fmtN(e.materials[k])}`).join(' · ')}`;
    const body = $('expansion-body');
  body?.addEventListener('keydown', (ev) => {
    const card = ev.target.closest?.('[data-lore-open]');
    if (!card || ev.target.closest('button')) return;
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      openLorePage(card.dataset.loreOpen);
    }
  });
    if (!body) return;
    const now = Date.now();
    if (this._expTab === 'quest') body.innerHTML = questTab(save, this);
    else if (this._expTab === 'research') body.innerHTML = researchTab(save, now);
    else if (this._expTab === 'codex') body.innerHTML = codexTab(save, this);
    else if (this._expTab === 'contracts') body.innerHTML = contractsTab(save);
    else if (this._expTab === 'mastery') body.innerHTML = masteryTab(save);
    else if (this._expTab === 'equipment') body.innerHTML = equipmentTab(save);
    else if (this._expTab === 'cosmetics') body.innerHTML = cosmeticsTab(save);
    else if (this._expTab === 'titles') body.innerHTML = titlesTab(save);
    else if (this._expTab === 'relationships') body.innerHTML = relationshipsTab(save);
    else if (this._expTab === 'expeditions') body.innerHTML = expeditionsTab(save);
    else if (this._expTab === 'bossrush') body.innerHTML = bossRushTab(save);
    else if (this._expTab === 'records') body.innerHTML = recordsTab(save);
    else if (this._expTab === 'corruption') body.innerHTML = corruptionTab(save);
    else if (this._expTab === 'achievements') body.innerHTML = achievementsTab(save);
    else body.innerHTML = loreTab(save, this);
    // Live countdown while the Research Lab tab stays open.
    clearTimeout(this._expTimer);
    const screen = $('expansion-screen');
    const visible = screen && !screen.classList.contains('hidden');
    if (this._expTab === 'research' && visible) {
      this._expTimer = setTimeout(() => {
        if (this.game.state !== 'menu') return;
        const done = tickResearch(this.game.save, Date.now(), this.game);
        if (done.length) this.game.save.save?.();
        if ($('expansion-screen') && !$('expansion-screen').classList.contains('hidden') && this._expTab === 'research') this.renderExpansion();
      }, 1000);
    }
  };

  ui.hideExpansionModal = function hideExpansionModal() {
    $('expansion-modal')?.classList.add('hidden');
    this._expChoiceCb = null;
  };

  ui.showExpansionChoice = function showExpansionChoice(title, text, options, cb) {
    const modal = $('expansion-modal');
    if (!modal) return;
    const t = $('expansion-modal-title');
    const tx = $('expansion-modal-text');
    const box = $('expansion-modal-options');
    if (t) t.textContent = title || 'CHOOSE';
    if (tx) tx.textContent = text || '';
    this._expChoiceCb = cb;
    if (box) {
      box.innerHTML = (options || []).map((o, i) => `<button type="button" class="${i === (options || []).length - 1 && o.id === 'extract' ? 'ghost' : 'primary'}" data-exp-choice="${esc(o.id)}"><b>${esc(o.label)}</b><span>${esc(o.desc || '')}</span></button>`).join('');
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-exp-choice]');
        if (!b) return;
        const choice = b.dataset.expChoice;
        const fn = this._expChoiceCb;
        this._expChoiceCb = null;
        this.game.audio.play('click');
        if (fn) fn(choice);
      };
    }
    modal.classList.remove('hidden');
  };

  /** Cosmetics panel shown directly inside character selection. */
  ui.renderCharacterCosmetics = function renderCharacterCosmetics() {
    const box = $('char-cosmetics');
    if (!box) return;
    const save = this.game.save;
    const mode = this.selection.mode;
    if (!save || mode === 'monster' || !this.selection.survivor) { box.innerHTML = ''; box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const charId = this.selection.survivor;
    const def = SURVIVORS.find((s) => s.id === charId) || SURVIVORS[0];
    const skins = characterSkins(save, charId);
    const selected = selectedCharacterCosmetic(save, charId);
    if (!this._cosDraft || this._cosDraft.charId !== charId) this._cosDraft = { charId, skinId: selected?.id || 'char:default' };
    const draftSkin = skins.find((s) => s.id === this._cosDraft.skinId) || skins[0];
    const isSaved = (selected?.id || 'char:default') === draftSkin.id;
    box.innerHTML = `<h4>COSMETICS · ${esc(def.name)}</h4>
      <div class="exp-char-preview">
        <div class="exp-preview-art">${charPreview(def, draftSkin)}</div>
        <div class="exp-preview-info">
          <b>${esc(draftSkin.name)}</b>
          <span class="exp-theme-chip">${esc(themeName(draftSkin.theme))}</span>
          <p class="small muted">${esc(draftSkin.desc)}</p>
          <p class="small">${draftSkin.unlocked ? 'UNLOCKED' : `🔒 Unlock: ${esc(draftSkin.req)}`}</p>
          <div class="exp-skin-row">${skins.map((s) => `<button type="button" class="exp-skin-chip${s.id === draftSkin.id ? ' selected' : ''}${s.unlocked ? '' : ' locked'}" data-cos-pick="${esc(s.id)}" title="${esc(s.unlocked ? s.desc : s.req)}">${esc(themeName(s.theme))}${s.unlocked ? '' : ' 🔒'}</button>`).join('')}</div>
          <button type="button" class="primary" id="btn-save-appearance" ${isSaved ? 'disabled' : ''}>${isSaved ? 'APPEARANCE SAVED' : 'SAVE APPEARANCE'}</button>
        </div>
      </div>`;
  };

  /* ------------------------- lore page reader ------------------------- */
  loreReader.ui = ui;
  const loreReaderEl = $('lore-reader');
  $('lore-prev')?.addEventListener('click', () => stepLorePage(-1));
  $('lore-next')?.addEventListener('click', () => stepLorePage(1));
  $('lore-zoom')?.addEventListener('click', () => toggleLoreZoom());
  $('lore-close')?.addEventListener('click', () => closeLorePage());
  loreReaderEl?.addEventListener('click', (ev) => { if (ev.target === loreReaderEl) closeLorePage(); });
  window.addEventListener('keydown', (ev) => {
    if (!loreReaderEl || loreReaderEl.classList.contains('hidden')) return;
    if (ev.key === 'Escape') { ev.preventDefault(); closeLorePage(); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); stepLorePage(-1); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); stepLorePage(1); }
  });
  ui.openLorePage = (id, opts) => openLorePage(id, opts);
  ui.closeLorePage = closeLorePage;
  ui.queueLoreCollectible = queueLoreCollectible;
  ui.drainLoreCollectibles = drainLoreCollectibles;

  /* ------------------------- main menu bindings ------------------------- */
  const openTab = (tab) => () => { ui.game.audio.play('click'); ui.showExpansion(tab); };
  for (const [id, tab] of [
    ['btn-lore', 'lore'], ['btn-quest', 'quest'], ['btn-research', 'research'], ['btn-codex', 'codex'],
    ['btn-contracts', 'contracts'], ['btn-mastery', 'mastery'], ['btn-equipment-collection', 'equipment'],
    ['btn-cosmetics', 'cosmetics'], ['btn-titles', 'titles'], ['btn-relationships', 'relationships'],
    ['btn-exp-records', 'records'], ['btn-exp-achievements', 'achievements'],
    ['btn-expedition', 'expeditions'], ['btn-bossrush', 'bossrush'], ['btn-corruption', 'corruption']
  ]) {
    $(id)?.addEventListener('click', openTab(tab));
  }
  $('btn-expansion-back')?.addEventListener('click', () => { ui.game.audio.play('click'); ui.showMenu?.(); });

  const tabsEl = $('expansion-tabs');
  if (tabsEl) {
    tabsEl.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-exp-tab]');
      if (!b) return;
      ui.game.audio.play('click');
      ui._expTab = b.dataset.expTab;
      ui.renderExpansion();
    });
  }

  const body = $('expansion-body');
  if (body) {
    body.addEventListener('click', (ev) => {
      const save = ui.game.save;
      if (!save) return;
      const loreCard = ev.target.closest('[data-lore-open]');
      if (loreCard && !ev.target.closest('button')) {
        ev.preventDefault();
        openLorePage(loreCard.dataset.loreOpen);
        return;
      }
      const t = ev.target.closest('button');
      if (!t || t.disabled) return;
      const refresh = (message) => { if (message) ui.toast(message, 'good'); save.save?.(); ui.renderExpansion(); };
      if (t.dataset.expTab) { ui._expTab = t.dataset.expTab; ui.renderExpansion(); return; }
      if (t.dataset.loreSet) { ui._loreSet = t.dataset.loreSet; ui.renderExpansion(); return; }
      if (t.dataset.loreRead) { openLorePage(t.dataset.loreRead); return; }
      if (t.dataset.codexGroup) { ui._codexGroup = t.dataset.codexGroup; ui.renderExpansion(); return; }
      if (t.dataset.research) {
        const r = startResearch(save, t.dataset.research, Date.now());
        if (!r.ok) { ui.toast(r.reason || 'Cannot start research.', 'bad'); return; }
        save.save?.();
        ui.game.audio.play('click');
        ui.toast(r.started ? 'Research started.' : 'Research queued.', 'good');
        ui.renderExpansion();
        return;
      }
      if (t.dataset.claimContract) {
        const r = claimContract(save, t.dataset.claimContract, ui.game);
        if (!r.ok) { ui.toast(r.reason || 'Cannot claim contract.', 'bad'); return; }
        save.save?.();
        ui.game.audio.play('win');
        ui.toast(`Contract claimed: ${(r.messages || []).slice(0, 3).join(' · ')}`, 'good');
        ui.renderExpansion();
        return;
      }
      if (t.dataset.equip) {
        const ok = toggleEquip(save, t.dataset.equip);
        if (!ok) ui.toast('You can equip 2 relics at a time. Unequip one first.', 'bad');
        else { ui.game.audio.play('click'); refresh('Relic equipment changed.'); }
        return;
      }
      if (t.dataset.upgradeEquip) {
        const r = upgradeEquipment(save, t.dataset.upgradeEquip);
        if (!r.ok) { ui.toast(r.reason || 'Cannot upgrade.', 'bad'); return; }
        ui.game.audio.play('win');
        refresh(`Relic upgraded to tier ${r.level}.`);
        return;
      }
      if (t.dataset.title !== undefined) {
        const ok = selectTitle(save, t.dataset.title || '');
        if (!ok) { ui.toast('Title is not unlocked.', 'bad'); return; }
        ui.game.audio.play('click');
        refresh(t.dataset.title ? `Title shown: ${titleDisplayName(t.dataset.title)}` : 'Title cleared.');
        return;
      }
      if (t.dataset.structureCosmetic) {
        const cid = t.dataset.structureCosmetic;
        const kind = t.dataset.structureKind;
        if (cid === 'turret:default' || cid === 'bed:default') {
          const e = getExp(save);
          if (kind === 'turret') e.cosmetics.selected.turret = 'default'; else e.cosmetics.selected.bed = 'default';
          save.save?.(); ui.game.audio.play('click'); refresh('Default appearance selected.');
        } else {
          const ok = selectCosmetic(save, kind, 'all', cid);
          if (!ok) ui.toast('Skin is locked.', 'bad'); else { ui.game.audio.play('click'); refresh('Skin selected. It applies to new and existing structures.'); }
        }
        return;
      }
      if (t.dataset.cosmeticPick) {
        const cid = t.dataset.cosmeticPick;
        const kind = t.dataset.cosmeticKind;
        const owner = t.dataset.cosmeticOwner;
        if (!isCosmeticUnlocked(save, cid)) {
          const skin = allCosmetics().find((s) => s.id === cid);
          ui.toast(`Locked: ${skin?.req || 'Earn this skin in gameplay.'}`, 'bad');
          return;
        }
        const ok = selectCosmetic(save, kind, owner, cid);
        if (!ok) { ui.toast('Cannot select this skin.', 'bad'); return; }
        ui.game.audio.play('click');
        refresh(`Skin selected: ${allCosmetics().find((s) => s.id === cid)?.name || cid}`);
        return;
      }
      if (t.dataset.questAction) {
        const action = t.dataset.questAction;
        if (action === 'startCurseOrigin') {
          if (readQuestState(save).step !== 6) { ui.toast('Unlock the original medical bay first.', 'bad'); return; }
          ui.game.audio.play('click');
          ui.showScreen(null);
          ui.game.startExpansionMode('bossrush', { questBoss: true, tierId: 'beginner' });
          return;
        }
        const r = questAction(save, action, ui.game);
        if (!r.ok) { ui.toast(r.reason || 'Quest action unavailable.', 'bad'); return; }
        save.save?.();
        ui.game.audio.play('win');
        ui.toast((r.messages || []).join(' '), 'good');
        if (action === 'readReveal') { ui._expTab = 'lore'; ui._loreSet = 'curseOrigins'; }
        ui.renderExpansion();
        return;
      }
      if (t.dataset.corruptionBuy) {
        const r = buyCorruptionNode(save, t.dataset.corruptionBuy, ui.game);
        if (!r.ok) { ui.toast(r.reason || 'Cannot unlock curse.', 'bad'); return; }
        save.save?.();
        ui.game.audio.play('win');
        refresh((r.messages || []).join(' ') || 'Curse unlocked.');
        return;
      }
      if (t.dataset.startCorruption) {
        ui.game.audio.play('click');
        ui.showScreen(null);
        ui.game.startExpansionMode('corruption');
        return;
      }
      if (t.dataset.expStart) {
        if (!expeditionTierUnlocked(save, t.dataset.expStart)) { ui.toast('Expedition tier is locked.', 'bad'); return; }
        ui.game.audio.play('click');
        ui.showScreen(null);
        ui.game.startExpansionMode('expedition', { tierId: t.dataset.expStart });
        return;
      }
      if (t.dataset.bossrushStart) {
        if (!bossRushTierUnlocked(save, t.dataset.bossrushStart)) { ui.toast('Boss Rush tier is locked.', 'bad'); return; }
        ui.game.audio.play('click');
        ui.showScreen(null);
        ui.game.startExpansionMode('bossrush', { tierId: t.dataset.bossrushStart });
        return;
      }
    });
  }

  const charCos = $('char-cosmetics');
  if (charCos) {
    charCos.addEventListener('click', (ev) => {
      const save = ui.game.save;
      if (!save) return;
      const pick = ev.target.closest('[data-cos-pick]');
      if (pick) {
        const id = pick.dataset.cosPick;
        const skins = characterSkins(save, ui._cosDraft?.charId || ui.selection.survivor);
        const skin = skins.find((s) => s.id === id);
        if (!skin) return;
        if (!skin.unlocked) { ui.toast(`Locked: ${skin.req}`, 'bad'); return; }
        ui.game.audio.play('click');
        ui._cosDraft = { charId: ui.selection.survivor, skinId: id };
        ui.renderCharacterCosmetics();
        return;
      }
      if (ev.target.closest('#btn-save-appearance')) {
        const charId = ui.selection.survivor;
        const skinId = ui._cosDraft?.skinId || 'char:default';
        const ok = selectCosmetic(save, 'character', charId, skinId);
        if (!ok) { ui.toast('Cannot save this appearance.', 'bad'); return; }
        save.save?.();
        ui.game.audio.play('win');
        ui.toast('Appearance saved.', 'good');
        ui.renderCharacterCosmetics();
      }
    });
  }
}

/** In-match expansion HUD for Expedition and Boss Rush. */
export function refreshExpansionHud(ui, st) {
  const box = $('expansion-hud');
  if (!box) return;
  const info = st.story ? null : (st.expInfo || null);
  box.classList.toggle('hidden', !info);
  if (!info) return;
  const L = ui.lastHud;
  const set = (key, el, value) => { if (el && L[key] !== value) { el.textContent = value; L[key] = value; } };
  set('expKicker', $('exp-hud-kicker'), info.kind === 'bossrush' ? 'BOSS RUSH' : 'ROGUELIKE EXPEDITION');
  set('expTitle', $('exp-hud-title'), info.title || '');
  set('expLine', $('exp-hud-line'), info.line || '');
  set('expDetail', $('exp-hud-detail'), info.detail || '');
}
