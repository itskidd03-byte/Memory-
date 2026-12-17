/**
 * UI.js — menus, HUD, build shop, structure panel, minimap, results.
 * DOM based so it stays sharp on Android and costs no draw calls.
 */
import { SURVIVORS, MONSTERS, MAPS, STRUCTURES, BUILD_ORDER, doorUpgradeCost, doorTierName, ABILITIES, ACHIEVEMENTS, ROOM_TRAITS, DIFFICULTIES, SCENARIOS, MUTATION_CHAINS, survivorAllowedInMode } from '../data/content.js';
import { TILE } from '../core/Assets.js';
import { clamp, fmt } from '../core/utils.js';
import { getErrors } from '../core/ErrorLog.js';
import { appUrl } from '../core/paths.js';

const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const $ = (id) => document.getElementById(id);
const CAUSE_LABEL = { door: 'door broke', undefended: 'no defenses', no_power: 'no power', overwhelmed: 'overwhelmed', dawn: 'out of time' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class UI {
  constructor(game) {
    this.game = game;
    this.selection = {
      mode: 'solo',
      survivor: game.save.data.selected.survivor || 'mara',
      monster: game.save.data.selected.monster || 'stalker',
      map: game.save.data.selected.map || 'blackwood',
      difficulty: DIFFICULTIES[game.save.settings.difficulty] ? game.save.settings.difficulty : 'standard'
    };
    this.lastHud = {};
    this.minimapBase = null;
    this.minimapWorld = null;
    this.abilityEls = new Map();
    this.currentScreen = 'menu';
    this.board = 'endless';
    this.boardFilter = 'standard';
    this.buildEls = new Map();
    this.struct = null;
    this.toastTimers = [];
    this._init();
  }

  _init() {
    this.hud = $('hud');
    this.promptEl = $('prompt');
    this.warningEl = $('warning');
    this.toastsEl = $('toasts');
    this.buildPanel = $('build-panel');
    this.structPanel = $('struct-panel');
    this.screens = [...document.querySelectorAll('.screen')];

    document.querySelectorAll('[data-mode]').forEach((el) => {
      el.addEventListener('click', () => {
        this.game.audio.play('click');
        this.game.pickMode(el.dataset.mode);
      });
    });
    $('btn-online').addEventListener('click', () => this.game.showOnlineInfo());
    $('btn-online-back')?.addEventListener('click', async () => {
      const online = this.game.online;
      if (online?.inRoom) await online.leaveRoom();
      this.game.audio.play('click');
      this.showMenu();
    });
    $('btn-profile').addEventListener('click', () => this.openProfile());
    $('btn-achievements').addEventListener('click', () => this.openAchievements());
    $('btn-settings').addEventListener('click', () => this.openSettings());
    $('btn-help').addEventListener('click', () => this.openHelp());
    this.game.audio.onTrackChange = () => this.refreshMusicUI();
    for (const [id, step] of [['btn-song-prev', -1], ['btn-song-next', 1]]) {
      $(id)?.addEventListener('click', () => this.skipSong(step));
    }
    $('btn-tutorial-skip')?.addEventListener('click', () => this.game.tutorial?.skip());
    $('btn-daily')?.addEventListener('click', () => {
      this.game.audio.play('click');
      const d = this.game.dailyInfo();
      this.selection.mode = 'endless';
      this.selection.map = d.mapId;
      this.selection.survivor = d.survivorId;
      this.game.startMatch({ mode: 'endless', survivorId: d.survivorId, monsterId: this.selection.monster, mapId: d.mapId, daily: true });
    });
    $('btn-haunt')?.addEventListener('click', () => {
      this.game.audio.play('click');
      this.openScenarios();
    });
    $('btn-weekly')?.addEventListener('click', () => {
      this.game.audio.play('click');
      this.game.startWeekly?.();
    });
    // Browser install button: shown only when the browser says the app can be installed.
    $('btn-install')?.addEventListener('click', async () => {
      const ev = this.installPrompt;
      if (!ev) return;
      this.installPrompt = null;
      $('btn-install').classList.add('hidden');
      ev.prompt();
      try { await ev.userChoice; } catch { /* the player closed the prompt */ }
    });
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.installPrompt = e;
      const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
      $('btn-install')?.classList.toggle('hidden', Boolean(standalone));
    });
    window.addEventListener('appinstalled', () => {
      this.installPrompt = null;
      $('btn-install')?.classList.add('hidden');
    });

    $('btn-char-back').addEventListener('click', () => this.showMenu());
    $('btn-char-next').addEventListener('click', () => this.showMaps());
    $('btn-map-back').addEventListener('click', () => this.showCharacters());
    $('btn-map-next').addEventListener('click', () => this.startMatch());
    $('btn-raid')?.addEventListener('click', () => {
      const layout = this.game.save.data.raidLayout;
      if (!layout) return;
      this.game.audio.play('click');
      this.selection.mode = 'monster';
      this.game.startMatch({
        mode: 'monster',
        survivorId: this.selection.survivor,
        monsterId: this.selection.monster,
        mapId: layout.mapId,
        raid: true
      });
    });

    const structAction = (fn) => (e) => {
      // Ignore a ghost click from the tap that just opened this panel.
      if (performance.now() < (this._structGuardUntil || 0)) { e.preventDefault(); e.stopPropagation(); return; }
      fn();
    };
    $('btn-build-close').addEventListener('click', () => this.game.closeBuild());
    $('btn-struct-close').addEventListener('click', () => this.game.closeStructure());
    $('btn-struct-upgrade').addEventListener('click', structAction(() => this.game.upgradeSelected()));
    $('btn-struct-repair').addEventListener('click', structAction(() => this.game.repairSelected()));
    $('btn-struct-destroy').addEventListener('click', structAction(() => this.game.salvageSelected()));

    $('btn-mutation-close')?.addEventListener('click', () => this.game.closeMutation());
    $('btn-resume').addEventListener('click', () => this.game.setPaused(false));
    $('btn-arrange')?.addEventListener('click', () => { this.game.audio.play('click'); this.game.startArrange(); });
    $('btn-arrange-done')?.addEventListener('click', () => this.game.stopArrange());
    $('btn-pause-settings').addEventListener('click', () => this.openSettings());
    $('btn-quit').addEventListener('click', () => this.game.quitMatch());
    $('btn-info-close').addEventListener('click', () => this.hideInfo());
    $('btn-results-menu').addEventListener('click', () => this.game.quitMatch(true));
    $('btn-results-again').addEventListener('click', () => this.game.rematch());

    this.refreshMenuProfile();
    this.refreshMusicUI();
    this.applySafeArea();
  }

  skipSong(step) {
    this.game.audio.play('click');
    this.game.audio.changeTrack(step);
    this.refreshMusicUI();
  }

  refreshMusicUI() {
    const title = this.game.audio.currentTrackTitle || '—';
    document.querySelectorAll('[data-track-title]').forEach((el) => { el.textContent = title; });
  }

  applySafeArea() {
    const update = () => {
      const h = Math.max(window.innerHeight, window.innerWidth);
      document.documentElement.style.setProperty('--vh', `${h}px`);
    };
    update();
    window.addEventListener('resize', update);
  }

  /* ------------------------------ screens ------------------------------ */
  showScreen(id) {
    this.screens.forEach((s) => {
      if (s.id === 'loading') return;
      s.classList.toggle('hidden', s.id !== id);
    });
    this.currentScreen = id;
  }

  showMenu() {
    this.showScreen('menu');
    this.game.toMenu();
    this.refreshMenuProfile();
  }

  /* ----------------------------- tutorial ----------------------------- */
  showTutorial(steps, title = 'FIRST NIGHT') {
    const box = $('tutorial');
    if (!box) return;
    box.classList.remove('hidden');
    const done = steps.filter((s) => s.done).length;
    const titleEl = $('tutorial-title');
    if (titleEl) titleEl.textContent = `${title} · ${done}/${steps.length}`;
    let markedNext = false;
    $('tutorial-list').innerHTML = steps.map((s) => {
      const cls = s.done ? 'done' : !markedNext ? 'next' : '';
      if (!s.done) markedNext = true;
      return `<li class="${cls}">${s.text}</li>`;
    }).join('');
  }

  hideTutorial() { $('tutorial')?.classList.add('hidden'); }

  /* ----------------------------- captions ----------------------------- */
  caption(text) {
    const box = $('captions');
    if (!box || !text) return;
    const el = document.createElement('div');
    el.className = 'caption';
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3400);
    while (box.children.length > 3) box.firstChild.remove();
  }

  /* ----------------------------- mutations ----------------------------- */
  showMutation(options, pick, meta = {}) {
    const grid = $('mutation-grid');
    if (!grid) return;
    grid.innerHTML = '';
    const blood = Math.floor(meta.blood ?? this.game.blood ?? 0);
    const sub = $('mutation-sub');
    if (sub) sub.textContent = `Blood: ${blood}. Buy any mutation you can afford. Owned chains can be upgraded again and again.`;
    for (const o of options) {
      const b = document.createElement('button');
      const canBuy = blood >= (o.cost || 0);
      b.className = `mutation-card${o.tier === 2 ? ' tier2' : ''}${o.repeat ? ' repeat' : ''}${canBuy ? '' : ' cant'}`;
      const chain = o.chain ? (MUTATION_CHAINS[o.chain]?.name || o.chain) : '';
      const badge = o.repeat
        ? `CHAIN UPGRADE · ${chain} · LV ${o.level}`
        : o.tier === 2 ? `CHAIN UPGRADE · ${chain}` : (chain ? `CHAIN START · ${chain}` : 'STANDALONE');
      b.innerHTML = `<em>${badge}</em><b>${o.name}</b><span>${o.desc}</span><span class="mcost">${o.cost || 0} blood</span>`;
      b.disabled = !canBuy;
      b.addEventListener('click', () => pick(o.id));
      grid.appendChild(b);
    }
    $('mutation').classList.remove('hidden');
  }

  hideMutation() { $('mutation')?.classList.add('hidden'); }

  showCharacters() {
    const mode = this.selection.mode;
    $('char-title').textContent = mode === 'monster' ? 'CHOOSE YOUR MONSTER' : 'CHOOSE YOUR SURVIVOR';
    $('char-sub').textContent = mode === 'monster'
      ? 'Play as the creature. Break doors, hunt survivors, use abilities.'
      : mode === 'endless'
        ? 'Endless Run: no final night. How many nights can you survive?'
        : 'Each survivor starts the same. Your choices in the dorm decide the night.';
    const grid = $('char-grid');
    grid.innerHTML = '';
    const list = mode === 'monster' ? MONSTERS : SURVIVORS;
    list.forEach((item) => {
      const unlocked = this.game.save.isUnlocked(mode === 'monster' ? 'monster' : 'survivor', item.id);
      const selected = mode === 'monster' ? this.selection.monster === item.id : this.selection.survivor === item.id;
      const card = document.createElement('button');
      card.className = `card${selected ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
      const cursed = Array.isArray(item.curses) && item.curses.length > 0;
      const chips = mode === 'monster'
        ? item.abilities.map((a) => `<span class="chip">${ABILITIES[a]?.name || a}</span>`).join('')
        : cursed
          ? `<span class="chip curse">${item.role}</span>${item.curses.map((c) => `<span class="chip curse">${c}</span>`).join('')}<span class="chip curse">Solo / Endless only</span>`
          : `<span class="chip">${item.role}</span><span class="chip">Perk</span>`;
      const desc = mode === 'monster'
        ? item.desc
        : cursed
          ? item.desc
          : `${item.desc}<br><em style="color:#c9b586">${item.perk}</em>`;
      card.innerHTML = `
        <span class="role">${mode === 'monster' ? item.role : 'SURVIVOR'}</span>
        <b>${item.name}</b>
        <p>${desc}</p>
        <div class="chips">${chips}</div>
        ${unlocked ? '' : `<span class="lock">LV ${item.unlock}</span>`}`;
      card.addEventListener('click', () => {
        if (!unlocked) {
          this.toast(`${item.name} unlocks at level ${item.unlock}`, 'bad');
          return;
        }
        this.game.audio.play('click');
        if (mode === 'monster') this.selection.monster = item.id;
        else this.selection.survivor = item.id;
        this.showCharacters();
      });
      grid.appendChild(card);
    });
    this.showScreen('char-select');
  }

  showMaps() {
    const grid = $('map-grid');
    grid.innerHTML = '';
    MAPS.forEach((m) => {
      const card = document.createElement('button');
      const selected = this.selection.map === m.id;
      const rooms = m.roomsPerSide * 2;
      card.className = `card maps${selected ? ' selected' : ''}`;
      card.innerHTML = `
        <span class="role">DIFFICULTY ${'★'.repeat(m.difficulty)}${'☆'.repeat(3 - m.difficulty)}</span>
        <b>${m.name}</b>
        <div class="chips"><span class="chip">${rooms} bedrooms</span><span class="chip">10–16 spots</span><span class="chip">${this.selection.mode === 'endless' ? 'Endless' : `${m.nights} nights`}</span></div>
        <p>${m.desc}</p>`;
      card.addEventListener('click', () => {
        this.game.audio.play('click');
        this.selection.map = m.id;
        this.showMaps();
      });
      grid.appendChild(card);
    });
    const layout = this.game.save.data.raidLayout;
    const raidBtn = $('btn-raid');
    if (raidBtn) {
      raidBtn.classList.toggle('hidden', !layout);
      if (layout) raidBtn.textContent = 'RAID SAVED DORM (MONSTER)';
    }
    this.renderDifficulty();
    this.showScreen('map-select');
  }

  renderDifficulty() {
    const row = $('difficulty-row');
    const wrap = $('difficulty-buttons');
    if (!row || !wrap) return;
    const monster = this.selection.mode === 'monster';
    row.classList.toggle('hidden', monster);
    if (monster) return;
    wrap.innerHTML = '';
    for (const d of Object.values(DIFFICULTIES)) {
      const b = document.createElement('button');
      b.className = this.selection.difficulty === d.id ? 'primary' : '';
      b.textContent = d.name;
      b.addEventListener('click', () => {
        this.game.audio.play('click');
        this.selection.difficulty = d.id;
        this.game.save.setSetting('difficulty', d.id);
        this.game.save.save();
        this.renderDifficulty();
      });
      wrap.appendChild(b);
    }
    const cur = DIFFICULTIES[this.selection.difficulty] || DIFFICULTIES.standard;
    const desc = $('difficulty-desc');
    if (desc) desc.textContent = cur.desc;
  }

  refreshMenuProfile() {
    const s = this.game.save;
    const best = s.stats.bestEndless || 0;
    $('menu-profile-line').textContent = `Level ${s.level} · ${s.xp} XP · ${s.stats.wins || 0} wins${best ? ` · Endless best ${best}` : ''} · ${Object.keys(s.achievements).length}/${ACHIEVEMENTS.length} achievements`;
    const goalEl = $('menu-goal');
    if (goalEl) {
      if (!s.data.tutorialDone && (s.stats.matches || 0) === 0) {
        goalEl.textContent = 'New here? Pick SOLO SURVIVAL. The first-night guide shows every step.';
        return;
      }
      const next = s.nextUnlock();
      if (!next) goalEl.textContent = 'Every survivor and monster is unlocked.';
      else {
        const names = next.items.map((x) => `${x.name} (${x.kind})`).join(', ');
        goalEl.textContent = `Next goal: Level ${next.level} — ${names}${next.xp ? ` · ${next.xp} XP to go` : ''}`;
      }
    }
  }

  startMatch() {
    const mode = this.selection.mode;
    this.game.startMatch({
      mode,
      survivorId: this.selection.survivor,
      monsterId: this.selection.monster,
      mapId: this.selection.map,
      difficulty: mode === 'monster' ? 'standard' : this.selection.difficulty
    });
  }

  /* ------------------------------- HUD ------------------------------- */
  showHud(show) { this.hud.classList.toggle('hidden', !show); }

  setMode(mode) {
    const res = document.querySelector('.resources');
    if (res) {
      res.style.display = 'flex';
      res.querySelectorAll('.res').forEach((el) => {
        const isBlood = el.classList.contains('blood');
        el.style.display = (mode === 'monster') === isBlood ? '' : 'none';
      });
    }
    $('btn-hide').style.display = mode === 'monster' ? 'none' : '';
    $('btn-build').style.display = mode === 'monster' ? 'none' : '';
    $('btn-evolve').style.display = mode === 'monster' ? '' : 'none';
    $('abilities').style.display = mode === 'monster' ? 'flex' : 'none';
    $('door-widget').classList.toggle('show', mode === 'solo');
  }

  updateHud(st) {
    const L = this.lastHud;
    const setText = (key, el, value) => {
      if (L[key] !== value) { el.textContent = value; L[key] = value; }
    };
    const setWidth = (key, el, pct) => {
      const v = `${clamp(pct, 0, 100).toFixed(1)}%`;
      if (L[key] !== v) { el.style.width = v; L[key] = v; }
    };

    setWidth('hp', $('bar-health'), (st.hp / st.maxHp) * 100);
    setText('hpTxt', $('txt-health'), `${Math.ceil(st.hp)}`);
    setWidth('stam', $('bar-stamina'), st.stamina * 100);
    if (st.mode === 'solo') {
      setText('cash', $('res-cash'), fmt(st.cash));
      setText('scrap', $('res-scrap'), fmt(st.scrap));
      setText('power', $('res-power'), fmt(st.power));
      setText('research', $('res-research'), fmt(st.research));
      setText('gold', $('res-gold'), fmt(st.gold || 0));
    }
    if (st.mode === 'monster') setText('blood', $('res-blood'), `${st.blood ?? 0}`);
    setText('night', $('txt-night'), st.mode === 'monster' ? 'MONSTER MODE' : st.endless ? `NIGHT ${st.night} · ENDLESS` : `NIGHT ${st.night} / ${st.maxNights}`);
    const mutEl = $('txt-mutator');
    if (mutEl) {
      mutEl.textContent = st.mutator ? st.mutator.toUpperCase() : '';
      mutEl.classList.toggle('hidden', !st.mutator);
    }
    setText('phase', $('txt-phase'), st.phaseLabel);
    setWidth('clock', $('bar-clock'), st.phasePct * 100);
    setText('threat', $('txt-threat'), st.threat);
    $('txt-threat').classList.toggle('danger', st.threatDanger);

    const doorShown = st.mode === 'solo' && st.room;
    $('door-widget').classList.toggle('show', Boolean(doorShown));
    if (doorShown) {
      const shieldHp = Number(st.door.shieldHp) || 0;
      const shielded = shieldHp > 0;
      if (shielded) {
        setWidth('door', $('bar-door'), (shieldHp / (st.door.shieldMax || 1)) * 100);
        $('bar-door').style.background = '#6fd6e8';
      } else {
        setWidth('door', $('bar-door'), (st.door.hp / st.door.maxHp) * 100);
        $('bar-door').style.background = st.door.broken ? '#c8382f' : '';
      }
      const diamond = Boolean(st.door.diamond);
      const label = diamond ? 'DIAMOND' : shielded ? 'SHIELD' : st.door.broken ? 'REBUILD' : st.door.hp < st.door.maxHp * 0.35 ? 'REPAIR' : 'DOOR';
      if (L.doorLabel !== label) { $('btn-repair-door').textContent = label; L.doorLabel = label; }
      $('btn-repair-door').disabled = diamond || shielded;
    }

    // Keep the open build shop current: resources tick while it is open.
    if (st.mode === 'solo' && !this.buildPanel.classList.contains('hidden') && this.game.playerRoom) {
      this._buildTick = (this._buildTick || 0) + (st.dt || 0);
      if (this._buildTick > 0.25) {
        this._buildTick = 0;
        this.refreshBuildLive();
      }
    }

    // minimap at ~12 fps
    this._mmTimer = (this._mmTimer || 0) + (st.dt || 0);
    if (this._mmTimer > 0.08) {
      this._mmTimer = 0;
      this.drawMinimap(st);
    }

    if (st.fps !== undefined && this.game.save.settings.showFps) {
      $('txt-hint').textContent = `${st.fps} FPS · ` + (st.hint || '');
    } else if (st.hint !== L.hint) {
      $('txt-hint').textContent = st.hint || '';
      L.hint = st.hint;
    }

    if (st.boss) {
      $('boss-bar').classList.remove('hidden');
      $('boss-name').textContent = st.boss.name;
      $('bar-boss').style.width = `${clamp(st.boss.hp, 0, 100)}%`;
    } else {
      $('boss-bar').classList.add('hidden');
    }
    this.updateAbilities(st.time);
  }

  initMinimap(world) {
    this.minimapWorld = world;
    const scale = 7;
    const c = document.createElement('canvas');
    c.width = world.W * scale;
    c.height = world.H * scale;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#07070a';
    ctx.fillRect(0, 0, c.width, c.height);
    const palette = world.def.palette;
    for (let z = 0; z < world.H; z++) {
      for (let x = 0; x < world.W; x++) {
        const solid = world.grid.solid[z * world.W + x] === 1;
        if (solid) continue;
        ctx.fillStyle = palette.floor2;
        ctx.fillRect(x * scale, z * scale, scale, scale);
      }
    }
    // rooms tinted
    for (const r of world.rooms) {
      ctx.fillStyle = 'rgba(232,167,67,0.06)';
      ctx.fillRect(r.x0 * scale, r.z0 * scale, (r.x1 - r.x0 + 1) * scale, (r.z1 - r.z0 + 1) * scale);
    }
    this.minimapBase = c;
  }

  drawMinimap(st) {
    const canvas = $('minimap');
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, w, h);
    if (!this.minimapBase || !this.minimapWorld) return;
    const world = this.minimapWorld;
    const mapW = world.W * TILE, mapH = world.H * TILE;
    const scale = Math.min(w / mapW, h / mapH) * 0.98;
    const ox = (w - mapW * scale) / 2, oy = (h - mapH * scale) / 2;
    ctx.drawImage(this.minimapBase, ox, oy, mapW * scale, mapH * scale);
    const mx = (x) => ox + x * scale;
    const my = (z) => oy + z * scale;

    for (const r of world.rooms) {
      if (r.owner === 'player') {
        ctx.strokeStyle = '#e8a743';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(mx(r.minX), my(r.minZ), (r.maxX - r.minX) * scale, (r.maxZ - r.minZ) * scale);
      } else if (r.owner) {
        ctx.strokeStyle = 'rgba(111,214,195,0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(mx(r.minX), my(r.minZ), (r.maxX - r.minX) * scale, (r.maxZ - r.minZ) * scale);
      }
    }

    for (const s of world.scrap) {
      if (s.taken) continue;
      ctx.fillStyle = '#b6c3cc';
      ctx.fillRect(mx(s.x) - 1, my(s.z) - 1, 2, 2);
    }

    if (st.bots) {
      for (const b of st.bots) {
        if (!b.alive || !b.show) continue;
        ctx.fillStyle = b.isPlayer ? '#f2ede3' : '#6fd6c3';
        ctx.beginPath();
        ctx.arc(mx(b.x), my(b.z), b.isPlayer ? 2.6 : 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (st.monsters) {
      for (const m of st.monsters) {
        if (!m.alive || !m.show) continue;
        ctx.fillStyle = '#e8493c';
        ctx.beginPath();
        ctx.arc(mx(m.x), my(m.z), 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = st.mode === 'monster' ? '#e8493c' : '#f2ede3';
    ctx.beginPath();
    ctx.arc(mx(st.actorX), my(st.actorZ), 3, 0, Math.PI * 2);
    ctx.fill();
  }

  setAbilities(def) {
    const wrap = $('abilities');
    wrap.innerHTML = '';
    this.abilityEls.clear();
    if (!def) return;
    def.forEach((name, i) => {
      const ab = ABILITIES[name];
      const b = document.createElement('button');
      b.className = 'ability';
      b.innerHTML = `<b>${ab.name.toUpperCase()}</b><small>${i + 1} · ${ab.cost ? `${ab.cost} fury` : 'toggle'}</small><span class="cd" style="transform:scaleY(0)"></span>`;
      b.addEventListener('click', () => this.game.useMonsterAbility(name));
      wrap.appendChild(b);
      this.abilityEls.set(name, { el: b, cd: b.querySelector('.cd') });
    });
  }

  updateAbilities(now) {
    const m = this.game.monsterPlayer;
    if (!m) return;
    for (const [name, entry] of this.abilityEls) {
      const cd = m.abilityCd[name] || 0;
      const total = ABILITIES[name].cooldown;
      const pct = clamp(cd / total, 0, 1);
      entry.cd.style.transform = `scaleY(${pct})`;
      entry.el.disabled = cd > 0 || m.stamina < ABILITIES[name].cost;
    }
  }

  setHint(text) {
    if (this.lastHud.hint !== text) {
      this.lastHud.hint = text;
      $('txt-hint').textContent = text;
    }
  }

  prompt(text, key = 'E') {
    if (!text) {
      this.promptEl.classList.add('hidden');
      return;
    }
    this.promptEl.classList.remove('hidden');
    this.promptEl.innerHTML = `<kbd>${key}</kbd>${text}`;
  }

  warning(show, text = 'SOMETHING IS AT YOUR DOOR') {
    if (show) {
      this.warningEl.textContent = text;
      this.warningEl.classList.remove('hidden');
    } else {
      this.warningEl.classList.add('hidden');
    }
  }

  toast(text, type = '') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = text;
    this.toastsEl.appendChild(el);
    setTimeout(() => el.remove(), 4200);
    if (this.toastsEl.children.length > 4) this.toastsEl.firstChild.remove();
  }

  flashDamage() {
    this.hud.animate?.([{ filter: 'brightness(1)' }, { filter: 'brightness(1.6) hue-rotate(-20deg)' }, { filter: 'brightness(1)' }], { duration: 220 });
  }

  clearHudState() { this.lastHud = {}; }

  /* --------------------------- build drawer --------------------------- */
  _costText(cost) {
    if (!cost) return '';
    const parts = [];
    if (cost.cash) parts.push(`${cost.cash} cash`);
    if (cost.scrap) parts.push(`${cost.scrap} scrap`);
    if (cost.gold) parts.push(`${cost.gold} gold`);
    if (cost.power) parts.push(`${cost.power} electric`);
    return parts.join(' · ') || 'Free';
  }

  openBuild(room, selected) {
    this.buildPanel.classList.remove('hidden');
    this.buildEls.clear();
    if (!room) {
      $('build-room-name').textContent = 'Claim a bedroom first.';
      $('build-grid').innerHTML = '';
      return;
    }
    const traitName = room.trait && room.trait !== 'normal' ? ` · ${ROOM_TRAITS[room.trait]?.name || room.trait}` : '';
    const expandTag = room.expanded ? ' (2× EXPANDED)' : '';
    const diamondDoor = Boolean(room.door.diamond);
    const doorLabel = diamondDoor
      ? `Diamond Door (UNBREAKABLE) LV ${room.door.level}`
      : `Door ${doorTierName(room.door.level)} (LV ${room.door.level})`;
    $('build-room-name').textContent = `${room.name}${traitName} · ${room.slots.length} spots${expandTag} · ${doorLabel}`;
    this._buildRateNow = this._roomRates(room);
    const resEl = $('build-res');
    if (resEl) resEl.textContent = this._buildResourceLine(room);
    const grid = $('build-grid');
    grid.innerHTML = '';
    const res = this.game.resources;
    const costParts = (cost) => this._costText(cost);
    const addItem = (def, kind, tag) => {
      const blocked = kind === 'expand' && Boolean(room.expanded);
      const affordable = this.game.canAfford(def.cost) && !blocked;
      const el = document.createElement('button');
      el.className = `build-item${selected === kind ? ' selected' : ''}${affordable ? '' : ' cant'}`;
      el._cost = def.cost;
      const miss = [];
      if ((def.cost.cash || 0) > res.cash) miss.push(`${Math.ceil(def.cost.cash - res.cash)} more cash`);
      if ((def.cost.scrap || 0) > res.scrap) miss.push(`${Math.ceil(def.cost.scrap - res.scrap)} more scrap`);
      if ((def.cost.gold || 0) > (res.gold || 0)) miss.push(`${Math.ceil(def.cost.gold - (res.gold || 0))} more gold`);
      if ((def.cost.power || 0) > res.power) miss.push(`${Math.ceil(def.cost.power - res.power)} more electric`);
      const notes = [];
      if (blocked) notes.push('Room is already expanded (2× spots)');
      if (def.cost.power) {
        const rate = this._buildRateNow.power;
        notes.push(rate > 0
          ? `Charges in ${Math.ceil(def.cost.power / rate)} s at +${rate.toFixed(1)} electric/s`
          : `Needs a Generator: level 1 makes +8 electric/s (${Math.ceil(def.cost.power / 8)} s)`);
      }
      if (!affordable && miss.length) notes.push(`Need ${miss.join(' and ')}`);
      const noteHtml = notes.length ? `<span class="need">${notes.join(' · ')}</span>` : '';
      el.innerHTML = `<b>${tag} ${def.name}</b><span class="cost">${costParts(def.cost)}</span>${noteHtml}<small>${def.desc || ''}</small>`;
      el.addEventListener('click', () => {
        this.game.audio.play('click');
        if (kind === '__door') this.game.upgradeDoor();
        else this.game.chooseBuild(kind);
      });
      grid.appendChild(el);
      this.buildEls.set(kind, el);
    };
    const doorCost = doorUpgradeCost(room.door.level);
    const nextDoorHp = this.game.world.doorHealthFor(room, room.door.level + 1);
    const doorPaidWith = doorCost.gold ? 'Costs gold and electric.' : 'Costs cash.';
    const doorDef = {
      name: diamondDoor ? 'Upgrade Diamond Door' : 'Reinforce Door',
      cost: doorCost,
      desc: diamondDoor
        ? `Upgrade to ${doorTierName(room.door.level + 1)}. The Diamond Door can never break. ${doorPaidWith}`
        : `Upgrade to ${doorTierName(room.door.level + 1)}. Door health ${Math.round(room.door.maxHp)} → ${nextDoorHp}. ${doorPaidWith}`
    };
    addItem(doorDef, '__door', '▤');
    for (const id of BUILD_ORDER) {
      if (!this.game.canBuildKind(id)) continue;
      addItem(STRUCTURES[id], id, STRUCTURES[id].icon || '▪');
    }
  }

  /* Electric and scrap rates from the player's built generators in one room. */
  _roomRates(room) {
    const g = this.game;
    let power = 0, scrap = 0, generators = 0;
    const theo = g.player?.def.id === 'theo' ? 1.2 : 1;
    for (const s of g.structures) {
      if (s.dead || !s.built || s.room !== room || s.kind !== 'generator') continue;
      generators++;
      power += s.generatorPowerAt() * theo;
      scrap += s.generatorScrapAt();
    }
    return { power, scrap, generators };
  }

  _buildResourceLine(room) {
    const g = this.game;
    const r = g.resources;
    const rate = this._roomRates(room);
    const head = `You have ${fmt(r.cash)} cash · ${fmt(r.scrap)} scrap · ${fmt(r.power)} electric · ${fmt(r.gold || 0)} gold.`;
    if (rate.generators) return `${head} Your ${rate.generators === 1 ? 'generator adds' : `${rate.generators} generators add`} +${rate.power.toFixed(1)} electric/s and +${rate.scrap.toFixed(2)} scrap/s.`;
    return `${head} No generator yet: build one for +8 electric/s and +0.5 scrap/s.`;
  }

  refreshBuildLive() {
    const room = this.game.playerRoom;
    if (!room) return;
    const resEl = $('build-res');
    if (resEl) resEl.textContent = this._buildResourceLine(room);
    for (const [kind, el] of this.buildEls) {
      if (!el?._cost) continue;
      el.classList.toggle('cant', !this.game.canAfford(el._cost));
    }
  }

  closeBuild() {
    this.buildPanel.classList.add('hidden');
    this.game.cancelBuild();
  }

  markBuildSelected(kind) {
    for (const [id, el] of this.buildEls) el.classList.toggle('selected', id === kind);
  }

  openStructure(struct) {
    this.struct = struct;
    this.structPanel.classList.remove('hidden');
    this.refreshStructure();
    this._structGuardUntil = performance.now() + 300;
  }

  refreshStructure() {
    const s = this.struct;
    if (!s || s.dead) { this.closeStructure(); return; }
    $('struct-title').textContent = `${s.def.name} · LV ${s.level}`;
    $('struct-desc').textContent = s.def.desc;
    const up = s.upgradeCost;
    const rep = s.repairCost;
    const rows = [
      ['Health', `${Math.ceil(s.hp)} / ${Math.round(s.maxHp)}`],
      ['Status', s.built ? (s.disabled ? 'SABOTAGED' : 'ACTIVE') : 'BUILDING']
    ];
    if (s.kind === 'bed') {
      rows.push(['Cash income', `+${s.incomeAt().toFixed(0)} cash/s`]);
      if (up) rows.push(['Next level', `+${s.incomeAt(s.level + 1).toFixed(0)} cash/s`]);
    } else if (s.kind === 'turret' || s.kind === 'missile' || s.kind === 'impaler') {
      if (s.kind === 'impaler') rows.push(['Effect', 'Pins a monster. It cannot move or attack.']);
      rows.push(['Damage', s.turretDamageAt().toFixed(1)]);
      if (s.kind === 'impaler') rows.push(['Bleed', `${s.bleedAt().toFixed(1)} hp/s while pinned`]);
      rows.push(['Fire rate', `${s.turretFireRateAt().toFixed(2)} /s`]);
      rows.push(['Range', `${s.turretRangeAt().toFixed(1)} m`]);
      if (s.kind === 'missile') rows.push(['Blast radius', `${s.splashAt().toFixed(1)} m`]);
      if (up) {
        const next = s.kind === 'impaler'
          ? `damage ${s.turretDamageAt(s.level + 1).toFixed(1)}, bleed ${s.bleedAt(s.level + 1).toFixed(1)}/s, fire rate ${s.turretFireRateAt(s.level + 1).toFixed(2)}/s, range ${s.turretRangeAt(s.level + 1).toFixed(1)} m`
          : `damage ${s.turretDamageAt(s.level + 1).toFixed(1)}, fire rate ${s.turretFireRateAt(s.level + 1).toFixed(2)}/s, range ${s.turretRangeAt(s.level + 1).toFixed(1)} m`;
        rows.push(['Next level', next]);
      }
    } else if (s.kind === 'repairStation') {
      rows.push(['Door repair', `+${s.repairAmountAt().toFixed(1)} hp every ${s.repairIntervalAt().toFixed(2)} s`]);
      rows.push(['Repair rate', `+${s.repairPerSecondAt().toFixed(1)} hp/s`]);
      if (up) rows.push(['Next level', `+${s.repairAmountAt(s.level + 1).toFixed(1)} hp every ${s.repairIntervalAt(s.level + 1).toFixed(2)} s (${s.repairPerSecondAt(s.level + 1).toFixed(1)} hp/s)`]);
    } else if (s.kind === 'generator') {
      rows.push(['Electric', `+${s.generatorPowerAt().toFixed(1)} /s`]);
      rows.push(['Scrap', `+${s.generatorScrapAt().toFixed(2)} /s`]);
      if (up) rows.push(['Next level', `electric ${s.generatorPowerAt(s.level + 1).toFixed(1)}/s, scrap ${s.generatorScrapAt(s.level + 1).toFixed(2)}/s`]);
    } else if (s.def.kind === 'income' && s.def.income) {
      rows.push(['Cash income', `+${fmt(s.incomeAt())} cash/s`]);
      if (s.def.gold) rows.push(['Gold income', `+${fmt(s.goldAt())} gold/s`]);
      if (up) {
        const next = s.def.gold ? `cash ${fmt(s.incomeAt(s.level + 1))}/s, gold ${fmt(s.goldAt(s.level + 1))}/s` : `cash ${fmt(s.incomeAt(s.level + 1))}/s`;
        rows.push(['Next level', next]);
      }
    }
    rows.push(['Upgrade', up ? this._costText(up) : 'MAX LEVEL']);
    rows.push(['Repair', rep ? this._costText(rep) : 'FULL HEALTH']);
    $('struct-stats').innerHTML = rows.map(([a, b]) => `<div class="row"><span>${a}</span><b>${b}</b></div>`).join('');
    $('btn-struct-upgrade').disabled = !up || !s.built;
    $('btn-struct-upgrade').textContent = !s.built ? 'BUILDING…' : up ? `UPGRADE TO LV ${s.level + 1}` : 'MAX LEVEL';
    $('btn-struct-repair').disabled = !rep;
    const refundParts = [];
    const cashRefund = Math.round((s.def.cost.cash || 0) * 0.5 * s.level);
    const scrapRefund = Math.round((s.def.cost.scrap || 0) * 0.5 * s.level);
    const powerRefund = Math.round((s.def.cost.power || 0) * 0.5 * s.level);
    if (cashRefund) refundParts.push(`${cashRefund} CASH`);
    if (scrapRefund) refundParts.push(`${scrapRefund} SCRAP`);
    if (powerRefund) refundParts.push(`${powerRefund} ELECTRIC`);
    $('btn-struct-destroy').textContent = `SALVAGE +${refundParts.join(' · ')}`;
    if (this.buildPanel && !this.buildPanel.classList.contains('hidden') && this.game.playerRoom) {
      this.openBuild(this.game.playerRoom, this.game.pendingBuild);
    }
  }

  closeStructure() {
    this.structPanel.classList.add('hidden');
    this.struct = null;
    this.game.selectedStructure = null;
  }

  /* ------------------------------ pause ------------------------------ */
  showPause(on) {
    const g = this.game;
    const canArrange = g.mode === 'solo' && !g.coopGuest && Boolean(g.playerRoom) && Boolean(g.player?.alive);
    $('btn-arrange')?.classList.toggle('hidden', !canArrange);
    $('pause-tip')?.classList.toggle('hidden', !(g.mode === 'solo' && g.playerRoom));
    $('pause-host-warn')?.classList.toggle('hidden', !(g.coop && g.online?.isHost));
    $('pause').classList.toggle('hidden', !on);
    if (on) $('pause-info').textContent = g.matchInfo();
  }

  showArrange(on) {
    $('arrange-bar')?.classList.toggle('hidden', !on);
  }

  /* ----------------------------- results ----------------------------- */
  showResults(data) {
    $('res-title').textContent = data.title || (data.win ? 'DAWN BREAKS' : 'THE DORM KEEPS YOU');
    $('res-sub').textContent = data.sub || '';
    const recapEl = $('res-recap');
    if (recapEl) {
      recapEl.textContent = data.recap || '';
      recapEl.classList.toggle('hidden', !data.recap);
    }
    $('res-stats').innerHTML = data.stats.map(([a, b]) => `<div class="row"><span>${a}</span><b>${b}</b></div>`).join('');
    $('res-rewards').innerHTML = (data.rewards || []).map((r) => `<span class="reward">${r}</span>`).join('');
    this.shareText = data.share || '';
    const actions = document.querySelector('#results .panel-actions');
    let share = $('btn-share');
    if (!share) {
      share = document.createElement('button');
      share.id = 'btn-share';
      share.className = 'ghost';
      share.textContent = 'COPY RESULT';
      share.addEventListener('click', () => this.copyShare());
      actions?.insertBefore(share, actions.firstChild);
    }
    share.classList.toggle('hidden', !this.shareText);
    this.showScreen('results');
  }

  copyShare() {
    if (!this.shareText) return;
    const done = () => this.game.ui.toast('Result copied.', 'good');
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(this.shareText).then(done).catch(() => {});
    else done();
  }

  /* ------------------------------ info ------------------------------ */
  showInfo(title, html) {
    $('info-title').textContent = title;
    $('info-body').innerHTML = html;
    this.showScreen('info-screen');
  }

  hideInfo() {
    if (this.game.state === 'menu' || !this.game.world) {
      this.showMenu();
    } else {
      this.showScreen(null);
      if (this.game.paused) this.showPause(true);
    }
    this.afterInfo?.();
    this.afterInfo = null;
  }

  /* ------------------------------ online ------------------------------ */
  openOnline() {
    this.game.audio.play('click');
    this.showScreen('online-screen');
    this._onlineSig = '';
    this.renderOnline(true);
  }

  onlineChanged() {
    if (this.currentScreen === 'online-screen') this.renderOnline();
  }

  _onlineMsg(id, text, bad = true) {
    const el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.style.color = bad ? 'var(--blood)' : 'var(--teal)';
  }

  _feedHtml(online) {
    if (!online.feed.length) return '<div class="online-feed"><p class="muted small">Pings between the host and guests show here.</p></div>';
    return `<div class="online-feed"><ul class="online-list">${online.feed.map((ev) => `<li><b>${esc(ev.name)}</b>: ${esc(ev.payload?.text || ev.kind)}</li>`).join('')}</ul></div>`;
  }

  _liveSummaryHtml(room) {
    const st = room?.state || {};
    if (!st || !st.night) {
      if (room?.status === 'ended') return '<p class="muted">Session ended.</p>';
      return '<p class="muted">Waiting for the first live snapshot from the host…</p>';
    }
    const mapName = MAPS.find((m) => m.id === st.mapId)?.name || st.mapId || '';
    const phase = st.phase === 'prep' ? 'Preparation' : st.phase === 'hunt' ? 'Hunt' : 'Night';
    const doorPct = st.door ? Math.max(0, Math.min(100, Math.round((st.door.hp / (st.door.maxHp || 1)) * 100))) : null;
    const rows = [
      ['Dorm', mapName],
      ['Night', st.endless ? `${st.night} (Endless)` : `${st.night} / ${st.maxNights || 1}`],
      ['Phase', phase],
      ['Time left', `${st.timer || 0}s`],
      ['Host health', `${st.hp ?? '?'} / ${st.maxHp ?? '?'}`],
      ['Host cash / scrap / electric', `${st.cash ?? 0} / ${st.scrap ?? 0} / ${st.power ?? 0}`],
      ['Host door', doorPct === null ? 'No room claimed yet' : `${doorPct}% · level ${st.door.level || 1}`],
      ['Monsters killed', st.kills ?? 0],
      ['Link', st.ended ? (st.win ? 'Ended · host won' : 'Ended · host lost') : 'Live']
    ];
    return `<div class="stats-list">${rows.map(([a, b]) => `<div class="row"><span>${a}</span><b>${esc(String(b))}</b></div>`).join('')}</div>`;
  }

  renderOnline(force = false) {
    const online = this.game.online;
    const body = $('online-body');
    if (!online || !body) return;
    const sig = JSON.stringify([
      online.status, online.room?.code, online.room?.status, online.room?.seq, online.room?.state?.at || 0,
      online.you?.role, online.players.map((p) => `${p.name}:${p.role}:${p.online ? 1 : 0}`),
      online.notice, online._closed, online.feed.length, online.inviteCode
    ]);
    if (!force && sig === this._onlineSig) return;
    this._onlineSig = sig;
    const statusEl = $('online-status');
    if (statusEl) {
      statusEl.textContent = online.inRoom
        ? `Room ${online.room.code} · ${online.isHost ? 'you are the host' : `host: ${online.room.hostName}`}`
        : 'Co-op room link, cloud save and Endless / Daily leaderboards. Needs internet; every other mode stays offline.';
    }

    if (online.status === 'closed') {
      body.innerHTML = `<div class="online-card"><h4>SESSION ENDED</h4><p class="muted">${esc(online.notice || 'The room closed.')}</p><div class="panel-actions" style="justify-content:flex-start"><button id="btn-online-ok" class="primary">OK</button></div></div>`;
      $('btn-online-ok')?.addEventListener('click', () => { online.status = 'idle'; online.notice = ''; this.renderOnline(true); });
      return;
    }

    if (online.inRoom && (online.status === 'lobby' || online.status === 'live' || online.status === 'ended')) {
      const room = online.room;
      const mapName = MAPS.find((m) => m.id === room.mapId)?.name || room.mapId;
      const playersHtml = online.players.map((p) => `<li><b>${esc(p.name)}</b> · ${p.role === 'host' ? 'Host' : 'Guest'}${p.online ? '' : ' · offline'}</li>`).join('');
      if (online.status === 'lobby') {
        body.innerHTML = `
          <div class="online-card">
            <h4>ROOM CODE</h4>
            <p class="online-code" id="online-code">${esc(room.code)}</p>
            <p class="muted small">Share this code or invite link. A friend opens PLAY ONLINE → JOIN ROOM. Friends can also join late while the match is running. Dorm: ${esc(mapName)}.</p>
            ${online.isHost ? `<div class="panel-actions" style="justify-content:flex-start"><button id="btn-coop-invite" class="primary">SHARE INVITE</button><button id="btn-coop-copy">COPY CODE</button></div><p class="muted small online-invite-link" id="online-invite-link">${esc(online.inviteLink())}</p>` : ''}
            <h4>PLAYERS (${online.players.length}/4)</h4>
            <ul class="online-list">${playersHtml}</ul>
            ${online.isHost
              ? `<div class="panel-actions" style="justify-content:flex-start"><button id="btn-coop-start" class="primary">${online.guestCount > 0 ? 'START CO-OP MATCH' : 'START MATCH + LIVE LINK'}</button><button id="btn-room-leave" class="danger">CLOSE ROOM</button></div>`
              : `<p class="muted">Waiting for the host to start the match. You will enter the dorm as your own survivor. If you drop, open PLAY ONLINE again to rejoin. You can also join a room that is already running as a drop-in guest.</p><div class="panel-actions" style="justify-content:flex-start"><button id="btn-room-leave" class="ghost">LEAVE ROOM</button></div>`}
            <p class="muted small">${online.guestCount > 0 ? `${online.guestCount} guest${online.guestCount === 1 ? '' : 's'} ready. START CO-OP MATCH puts each guest's own survivor in your dorm. AI fills open spots to 9 survivors. Friends can still join late while the match is running.` : 'No guest yet. Start solo with a live link, or wait for up to 3 friends to join for real co-op. Friends can join late while the match is running. AI fills open spots to 9 survivors.'}</p>
            ${online.notice ? `<p class="online-note">${esc(online.notice)}</p>` : ''}
          </div>
                      ${online.isHost ? `<div class="online-card"><h4>HOW REAL CO-OP WORKS</h4><ul class="online-list"><li>You host the dorm. Up to 3 friends join, each with their own survivor.</li><li>Friends can join late while the match is running as drop-in guests.</li><li>If you leave before the match starts, the next guest becomes host.</li><li>You share one room, one door, cash, scrap and electric.</li><li>Monsters see and attack every survivor.</li><li>Any of you can claim the room, build, upgrade, repair and salvage with the shared cash.</li><li>Guests use the same stick, keys and buttons. USE collects scrap, claims rooms, repairs doors and sleeps. BUILD places structures.</li><li>A downed guest gets back up next to you after 4 s. If you fall, the match ends.</li><li>Guests earn their own XP, achievements and Endless / Daily board rows.</li><li>Guests reconnect to the same room after a short drop or app switch.</li><li>You need internet for co-op. Solo modes stay offline.</li></ul></div>` : ''}`;
        $('btn-room-leave')?.addEventListener('click', async () => { await online.leaveRoom(); this.renderOnline(true); });
        $('btn-coop-invite')?.addEventListener('click', () => this.shareCoopInvite());
        $('btn-coop-copy')?.addEventListener('click', () => this.copyText(room.code, 'Room code copied.'));
        $('btn-coop-start')?.addEventListener('click', async () => {
          const btn = $('btn-coop-start');
          if (btn) btn.disabled = true;
          try {
            await online.setStatus('playing', { startedAt: Date.now(), hostName: online.you?.name });
            const roomMode = room.mode === 'endless' ? 'endless' : 'solo';
            const picked = this.game.save.data.selected.survivor;
            const blocked = !survivorAllowedInMode(picked, roomMode, { coop: true });
            this.game.startMatch({
              mode: roomMode,
              mapId: room.mapId,
              survivorId: blocked ? 'mara' : picked,
              difficulty: this.game.save.settings.difficulty,
              coop: true
            });
            if (blocked) this.toast('Wayne can only play Solo or Endless runs. Co-op uses Mara.', 'bad');
            const guestCount = online.guestCount;
            this.toast(guestCount > 0 ? `Co-op live · room ${room.code}` : `Live link on · room ${room.code}`, 'good');
          } catch (err) {
            this._onlineMsg('online-msg', err.message || 'Could not start the match.');
            if (btn) btn.disabled = false;
          }
        });
        return;
      }
      if (online.isHost && online.status === 'ended') {
        body.innerHTML = `<div class="online-card"><h4>SESSION ENDED</h4><p class="muted">The co-op match is over. Close the room to let guests go.</p><div class="panel-actions" style="justify-content:flex-start"><button id="btn-room-leave" class="primary">CLOSE ROOM</button></div></div>`;
        $('btn-room-leave')?.addEventListener('click', async () => { await online.leaveRoom(); this.renderOnline(true); });
        return;
      }
      if (!online.isHost) {
        const ended = online.status === 'ended';
        const joining = !ended && room.state?.v >= 2;
        body.innerHTML = `<div class="online-card"><h4>${ended ? 'SESSION ENDED' : joining ? `JOINING CO-OP · ${esc(room.code)}` : `WAITING FOR HOST · ${esc(room.code)}`}</h4>          <p class="muted small">${ended ? 'The host finished the match.' : joining ? 'Entering the host\'s dorm as your own survivor…' : `${esc(room.hostName)} is in the lobby. The match starts when the host presses START CO-OP MATCH. You can join a running room with the code as a drop-in guest.`}</p><div id="online-live">${this._liveSummaryHtml(room)}</div>${ended || joining ? '' : `<div class="panel-actions" style="justify-content:flex-start"><button id="btn-coop-cheer" class="primary">CHEER</button><button id="btn-coop-help" class="danger">SEND HELP PING</button></div>`}<p class="online-note" id="online-msg"></p><div id="online-feed">${this._feedHtml(online)}</div><div class="panel-actions" style="justify-content:flex-start"><button id="btn-room-leave" class="ghost">LEAVE ROOM</button></div></div>`;
        $('btn-coop-cheer')?.addEventListener('click', async () => {
          try { await online.sendEvent('ping', { text: 'Cheer! You can do it!' }); } catch (err) { this._onlineMsg('online-msg', err.message); }
        });
        $('btn-coop-help')?.addEventListener('click', async () => {
          try { await online.sendEvent('msg', { text: 'Help! Monsters at the door!' }); } catch (err) { this._onlineMsg('online-msg', err.message); }
        });
        $('btn-room-leave')?.addEventListener('click', async () => { await online.leaveRoom(); this.renderOnline(true); });
        return;
      }
    }

    const selMap = this.selection.map || 'blackwood';
    body.innerHTML = `
      <div class="online-grid">
        <div class="online-card">
          <h4>CO-OP ROOM</h4>
          <label class="online-label" for="online-name">YOUR NAME</label>
          <input id="online-name" class="online-input" maxlength="24" value="${esc(online.name || '')}" placeholder="Survivor" autocomplete="off" />
          <label class="online-label" for="online-map">DORM FOR YOUR ROOM</label>
          <select id="online-map" class="online-input">${MAPS.map((m) => `<option value="${esc(m.id)}" ${m.id === selMap ? 'selected' : ''}>${esc(m.name)} (${m.nights} nights)</option>`).join('')}</select>
          <div class="panel-actions" style="justify-content:flex-start"><button id="btn-online-host" class="primary">HOST CO-OP ROOM</button></div>
          <label class="online-label" for="online-code-input">JOIN WITH ROOM CODE</label>
          <div class="online-join"><input id="online-code-input" class="online-input online-code-input" maxlength="6" value="${esc(online.inviteCode || '')}" placeholder="ABC123" autocomplete="off" autocapitalize="characters" /><button id="btn-online-join">JOIN ROOM</button></div>
          ${online.inviteCode ? '<p class="muted small">Invite code loaded. Check your name, then press JOIN ROOM.</p>' : ''}
          <p class="muted small">You can join a room that is still running with the code as a drop-in guest.</p>
          <p class="online-note" id="online-msg">${esc(online.notice || '')}</p>
        </div>
        <div class="online-card">
          <h4>CLOUD SAVE</h4>
          <p class="muted small">Keep a copy of this profile on the server. It belongs to this device's backup code. Local save still works offline.</p>
          <div class="panel-actions" style="justify-content:flex-start"><button id="btn-cloud-upload">UPLOAD SAVE</button><button id="btn-cloud-download">DOWNLOAD SAVE</button></div>
          <div class="panel-actions" style="justify-content:flex-start"><button id="btn-cloud-backup">SHOW BACKUP CODE</button></div>
          <div id="cloud-backup" class="online-backup hidden">
            <label class="online-label" for="cloud-backup-code">BACKUP CODE · KEEP IT PRIVATE</label>
            <div class="online-join"><input id="cloud-backup-code" class="online-input" readonly value="${esc(online.backupCode?.() || '')}" /><button id="btn-cloud-copy-code">COPY</button></div>
            <p class="muted small">Type this code on another device to restore the cloud save. Anyone with the code can open it.</p>
          </div>
          <label class="online-label" for="cloud-restore-input">RESTORE WITH BACKUP CODE</label>
          <div class="online-join"><input id="cloud-restore-input" class="online-input" placeholder="hh-…" autocomplete="off" autocapitalize="none" spellcheck="false" /><button id="btn-cloud-restore">RESTORE</button></div>
          <p class="online-note" id="cloud-msg"></p>
          <h4>LEADERBOARDS</h4>
          <label class="online-label" for="online-board-filter">SURVIVOR GROUP</label>
          <select id="online-board-filter" class="online-input">
            <option value="standard" ${this.boardFilter === 'standard' ? 'selected' : ''}>Standard survivors</option>
            <option value="shawn" ${this.boardFilter === 'shawn' ? 'selected' : ''}>Shawn</option>
            <option value="tiff" ${this.boardFilter === 'tiff' ? 'selected' : ''}>Tiff</option>
            <option value="jess" ${this.boardFilter === 'jess' ? 'selected' : ''}>Jess</option>
            <option value="wayne" ${this.boardFilter === 'wayne' ? 'selected' : ''}>Wayne</option>
            <option value="all" ${this.boardFilter === 'all' ? 'selected' : ''}>All survivors</option>
          </select>
          <p class="muted small">Each survivor group has its own top 10, so strong survivors do not fill the standard board.</p>
          <div class="panel-actions" style="justify-content:flex-start"><button id="btn-board-endless" class="primary">ENDLESS</button><button id="btn-board-daily">DAILY RUN</button></div>
          <div id="online-board" class="online-board"><p class="muted small">Pick a board to load the top 10 runs.</p></div>
        </div>
      </div>`;
    const readName = () => {
      const name = online.setPlayerName($('online-name')?.value || '');
      const s = this.game.save;
      if (s.data.profile.name !== name) { s.data.profile.name = name; s.save(); }
      return name;
    };
    $('btn-online-host')?.addEventListener('click', async () => {
      const btn = $('btn-online-host');
      if (btn) btn.disabled = true;
      try {
        readName();
        await online.createRoom({ mapId: $('online-map')?.value || 'blackwood', mode: 'solo' });
        this.renderOnline(true);
      } catch (err) {
        online.notice = err.message || 'Could not create the room.';
        this._onlineMsg('online-msg', online.notice);
        if (btn) btn.disabled = false;
      }
    });
    $('btn-online-join')?.addEventListener('click', async () => {
      const btn = $('btn-online-join');
      if (btn) btn.disabled = true;
      try {
        readName();
        await online.joinRoom($('online-code-input')?.value || '');
        this.renderOnline(true);
      } catch (err) {
        online.notice = err.message || 'Could not join the room.';
        this._onlineMsg('online-msg', online.notice);
        if (btn) btn.disabled = false;
      }
    });
    $('btn-cloud-upload')?.addEventListener('click', async () => {
      this._onlineMsg('cloud-msg', 'Uploading…', false);
      try {
        const s = this.game.save;
        s.save();
        const res = await online.uploadSave(s.data);
        this._onlineMsg('cloud-msg', `Cloud save stored (${Math.round((res.bytes || 0) / 1024)} KB).`, false);
      } catch (err) { this._onlineMsg('cloud-msg', err.message || 'Upload failed.'); }
    });
    $('btn-cloud-download')?.addEventListener('click', async () => {
      this._onlineMsg('cloud-msg', 'Checking the cloud…', false);
      try {
        const save = await online.downloadSave();
        if (!save || !save.profile) { this._onlineMsg('cloud-msg', 'No cloud save for this device yet. Upload one first.'); return; }
        this.game.save.importJSON(JSON.stringify(save.profile));
        this.refreshMenuProfile();
        this._onlineMsg('cloud-msg', `Cloud save loaded (saved ${new Date(save.updatedAt).toLocaleString()}).`, false);
      } catch (err) { this._onlineMsg('cloud-msg', err.message || 'Download failed.'); }
    });
    $('btn-cloud-backup')?.addEventListener('click', () => {
      const box = $('cloud-backup');
      if (!box) return;
      box.classList.toggle('hidden');
      const codeEl = $('cloud-backup-code');
      if (codeEl) codeEl.value = online.backupCode();
      if (!box.classList.contains('hidden')) this._onlineMsg('cloud-msg', 'Backup code shown. Keep it private.', false);
    });
    $('btn-cloud-copy-code')?.addEventListener('click', () => this.copyText(online.backupCode(), 'Backup code copied. Keep it private.'));
    $('btn-cloud-restore')?.addEventListener('click', async () => {
      this._onlineMsg('cloud-msg', 'Looking up that backup code…', false);
      try {
        const code = $('cloud-restore-input')?.value || '';
        const res = await online.restoreSaveWithCode(code);
        this.game.save.importJSON(JSON.stringify(res.save.profile));
        online.setPlayerName(res.save.profile?.profile?.name || online.name || 'Survivor');
        const backupEl = $('cloud-backup-code');
        if (backupEl) backupEl.value = online.backupCode();
        if ($('cloud-restore-input')) $('cloud-restore-input').value = '';
        this.refreshMenuProfile();
        this._onlineMsg('cloud-msg', `Save restored (saved ${new Date(res.save.updatedAt).toLocaleString()}). This device now uses that backup code.`, false);
      } catch (err) { this._onlineMsg('cloud-msg', err.message || 'Restore failed.'); }
    });
    $('btn-board-endless')?.addEventListener('click', () => this.loadOnlineBoard('endless', this.boardFilter));
    $('btn-board-daily')?.addEventListener('click', () => this.loadOnlineBoard('daily', this.boardFilter));
    $('online-board-filter')?.addEventListener('change', (e) => {
      this.boardFilter = e.target.value || 'standard';
      this.loadOnlineBoard(this.board, this.boardFilter);
    });
  }

  /** Copy text with a fallback that also works in older Android WebViews. */
  async copyText(text, okMsg = 'Copied.') {
    const value = String(text || '');
    if (!value) return false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        this.toast(okMsg, 'good');
        return true;
      }
    } catch { /* try the textarea fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) { this.toast(okMsg, 'good'); return true; }
    } catch { /* show one clear error below */ }
    this.toast('Could not copy. Select the text by hand.', 'bad');
    return false;
  }

  /** Open the Android share sheet when the browser has it, else copy the invite. */
  async shareCoopInvite() {
    const online = this.game.online;
    const code = online?.room?.code;
    if (!code) return;
    const link = online.inviteLink();
    const text = `Join my Haunte Hall co-op room ${code}: ${link}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Haunte Hall co-op', text, url: link });
        this.toast('Invite shared.', 'good');
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    await this.copyText(text, 'Invite copied. Send it to a friend.');
  }

  async loadOnlineBoard(board = 'endless', filter = 'standard') {
    const box = $('online-board');
    this.board = board === 'daily' ? 'daily' : 'endless';
    this.boardFilter = filter || 'standard';
    const filterEl = $('online-board-filter');
    if (filterEl) filterEl.value = this.boardFilter;
    $('btn-board-endless')?.classList.toggle('primary', this.board === 'endless');
    $('btn-board-daily')?.classList.toggle('primary', this.board === 'daily');
    if (box) box.innerHTML = '<p class="muted small">Loading board…</p>';
    try {
      const runs = await this.game.online.fetchBoard(this.board, this.boardFilter);
      if (!box) return;
      box.innerHTML = runs.length
        ? `<ol>${runs.map((r) => {
          const mapName = MAPS.find((m) => m.id === r.mapId)?.name || r.mapId || '';
          const survivorName = SURVIVORS.find((s) => s.id === r.survivorId)?.name || r.survivorId || '';
          return `<li><b>${esc(r.name)}</b> · ${r.score} night${r.score === 1 ? '' : 's'} <small>${esc(survivorName)}${survivorName && mapName ? ' · ' : ''}${esc(mapName)}</small></li>`;
        }).join('')}</ol>`
        : '<p class="muted small">No runs in this group yet. Finish an Endless or Daily Run to post one.</p>';
    } catch (err) {
      if (box) box.innerHTML = `<p class="online-note">${esc(err.message || 'Could not load the board.')}</p>`;
    }
  }

  openProfile() {
    const s = this.game.save;
    const st = s.stats;
    const next = s.xpToNext();
    const achCount = Object.keys(s.achievements).length;
    this.showInfo('PROFILE', `
      <div class="stats-list">
        <div class="row"><span>Level</span><b>${s.level} / 100</b></div>
        <div class="row"><span>Experience</span><b>${s.xp} XP</b></div>
        <div class="row"><span>To next level</span><b>${next ? `${next} XP` : 'MAX'}</b></div>
        <div class="row"><span>Matches</span><b>${st.matches || 0}</b></div>
        <div class="row"><span>Survivor wins</span><b>${st.wins || 0}</b></div>
        <div class="row"><span>Monster wins</span><b>${st.monsterWins || 0}</b></div>
        <div class="row"><span>Nights survived</span><b>${st.nights || 0}</b></div>
        <div class="row"><span>Monsters killed</span><b>${st.kills || 0}</b></div>
        <div class="row"><span>Structures built</span><b>${st.built || 0}</b></div>
        <div class="row"><span>Scrap collected</span><b>${st.scraps || 0}</b></div>
        <div class="row"><span>Achievements</span><b>${achCount} / ${ACHIEVEMENTS.length}</b></div>
        <div class="row"><span>Cloud save</span><b>PLAY ONLINE → CLOUD SAVE</b></div>
        <div class="row"><span>Version</span><b>${APP_VERSION}</b></div>
      </div>
      <h4>LAST RUNS</h4>
      <div class="stats-list">
        ${(s.data.reports || []).slice(-5).reverse().map((r) => `<div class="row"><span>${r.map} · ${r.monster ? 'Monster' : 'Survivor'}${r.cause ? ` · ${CAUSE_LABEL[r.cause] || r.cause}` : ''}</span><b>${r.nights} nights · ${r.kills} kills</b></div>`).join('') || '<div class="row"><span>No runs yet</span><b>—</b></div>'}
      </div>
      <h4>SAVE DATA</h4>
      <div class="panel-actions" style="justify-content:flex-start">
        <button id="btn-export-save">EXPORT SAVE</button>
        <button id="btn-import-save">IMPORT SAVE</button>
        <input type="file" id="import-save-file" accept="application/json" hidden>
      </div>
      <h4>ERROR LOG</h4>
      <p class="small">${this.game.errorCount ? `${this.game.errorCount} error${this.game.errorCount === 1 ? '' : 's'} saved on this device. It is only sent if you choose to include it in feedback.` : 'No errors saved. The game keeps a short log on this device only.'}</p>
      <div class="panel-actions" style="justify-content:flex-start">
        <button id="btn-copy-errors">COPY ERROR REPORT</button>
        <button id="btn-clear-errors" ${this.game.errorCount ? '' : 'disabled'}>CLEAR LOG</button>
        <a class="small" href="${appUrl('privacy.html')}" target="_blank" rel="noopener" style="align-self:center;color:#c9b586">Privacy policy</a>
      </div>
      <p class="small">The error report holds the app version, your device type, game state and the last errors. It is copied to your clipboard so you can paste it in a bug report. Nothing is sent automatically.</p>
      <h4>SEND FEEDBACK</h4>
      <div class="feedback-box">
        <select id="feedback-kind" class="online-input">
          <option value="bug">Bug report</option>
          <option value="idea">Idea</option>
          <option value="other">Other</option>
        </select>
        <textarea id="feedback-text" class="online-input feedback-text" maxlength="1500" placeholder="Tell me what happened or what would make the game better."></textarea>
        <label class="muted"><input type="checkbox" id="feedback-details" checked> Include error log and game details</label>
        <div class="panel-actions" style="justify-content:flex-start;margin-top:4px"><button id="btn-send-feedback">SEND FEEDBACK</button></div>
        <p class="small">Feedback is only sent when you press the button. The checkbox controls extra details. Uncheck it to send just your message.</p>
        <p class="online-note" id="feedback-msg"></p>
      </div>
      <h4>UNLOCKS</h4>
      <p>Levels unlock survivors and monsters. Each new survivor has a small perk; each monster changes how the hunt works. Permanent upgrades never grant raw power over new players.</p>`);
    $('btn-export-save')?.addEventListener('click', () => {
      const blob = new Blob([s.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'hauntehall-save.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    $('btn-import-save')?.addEventListener('click', () => $('import-save-file')?.click());
    $('btn-copy-errors')?.addEventListener('click', () => this.copyErrorReport());
    $('btn-clear-errors')?.addEventListener('click', () => {
      this.game.clearErrors();
      this.openProfile();
    });
    $('btn-send-feedback')?.addEventListener('click', async () => {
      const btn = $('btn-send-feedback');
      const text = String($('feedback-text')?.value || '').trim();
      const kind = $('feedback-kind')?.value || 'other';
      const includeDetails = Boolean($('feedback-details')?.checked);
      if (text.length < 3) {
        this._onlineMsg('feedback-msg', 'Write a few words first.', true);
        return;
      }
      if (!this.game.online?.sendFeedback) {
        this._onlineMsg('feedback-msg', 'Feedback needs the online API. Try again when you are online.', true);
        return;
      }
      if (btn) btn.disabled = true;
      this._onlineMsg('feedback-msg', 'Sending…', false);
      const native = Boolean(window.Capacitor?.isNativePlatform?.());
      const details = includeDetails ? {
        errorReport: this.errorReportText(),
        screen: this.currentScreen,
        quality: s.settings.quality,
        level: s.level,
        stats: {
          matches: s.stats.matches || 0,
          wins: s.stats.wins || 0,
          losses: s.stats.losses || 0
        }
      } : {};
      try {
        await this.game.online.sendFeedback({
          kind,
          text,
          name: s.data.profile?.name || 'Survivor',
          details,
          appVersion: APP_VERSION,
          platform: native ? 'android' : 'web'
        });
        if ($('feedback-text')) $('feedback-text').value = '';
        this._onlineMsg('feedback-msg', 'Feedback sent. Thank you.', false);
      } catch (err) {
        this._onlineMsg('feedback-msg', err.message || 'Could not send feedback. Try again later.', true);
      } finally {
        if (btn) btn.disabled = false;
      }
    });
    $('import-save-file')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          s.importJSON(String(reader.result));
          location.reload();
        } catch {
          this.toast('That save file is not valid.', 'bad');
        }
      };
      reader.readAsText(file);
    });
  }

  /** Plain-text report for testers. It stays on the device until the player pastes it somewhere. */
  errorReportText() {
    const g = this.game;
    let platform = 'unknown';
    try {
      platform = window.Capacitor?.isNativePlatform?.() ? `Android app ${APP_VERSION}` : navigator.userAgent;
    } catch { /* keep unknown */ }
    const errs = getErrors();
    const lines = [
      `HAUNTE HALL ${APP_VERSION}`,
      `Platform: ${platform}`,
      `Screen: ${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio || 1}x`,
      `State: ${g.state || '?'}${g.mode ? ` / ${g.mode}` : ''}${g.paused ? ' (paused)' : ''}`,
      `Quality: ${g.save?.settings?.quality || '?'}`,
      `Online: ${navigator.onLine ? 'yes' : 'no'}`,
      `Save: level ${g.save?.level ?? '?'}, errors ${errs.length}`,
      'Errors:'
    ];
    if (!errs.length) lines.push('- none');
    for (const e of errs) {
      const when = new Date(e.t || Date.now()).toISOString();
      const where = e.stack ? ` | ${String(e.stack).split('\n')[1]?.trim() || ''}` : '';
      lines.push(`- [${when}] ${e.kind}: ${e.msg}${where}`);
    }
    return lines.join('\n');
  }

  copyErrorReport() {
    const text = this.errorReportText();
    const done = () => this.toast('Error report copied. Paste it in your bug report.', 'good');
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (ok) done();
        else this.toast('Could not copy the error report.', 'bad');
      } catch {
        this.toast('Could not copy the error report.', 'bad');
      }
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done).catch(fallback);
    else fallback();
  }

  openAchievements() {
    const list = this.game.save.achievementList();
    const html = list.map((a) => `<div class="achievement ${a.unlocked ? 'done' : ''}"><b>${a.name}</b> — ${a.desc} <span class="muted">${a.unlocked ? '✓' : ''}</span></div>`).join('');
    this.showInfo('ACHIEVEMENTS', html + `<p class="small">${list.filter((a) => a.unlocked).length} of ${list.length} complete. Achievements give XP and unlocks, not combat power.</p>`);
  }

  openHelp() {
    this.showInfo('HOW TO PLAY', `
      <h4>THE NIGHT</h4>
      <p>Find an empty bedroom, stand inside and press USE to claim it. Build a bed, sleep to earn cash, and spend it on doors, turrets, traps and power before midnight. Monsters hunt sound and sight. They must break your door before they can reach you.</p>
      <h4>THE FOUR DORMS</h4>
      <p><b>Blackwood Dormitory</b> has one long central hall. <b>Hollow Creek Hospital</b> has small wards and back halls behind them, so monsters can circle around. <b>Ashwood Academy</b> has two wings split by a middle hall, with back halls north and south and many large rooms. <b>Mourning Chapel</b> is a stone wing with tight cells, a ring of back halls and five nights. Its quiet floors carry every footstep, and The Warden walks its cloister.</p>
      <h4>CONTROLS</h4>
      <p><b>Move</b> left stick or WASD · <b>Use / claim / sleep / collect</b> E · <b>Attack</b> Space · <b>Build</b> B · <b>Hide</b> H · <b>Evolve (monster)</b> M · <b>Camera</b> drag · <b>Zoom</b> pinch or wheel · <b>Pause</b> Esc · <b>Change song</b> PREV / NEXT on the main menu or in SETTINGS.</p>
      <h4>RESOURCES</h4>
      <p>Cash buys structures, turret upgrades and door upgrades up to level 6. Beds pay cash when you sleep. Ores pay cash every second, but they cost electric. Gold Ore also pays 1 gold/s. Generators give scrap and electric only. Each upgrade doubles both outputs. Scrap is only for repairing equipment and Repair Station upgrades. The Repair Station heals your door while monsters hit it, and it repairs damaged structures. Each upgrade heals more and repairs faster. Electric runs turrets, missile batteries and traps. Door upgrades past level 6 cost gold and electric. The Missile Battery costs more than a turret but fires rockets with splash damage. Research unlocks technologies at a research station. Gold Ore upgrades double its cash and gold output each level. Resources cap at 999t.</p>
      <h4>ROOMS</h4>
      <p>Bedrooms come in different sizes. The smallest room has 10 build spots. The biggest room has 16 build spots. Expansion Gear costs 10000 cash and makes your room physically twice as deep with 2× build spots (for example 12 becomes 24); one per room. The walls move outward, so the new slots have the same clean spacing as the old ones. Each door upgrade adds health; levels 1–6 cost cash, then gold and electric. Upgrades have no cap, and each level costs twice as much as the last. Turrets and missile batteries fire through walls. Each upgrade adds range as well as damage and fire rate. Tap a turret or choose one in BUILD to see its range circle. Press PAUSE, then REARRANGE ROOM, to move your built structures to other free slots while the game stays paused.</p>
      <h4>MONSTER MODE</h4>
      <p>You are the creature. Survivors barricade themselves in bedrooms. Break doors, smash equipment and kill survivors to earn blood. A broken door or smashed structure gives good blood; a dead survivor gives a lot more. Press EVOLVE (M) to spend blood on mutations. Chains: Thick Hide → Tank (+strength and health), Shade → Shadow (cameras and alarms cannot see you, turrets still target you), Soft Step → Mimic (DISGUISE as a survivor; ATK drops the disguise and you can only attack as a monster), Frenzy → Infiltrator (CLONES: fake clones attack a door with you), Whet → Reaver (+damage and faster attacks). Each finished chain can be upgraded again and again while you have blood. Turrets hurt you. Retreat to heal.</p>
      <h4>DIFFICULTY AND HAUNT LIST</h4>
      <p>Choose Story, Standard or Hard on the dorm screen. The Haunt List on the main menu holds fixed challenges that change the rules. A new monster player gets a short first-hunt guide. AI hunters grow stronger each night and get a small boost from your built upgrades, but their health, speed and damage all have caps so they stay beatable.</p>
      <h4>SOUND IS DANGER</h4>
      <p>Running, building, turrets and doors make noise. A monster that hears you will walk to the exact spot it heard. It remembers where it last saw you. Monsters also learn your defenses: they prefer weak doors and weak rooms, back off from defended doors that hurt them, and smash structures after they get inside.</p>
      <h4>WAYNE</h4>
      <p>Wayne is a level 1 survivor for Solo Survival and Endless Run only. His card shows only his curses: louder footsteps and only 1 health. He cannot join co-op or monster mode, and AI survivors never play as him.</p>
      <h4>SHAWN, TIFF AND JESS</h4>
      <p>Shawn earns 2× cash, scrap, electric, gold and research. Tiff deals 2× damage with melee attacks, turrets, missiles, the Impaler, electric traps and Impaler bleed. Jess gets a 300 health shield over her door when she claims a room. Monsters must break the shield before the door takes any damage. The shield does not come back after it breaks.</p>`);
  }

  openScenarios() {
    const done = this.game.save.data.challenges || {};
    const cards = SCENARIOS.map((sc) => {
      const map = MAPS.find((m) => m.id === sc.mapId);
      const rec = done[sc.id];
      const status = rec?.done ? 'CLEARED' : rec?.best ? `BEST ${rec.best}` : 'NOT CLEARED';
      return `<div class="scenario">
        <div class="scenario-head"><b>${sc.name}</b><span class="chip">${status}</span></div>
        <p class="small">${sc.desc}</p>
        <p class="muted small">${map?.name || ''} · ${sc.mode === 'monster' ? 'Monster mode' : `${sc.nights || map?.nights || 4} nights · Survivor`}</p>
        <button class="primary" data-scenario="${sc.id}">START</button>
      </div>`;
    }).join('');
    this.showInfo('HAUNT LIST', `
      <p>Fixed challenges made from the same dorms, monsters and modifiers. Each one changes how you must play.</p>
      <div class="scenario-grid">${cards}</div>`);
    document.querySelectorAll('[data-scenario]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.game.audio.play('click');
        this.game.startScenario(btn.dataset.scenario);
      });
    });
  }

  openSettings() {
    const s = this.game.save.settings;
    const keyLabel = (code) => code === 'Space' ? 'SPACE' : code === 'Escape' ? 'ESC' : String(code).replace('Key', '').replace('Digit', '');
    this.afterInfo = () => this.game.applySettings();
    const quality = ['low', 'medium', 'high'].map((q) => `<button data-quality="${q}" class="${s.quality === q ? 'primary' : ''}">${q.toUpperCase()}</button>`).join('');
    this.showInfo('SETTINGS', `
      <h4>GRAPHICS</h4>
      <div class="panel-actions" style="margin-top:6px;justify-content:flex-start">${quality}</div>
      <p class="small">Pixel ratio and shadows change at once. Light density changes on the next match.</p>
      <h4>AUDIO</h4>
      <label class="muted">Music <input type="range" id="set-music" min="0" max="1" step="0.05" value="${s.music}"></label>
      <label class="muted">Effects <input type="range" id="set-sfx" min="0" max="1" step="0.05" value="${s.sfx}"></label>
      <div class="track-row">
        <button id="set-prev" title="Previous song" aria-label="Previous song">‹ PREV</button>
        <span class="track-now"><small>NOW PLAYING</small><b id="set-track-title" data-track-title>${esc(this.game.audio.currentTrackTitle || '—')}</b></span>
        <button id="set-next" title="Next song" aria-label="Next song">NEXT ›</button>
      </div>
      <p class="small">Use PREV and NEXT to change the song. When a song ends, the next song in the playlist plays.</p>
      <h4>DISPLAY</h4>
      <label class="muted"><input type="checkbox" id="set-fps" ${s.showFps ? 'checked' : ''}> Show FPS and hints</label>
      <label class="muted"><input type="checkbox" id="set-haptics" ${s.haptics ? 'checked' : ''}> Haptics on damage</label>
      <h4>CONTROLS</h4>
      <div class="panel-actions" style="flex-wrap:wrap;justify-content:flex-start">
        ${Object.entries(s.keys || {}).map(([a, k]) => `<button class="keybind" data-bind="${a}">${a.toUpperCase()} · ${keyLabel(k)}</button>`).join('')}
      </div>
      <p class="small">Click a binding, then press a key. Gamepad: left stick, A attack, X use, B build, Y hide, Start pause.</p>
      <label class="muted"><input type="checkbox" id="set-controller" ${s.controller !== false ? 'checked' : ''}> Gamepad support</label>
      <h4>ACCESSIBILITY</h4>
      <label class="muted"><input type="checkbox" id="set-captions" ${s.captions ? 'checked' : ''}> Sound captions</label>
      <label class="muted"><input type="checkbox" id="set-left" ${s.leftHanded ? 'checked' : ''}> Left-handed controls</label>
      <label class="muted"><input type="checkbox" id="set-big" ${s.bigHud ? 'checked' : ''}> Larger buttons</label>
      <label class="muted"><input type="checkbox" id="set-motion" ${s.reduceMotion ? 'checked' : ''}> Reduce motion and camera shake</label>
      <h4>PRIVACY</h4>
      <label class="muted"><input type="checkbox" id="set-usage" ${s.usageStats ? 'checked' : ''}> Share anonymous usage data (app opens, runs, wins, losses, nights and app version)</label>
      <p class="small">Off by default. No name, email or location. Only sent when you turn this on.</p>
      <h4>SAVE</h4>
      <p class="small">Local save: active, checked on load, and kept with a backup copy. Cloud save: optional, in PLAY ONLINE → CLOUD SAVE. You can restore it on another device with your backup code. Bad saves are backed up and rebuilt.${this.game.save.saveFailed ? ' Storage is full. Export your save from Profile.' : ''}</p>
      ${this.game.save.restoredFromBackup ? '<p class="small" style="color:#e8a743">The main save was bad. The backup copy was restored.</p>' : ''}`);
    document.querySelectorAll('[data-quality]').forEach((b) => {
      b.addEventListener('click', () => {
        this.game.save.setSetting('quality', b.dataset.quality);
        this.game.applySettings();
        this.openSettings();
      });
    });
    for (const [id, step] of [['set-prev', -1], ['set-next', 1]]) {
      $(id)?.addEventListener('click', () => this.skipSong(step));
    }
    $('set-music')?.addEventListener('input', (e) => {
      this.game.save.setSetting('music', Number(e.target.value));
      this.game.audio.setMusicVolume(Number(e.target.value));
    });
    $('set-sfx')?.addEventListener('input', (e) => {
      this.game.save.setSetting('sfx', Number(e.target.value));
      this.game.audio.setSfxVolume(Number(e.target.value));
    });
    $('set-fps')?.addEventListener('change', (e) => this.game.save.setSetting('showFps', e.target.checked));
    $('set-haptics')?.addEventListener('change', (e) => this.game.save.setSetting('haptics', e.target.checked));
    for (const [id, key] of [['set-captions', 'captions'], ['set-left', 'leftHanded'], ['set-big', 'bigHud'], ['set-controller', 'controller'], ['set-motion', 'reduceMotion']]) {
      $(id)?.addEventListener('change', (e) => {
        this.game.save.setSetting(key, e.target.checked);
        this.game.applySettings();
      });
    }
    $('set-usage')?.addEventListener('change', (e) => {
      this.game.save.setSetting('usageStats', e.target.checked);
      this.game.save.save();
      if (e.target.checked) this.game.telemetry?.flush?.();
    });
    document.querySelectorAll('[data-bind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.bind;
        btn.textContent = 'PRESS A KEY...';
        const grab = (e) => {
          e.preventDefault();
          if (e.code === 'Escape' && action !== 'pause') return;
          s.keys[action] = e.code;
          this.game.save.markDirty();
          this.game.save.save();
          this.game.input.keys = s.keys;
          this.openSettings();
        };
        window.addEventListener('keydown', grab, { once: true });
      });
    });
  }

  showLoading(show, text = 'Waking the dorm…') {
    $('loading').classList.toggle('hidden', !show);
    if (text) $('loading-text').textContent = text;
    if (show) $('load-fill').style.width = '0%';
  }

  setLoadingProgress(pct) {
    $('load-fill').style.width = `${clamp(pct, 0, 100)}%`;
  }

  hideAllOverlays() {
    this.buildPanel.classList.add('hidden');
    this.structPanel.classList.add('hidden');
    $('pause').classList.add('hidden');
    $('arrange-bar')?.classList.add('hidden');
    this.hideMutation();
    this.prompt(null);
    this.warning(false);
  }
}
