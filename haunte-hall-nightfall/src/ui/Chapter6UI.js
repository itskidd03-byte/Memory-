/**
 * Chapter6UI.js — HUD, overlays, cutscene text and the Story screen panel
 * for the secret Chapter 6: THE ONES WHO MADE HIM.
 * Installed on the existing UI instance so Game keeps one UI object.
 */
import {
  CHAPTER6_HEROES, CHAPTER6_HERO_ORDER, CHAPTER6_META, CHAPTER6_TITLE, CHAPTER6_OBJECTIVE,
  CHAPTER6_UNLOCK_NOTICE, CHAPTER6_CUTSCENE_DURATION, chapter6Summary, defaultChapter6Save
} from '../data/chapter6.js';

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STATUS_LABEL = {
  secured: 'SECURED', downed: 'DOWNED', dragged: 'DRAGGED', table: 'ON TABLE',
  plead: 'SURRENDERED', hiding: 'HIDING', alert: 'ALERTED', open: 'ROOM OPEN', quiet: 'BARRICADED', unknown: '—'
};

function heroSvg(id) {
  const h = CHAPTER6_HEROES[id];
  const col = { wayne: '#8fe8ff', tiff: '#ff7a5c', jess: '#6fd6e8', shawn: '#f0c96a' }[id] || '#e8a743';
  const skin = { wayne: '#d8c4b0', tiff: '#d7a98a', jess: '#c28f6d', shawn: '#b98763' }[id] || '#c99b76';
  const shirt = { wayne: '#2f3542', tiff: '#5a2f38', jess: '#324b45', shawn: '#3b4a5c' }[id] || '#3a3f4a';
  return `<svg viewBox="0 0 64 64" aria-hidden="true" class="c6-hero-svg">
    <rect width="64" height="64" rx="10" fill="#0b0813"/>
    <circle cx="32" cy="33" r="25" fill="${col}" fill-opacity="0.12"/>
    <path d="M8 64c2-14 11-21 24-21s22 7 24 21z" fill="${shirt}"/>
    <ellipse cx="32" cy="31" rx="11" ry="13" fill="${skin}"/>
    <path d="M20 29c-1-11 7-18 13-18 8 0 14 7 12 19-2-5-6-8-11-9-4 4-9 6-14 8z" fill="#2a2420"/>
    <circle cx="27" cy="32" r="1.6" fill="${col}"/><circle cx="37" cy="32" r="1.6" fill="${col}"/>
    <path d="M28 39c3 1.5 5 1.5 8 0" fill="none" stroke="#3a2424" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`;
}

