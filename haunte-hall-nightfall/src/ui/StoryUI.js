/**
 * StoryUI.js — Story Mode campaign screen, wave notes and in-match HUD.
 * Installed on the existing UI instance so Game keeps one UI object.
 */
import { SURVIVORS } from '../data/content.js';
import { appUrl } from '../core/paths.js';
import { CHAPTER6_UNLOCK_NOTICE } from '../data/chapter6.js';
import {
  STORY_CAMPAIGNS, STORY_ORDER, STORY_WAYNE_NIGHTS, STORY_CHAPTERS,
  storyCampaignSummary, storyContinueInfo, storyCompanionsUnlocked, defaultStorySave, storyBossPair,
  STORY_DIFFICULTIES, STORY_DIFFICULTY_IDS, storyDifficultyId, storySetDifficulty, storyDifficultyClearedCount
} from '../data/story.js';

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function portraitSvg(id) {
  const def = SURVIVORS.find((s) => s.id === id) || { skin: '#c99b76', hair: '#2c2320', shirt: '#4a4f5c', accent: '#e8a743' };
  if (id === 'wayne') {
    return `<svg class="story-portrait-svg wayne-portrait" viewBox="0 0 96 96" aria-hidden="true">
      <rect width="96" height="96" rx="10" fill="#08060f"/>
      <circle cx="48" cy="50" r="34" fill="none" stroke="#8fe8ff" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="5 4"/>
      <path d="M18 96c2-22 14-32 30-32s28 10 30 32z" fill="#1a2030"/>
      <path d="M22 52c0-17 11-30 26-30s26 13 26 30c0 5-2 10-5 14H27c-3-4-5-9-5-14z" fill="#221a2c"/>
      <ellipse cx="48" cy="52" rx="17" ry="20" fill="${def.skin}"/>
      <path d="M31 45c3-13 12-21 26-19 7 1 12 6 15 13-8-5-17-6-25-3-6 2-11 5-16 9z" fill="${def.hair}"/>
      <path d="M39 50l8 3-1 3zM57 50l-8 3 1 3z" fill="#8fe8ff"/>
      <circle cx="42" cy="52" r="2" fill="#d9fbff"/><circle cx="54" cy="52" r="2" fill="#d9fbff"/>
      <path d="M44 65c3 2 6 2 9 0M33 40l6 5M63 40l-6 5M46 33l2 9 4 3" fill="none" stroke="#5a3b7a" stroke-width="1.4"/>
      <path d="M24 86h48" stroke="#8fe8ff" stroke-opacity="0.55" stroke-width="2"/>
    </svg>`;
  }
  return `<svg class="story-portrait-svg" viewBox="0 0 96 96" aria-hidden="true">
    <rect width="96" height="96" rx="10" fill="#111018"/>
    <circle cx="48" cy="50" r="38" fill="${def.accent || '#e8a743'}" fill-opacity="0.12"/>
    <path d="M14 96c2-22 15-33 34-33s32 11 34 33z" fill="${def.shirt || '#3a3f4a'}"/>
    <path d="M40 64l8 12 8-12-8-5z" fill="${def.accent || '#e8a743'}" fill-opacity="0.8"/>
    <ellipse cx="48" cy="48" rx="17" ry="20" fill="${def.skin || '#c99b76'}"/>
    <path d="M30 46c-1-17 9-28 20-28 13 0 22 11 19 30-3-8-8-13-15-15-7 7-15 10-24 13z" fill="${def.hair || '#2c2320'}"/>
    <circle cx="42" cy="50" r="2" fill="#1b1414"/><circle cx="55" cy="50" r="2" fill="#1b1414"/>
    <path d="M43 60c4 2 8 2 11 0" fill="none" stroke="#3a2424" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`;
}

// Real figure portrait rendered from the in-game GLB; the flat SVG only shows if the image is missing.
function portrait(id) {
  return `<span class="story-portrait-frame">${portraitSvg(id)}<img class="story-portrait-img" src="${esc(appUrl(`assets/ui/portraits/${id}.jpg`))}" alt="" loading="lazy" decoding="async" onerror="this.remove()"></span>`;
}

function statusLabel(sum) {
  if (!sum.unlocked) return 'LOCKED';
  if (sum.completed) return sum.isWayne ? 'CURSED CAMPAIGN COMPLETE' : 'CAMPAIGN COMPLETE';
  if (sum.active) return 'IN PROGRESS';
  return 'UNLOCKED';
}

function statusLine(sum) {
  if (!sum.unlocked) return `Locked — complete ${sum.requiredPrevious || 'the previous campaign'} first`;
  const prog = sum.progress;
  if (sum.isWayne) {
    const n = Math.max(1, Math.min(STORY_WAYNE_NIGHTS, (prog.chapters[1]?.cleared || 0) + 1));
    return sum.completed ? 'All 10 nights complete' : `Night ${n} of ${STORY_WAYNE_NIGHTS} · Alert ${sum.alert ?? 0} / 5`;
  }
  let c = 1;
  for (let i = 1; i <= STORY_CHAPTERS; i++) { if (!prog.chapters[i]?.completed) { c = i; break; } c = STORY_CHAPTERS; }
  const w = Math.min(10, (prog.chapters[c]?.cleared || 0) + 1);
  return sum.completed ? 'All 5 chapters complete' : `Chapter ${c}, Wave ${w} / 10`;
}

function renderCard(sum) {
  const pct = sum.totalWaves ? Math.round((sum.cleared / sum.totalWaves) * 100) : 0;
  return `<button type="button" class="story-card${sum.isWayne ? ' wayne-card' : ''}${sum.unlocked ? '' : ' locked'}${sum.completed ? ' completed' : ''}${sum.active ? ' active' : ''}${this._storySelected === sum.id ? ' selected' : ''}" data-story-id="${sum.id}">
    <span class="story-card-art art-${sum.id}">${portrait(sum.id)}</span>
    <span class="story-card-body">
      <span class="story-card-top"><b>${esc(sum.name)}</b><em>${sum.isWayne ? 'THE CURSED' : esc(sum.role).toUpperCase()}</em></span>
      <span class="story-card-perk">${esc(sum.perk)}</span>
      <span class="story-card-status">${esc(statusLine(sum))}</span>
      <span class="story-progress"><i style="width:${pct}%"></i></span>
      <span class="story-card-foot"><span>${sum.isWayne ? '10 nights' : '5 chapters · 50 waves'}</span><span>${sum.cleared}/${sum.totalWaves}</span></span>
    </span>
    <span class="story-lock">${sum.unlocked ? (sum.completed ? '✓' : '▶') : '🔒'}</span>
  </button>`;
}

function chapterRows(sum) {
  const camp = STORY_CAMPAIGNS[sum.id];
  const prog = sum.progress;
  let html = '';
  if (sum.isWayne) {
    const cleared = Math.min(STORY_WAYNE_NIGHTS, prog.chapters[1]?.cleared || 0);
    let pips = '';
    for (let n = 1; n <= STORY_WAYNE_NIGHTS; n++) {
      pips += `<span class="story-pip${n <= cleared ? ' done' : ''}${n === Math.min(10, cleared + 1) && sum.unlocked ? ' next' : ''}" title="Night ${n}">${n}</span>`;
    }
    return `<div class="story-pips">${pips}</div>`;
  }
  for (let c = 1; c <= STORY_CHAPTERS; c++) {
    const ch = prog.chapters[c] || { cleared: 0, completed: false };
    const open = sum.unlocked && (sum.openChapters.includes(c) || sum.completed);
    const title = camp?.chapters?.[c - 1]?.title || `Chapter ${c}`;
    const pair = storyBossPair(c, sum.id);
    const pct = Math.round((Math.min(10, ch.cleared || 0) / 10) * 100);
    html += `<div class="story-chapter-row${open ? '' : ' locked'}${ch.completed ? ' done' : ''}">
      <div class="story-chapter-info">
        <b>Chapter ${c}: ${esc(title)}</b>
        <span>${open ? `${Math.min(10, ch.cleared || 0)}/10 waves${ch.completed ? ' · COMPLETE' : ''} · BOSS: ${esc(pair.boss.name)}` : 'Locked — finish the chapter before it'}</span>
        <span class="story-progress"><i style="width:${pct}%"></i></span>
      </div>
      <button type="button" class="mini story-chapter-btn" data-story-chapter="${c}" ${open ? '' : 'disabled'}>${ch.completed ? 'REPLAY' : 'PLAY'} CHAPTER ${c}</button>
    </div>`;
  }
  return html;
}