function heroPanel(ui, sum) {
  const heroes = CHAPTER6_HERO_ORDER;
  const sel = heroes.includes(ui._c6Hero) ? ui._c6Hero : (heroes.includes(sum.lastHero) ? sum.lastHero : 'wayne');
  ui._c6Hero = sel;
  const h = CHAPTER6_HEROES[sel];
  const stats = h.stats;
  const cards = heroes.map((id) => {
    const hh = CHAPTER6_HEROES[id];
    return `<button type="button" class="c6-hero-card${id === sel ? ' selected' : ''}" data-c6-hero="${id}">
      ${heroSvg(id)}
      <b>${esc(hh.name.toUpperCase())}</b>
      <small>${esc(hh.role)}</small>
    </button>`;
  }).join('');
  const targetPips = sum.targetsList.map((t) => {
    const done = Boolean(sum.targets?.[t.id]);
    return `<span class="c6-target-pip${done ? ' done' : ''}" title="${esc(t.name)}"><i style="background:${esc(t.accent || '#c8382f')}"></i>${esc(t.name)}<em>${done ? 'SECURED' : 'AT LARGE'}</em></span>`;
  }).join('');
  const pc = (v) => `${Math.round((v - 1) * 100) >= 0 ? '+' : ''}${Math.round((v - 1) * 100)}%`;
  return `<div class="c6-panel${sum.completed ? ' completed' : ''}">
    <div class="c6-panel-head">
      <span class="c6-panel-kicker">${esc(CHAPTER6_META.kicker)}</span>
      <b class="c6-notice">${esc(CHAPTER6_UNLOCK_NOTICE)}</b>
      <h3>${esc(CHAPTER6_TITLE)}</h3>
      <p class="muted small">${esc(CHAPTER6_META.summary)}</p>
    </div>
    <div class="c6-panel-objective"><span>OBJECTIVE</span><b>${esc(CHAPTER6_OBJECTIVE)}</b></div>
    <div class="c6-hero-row">${cards}</div>
    <div class="c6-hero-detail">
      <div class="c6-hero-detail-head">
        <div><b>${esc(h.name.toUpperCase())}</b><span>${esc(h.role)} · ${esc(h.title)}</span></div>
        <span class="c6-hero-stat">HP ${stats.hp} · STAM ${stats.stamina} · DMG ×${stats.damageMult.toFixed(2)} · SPEED ×${stats.speedMult.toFixed(2)}</span>
      </div>
      <p class="c6-hero-tag">${esc(h.tagline)}</p>
      <div class="c6-hero-perks">
        <div><small>WEAPON</small><b>${esc(h.weaponName)}</b></div>
        <div><small>PASSIVE · ${esc(h.passive.name)}</small><span>${esc(h.passive.desc)}</span></div>
        <div><small>SPECIAL · ${esc(h.special.name)} (${h.special.cooldown}s)</small><span>${esc(h.special.desc)}</span></div>
      </div>
    </div>
    <div class="c6-panel-targets">
      <div class="c6-panel-targets-head"><b>THE FIVE WHO MADE HIM</b><span>${sum.secured} / ${sum.total} secured · Best time ${sum.bestTime || 0}s · ${sum.runs} run${sum.runs === 1 ? '' : 's'}</span></div>
      <div class="c6-target-pips">${targetPips}</div>
    </div>
    <div class="c6-panel-foot">
      <span class="muted small">Curse stacks: <b>${sum.curses}</b> — every death makes the hunters stronger, and saves permanently.${sum.completed ? ' Chapter 6 complete · SECRET ENDING UNLOCKED.' : ''}</span>
      <button type="button" class="primary c6-start-btn" data-c6-start="1">${sum.completed ? 'REPLAY CHAPTER 6' : 'BEGIN THE HUNT'}</button>
    </div>
  </div>`;
}

function lockedPanel() {
  return `<div class="c6-panel locked">
    <div class="c6-panel-head">
      <span class="c6-panel-kicker">${esc(CHAPTER6_META.kicker)}</span>
      <h3>??? — ${esc(CHAPTER6_TITLE)}</h3>
      <p class="muted small">${esc(CHAPTER6_META.unlockText)}</p>
    </div>
    <div class="c6-panel-locked-note">A hidden chapter waits behind Wayne's cursed campaign.</div>
  </div>`;
}