function companionPanel(ss) {
  const camp = STORY_CAMPAIGNS.wayne;
  const unlocked = storyCompanionsUnlocked(ss);
  return `<div class="story-companions">
    <h4>WAYNE'S ALLIES</h4>
    <p class="muted small">Shawn, Tiff and Jess stood against the others to protect Wayne and were locked in confinement, not killed and not turned hollow. HOLLOW told Wayne to free them. They sneak around, claim their own rooms and bring him secrets. They never betrayed him. They have no survivor campaigns; their backstories live here, and they unlock only after Wayne's ten nights are complete.</p>
    <div class="story-companion-grid">
      ${['shawn', 'tiff', 'jess'].map((id) => {
        const c = camp.companions[id];
        const on = unlocked.includes(id);
        return `<div class="story-companion${on ? ' unlocked' : ''}">
          <span class="story-companion-portrait">${portrait(id)}</span>
          <div><b>${esc(c.name)} · ${esc(c.role)}</b><span>${esc(c.perk)}</span><em>${on ? 'UNLOCKED' : "LOCKED — COMPLETE WAYNE'S CAMPAIGN"}</em></div>
        </div>`;
      }).join('')}
    </div>
  </div>`;
}

function difficultyPanelHtml(ss) {
  const sel = storyDifficultyId(ss?.difficulty);
  const total = STORY_ORDER.length;
  const buttons = STORY_DIFFICULTY_IDS.map((id) => {
    const d = STORY_DIFFICULTIES[id];
    const n = storyDifficultyClearedCount(ss, id);
    return `<button type="button" class="story-diff-btn${id === sel ? ' primary active' : ''}" data-story-diff="${id}" aria-pressed="${id === sel ? 'true' : 'false'}"><b>${esc(d.name)}</b><small>${n} / ${total} campaigns cleared</small></button>`;
  }).join('');
  return `<div class="story-diff-head"><span>STORY DIFFICULTY</span><em>${esc(STORY_DIFFICULTIES[sel].name)}</em></div>
    <div class="story-diff-buttons">${buttons}</div>
    <p class="story-diff-desc">${esc(STORY_DIFFICULTIES[sel].desc)}</p>`;
}

function detailHtml(sum, ss, cont) {
  const camp = STORY_CAMPAIGNS[sum.id];
  const prog = sum.progress;
  const pct = sum.totalWaves ? Math.round((sum.cleared / sum.totalWaves) * 100) : 0;
  const contHere = cont && cont.campaignId === sum.id;
  const chaptersHtml = sum.unlocked ? chapterRows(sum) : `<div class="story-lock-note"><b>LOCKED CAMPAIGN</b><p>Complete <strong>${esc(sum.requiredPrevious || 'the previous campaign')}</strong> in full (all 50 waves) to unlock ${esc(sum.name)}.</p></div>`;
  const resumeLine = contHere ? `<p class="story-resume-line">Saved position: ${sum.isWayne ? `Night ${cont.wave} of 10` : `Chapter ${cont.chapter}, Wave ${cont.wave}`}</p>` : '';
  return `<div class="story-detail-panel${sum.isWayne ? ' wayne-detail' : ''}${sum.unlocked ? '' : ' locked'}${sum.completed ? ' completed' : ''}">
    <div class="story-banner art-${sum.id}${sum.isWayne ? ' wayne-banner' : ''}">
      <div class="story-banner-portrait">${portrait(sum.id)}</div>
      <div class="story-banner-text">
        <span class="story-banner-kicker">${sum.isWayne ? 'THE CURSED CAMPAIGN · 10 NIGHTS' : `SURVIVOR CAMPAIGN ${STORY_ORDER.indexOf(sum.id) + 1} OF 10 · 5 CHAPTERS · 50 WAVES`}</span>
        <h3>${esc(sum.name)}</h3>
        <p class="story-banner-role">${esc(sum.role)}</p>
        <span class="story-perk-chip">${esc(sum.perk)}</span>
      </div>
      <span class="story-state-badge">${statusLabel(sum)}</span>
    </div>
    <div class="story-detail-body">
      <p class="story-summary">${esc(sum.summary)}</p>
      <p class="story-backstory">${esc(sum.backstory)}</p>
      ${resumeLine}
      <div class="story-progress-big">
        <div class="story-progress-head"><span>${sum.isWayne ? 'CURSED PROGRESS' : 'CAMPAIGN PROGRESS'}</span><b>${sum.cleared} / ${sum.totalWaves}</b></div>
        <span class="story-progress"><i style="width:${pct}%"></i></span>
        <p class="muted small">${esc(statusLine(sum))}</p>
      </div>
      ${sum.unlocked ? `<div class="story-chapters"><h4>${sum.isWayne ? 'TEN CURSED NIGHTS' : 'CHAPTER SELECT'}</h4>${chaptersHtml}</div>` : chaptersHtml}
      ${sum.isWayne ? companionPanel(ss) : ''}
      <div class="story-actions">
        ${sum.unlocked ? `<button type="button" class="primary" data-story-start="1" ${contHere ? 'disabled' : ''}>${sum.isWayne ? (sum.completed ? 'NEW CURSED RUN' : "START WAYNE'S CAMPAIGN") : 'START NEW CAMPAIGN'}</button>` : ''}
        ${contHere ? `<button type="button" class="primary story-continue-btn" data-story-continue="1">CONTINUE CAMPAIGN · ${sum.isWayne ? `NIGHT ${cont.wave}` : `CH ${cont.chapter} · WAVE ${cont.wave}`}</button>` : ''}
        ${contHere ? restartButtonHtml(sum.isWayne) : ''}
      </div>
    </div>
  </div>`;
}

/**
 * Restart-chapter button: first click arms it, a second click within 4 s starts the
 * saved chapter again from wave 1. Saved best progress is kept (storyRecordWave uses max).
 */
function restartButtonHtml(isWayne) {
  const label = isWayne ? 'RESTART NIGHT' : 'RESTART CHAPTER';
  return `<button type="button" class="story-restart-btn" data-story-restart="1" data-restart-wayne="${isWayne ? '1' : ''}" title="Start this chapter again from wave 1. Saved best progress is kept.">${label}</button>`;
}

function paintRestartButtons(ui, armed) {
  document.querySelectorAll('#story-screen [data-story-restart]').forEach((b) => {
    const wayne = b.dataset.restartWayne === '1';
    b.classList.toggle('confirm', Boolean(armed));
    b.textContent = armed ? (wayne ? 'RESTART NIGHT 1?' : 'RESTART FROM WAVE 1?') : (wayne ? 'RESTART NIGHT' : 'RESTART CHAPTER');
  });
}

function disarmRestart(ui) {
  if (ui._storyRestartTimer) { clearTimeout(ui._storyRestartTimer); ui._storyRestartTimer = null; }
  if (ui._storyRestartUntil) { ui._storyRestartUntil = 0; paintRestartButtons(ui, false); }
}

/**
 * Shared click handler for the Story screen (continue bar and detail panel).
 * Returns true when the click was a restart click and is fully handled.
 */
export function handleStoryActionClick(ui, e) {
  const game = ui.game;
  const btn = e.target.closest?.('[data-story-restart]');
  if (btn && !btn.disabled) {
    const info = storyContinueInfo(game.save?.data?.story || defaultStorySave());
    if (!info) return true;
    game.audio?.play?.('click');
    if (ui._storyRestartUntil && performance.now() < ui._storyRestartUntil) {
      ui._storyRestartUntil = 0;
      if (ui._storyRestartTimer) { clearTimeout(ui._storyRestartTimer); ui._storyRestartTimer = null; }
      game.startStory(info.campaignId, info.chapter, 1, info.difficulty);
    } else {
      ui._storyRestartUntil = performance.now() + 4000;
      if (ui._storyRestartTimer) clearTimeout(ui._storyRestartTimer);
      ui._storyRestartTimer = setTimeout(() => { if (performance.now() >= ui._storyRestartUntil) disarmRestart(ui); }, 4100);
      paintRestartButtons(ui, true);
      ui.toast?.('Press again to restart from wave 1. Saved best progress is kept.', '');
    }
    return true;
  }
  // Any other click on the Story screen cancels an armed restart.
  disarmRestartFor(ui);
  return false;
}