export function installChapter6UI(ui) {
  ui._c6Hero = 'wayne';
  ui._c6Timers = {};

  const later = (name, fn, ms) => {
    clearTimeout(ui._c6Timers[name]);
    ui._c6Timers[name] = setTimeout(fn, ms);
  };

  ui.startChapter6 = function startChapter6() {
    const hud = $('hud');
    hud?.classList.add('c6-active');
    for (const id of ['chapter6-complete', 'chapter6-cutscene', 'chapter6-dialogue', 'chapter6-banner', 'chapter6-unlock']) {
      $(id)?.classList.add('hidden');
    }
    $('chapter6-fade')?.classList.add('hidden');
    $('chapter6-hud')?.classList.remove('hidden');
  };

  ui.stopChapter6 = function stopChapter6() {
    $('hud')?.classList.remove('c6-active');
    for (const id of ['chapter6-complete', 'chapter6-cutscene', 'chapter6-dialogue', 'chapter6-banner', 'chapter6-unlock']) {
      $(id)?.classList.add('hidden');
    }
    $('chapter6-fade')?.classList.add('hidden');
    $('chapter6-hud')?.classList.add('hidden');
    for (const k of Object.keys(ui._c6Timers)) clearTimeout(ui._c6Timers[k]);
  };

  ui.refreshChapter6Hud = function refreshChapter6Hud(s) {
    if (!s) return;
    const set = (id, text) => { const el = $(id); if (el && el.textContent !== text) el.textContent = text; };
    set('c6-hero', `${String(s.heroName || '').toUpperCase()} · ${String(s.heroRole || '').toUpperCase()}`);
    set('c6-objective', s.objective || CHAPTER6_OBJECTIVE);
    set('c6-secured', `${s.secured} / ${s.total}`);
    set('c6-stacks', String(s.stacks || 0));
    set('c6-dmg', `×${(s.dmgMult || 1).toFixed(2)}`);
    set('c6-hp', `×${(s.hpMult || 1).toFixed(2)}`);
    set('c6-hint', s.hint || '');
    const targets = $('c6-targets');
    if (targets && Array.isArray(s.targets)) {
      const sig = s.targets.map((t) => `${t.name}:${t.status}`).join('|');
      if (targets._sig !== sig) {
        targets._sig = sig;
        targets.innerHTML = s.targets.map((t) => {
          const st = t.status || 'quiet';
          return `<span class="c6-pip st-${esc(st)}" title="${esc(STATUS_LABEL[st] || st)}" style="--c6-accent:${esc(t.accent || '#c8382f')}"><i></i>${esc(t.name)}<em>${esc(STATUS_LABEL[st] || st)}</em></span>`;
        }).join('');
      }
    }
    // Special button.
    const sp = $('btn-c6-special');
    if (sp) {
      set('c6-special-name', String(s.specialName || 'SPECIAL').toUpperCase());
      const cd = Math.max(0, s.specialCd || 0);
      set('c6-special-cd', cd > 0 ? `${Math.ceil(cd)}s` : `${Math.round(s.specialMax || 0)}s · READY`);
      sp.disabled = cd > 0 || s.phase !== 'hunt';
      const bar = $('c6-special-bar');
      if (bar) bar.style.transform = `scaleY(${Math.max(0, Math.min(1, cd / Math.max(1, s.specialMax || 1)))})`;
    }
    // Dragging grip bar.
    const drag = $('c6-drag');
    if (drag) {
      drag.classList.toggle('hidden', !s.dragging);
      if (s.dragging) {
        set('c6-drag-label', `DRAGGING ${String(s.dragging).toUpperCase()}`);
        const grip = Math.max(0, Math.min(1, 1 - (s.dragStrain || 0)));
        const fill = $('c6-drag-fill');
        if (fill) fill.style.width = `${Math.round(grip * 100)}%`;
      }
    }
    // Timed interaction bar.
    const busy = $('c6-busy');
    if (busy) {
      busy.classList.toggle('hidden', !s.busy);
      if (s.busy) {
        set('c6-busy-label', s.busy);
        const fill = $('c6-busy-fill');
        if (fill) fill.style.width = `${Math.round((s.busyPct || 0) * 100)}%`;
      }
    }
    // Table sequence bar.
    const table = $('c6-table');
    if (table) {
      table.classList.toggle('hidden', !s.table);
      if (s.table) {
        set('c6-table-kicker', `${String(s.table.target || '').toUpperCase()} · MEDICAL TABLE`);
        set('c6-table-label', s.table.label || '');
        const fill = $('c6-table-fill');
        if (fill) fill.style.width = `${Math.round((s.table.pct || 0) * 100)}%`;
      }
    }
  };

  ui.bannerChapter6 = function bannerChapter6(kicker, title, sub) {
    const el = $('chapter6-banner');
    if (!el) return;
    el.innerHTML = `<span>${esc(kicker)}</span><b>${esc(title)}</b><em>${esc(sub)}</em>`;
    el.classList.remove('hidden');
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    later('banner', () => el.classList.add('hidden'), 4800);
  };

  ui.chapter6Dialogue = function chapter6Dialogue(who, text, dur = 3.2) {
    const el = $('chapter6-dialogue');
    if (!el) return;
    if (!text) { el.classList.add('hidden'); return; }
    el.innerHTML = `${who ? `<b>${esc(who)}</b>` : ''}<span>${esc(text)}</span>`;
    el.classList.remove('hidden');
    later('dialogue', () => el.classList.add('hidden'), Math.max(1.2, dur) * 1000);
  };

  ui.chapter6Cutscene = function chapter6Cutscene(text) {
    const el = $('chapter6-cutscene');
    if (!el) return;
    if (!text) { el.classList.add('hidden'); el.textContent = ''; return; }
    if (el.textContent !== text) {
      el.textContent = text;
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
    }
    el.classList.remove('hidden');
  };

  ui.chapter6Fade = function chapter6Fade(on, title = '', sub = '') {
    const el = $('chapter6-fade');
    if (!el) return;
    if (on) {
      el.innerHTML = `${title ? `<b>${esc(title)}</b>` : ''}${sub ? `<span>${esc(sub)}</span>` : ''}`;
      el.classList.remove('hidden');
      el.classList.remove('on');
      void el.offsetWidth;
      el.classList.add('on');
    } else {
      el.classList.remove('on');
      el.classList.add('hidden');
    }
  };

  ui.chapter6Complete = function chapter6Complete(data, cb) {
    const el = $('chapter6-complete');
    if (!el) { cb?.(); return; }
    const stats = (data?.stats || []).map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('');
    el.innerHTML = `<div class="c6-complete-panel">
      <span class="c6-complete-kicker">${esc(CHAPTER6_META.kicker)}</span>
      <h2>${esc(data?.title || 'CHAPTER 6 COMPLETE')}</h2>
      <h3>${esc(data?.name || CHAPTER6_TITLE)}</h3>
      <div class="c6-complete-badge">${esc(data?.badge || 'SECRET ENDING UNLOCKED')}</div>
      <div class="c6-complete-stats">${stats}</div>
      <button type="button" class="primary" id="btn-c6-complete-continue">CONTINUE</button>
      <span class="muted small">The hunt was never over. Replay Chapter 6 from the Story screen as any of the four hunters.</span>
    </div>`;
    el.classList.remove('hidden');
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    const btn = $('btn-c6-complete-continue');
    if (btn) btn.onclick = () => {
      ui.game.audio.play('click');
      ui.hideChapter6Complete();
      cb?.();
    };
    later('complete', () => {
      if ($('chapter6-complete') && !$('chapter6-complete').classList.contains('hidden')) {
        ui.hideChapter6Complete();
        cb?.();
      }
    }, (CHAPTER6_CUTSCENE_DURATION + 2) * 1000);
  };

  ui.hideChapter6Complete = function hideChapter6Complete() {
    clearTimeout(ui._c6Timers.complete);
    $('chapter6-complete')?.classList.add('hidden');
  };

  ui.showChapter6Unlock = function showChapter6Unlock() {
    const el = $('chapter6-unlock');
    if (!el) return;
    el.innerHTML = `<div class="c6-unlock-panel">
      <span class="c6-panel-kicker">SECRET CHAPTER 6 UNLOCKED</span>
      <b>${esc(CHAPTER6_UNLOCK_NOTICE)}</b>
      <h3>${esc(CHAPTER6_TITLE)}</h3>
      <p>${esc(CHAPTER6_OBJECTIVE)}</p>
      <button type="button" class="primary" id="btn-c6-unlock-ok">FIND THE CHAPTER</button>
    </div>`;
    el.classList.remove('hidden');
    const btn = $('btn-c6-unlock-ok');
    if (btn) btn.onclick = () => { ui.game.audio.play('click'); el.classList.add('hidden'); };
  };

  ui.renderChapter6Panel = function renderChapter6Panel(ss) {
    const root = $('story-chapter6');
    if (!root) return;
    const sum = chapter6Summary(ss);
    sum.bestTime = Math.max(0, Math.floor(Number(ss?.chapter6?.bestTime) || 0));
    root.classList.toggle('locked', !sum.unlocked);
    root.innerHTML = sum.unlocked ? heroPanel(ui, sum) : lockedPanel();
    if (sum.unlocked && ss?.campaigns?.wayne?.completed && !ss.chapter6?.notified) {
      if (!ss.chapter6) ss.chapter6 = defaultChapter6Save();
      ss.chapter6.notified = true;
      ui.game.save?.save?.();
      ui.showChapter6Unlock?.();
    }
  };

  // Delegated clicks for the Story screen card (hero select + start/replay).
  const root = $('story-chapter6');
  if (root) {
    root.addEventListener('click', (e) => {
      const hero = e.target.closest('[data-c6-hero]');
      if (hero) {
        ui.game.audio.play('click');
        ui._c6Hero = hero.dataset.c6Hero;
        ui.renderStory?.();
        return;
      }
      const start = e.target.closest('[data-c6-start]');
      if (start) {
        ui.game.audio.play('click');
        const ss = ui.game.save?.data?.story;
        if (!chapter6Summary(ss).unlocked) return;
        ui.game.startChapter6(ui._c6Hero || 'wayne');
      }
    });
  }
}