/** Cancel an armed restart without repainting when nothing is armed. */
function disarmRestartFor(ui) {
  const anyConfirm = document.querySelector('#story-screen [data-story-restart].confirm');
  if (ui._storyRestartUntil || anyConfirm) disarmRestart(ui);
}

export function installStoryUI(ui) {
  ui._storySelected = null;
  ui._storyRestartUntil = 0;
  ui._storyRestartTimer = null;
  ui.disarmStoryRestart = () => disarmRestart(ui);
  ui.showStory = function showStory() {
    const ss = this.game.save?.data?.story || defaultStorySave();
    const cont = storyContinueInfo(ss);
    this._storySelected = this._storySelected || cont?.campaignId || STORY_ORDER[0];
    this.showScreen('story-screen');
    this.renderStory();
  };
  ui.renderStory = function renderStory() {
    const ss = this.game.save?.data?.story || defaultStorySave();
    const cont = storyContinueInfo(ss);
    const ids = STORY_ORDER.filter((id) => STORY_CAMPAIGNS[id]);
    if (!ids.includes(this._storySelected)) this._storySelected = cont?.campaignId || ids[0];
    // A fresh render always cancels an armed restart.
    disarmRestart(this);
    // Difficulty selector: Easy, Novice and Hell. Selection is saved and used by every Story start.
    const diffBox = $('story-difficulty');
    if (diffBox) {
      diffBox.innerHTML = difficultyPanelHtml(ss);
      diffBox.onclick = (e) => {
        const btn = e.target.closest?.('[data-story-diff]');
        if (!btn) return;
        const id = storyDifficultyId(btn.dataset.storyDiff);
        if (storyDifficultyId(ss.difficulty) === id) return;
        storySetDifficulty(ss, id);
        this.game.audio?.play?.('click');
        this.game.save?.save?.();
        this.renderStory();
      };
    }
    const bar = $('story-continue-bar');
    if (bar) {
      if (cont) {
        bar.classList.remove('hidden');
        bar.innerHTML = `<div><b>CONTINUE CAMPAIGN · ${esc(STORY_DIFFICULTIES[storyDifficultyId(cont.difficulty)].name).toUpperCase()}</b><span>${esc(cont.name)} · ${cont.isWayne ? `Night ${cont.wave} of 10` : `Chapter ${cont.chapter}, Wave ${cont.wave}`}</span></div><div class="story-bar-actions"><button type="button" class="primary" data-story-continue="1">CONTINUE</button>${restartButtonHtml(cont.isWayne)}</div>`;
      } else {
        bar.classList.remove('hidden');
        bar.innerHTML = `<div><span class="muted">No campaign in progress. Start Mara Vance's story to unlock the next survivor.</span></div>`;
      }
    }
    const list = $('story-list');
    if (list) list.innerHTML = ids.map((id) => {
      const sum = storyCampaignSummary(ss, id);
      return sum ? renderCard.call(this, sum) : '';
    }).join('');
    const detail = $('story-detail');
    if (detail) {
      const sum = storyCampaignSummary(ss, this._storySelected);
      detail.innerHTML = sum ? detailHtml(sum, ss, cont) : '';
    }
    if (bar) bar.onclick = (e) => {
      if (handleStoryActionClick(this, e)) return;
      if (e.target.closest('[data-story-continue]')) {
        const info = storyContinueInfo(this.game.save?.data?.story || defaultStorySave());
        if (info) { this.game.audio.play('click'); this.game.startStory(info.campaignId, info.chapter, info.wave, info.difficulty, true); }
      }
    };
    this.renderChapter6Panel?.(ss);
  };
  ui.showStoryNote = function showStoryNote(note, meta = {}) {
    const box = $('story-note');
    if (!box) return;
    const result = meta.result || {};
    const isWayne = Boolean(meta.isWayne);
    const diffName = STORY_DIFFICULTIES[storyDifficultyId(meta.difficulty)].name.toUpperCase();
    $('story-note-kicker').textContent = isWayne ? `WAYNE'S CURSE · ${diffName} · NIGHT ${note.wave || meta.wave || 1}` : `STORY NOTE · ${diffName} · CHAPTER ${note.chapter || meta.chapter || 1}, WAVE ${note.wave || meta.wave || 1}`;
    $('story-note-title').textContent = note.title || 'Story note';
    $('story-note-chapter').textContent = `${meta.campaignName || note.campaignName || ''}${note.chapterTitle ? ' · ' + note.chapterTitle : ''}`;
    $('story-note-text').textContent = note.text || '';
    const unlockEl = $('story-note-unlock');
    const lines = [];
    if (note.reveal) lines.push(note.reveal !== note.text ? note.reveal : '');
    if (result.chapterCompleted && !result.campaignCompleted) lines.push(isWayne ? 'A new night begins. Wayne is more alert: extra guards protect his next nodes.' : 'Chapter complete. The next chapter is open.');
    if (result.campaignCompleted) {
      lines.push(isWayne ? `Wayne's cursed campaign is complete. Shawn, Tiff and Jess are unlocked. Secret Chapter 6 unlocked: ${CHAPTER6_UNLOCK_NOTICE}` : `${meta.campaignName || 'Campaign'} complete.${result.unlockedCampaign ? ` ${STORY_CAMPAIGNS[result.unlockedCampaign]?.name || 'The next survivor'} is unlocked.` : ''}`);
    }
    unlockEl.textContent = lines.filter(Boolean).join(' ');
    box.dataset.wayne = isWayne ? '1' : '';
    box.classList.remove('hidden');
    box.classList.add('show');
    $('btn-story-note-continue').textContent = result.campaignCompleted ? 'SEE RESULTS' : 'CONTINUE';
    $('btn-story-note-continue').focus?.();
  };
  ui.hideStoryNote = function hideStoryNote() {
    const box = $('story-note');
    if (!box) return;
    box.classList.add('hidden');
    box.classList.remove('show');
  };
}

/** In-match Story HUD. Called from UI.updateHud with the HUD state. */
export function refreshStoryHud(ui, st) {
  const box = $('story-hud');
  if (!box) return;
  const info = st.story ? st.storyInfo : null;
  box.classList.toggle('hidden', !info);
  document.body.classList.toggle('story-hud-on', Boolean(info));
  if (!info) return;
  box.classList.toggle('wayne-hud', Boolean(info.isWayne));
  const L = ui.lastHud;
  const setText = (key, el, value) => {
    if (!el || L[key] === value) return;
    el.textContent = value;
    L[key] = value;
  };
  // One tracker: Wayne and corruption show the cursed-node grid; survivor campaigns show the live wave stats.
  $('story-objectives')?.classList.toggle('hidden', !info.isWayne);
  $('story-wave-stats')?.classList.toggle('hidden', Boolean(info.isWayne));
  const hi = st.horde ? st.hordeInfo : null;
  if (hi) {
    setText('storyZombies', $('story-zombies'), `${hi.zombies}`);
    setText('storyMonsters', $('story-monsters'), `${hi.monsters + (hi.bosses || 0)}`);
    setText('storyWaveBoss', $('story-wave-boss'), hi.bossName ? hi.bossName.toUpperCase() : 'NONE');
    setText('storyMult', $('story-mult'), `×${hi.mult.toFixed(2)}`);
    setText('storyKills', $('story-kills'), `${hi.kills}`);
    const secs = Math.max(0, Math.floor(hi.time || 0));
    setText('storyTime', $('story-time'), `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
    const waveBossEl = $('story-wave-boss');
    if (waveBossEl) waveBossEl.classList.toggle('boss-live', Boolean(hi.bossName));
  }
  setText('storyKicker', $('story-kicker'), info.isCorruption ? 'CORRUPTION MODE · WAYNE' : info.isWayne ? 'WAYNE · THE CURSED CAMPAIGN' : 'STORY MODE · SURVIVOR CAMPAIGN');
  setText('storyTitle', $('story-title'), info.isCorruption ? `CORRUPTION NIGHT ${info.wave} · ${info.name.toUpperCase()}` : info.isWayne ? `NIGHT ${info.wave} / ${STORY_WAYNE_NIGHTS} · ${info.name.toUpperCase()}` : `CH ${info.chapter} · WAVE ${info.wave} / 10 · ${info.name.toUpperCase()}`);
  setText('storyStatus', $('story-status'), info.prep ? (info.nodes.length ? 'PREPARE · GUARD THE NODES' : 'PREPARE') : (info.isCorruption ? 'SURVIVOR RAIDERS INCOMING' : info.isWayne ? 'SURVIVOR ASSAULT' : 'NIGHTFALL'));
  setText('storyNodesCount', $('story-nodes-count'), `${info.nodes.length} / ${info.nodeTotal}`);
  setText('storyRaiders', $('story-raiders'), `${info.raiders}`);
  setText('storyAlert', $('story-alert'), info.isWayne ? `${info.alert} / 5` : '—');
  setText('storyBoss', $('story-boss'), info.bossName ? info.bossName.toUpperCase() : 'NONE');
  setText('storyGuardian', $('story-guardian'), info.guardianActive ? `ACTIVE ${info.guardianLeft}s` : (info.guardianCharges > 0 ? `${info.guardianCharges} CHARGE${info.guardianCharges === 1 ? '' : 'S'}` : `EMPTY · ${info.guardianCd}s`));
  setText('storyConvert', $('story-convert'), info.convertCd > 0 ? `${info.convertCd}s` : 'READY');
  const bossEl = $('story-boss');
  if (bossEl) bossEl.classList.toggle('boss-live', Boolean(info.bossName));
  const nodesEl = $('story-nodes');
  if (nodesEl) {
    const sig = info.nodes.map((n) => `${n.index}|${n.dist}|${n.hp}`).join(',') + `|${info.nodeTotal}`;
    if (L.storyNodeSig !== sig) {
      L.storyNodeSig = sig;
      nodesEl.innerHTML = info.nodes.length ? info.nodes.map((n) => `<div class="story-node-row">
        <span class="story-node-arrow" style="transform:rotate(${(n.ang || 0)}rad)">▲</span>
        <b>${esc(n.label)}</b>
        <span>${n.dist} m</span>
        <span class="story-node-hp"><i style="width:${Math.max(0, Math.min(100, n.hp))}%"></i></span>
      </div>`).join('') : (info.isWayne ? '<div class="story-node-empty">No cursed node remains.</div>' : '');
    }
  }
      const perksEl = $('story-perks');
    if (perksEl) {
      const diffId = storyDifficultyId(info.difficulty);
      const diffScale = info.isWayne
        ? (diffId === 'easy' ? '+25% enemy health and damage every 2 nights' : diffId === 'novice' ? '+25% enemy health and damage on nights 5 and 10' : '+50% enemy health, +20% damage every night')
        : (diffId === 'easy' ? '+25% zombie health and damage each chapter' : diffId === 'novice' ? '+25% zombie health and damage at waves 5 and 10' : '+50% zombie health, +20% damage every wave');
      const text = info.isWayne
        ? `Shawn: 2× resources  ·  Tiff: 2× damage  ·  Jess: Guardian  ·  Converted: ${info.conversions}  ·  ${STORY_DIFFICULTIES[diffId].name}: ${diffScale}`
        : `${info.role}  ·  ${info.perk}  ·  ${STORY_DIFFICULTIES[diffId].name}: ${diffScale}`;
      setText('storyPerks', perksEl, text);
    }
  // Tell the boss bar where this card ends, so the two never overlap.
  const bottom = Math.round(box.getBoundingClientRect().bottom);
  if (L.storyHudBottom !== bottom) {
    L.storyHudBottom = bottom;
    document.body.style.setProperty('--story-hud-bottom', `${bottom}px`);
  }
}
