/**
 * UI.js — menus, HUD, build shop, structure panel, minimap, results.
 * DOM based so it stays sharp on Android and costs no draw calls.
 */
import { SURVIVORS, MONSTERS, MAPS, STRUCTURES, BUILD_ORDER, BUILD_CATEGORIES, buildCategory, doorUpgradeCost, doorTierName, ABILITIES, ACHIEVEMENTS, ROOM_TRAITS, DIFFICULTIES, SCENARIOS, MUTATION_CHAINS, survivorAllowedInMode, MELEE_WEAPONS, GUNS, ARMOR_KITS, ALL_PLAYER_WEAPONS, isTurretKind, isTrapKind, tierPerkInfo } from '../data/content.js';
import { SKILL_BRANCHES, SKILL_COST, SKILL_SLOTS, SKILL_TOTAL_SLOTS, SKILL_KEEP_PRESTIGE, SURVIVOR_ABILITY_INFO, SURVIVOR_ABILITY_IDS } from '../core/SkillTree.js';
import {
  PRESTIGE_COST, PRESTIGE_ABILITY_MAX, PRESTIGE_MYTHIC_SETS, PRESTIGE_REWARD_CAP, prestigeLevel, prestigeShopMult,
  prestigeCharMult, prestigeMoneyMult, prestigeDurationMult, prestigeCooldownMult, abilityUpgradeLevel,
  prestigeUpgradeCost, mythicSetForPrestige
} from '../core/Prestige.js';
import { SHOP_CATEGORIES, SHOP_ITEMS, SHOP_BY_ID, RESEARCH_PER_ECHO, ARMORY_GUN_LEVEL, HELPER_GUNS, armoryGunFor, shopImageFor } from '../core/Shop.js';
import { TILE } from '../core/Assets.js';
import { badgeList, BADGE_COUNT } from '../core/Badges.js';
import { clamp, fmt, doublingCost, addCosts, rateText, toBig, bigToPlain } from '../core/utils.js';
import { getErrors } from '../core/ErrorLog.js';
import { appUrl } from '../core/paths.js';
import { checkForUpdate, getNativeUpdater, resolveUpdateParts, reloadWebUpdate } from '../core/Updater.js';
import { HORDE_MODE_DESC } from '../data/horde.js';
import { ACADEMY_UPGRADES, ACADEMY_BY_ID, ACADEMY_KEEP_PRESTIGE, RESEARCH_FULL_KEEP_PRESTIGE, runResearchKeep, academyLevel, academyUpgradeInfo, academyCharacterStats } from '../data/academy.js';
import { GLADIATOR_VARIANTS, GLADIATOR_STRUCTURES, gladiatorRoomDef, gladiatorRoomCost, gladiatorStructureLock } from '../data/gladiator.js';
import { storyContinueInfo, defaultStorySave, storyDifficultyId } from '../data/story.js';
import { installStoryUI, refreshStoryHud, handleStoryActionClick } from './StoryUI.js';
import { installExpansionUI, refreshExpansionHud } from './ExpansionUI.js';
import { installChapter6UI } from './Chapter6UI.js';
import { selectedTitle, titleDisplayName, difficultyUnlocked, loreUnlockedByStory } from '../core/Expansion.js';
import { renderLeaderboard, leaderboardSig } from './LeaderboardUI.js';
import { multiplierSummaryText, multiplierLabel, MAX_PRODUCTION_DOUBLERS } from '../core/Multipliers.js';
import { Big, formatBig, formatBigExactWords } from '../core/BigNum.js';
import { localBoardTop, localBoardOverall } from '../core/LocalLeaderboard.js';
import {
  ASTRA_TREES, ASTRA_BY_ID, ASTRA_CURRENCY_PER_POINT, ASTRA_CURRENCY_PER_POINT_TEXT, ASTRA_TIER_COSTS,
  astraPointsBig as astraPointsOf, astraKillsBig as astraKillsOf, astraStatus as astraStatusOf,
  astraCostBig, astraPointsForCurrency
} from '../core/Astra.js';

/** Illustrated SVG icons for the skill-tree branches (graphics only). */
const SKILL_GLYPH = {
  vitality: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  endurance: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z"/></svg>',
  strength: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3 21 3 21 10 17 6 8 15 6 13 15 4zM4 20l4-4M3 17l4 4"/></svg>',
  agility: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 15 9M12 5h7v7M4 9h5M3 14h4"/></svg>',
  fortification: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3zM12 7v10"/></svg>',
  turrets: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M12 12l5-5"/></svg>',
  traps: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c2 4 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-8z"/></svg>',
  security: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  industry: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7v10M9.5 9.5h5M9.5 14.5h5"/></svg>',
  research: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8"/></svg>',
  scavenging: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 3 12l9 10 9-10-9-10zM12 7v10"/></svg>',
  banking: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9l9-5 9 5H3zM5 9v8M9 9v8M15 9v8M19 9v8M3 20h18"/></svg>',
  armor: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3zM9 12h6M12 9v6"/></svg>',
  firearms: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10h14l3-3v9l-3-2H8l-2 5H3l2-6H3z"/></svg>',
  precision: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/></svg>',
  guardTraining: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3z"/></svg>',
  builder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3 21 3 21 10 17 6 8 15 6 13 15 4zM4 20l4-4M3 17l4 4"/></svg>',
  adrenaline: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z"/></svg>',
  fieldMedic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>',
  flashbang: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',
  secondWind: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10zM12 8v8M8 12h8"/></svg>'
};

/** Map card sigils: one simple emblem per map, cycling if more maps are added. */
const MAP_SIGILS = [
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 5 12v15h22V12L16 3zm0 5 6 5v10h-4v-6h-4v6h-4V13l6-5z"/></svg>',
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 24c4-9 8-13 12-13s8 4 12 13H4zm10-12V6h4v6"/></svg>',
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3c3 6 8 8 8 14a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 5 3 5 0-5-1-8 1-11z"/></svg>',
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4 7 9v14l9 5 9-5V9l-9-5zm0 5v16M11 13h10"/></svg>',
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4 5 17h6v9h10v-9h6L16 4zm-4 22h8"/></svg>',
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 4 15l4 4 8-8 8 8 4-4L16 3zM8 21v7h16v-7"/></svg>'
];

/** Visual tiers for the skill tree. Every branch id is present once. */
const SKILL_TIERS = [
  { numeral: 'I', name: 'FOUNDATION OF FLESH', sub: 'VITALITY · SPEED · FORTIFICATION', ids: ['vitality', 'endurance', 'strength', 'agility', 'fortification'] },
  { numeral: 'II', name: 'FORGE & FORTUNE', sub: 'DEFENSE · INDUSTRY · RESEARCH · BANK', ids: ['turrets', 'traps', 'security', 'industry', 'research', 'scavenging', 'banking'] },
  { numeral: 'III', name: 'MASTER OF ARMS', sub: 'ARMOR · FIREARMS · PRECISION · GUARD · CRAFT', ids: ['armor', 'firearms', 'precision', 'guardTraining', 'builder'] },
  { numeral: 'IV', name: 'FORBIDDEN ARTS', sub: 'SURVIVOR ABILITIES', ids: ['adrenaline', 'fieldMedic', 'flashbang', 'secondWind'] }
];

const SHOP_CATEGORY_ICONS = {
  weapons: '⚔', guns: '➤', armor: '🛡', turrets: '⌖', traps: '✹', security: '◉', helpers: '⛨', abilities: '✦', prestige: '✹'
};

/** Icon set for the radial action menu (graphics only). */
const rx = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const RADIAL_ICONS = {
  use: rx('M8 12V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-1V6a1.5 1.5 0 0 1 3 0v7.5c0 3.8-2.4 6.5-6 6.5s-6-2.7-6-6.5V10a1.5 1.5 0 0 1 3 0v2'),
  build: rx('M14.5 4.5l5 5-2 2-5-5zM12.5 6.5L4 15v5h5l8.5-8.5M3 21l3-3'),
  hide: rx('M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM4 4l16 16M9.5 9.5a3.5 3.5 0 0 0 5 5'),
  evolve: rx('M12 3c2.5 4 5.5 5.5 5.5 9.5A5.5 5.5 0 0 1 12 18a5.5 5.5 0 0 1-5.5-5.5C6.5 8.5 9.5 7 12 3zM12 21v-2M8 21h8'),
  genie: rx('M9 3h6M10 3v5l-4 7a4 4 0 0 0 3.5 6h5a4 4 0 0 0 3.5-6l-4-7V3M8 15h8'),
  door: rx('M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M15 12h.01M8 21V4'),
  lock: rx('M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3M12 15v2'),
  map: rx('M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14'),
  mute: rx('M4 9v6h4l5 4V5L8 9H4zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11'),
  pause: rx('M8 5v14M16 5v14'),
  fullscreen: rx('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'),
  ability: rx('M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z')
};
const ABILITY_ICONS = {
  adrenaline: RADIAL_ICONS.evolve,
  fieldMedic: rx('M9 4h6v5h5v6h-5v5H9v-5H4V9h5z'),
  flashbang: rx('M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'),
  vanish: RADIAL_ICONS.hide,
  undying: rx('M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10zM12 8v8M8 12h8'),
  evict: rx('M6 21V4M6 4h11l-2.5 4L17 12H6'),
  blink: rx('M4 12h14M13 6l6 6-6 6M4 7v10'),
  shockwave: rx('M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'),
  berserk: rx('M5 4l7 7M19 4l-7 7M5 20l7-7M19 20l-7-7M12 11v9'),
  timeFreeze: rx('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2M9 2h6'),
  repairSurge: rx('M14.5 4.5l5 5-2 2-5-5zM12.5 6.5L4 15v5h5l8.5-8.5M9 12v4M7 14h4'),
  payday: rx('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15 9.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2s1.3 1.6 3 2 3 .9 3 2-1.3 2-3 2c-1.3 0-2.4-.5-3-1.5M12 6.5v11'),
  scavenger: rx('M12 3l7 9-7 9-7-9zM12 8v8'),
  mythicSoulNova: rx('M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z'),
  mythicChronoDominion: rx('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2M9 2h6'),
  mythicBloodAscension: rx('M12 3c3 4.5 6 6.5 6 10a6 6 0 0 1-12 0c0-3.5 3-5.5 6-10zM12 10v6M9 13h6'),
  mythicAbyssalCollapse: rx('M12 3l8 5v8l-8 5-8-5V8zM12 8v8M8 12h8'),
  mythicGenesisMiracle: rx('M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2zM12 7v8M8 11h8'),
  roar: rx('M4 10v4h4l5 4V6l-5 4H4zM16 8a6 6 0 0 1 0 8M18.5 5.5a10 10 0 0 1 0 13'),
  bloodhunt: rx('M12 3c3 4.5 6 6.5 6 10a6 6 0 0 1-12 0c0-3.5 3-5.5 6-10z'),
  darkness: rx('M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z'),
  charge: rx('M5 12h9M11 7l5 5-5 5M18 5v14'),
  sabotage: rx('M14.5 4.5l5 5-2 2-5-5zM12.5 6.5L4 15v5h5l8.5-8.5M4 4l16 16'),
  disguise: rx('M4 8h16v11H4zM8 8V6a4 4 0 0 1 8 0v2M9 13h.01M15 13h.01M9 16c1.8 1.2 4.2 1.2 6 0'),
  clones: rx('M9 8a3 3 0 1 0 0 .01M5 20c0-3 1.8-5 4-5s4 2 4 5M16 9a2.5 2.5 0 1 0 0 .01M13.5 20c0-2.6 1.4-4.3 3.2-4.3s3.2 1.7 3.2 4.3'),
  regen: rx('M12 5a7 7 0 1 0 7 7M19 5v5h-5M12 9v6M9 12h6'),
  guardian: rx('M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4zM12 7v10M8 11h8'),
  convert: rx('M12 3c3 0 5 2 5 4.5 0 2-1.5 3-2.5 4.5h-5C8.5 10.5 7 9.5 7 7.5 7 5 9 3 12 3zM9 15h6M8 19h8M10 21h4')
};
const RADIAL_SHORT_LABELS = { undying: 'IMMORTAL', timeFreeze: 'FREEZE', repairSurge: 'REPAIR', fieldMedic: 'MEDIC', bloodhunt: 'BLOOD HUNT', guardian: 'GUARDIAN', convert: 'CONVERT' };
import { CONTROL_IDS, CONTROL_SELECTOR, sanitizeControlLayout, applyControlLayout, clampControlCenter } from '../core/ControlLayout.js';
import { GOTHIC_ASSETS, GOTHIC_PACKS } from '../data/gothicAssets.js';
import { lookFor, survivorLookIds, monsterLookIds } from '../data/gothicLooks.js';
import { MAP_THEMES } from '../world/MapThemes.js';
import { ModelLibrary } from '../core/ModelLibrary.js';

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
    this.accountBoard = { sort: 'cash', list: null, error: '', loading: false };
    this.accountNotice = { text: '', bad: false };
    this._accountBoardSeq = 0;
    this.lb = null;
    this._lbSig = '';
    this._lbTimer = 0;
    this._lbSearchTimer = 0;
    this.buildEls = new Map();
    this.struct = null;
    this.upgradeBulk = 1;
    this.toastTimers = [];
    this.onlineMode = 'solo';
    this.radialOpen = false;
    this._radialStatic = [];
    this._radialAbilities = [];
    this._radialAbilityEls = new Map();
    this._layoutDraft = null;
    this._skillTab = 'upgrades';
    this._selectedSkill = SKILL_BRANCHES[0]?.id || 'vitality';
    this._shopCategory = SHOP_CATEGORIES[0]?.id || 'weapons';
    this._shopSelected = null;
    this._init();
    installChapter6UI(this);
    installStoryUI(this);
    installExpansionUI(this);
  }

  _init() {
    this.hud = $('hud');
    this.promptEl = $('prompt');
    this.warningEl = $('warning');
    this.toastsEl = $('toasts');
    this.buildPanel = $('build-panel');
    this.structPanel = $('struct-panel');
    this.screens = [...document.querySelectorAll('.screen')];

    document.querySelectorAll('.menu-item[data-mode]').forEach((el) => {
      el.addEventListener('click', () => {
        this.game.audio.play('click');
        this.game.pickMode(el.dataset.mode);
      });
    });
    $('btn-story')?.addEventListener('click', () => { this.game.audio.play('click'); this.showStory(); });
    $('btn-play-modes')?.addEventListener('click', () => { this.game.audio.play('click'); this.showScreen('mode-select'); });
    $('btn-modes-back')?.addEventListener('click', () => { this.game.audio.play('click'); this.showMenu(); });
    $('btn-story-back')?.addEventListener('click', () => { this.game.audio.play('click'); this.showMenu(); });
    $('btn-story-note-continue')?.addEventListener('click', () => { this.game.audio.play('click'); this.game.resumeStoryNote(); });
    $('story-list')?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-story-id]');
      if (!card) return;
      this.game.audio.play('click');
      this._storySelected = card.dataset.storyId;
      this.renderStory();
    });
    $('story-detail')?.addEventListener('click', (e) => {
      if (handleStoryActionClick(this, e)) return;
      const chBtn = e.target.closest('[data-story-chapter]');
      if (chBtn && !chBtn.disabled) {
        this.game.audio.play('click');
        this.game.startStory(this._storySelected, Number(chBtn.dataset.storyChapter) || 1, 1, storyDifficultyId(this.game.save?.data?.story?.difficulty));
        return;
      }
      const cont = e.target.closest('[data-story-continue]');
      if (cont) {
        const info = storyContinueInfo(this.game.save.data.story || defaultStorySave());
        if (info) { this.game.audio.play('click'); this.game.startStory(info.campaignId, info.chapter, info.wave, info.difficulty, true); }
        return;
      }
      const start = e.target.closest('[data-story-start]');
      if (start && !start.disabled) {
        this.game.audio.play('click');
        this.game.startStory(this._storySelected, Number(start.dataset.storyStart) || 1, 1, storyDifficultyId(this.game.save?.data?.story?.difficulty));
      }
    });
    $('btn-online').addEventListener('click', () => this.game.showOnlineInfo());
    $('btn-leaderboards')?.addEventListener('click', () => { this.game.audio.play('click'); this.openLeaderboard(); });
    $('btn-continue')?.addEventListener('click', () => { this.game.audio.play('click'); this.game.continueRun(); });
    $('btn-online-back')?.addEventListener('click', async () => {
      const online = this.game.online;
      if (online?.inRoom) await online.leaveRoom();
      this.game.audio.play('click');
      this.showMenu();
    });
    $('btn-skills')?.addEventListener('click', () => { this.game.audio.play('click'); this.openSkillTree('upgrades'); });
    $('btn-academy-close')?.addEventListener('click', () => { this.game.audio.play('click'); this.closeAcademy(); });
    $('btn-academy-cancel')?.addEventListener('click', () => { this.game.audio.play('click'); this._academyPending = null; this.renderAcademy(); });
    $('btn-academy-confirm')?.addEventListener('click', () => { this.game.audio.play('click'); this.confirmAcademyUpgrade(); });
    $('btn-struct-academy')?.addEventListener('click', () => {
      if (!this.struct) return;
      if (performance.now() < (this._structGuardUntil || 0)) return;
      this.game.audio.play('click');
      this.game.openAcademy(this.struct);
    });
    $('btn-skill-close')?.addEventListener('click', () => { this.game.audio.play('click'); this.showMenu(); });
    $('btn-prestige-open')?.addEventListener('click', () => { this.game.audio.play('click'); this.openPrestigePanel(); });
    $('btn-skill-reset-view')?.addEventListener('click', () => {
      this.game.audio.play('click');
      this._selectedSkill = SKILL_BRANCHES[0]?.id || 'vitality';
      this.renderSkillTree();
      const behavior = this.game.save.settings.reduceMotion ? 'auto' : 'smooth';
      $('skill-tree-view')?.scrollTo({ top: 0, behavior });
      $('skill-tree')?.scrollTo({ top: 0, left: 0, behavior });
    });
    document.querySelectorAll('[data-open-skill]').forEach((el) => {
      el.addEventListener('click', () => { this.game.audio.play('click'); this.openSkillTree(el.dataset.openSkill); });
    });
    document.querySelectorAll('[data-skill-tab]').forEach((el) => {
      el.addEventListener('click', () => { this.game.audio.play('click'); this.setSkillTab(el.dataset.skillTab); });
    });
    document.querySelectorAll('[data-astra-tree]').forEach((el) => {
      el.addEventListener('click', () => {
        this.game.audio.play('click');
        this._astraTree = el.dataset.astraTree === 'demonic' ? 'demonic' : 'heavenly';
        this._astraSelected = null;
        this._astraMsg = '';
        this.renderAstra();
      });
    });
    document.querySelectorAll('[data-astra-buy]').forEach((el) => {
      el.addEventListener('click', () => { this.game.audio.play('click'); this._buyAstraPoints(el.dataset.astraBuy); });
    });
    $('btn-profile').addEventListener('click', () => { this.profileAccountNotice = { text: '', bad: false }; this.openProfile(); });
    $('btn-genie')?.addEventListener('click', () => {
      this.game.audio.play('click');
      this.game.useGenieBottle();
      this.refreshGenieUI();
      this.refreshRadialState();
    });
    $('btn-achievements').addEventListener('click', () => this.openAchievements());
    $('btn-settings').addEventListener('click', () => this.openSettings());
    $('btn-help').addEventListener('click', () => this.openHelp());
    this.game.audio.onTrackChange = () => this.refreshMusicUI();
    for (const [id, step] of [['btn-song-prev', -1], ['btn-song-next', 1]]) {
      $(id)?.addEventListener('click', () => this.skipSong(step));
    }
    for (const id of ['btn-mute-hud', 'btn-music-mute']) {
      $(id)?.addEventListener('click', (e) => {
        e.preventDefault();
        this.game.audio.play('click');
        this.toggleMusicMute();
      });
    }
    $('btn-layout-save')?.addEventListener('click', () => this.closeLayoutEditor(true));
    $('btn-layout-cancel')?.addEventListener('click', () => this.closeLayoutEditor(false));
    $('btn-layout-reset')?.addEventListener('click', () => this.resetLayoutDraft());
    this._initLayoutDrag();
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
    $('btn-char-next').addEventListener('click', () => {
      const m = this.selection.mode;
      if (m === 'gladiator' || m === 'gladiator-endless') { this.game.audio.play('click'); this.startMatch(); }
      else this.showMaps();
    });
    this._initGothicUI();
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
    $('btn-struct-upgrade').addEventListener('click', structAction(() => this.game.upgradeSelected(this.upgradeBulk)));
    document.querySelectorAll('#struct-bulk [data-bulk]').forEach((b) => {
      b.addEventListener('click', () => {
        this.upgradeBulk = b.dataset.bulk === 'max' ? 'max' : Math.max(1, Number(b.dataset.bulk) || 1);
        this.game.audio.play('click');
        this.refreshStructure();
      });
    });
    $('minimap')?.addEventListener('click', () => {
      $('minimap').classList.toggle('map-open');
    });
    $('btn-struct-repair').addEventListener('click', structAction(() => this.game.repairSelected()));
    $('btn-struct-destroy').addEventListener('click', structAction(() => this.game.salvageSelected()));
    $('btn-mode-hunt')?.addEventListener('click', structAction(() => this.game.setHelperMode('hunt')));
    $('btn-mode-defend')?.addEventListener('click', structAction(() => this.game.setHelperMode('defend')));
    $('btn-struct-toggle')?.addEventListener('click', structAction(() => this.game.toggleSelectedSwitch?.()));

    $('btn-mutation-close')?.addEventListener('click', () => this.game.closeMutation());
    $('btn-resume').addEventListener('click', () => this.game.setPaused(false));
    $('btn-arrange')?.addEventListener('click', () => { this.game.audio.play('click'); this.game.startArrange(); });
    $('btn-arrange-done')?.addEventListener('click', () => this.game.stopArrange());
    $('btn-pause-settings').addEventListener('click', () => this.openSettings());
    $('btn-quit').addEventListener('click', () => this.game.quitMatch());
    $('btn-info-close').addEventListener('click', () => this.hideInfo());
    $('btn-results-menu').addEventListener('click', () => this.game.quitMatch(true));
    $('btn-results-again').addEventListener('click', () => this.game.rematch());

    this._initRadial();
    this.refreshMenuProfile();
    this.refreshMusicUI();
    this.refreshVersionFooter();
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
    const muted = Boolean(this.game.save.settings.musicMuted);
    const label = muted ? 'UNMUTE MUSIC' : 'MUTE MUSIC';
    document.querySelectorAll('[data-mute-label]').forEach((el) => { el.textContent = label; });
    const setMute = $('set-mute');
    if (setMute) setMute.textContent = label;
    const hudBtn = $('btn-mute-hud');
    if (hudBtn) {
      hudBtn.classList.toggle('muted', muted);
      hudBtn.setAttribute('aria-label', muted ? 'Unmute music' : 'Mute music');
      hudBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      hudBtn.title = muted ? 'Unmute music' : 'Mute music';
    }
    this.refreshRadialState?.();
  }

  toggleMusicMute() {
    const next = !this.game.save.settings.musicMuted;
    this.game.save.setSetting('musicMuted', next);
    this.game.save.save();
    this.game.audio.setMusicMuted(next);
    this.refreshMusicUI();
    this.toast(next ? 'Music muted. Effects stay on.' : 'Music on.', 'good');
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
    this.closeRadial();
    this.screens.forEach((s) => {
      if (s.id === 'loading') return;
      s.classList.toggle('hidden', s.id !== id);
    });
    this.currentScreen = id;
  }

  showMenu() {
    this.closeLorePage?.();
    this.showScreen('menu');
    this.game.toMenu();
    this.game.startMenuScene?.();
    this.refreshMenuProfile();
    this.refreshContinueButton();
    this.drainLoreCollectibles?.();
    // Push the exact local totals on menu open so the leaderboard shows the number you have now.
    if (this.game.online?.account?.token && Date.now() - (this._lastAutoSync || 0) > 30000) {
      this._lastAutoSync = Date.now();
      try {
        Promise.resolve(this.game.syncAccountProgress?.())
          .then(() => { if (this.currentScreen === 'menu') this.refreshMenuProfile(); })
          .catch(() => {});
      } catch { /* offline: score sync is optional */ }
    }
  }

  /** Show the CONTINUE button only when a Solo or Endless run is saved. */
  refreshContinueButton() {
    const btn = $('btn-continue');
    if (!btn) return;
    const snap = this.game.save?.data?.continueRun;
    const show = Boolean(snap && snap.v === 1 && snap.opts?.mapId && snap.opts?.mode !== 'gladiator' && snap.opts?.mode !== 'gladiator-endless');
    btn.classList.toggle('hidden', !show);
    if (!show) return;
    const map = MAPS.find((m) => m.id === snap.opts.mapId)?.name || snap.opts.mapId;
    const mode = snap.opts.mode === 'horde' ? 'Zombie Horde' : snap.opts.mode === 'endless' ? 'Endless' : 'Solo';
    const sub = $('btn-continue-sub');
    if (sub) sub.textContent = `${mode} · Night ${snap.night || 1} · ${map}`;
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

  /** Place the guide marker at screen x/y. Off-screen markers sit on the edge and point inward. */
  updateGoalMarker({ x = 0, y = 0, label = '', angle = 90, offscreen = false } = {}) {
    const el = $('goal-marker');
    if (!el) return;
    el.classList.remove('hidden');
    const rx = Math.round(x), ry = Math.round(y), ra = Math.round(angle);
    const off = Boolean(offscreen), text = label || '';
    const key = `${rx}|${ry}|${ra}|${off ? 1 : 0}|${text}`;
    // Skip DOM writes when nothing moved: keeps the marker cheap every frame.
    if (key === this._goalKey) return;
    this._goalKey = key;
    el.classList.toggle('offscreen', off);
    el.style.left = `${rx}px`;
    el.style.top = `${ry}px`;
    const arrow = $('goal-arrow');
    if (arrow) arrow.style.transform = `rotate(${ra}deg)`;
    const lab = $('goal-label');
    if (lab) lab.textContent = text;
  }

  hideGoalMarker() {
    this._goalKey = '';
    $('goal-marker')?.classList.add('hidden');
  }

  /* ----------------------------- captions ----------------------------- */
  /** Make one floating world label; Game positions and removes it. */
  floatText(text, kind = 'info') {
    const layer = document.getElementById('float-layer');
    if (!layer) return null;
    const el = document.createElement('div');
    el.className = `float-text ${kind}`;
    el.textContent = text;
    layer.appendChild(el);
    while (layer.children.length > 40) layer.firstElementChild?.remove();
    return el;
  }

  clearFloats() {
    const layer = document.getElementById('float-layer');
    if (layer) layer.innerHTML = '';
  }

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
    this.closeRadial();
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
    const isGlad = mode === 'gladiator' || mode === 'gladiator-endless';
    const gv = isGlad ? GLADIATOR_VARIANTS[mode === 'gladiator-endless' ? 'endless' : 'standard'] : null;
    $('char-title').textContent = mode === 'monster' ? 'CHOOSE YOUR MONSTER' : isGlad ? 'CHOOSE YOUR GLADIATOR' : 'CHOOSE YOUR SURVIVOR';
    $('char-sub').textContent = mode === 'monster'
      ? 'Play as the creature. Break doors, hunt survivors, use abilities.'
      : isGlad
        ? `${gv.desc} Build an Academy in your quarter to buy run-only upgrades with run research. Gladiator cash, ore and room progress save separately.`
        : mode === 'horde'
          ? HORDE_MODE_DESC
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
            const portrait = esc(appUrl(`assets/ui/portraits/${item.id}.jpg`));
      card.innerHTML = `
        <span class="card-portrait-wrap"><img class="card-portrait" src="${portrait}" alt="${esc(item.name)} portrait" loading="lazy" decoding="async" onerror="this.parentNode.classList.add('no-art')"><span class="card-portrait-fallback" aria-hidden="true">${esc(item.name.split(' ').map((w) => w[0]).join('').slice(0, 2))}</span></span>
        <span class="role">${mode === 'monster' ? item.role : isGlad ? 'GLADIATOR' : 'SURVIVOR'}</span>
        <b>${item.name}</b>
        <p>${desc}</p>
        <div class="chips">${chips}</div>
        ${unlocked ? '' : `<span class="lock">LV ${item.unlock}</span>`}
      `;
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
    this.renderCharacterCosmetics?.();
    this.renderLooks();
    this.showScreen('char-select');
  }

  /* ------------------------- Gothic Expansion UI ------------------------- */
  _initGothicUI() {
    $('btn-assets')?.addEventListener('click', () => { this.game.audio.play('click'); this.showAssetLibrary(); });
    $('btn-assets-close')?.addEventListener('click', () => this.showMenu());
    $('asset-search')?.addEventListener('input', (e) => { this.assetQuery = e.target.value || ''; this.renderAssetLibrary(); });
    $('asset-cats')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      this.assetCat = b.dataset.cat; this.game.audio.play('click'); this.renderAssetLibrary();
    });
    $('asset-packs')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pack]'); if (!b) return;
      this.assetPack = b.dataset.pack; this.game.audio.play('click'); this.renderAssetLibrary();
    });
    $('asset-grid')?.addEventListener('click', (e) => {
      const c = e.target.closest('[data-asset]'); if (!c) return;
      this.assetPick = c.dataset.asset; this.renderAssetLibrary();
    });
    // Warm only the saved appearance variants (lazy library: nothing else loads).
    const save = this.game.save;
    const warm = new Set();
    for (const kind of ['survivor', 'monster']) {
      const m = save.data?.selected?.looks?.[kind] || {};
      for (const id of Object.keys(m)) { const l = lookFor(m[id]); if (l) warm.add(l.key); }
    }
    for (const key of warm) ModelLibrary.load(key).catch(() => null);
  }

  showAssetLibrary() {
    if (this.assetCat == null) this.assetCat = 'all';
    if (this.assetPack == null) this.assetPack = 'all';
    if (this.assetQuery == null) this.assetQuery = '';
    const search = $('asset-search');
    if (search && search.value !== this.assetQuery) search.value = this.assetQuery;
    this.renderAssetLibrary();
    this.showScreen('asset-library');
  }

  renderAssetLibrary() {
    const grid = $('asset-grid');
    if (!grid) return;
    const q = (this.assetQuery || '').trim().toLowerCase();
    const cat = this.assetCat || 'all';
    const pack = this.assetPack || 'all';
    const cats = ['all', ...new Set(GOTHIC_ASSETS.map((a) => a.category))];
    $('asset-cats').innerHTML = cats.map((c) => `<button class="chip-btn${c === cat ? ' on' : ''}" data-cat="${esc(c)}">${c === 'all' ? 'ALL' : esc(c.toUpperCase())}</button>`).join('');
    $('asset-packs').innerHTML = `<button class="chip-btn${pack === 'all' ? ' on' : ''}" data-pack="all">ALL PACKS</button>` + GOTHIC_PACKS.map((p) => `<button class="chip-btn${p.id === pack ? ' on' : ''}" data-pack="${esc(p.id)}" title="${esc(p.license)}">${esc(p.name)} · ${p.count}</button>`).join('');
    const list = GOTHIC_ASSETS.filter((a) => {
      if (cat !== 'all' && a.category !== cat) return false;
      if (pack !== 'all' && a.pack !== pack) return false;
      if (!q) return true;
      return `${a.name} ${a.id} ${a.packName} ${a.category} ${a.tags.join(' ')} ${a.desc}`.toLowerCase().includes(q);
    });
    $('asset-count').textContent = `${list.length} of ${GOTHIC_ASSETS.length} imported models · ${GOTHIC_PACKS.length} packs · loaded on demand`;
    if (!this.assetPick || !list.some((a) => a.id === this.assetPick)) this.assetPick = list[0]?.id || null;
    grid.innerHTML = list.map((a) => `<button class="asset-card${a.id === this.assetPick ? ' selected' : ''}" data-asset="${esc(a.id)}">
      <span class="asset-thumb">${a.thumb ? `<img loading="lazy" decoding="async" src="${esc(appUrl(a.thumb))}" alt="${esc(a.name)}" onerror="this.parentNode.classList.add('no-art')">` : '<span class="asset-noart">3D</span>'}</span>
      <b>${esc(a.name)}</b>
      <small>${esc(a.packName)}</small>
      <span class="asset-meta"><span>${a.poly ? a.poly.toLocaleString() + ' tris' : '—'}</span>${a.animations.length ? `<span class="asset-anim">${a.animations.length} anim</span>` : ''}<span>${esc(a.license.startsWith('CC0') ? 'CC0' : 'CC BY 4.0')}</span></span>
    </button>`).join('') || '<p class="muted">No models match this search.</p>';
    const a = list.find((x) => x.id === this.assetPick);
    $('asset-detail').innerHTML = a ? `<div class="asset-detail-thumb">${a.thumb ? `<img src="${esc(appUrl(a.thumb))}" alt="${esc(a.name)}">` : ''}</div>
      <h3>${esc(a.name)}</h3>
      <p class="muted small">${esc(a.desc)}</p>
      <dl>
        <dt>Pack</dt><dd>${esc(a.packName)}</dd>
        <dt>Category</dt><dd>${esc(a.category)}</dd>
        <dt>Licence</dt><dd>${esc(a.license)} · credit ${esc(a.credit)}</dd>
        <dt>Polygons</dt><dd>${a.poly ? a.poly.toLocaleString() + ' triangles' : '—'}</dd>
        <dt>Height</dt><dd>${a.height ? a.height.toFixed(2) + ' m' : '—'}</dd>
        <dt>Animations</dt><dd>${a.animations.length ? esc(a.animations.join(', ')) : 'Static mesh'}</dd>
        <dt>File</dt><dd><code>public/assets/models/${esc(a.path)}</code></dd>
        <dt>Library key</dt><dd><code>${esc(a.key)}</code></dd>
        <dt>Source</dt><dd><a href="${esc(a.source)}" target="_blank" rel="noopener">${esc(String(a.creditUrl || a.source).replace(/^https?:\/\//, ''))}</a></dd>
      </dl>` : '';
  }

  renderLooks() {
    const host = $('look-panel');
    if (!host) return;
    const mode = this.selection.mode;
    if (mode === 'gladiator' || mode === 'gladiator-endless') { host.innerHTML = ''; return; }
    const kind = mode === 'monster' ? 'monster' : 'survivor';
    const charId = kind === 'monster' ? this.selection.monster : this.selection.survivor;
    const ids = kind === 'monster' ? monsterLookIds(charId) : survivorLookIds();
    if (!ids.length) { host.innerHTML = ''; return; }
    const save = this.game.save;
    const current = save.getLook(kind, charId) || 'default';
    const chip = (id, label, thumb) => `<button class="look-chip${id === current ? ' on' : ''}" data-look="${esc(id)}">${thumb ? `<img loading="lazy" decoding="async" src="${esc(appUrl(thumb))}" alt="">` : '<span class="look-default">ORIGINAL</span>'}<span>${esc(label)}</span></button>`;
    host.innerHTML = `<div class="look-head"><span class="label">APPEARANCE</span><span class="muted small">Cosmetic skin — stats and abilities stay the same. Character models by vinish.dev (CC BY 4.0).</span></div><div class="look-row">${chip('default', 'Original model', '')}${ids.map((id) => { const l = lookFor(id); return l ? chip(id, l.name, l.thumb) : ''; }).join('')}</div>`;
    host.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', () => {
      this.game.audio.play('click');
      const id = b.dataset.look === 'default' ? null : b.dataset.look;
      save.setLook(kind, charId, id);
      save.save();
      const l = lookFor(id);
      if (l) ModelLibrary.load(l.key).catch(() => null);
      this.renderLooks();
    }));
  }

  renderThemes() {
    const host = $('theme-panel');
    if (!host) return;
    const save = this.game.save;
    const current = save.data.settings.mapTheme || 'classic';
    const chip = (id, name, desc) => `<button class="theme-chip${id === current ? ' on' : ''}" data-theme="${esc(id)}" title="${esc(desc)}">${esc(name)}</button>`;
    host.innerHTML = `<div class="look-head"><span class="label">MAP SKIN</span><span class="muted small">Visual theme only — rooms, doors, enemies and balance stay the same.</span></div><div class="theme-row">${chip('classic', 'Classic', 'Original random room wallpapers and floors')}${MAP_THEMES.map((t) => chip(t.id, t.name, t.desc)).join('')}</div><p class="muted small theme-desc">${esc(current === 'classic' ? 'Original random room wallpapers and floors.' : (MAP_THEMES.find((t) => t.id === current)?.desc || ''))}</p>`;
    host.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => {
      this.game.audio.play('click');
      save.setMapTheme(b.dataset.theme);
      save.save();
      this.renderThemes();
    }));
  }

  showMaps() {
    if (this.selection.mode === 'gladiator' || this.selection.mode === 'gladiator-endless') {
      this.startMatch();
      return;
    }
    const grid = $('map-grid');
    grid.innerHTML = '';
    MAPS.forEach((m, mapIdx) => {
      const card = document.createElement('button');
      const selected = this.selection.map === m.id;
      const rooms = m.roomCount || m.roomsPerSide * 2;
      card.className = `card maps${selected ? ' selected' : ''}`;
      card.innerHTML = `
        <span class="map-sigil">${MAP_SIGILS[mapIdx % MAP_SIGILS.length]}</span>
        <span class="role">DIFFICULTY ${'★'.repeat(m.difficulty)}${'☆'.repeat(3 - m.difficulty)}</span>
        <b>${m.name}</b>
        <div class="chips"><span class="chip">${rooms} bedrooms</span><span class="chip">10–16 spots</span><span class="chip">${this.selection.mode === 'horde' ? 'Zombie Horde' : this.selection.mode === 'endless' ? 'Endless' : `${m.nights} nights`}</span></div>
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
    this.renderThemes();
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
      const unlocked = this.game.save ? difficultyUnlocked(this.game.save, d.id) : true;
      b.className = `${this.selection.difficulty === d.id ? 'primary' : ''}${unlocked ? '' : ' locked'}`;
      b.textContent = unlocked ? d.name : `🔒 ${d.name}`;
      b.title = unlocked ? d.desc : (d.req || 'Locked. Win the previous difficulty tier to unlock.');
      if (!unlocked) b.disabled = true;
      b.addEventListener('click', () => {
        if (!difficultyUnlocked(this.game.save, d.id)) { this.toast(`${d.name} is locked. ${d.req || 'Win the previous difficulty tier first.'}`, 'bad'); return; }
        this.game.audio.play('click');
        this.selection.difficulty = d.id;
        this.game.save.setSetting('difficulty', d.id);
        this.game.save.save();
        this.renderDifficulty();
      });
      wrap.appendChild(b);
    }
    if (this.selection.difficulty && !difficultyUnlocked(this.game.save, this.selection.difficulty)) {
      this.selection.difficulty = 'standard';
      this.game.save.setSetting('difficulty', 'standard');
    }
    const cur = DIFFICULTIES[this.selection.difficulty] || DIFFICULTIES.standard;
    const desc = $('difficulty-desc');
    if (desc) desc.textContent = cur.desc;
  }

  refreshVersionFooter() {
    const st = this.game.save.settings;
    const music = Math.round((Number(st.music) || 0) * 100);
    const sfx = Math.round((Number(st.sfx) || 0) * 100);
    const ver = $('hud-version');
    if (ver) ver.textContent = `v${APP_VERSION}`;
    const vol = $('hud-vol');
    if (vol) vol.textContent = `VOL ${music}% · SFX ${sfx}%`;
    const menuVer = $('menu-version');
    if (menuVer) menuVer.textContent = `HAUNTE HALL v${APP_VERSION}`;
  }

  refreshMenuProfile() {
    const s = this.game.save;
    // The Lore Archive button stays hidden until lore is found in Story Mode.
    $('btn-lore')?.classList.toggle('hidden', !loreUnlockedByStory(s));
    const best = s.stats.bestEndless || 0;
    const gs = s.data?.gladiator;
    const gBest = gs ? Math.max(gs.standardBest || 0, gs.endlessBest || 0) : 0;
    const titleId = selectedTitle(s);
    const titleLine = titleId ? ` · Title: ${titleDisplayName(titleId)}` : '';
    $('menu-profile-line').textContent = `Level ${s.level} · ${s.xp} XP${titleLine} · ${this._researchExact(s.researchBig ?? s.data?.currency?.research)} research · ${(s.echoes || 0).toLocaleString()} echoes · ${s.stats.wins || 0} wins${best ? ` · Endless best ${best}` : ''}${gBest ? ` · Gladiator best Wave ${gBest}` : ''} · ${Object.keys(s.achievements).length}/${ACHIEVEMENTS.length} achievements`;
    const homeBadges = $('home-badges');
    if (homeBadges) homeBadges.innerHTML = this.badgeStripHtml(s.badgeStats ? s.badgeStats() : s.stats);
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
    const begin = () => this.game.startMatch({
      mode,
      survivorId: this.selection.survivor,
      monsterId: this.selection.monster,
      mapId: this.selection.map,
      difficulty: mode === 'monster' ? 'standard' : this.selection.difficulty
    });
    // Make sure a chosen appearance model is loaded before the hero/monster is built.
    const key = mode === 'gladiator' || mode === 'gladiator-endless' ? null
      : lookFor(this.game.save.getLook(mode === 'monster' ? 'monster' : 'survivor', mode === 'monster' ? this.selection.monster : this.selection.survivor))?.key;
    if (!key || ModelLibrary.get(key, { lod: false })) { begin(); return; }
    if (this._lookPending) return;
    this._lookPending = true;
    $('btn-map-next')?.setAttribute('disabled', '');
    ModelLibrary.load(key).catch(() => null).then(() => {
      this._lookPending = false;
      $('btn-map-next')?.removeAttribute('disabled');
      begin();
    });
  }

  /* ------------------------------- HUD ------------------------------- */
  showHud(show) {
    this.hud.classList.toggle('hidden', !show);
    if (!show) {
      this.closeRadial();
      $('minimap')?.classList.remove('expanded', 'map-open');
    }
  }

  /** Show the Genie Bottle button only when it is unlocked, with its free uses left. */
  refreshGenieUI() {
    const btn = $('btn-genie');
    if (!btn) return;
    const unlocked = Boolean(this.game.save?.specialUnlocked?.('genieBottle'));
    const show = this.game.mode !== 'monster' && !this.game.gladiator && unlocked;
    if (this._genieShown !== show) { this._genieShown = show; btn.style.display = show ? '' : 'none'; }
    const uses = Math.max(0, Number(this.game.genieUses) || 0);
    const count = $('genie-count');
    if (this._genieUses !== uses) {
      this._genieUses = uses;
      if (count) count.textContent = `${uses} · FREE`;
      btn.disabled = uses <= 0;
    }
  }

  setMode(mode) {
    const res = document.querySelector('.resources');
    const gladiator = Boolean(this.game.gladiator);
    const wayneStory = Boolean(this.game?.story?.isWayne);
    if (res) {
      res.style.display = 'flex';
      res.querySelectorAll('.res').forEach((el) => {
        const isBlood = el.classList.contains('blood');
        const isOre = el.classList.contains('ore');
        const isScrap = el.classList.contains('scrap');
        const isGold = el.classList.contains('gold');
        if (mode === 'monster' || wayneStory) el.style.display = isBlood ? '' : 'none';
        else if (gladiator) el.style.display = (isBlood || isScrap || isGold) ? 'none' : '';
        else el.style.display = (isBlood || isOre) ? 'none' : '';
      });
    }
    $('btn-hide').style.display = mode === 'monster' ? 'none' : '';
    $('btn-build').style.display = mode === 'monster' ? 'none' : '';
    $('btn-evolve').style.display = (mode === 'monster' || wayneStory) ? '' : 'none';
    $('abilities').style.display = (mode === 'monster' || (this.game.survivorAbilities?.().length || 0) > 0) ? 'flex' : 'none';
    $('door-widget').classList.toggle('show', mode === 'solo' && !gladiator);
    this.refreshGenieUI();
    this.refreshRadialState();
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
      setText('ore', $('res-ore'), fmt(st.ore || 0));
      setText('gold', $('res-gold'), fmt(st.gold || 0));
    }
    if (st.mode === 'monster' || st.storyInfo?.isWayne) setText('blood', $('res-blood'), `${st.blood ?? 0}`);
    const multEl = $('hud-mult');
    if (multEl) {
      const mb = this.game.currencyMultiplierBreakdown?.();
      const show = st.mode === 'solo' && mb && mb.total > 1;
      setText('mult', multEl, show ? `MULT ${mb.label}` : '');
      if (L.multShow !== Boolean(show)) { multEl.classList.toggle('hidden', !show); L.multShow = Boolean(show); }
    }
    setText('night', $('txt-night'), st.mode === 'monster' ? 'MONSTER MODE' : st.storyInfo ? (st.storyInfo.isWayne ? `NIGHT ${st.storyInfo.wave} / 10 · WAYNE` : `CHAPTER ${st.storyInfo.chapter} · WAVE ${st.storyInfo.wave} / 10`) : st.gladiator ? `WAVE ${st.night} / ${st.gladiatorInfo?.maxWaves || '∞'} · GLADIATOR` : st.horde ? `WAVE ${st.hordeInfo?.displayWave || st.night} · HORDE` : st.endless ? `NIGHT ${st.night} · ENDLESS` : `NIGHT ${st.night} / ${st.maxNights}`);
    if (st.expInfo) setText('night', $('txt-night'), `${st.expInfo.title} · ${st.expInfo.line}`);
    this.refreshHordeHud(st);
    this.refreshGladiatorHud(st);
    refreshStoryHud(this, st);
    refreshExpansionHud(this, st);
    const mutEl = $('txt-mutator');
    if (mutEl) {
      mutEl.textContent = st.mutator ? st.mutator.toUpperCase() : '';
      mutEl.classList.toggle('hidden', !st.mutator);
    }
    setText('phase', $('txt-phase'), st.phaseLabel);
    setWidth('clock', $('bar-clock'), st.phasePct * 100);
    setText('threat', $('txt-threat'), st.threat);
    $('txt-threat').classList.toggle('danger', st.threatDanger);

    const doorShown = st.mode === 'solo' && st.room && !st.gladiator;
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
      const lockBtn = $('btn-lock-door');
      if (lockBtn) {
        const locked = Boolean(st.door.locked);
        const lockLabel = locked ? 'UNLOCK' : 'LOCK';
        if (L.lockLabel !== lockLabel) { lockBtn.textContent = lockLabel; L.lockLabel = lockLabel; }
        lockBtn.classList.toggle('locked', locked);
        lockBtn.disabled = Boolean(st.door.broken);
      }
    }

    // Keep the open build shop current: resources tick while it is open.
    if (st.mode === 'solo' && !this.buildPanel.classList.contains('hidden') && this.game.playerRoom) {
      this._buildTick = (this._buildTick || 0) + (st.dt || 0);
      if (this._buildTick > 0.25) {
        this._buildTick = 0;
        this.refreshBuildLive();
      }
    }

    // minimap at ~12 fps (skipped when hidden in Settings)
    this._mmTimer = (this._mmTimer || 0) + (st.dt || 0);
    if (this._mmTimer > 0.08) {
      this._mmTimer = 0;
      if (this.game.save.settings.showMinimap !== false) this.drawMinimap(st);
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
    this.refreshGenieUI();
    this.refreshRadialState();
  }

  /** Dedicated Zombie Horde panel: wave, remaining enemies, boss, strength, kills, time and prep countdown. */
  refreshHordeHud(st) {
    const box = $('horde-hud');
    if (!box) return;
    // Story mode has its own single tracker card; the horde panel stays off there.
    const info = st.horde && !st.story && !st.expInfo ? st.hordeInfo : null;
    box.classList.toggle('hidden', !info);
    if (!info) return;
    const L = this.lastHud;
    const setText = (key, el, value) => {
      if (!el || L[key] === value) return;
      el.textContent = value;
      L[key] = value;
    };
    setText('hordeWave', $('horde-wave'), `WAVE ${info.displayWave || info.wave}`);
    setText('hordeStatus', $('horde-status'), info.prep ? (info.cleared ? 'WAVE CLEARED' : 'PREPARATION') : 'HORDE ASSAULT');
    setText('hordeZombies', $('horde-zombies'), `${info.zombies}`);
    setText('hordeMonsters', $('horde-monsters'), `${info.monsters + (info.bosses || 0)}`);
    setText('hordeBoss', $('horde-boss'), info.bossName ? info.bossName.toUpperCase() : 'NONE');
    setText('hordeMult', $('horde-mult'), `×${(info.displayMult ?? info.mult).toFixed(2)}`);
    setText('hordeKills', $('horde-kills'), `${info.kills}`);
    const secs = Math.max(0, Math.floor(info.time || 0));
    setText('hordeTime', $('horde-time'), `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
    const prep = $('horde-prep');
    if (prep) {
      prep.classList.toggle('hidden', !info.cleared);
      if (info.cleared) {
        setText('hordePrepCount', $('horde-prep-count'), `${Math.max(0, info.countdown)}`);
        setText('hordeNext', $('horde-next'), `NEXT: WAVE ${info.nextWave || info.wave}`);
      }
    }
    const bossEl = $('horde-boss');
    if (bossEl) bossEl.classList.toggle('boss-live', Boolean(info.bossName));
    box.classList.toggle('horde-prep-active', Boolean(info.cleared));
  }

  /** Gladiator panel: variant, wave, phase, enemies, kills, best, quarter, ore, research and cash earned. */
  refreshGladiatorHud(st) {
    const box = $('gladiator-hud');
    if (!box) return;
    const g = st.gladiator ? st.gladiatorInfo : null;
    box.classList.toggle('hidden', !g);
    if (!g) return;
    const L = this.lastHud;
    const setText = (key, el, value) => {
      if (!el || L[key] === value) return;
      el.textContent = value;
      L[key] = value;
    };
    setText('gladVariant', $('glad-variant'), g.variantName);
    setText('gladWave', $('glad-wave'), g.maxWaves ? `WAVE ${g.wave} / ${g.maxWaves}` : `WAVE ${g.wave} · ENDLESS`);
    const status = g.prep
      ? (g.inArena ? (g.countdown > 0 ? `NEXT WAVE IN ${g.countdown}s` : 'WAVE STARTING') : `ENTER THE ARENA · ${g.countdown > 0 ? g.countdown + 's' : 'READY'}`)
      : `FIGHT · ${g.enemies} LEFT`;
    setText('gladStatus', $('glad-status'), status);
    setText('gladEnemies', $('glad-enemies'), `${g.enemies} / ${Math.max(g.total, g.enemies)}`);
    setText('gladKills', $('glad-kills'), `${g.kills}`);
    setText('gladBest', $('glad-best'), `${Math.max(g.best, g.highest || 0)}`);
    setText('gladRoom', $('glad-room'), `${g.roomName.toUpperCase()} LV ${g.roomLevel}`);
    setText('gladOre', $('glad-ore'), `${fmt(g.ore)} / ${g.storage}`);
    setText('gladResearch', $('glad-research'), fmt(g.research));
    setText('gladCash', $('glad-cash'), fmt(g.cashEarned));
    setText('gladPrep', $('glad-prep'), g.prep ? `${g.countdown}s` : '—');
    box.classList.toggle('horde-prep-active', Boolean(g.prep));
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
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, w, h);
    if (!this.minimapBase || !this.minimapWorld) { ctx.restore(); return; }
    const world = this.minimapWorld;
    const mapW = world.W * TILE, mapH = world.H * TILE;
    const scale = Math.min(w / mapW, h / mapH) * 0.98;
    const ox = (w - mapW * scale) / 2, oy = (h - mapH * scale) / 2;
    ctx.drawImage(this.minimapBase, ox, oy, mapW * scale, mapH * scale);
    const mx = (x) => ox + x * scale;
    const my = (z) => oy + z * scale;

    for (const r of world.rooms) {
      if (r.ownerDead) {
        ctx.strokeStyle = '#e8493c';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(mx(r.minX), my(r.minZ), (r.maxX - r.minX) * scale, (r.maxZ - r.minZ) * scale);
      } else if (r.owner === 'player') {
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

    // Security tier perks: red coverage area, red direction cone and full-map sweep.
    if (st.securityZones) {
      for (const z of st.securityZones) {
        const cx = mx(z.x), cy = my(z.z), rr = Math.max(5, z.range * scale);
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox, oy, mapW * scale, mapH * scale);
        ctx.clip();
        if (z.global) {
          ctx.fillStyle = 'rgba(232,73,60,0.08)';
          ctx.fillRect(ox, oy, mapW * scale, mapH * scale);
        }
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.fillStyle = z.rank >= 3 ? 'rgba(232,73,60,0.10)' : 'rgba(232,73,60,0.05)';
        ctx.fill();
        ctx.strokeStyle = z.rank >= 3 ? 'rgba(255,74,58,0.85)' : 'rgba(232,73,60,0.55)';
        ctx.lineWidth = z.rank >= 2 ? 1.4 : 1;
        ctx.stroke();
        if (z.rank >= 1) {
          // Red cone in the direction of the nearest detected monster.
          const dir = Math.PI / 2 - (z.angle || 0);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, rr, dir - 0.42, dir + 0.42);
          ctx.closePath();
          ctx.fillStyle = z.rank >= 3 ? 'rgba(232,73,60,0.30)' : 'rgba(232,73,60,0.16)';
          ctx.fill();
        }
        ctx.restore();
      }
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
        const px = mx(m.x), py = my(m.z);
        if (m.outline) {
          ctx.strokeStyle = '#ff2f1e';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(px, py, 4.4, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (m.marked) {
          ctx.strokeStyle = '#ffd76a';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(px, py, 6.4, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#e8493c';
        ctx.beginPath();
        ctx.arc(px, py, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Story Mode: cursed nodes stay visible on the minimap so Wayne or the survivors can track them.
    if (st.storyInfo?.nodes?.length) {
      for (const n of st.storyInfo.nodes) {
        const nx = mx(n.x), ny = my(n.z);
        ctx.save();
        ctx.translate(nx, ny);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = n.hp <= 0 ? '#5c4a7a' : '#c98bff';
        ctx.strokeStyle = '#f2e6ff';
        ctx.lineWidth = 1;
        ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
        ctx.strokeRect(-3.2, -3.2, 6.4, 6.4);
        ctx.restore();
      }
    }
    ctx.fillStyle = st.mode === 'monster' ? '#e8493c' : (st.storyInfo?.isWayne ? '#8fe8ff' : '#f2ede3');
    ctx.beginPath();
    ctx.arc(mx(st.actorX), my(st.actorZ), 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  setAbilities(def) {
    this._buildRadialAbilities(def);
    const wrap = $('abilities');
    wrap.innerHTML = '';
    this.abilityEls.clear();
    if (!def) return;
    const survivor = this.game.mode === 'solo';
    def.forEach((name, i) => {
      const ab = survivor ? SURVIVOR_ABILITY_INFO[name] : ABILITIES[name];
      if (!ab) return;
      const b = document.createElement('button');
      b.className = 'ability';
      const keyLabel = i === 9 ? '0' : `${i + 1}`;
      b.innerHTML = `<b>${ab.name.toUpperCase()}</b><small>${keyLabel} · ${survivor ? 'ability' : (ab.cost ? `${ab.cost} fury` : 'toggle')}</small><span class="cd" style="transform:scaleY(0)"></span>`;
      b.addEventListener('click', () => survivor ? this.game.useSurvivorAbility(name) : this.game.useMonsterAbility(name));
      wrap.appendChild(b);
      this.abilityEls.set(name, { el: b, cd: b.querySelector('.cd') });
    });
  }

  updateAbilities(now) {
    if (this.game.mode === 'solo') {
      for (const [name, entry] of this.abilityEls) {
        const info = SURVIVOR_ABILITY_INFO[name];
        const cd = Math.max(0, (this.game.survivorAbilityCd?.[name] || 0) - now);
        const total = this.game.abilityCooldown?.(name) || info?.cooldown || 1;
        const pct = info ? clamp(cd / total, 0, 1) : 0;
        let off = cd > 0 || !this.game.player?.alive;
        if (name === 'guardian' && (this.game.story?.guardianCharges || 0) <= 0) off = true;
        entry.cd.style.transform = `scaleY(${pct})`;
        entry.el.disabled = off;
        const rad = this._radialAbilityEls.get(name);
        if (rad) { rad.cd.style.transform = `scaleY(${pct})`; rad.btn.disabled = off; }
      }
      return;
    }
    const m = this.game.monsterPlayer;
    if (!m) return;
    for (const [name, entry] of this.abilityEls) {
      const cd = m.abilityCd[name] || 0;
      const total = ABILITIES[name].cooldown;
      const pct = clamp(cd / total, 0, 1);
      const off = cd > 0 || m.stamina < ABILITIES[name].cost;
      entry.cd.style.transform = `scaleY(${pct})`;
      entry.el.disabled = off;
      const rad = this._radialAbilityEls.get(name);
      if (rad) { rad.cd.style.transform = `scaleY(${pct})`; rad.btn.disabled = off; }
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
      if (this._promptSig !== null) { this._promptSig = null; this.promptEl.classList.add('hidden'); }
      return;
    }
    const sig = `${key}|${text}`;
    if (this._promptSig === sig) return;
    this._promptSig = sig;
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
    setTimeout(() => el.remove(), 3600);
    if (this.toastsEl.children.length > 3) this.toastsEl.firstChild.remove();
  }

  flashDamage() {
    this.hud.animate?.([{ filter: 'brightness(1)' }, { filter: 'brightness(1.6) hue-rotate(-20deg)' }, { filter: 'brightness(1)' }], { duration: 220 });
  }

  clearHudState() { this.lastHud = {}; }

  /* --------------------------- build drawer --------------------------- */
  _costText(cost) {
    if (!cost) return '';
    const parts = [];
    if (cost.cash) parts.push(`${formatBig(cost.cash)} cash`);
    if (cost.scrap) parts.push(`${formatBig(cost.scrap)} scrap`);
    if (cost.ore) parts.push(`${formatBig(cost.ore)} ore`);
    if (cost.gold) parts.push(`${formatBig(cost.gold)} gold`);
    if (cost.power) parts.push(`${formatBig(cost.power)} electric`);
    return parts.join(' · ') || 'Free';
  }

  /** Rate text with fixed decimals for small values and exact Big text for huge ones. */
  _scaledRateText(v, digits = 2, ...factors) {
    let b = toBig(v);
    for (const f of factors) b = b.mulNum(Number(f) || 0);
    const n = b.toNumber();
    if (Number.isFinite(n) && Math.abs(n) < 1e15) return n.toFixed(digits);
    return formatBig(b);
  }

  _missingText(cost) {
    const res = this.game.resources || {};
    const resBig = (k) => (res.getBig ? res.getBig(k) : toBig(res[k]));
    const miss = [];
    const add = (key, label) => {
      const d = toBig(cost?.[key] ?? 0).sub(resBig(key));
      if (d.sign > 0) miss.push(`${formatBig(d)} more ${label}`);
    };
    add('cash', 'cash'); add('scrap', 'scrap'); add('ore', 'ore'); add('gold', 'gold'); add('power', 'electric');
    return miss.length ? `Need ${miss.join(' and ')}` : '';
  }

  openBuild(room, selected) {
    this.closeRadial();
    this.buildPanel.classList.remove('hidden');
    this.buildEls.clear();
    if (!room) {
      $('build-room-name').textContent = 'Claim a bedroom first.';
      $('build-grid').innerHTML = '';
      const emptyTabs = $('build-tabs');
      if (emptyTabs) emptyTabs.innerHTML = '';
      return;
    }
    const traitName = room.trait && room.trait !== 'normal' ? ` · ${ROOM_TRAITS[room.trait]?.name || room.trait}` : '';
    const expLvl = Number(room.expandLevel) || (room.expanded ? 1 : 0);
    const expMax = room.noExpand ? 0 : 3;
    const expandTag = expLvl > 0 ? ` (${expLvl} BAY${expLvl === 1 ? '' : 'S'} EXPANDED)` : '';
    const diamondDoor = Boolean(room.door.diamond);
    const doorLabel = diamondDoor
      ? `Diamond Door (UNBREAKABLE) LV ${room.door.level}`
      : `Door ${doorTierName(room.door.level)} (LV ${room.door.level})`;
    if (this.game.gladiator) {
      const rd = gladiatorRoomDef(room.roomLevel || 0);
      const enemyTier = Math.max(1, (this.game.world?._enemyTier || 0) + 1);
      $('build-room-name').textContent = `${rd.name} · ${room.slots.length} build spots · ${room.storage} ore storage · +${Math.round((room.efficiency - 1) * 100)}% production · Enemy quarter Tier ${enemyTier}`;
    } else {
      $('build-room-name').textContent = `${room.name}${traitName} · ${room.slots.length} spots${expandTag} · ${doorLabel}`;
    }
    const helpEl = $('build-help');
    if (helpEl) helpEl.textContent = this.game.gladiator
      ? 'Gladiator quarter: pick a structure, then tap a glowing slot in your room. Structures need electric to run: build a Generator first. Expand the quarter with cash and ore to widen the 3D room, add build spots, raise ore storage, boost production and unlock the Research Station (Training Hall) and Academy (War Quarters). Every structure can be upgraded with cash. Tap a built station in your room and press USE to use it. Scrap is not used in Gladiator mode.'
      : 'Select a structure, then tap a build slot in your room. Slots glow when free. Tap any structure to upgrade or repair it. Upgrades have no cap and cost double each level. Scrap is only for repairs and Repair Station upgrades. Ores cost electric and pay cash every second; Gold Ore also pays gold, and its upgrades double both outputs. Generators double their electric and scrap output at each upgrade. Resources have no cap: cash, scrap, electric, gold and research keep building past Googol. Turrets and missile batteries need electric from a generator and fire through walls. Tap a turret or choose one here to see its range circle. Scrap piles in the halls give free scrap. Collect them with USE.';
    this._buildRateNow = this._roomRates(room);
    const resEl = $('build-res');
    if (resEl) resEl.textContent = this._buildResourceLine(room);
    const grid = $('build-grid');
    grid.innerHTML = '';
    const res = this.game.resources;
    const costParts = (cost) => this._costText(cost);
    const addItem = (def, kind, tag) => {
      if (kind === '__door' && this.game.gladiator) return;
      const locked = this.game.gladiator && kind !== '__door' ? gladiatorStructureLock(kind, room.roomLevel || 0) : null;
      const limit = this.game.structureLimit ? this.game.structureLimit(kind) : Infinity;
      const placed = Number.isFinite(limit) ? (this.game.structures || []).filter((st) => st.kind === kind && !st.dead).length : 0;
      const cap = Number.isFinite(limit) ? limit : 0;
      const already = Number.isFinite(limit) && placed >= limit;
      const blocked = (kind === 'expand' && expLvl >= expMax) || already || Boolean(locked);
      const affordable = this.game.canAfford(def.cost) && !blocked;
      const el = document.createElement('button');
      el.className = `build-item${selected === kind ? ' selected' : ''}${affordable ? '' : ' cant'}${locked ? ' locked' : ''}`;
      el._cost = def.cost;
      el._locked = Boolean(locked || (kind === 'expand' && expLvl >= expMax));
      const missText = this._missingText(def.cost);
      const notes = [];
      if (locked) notes.push(`LOCKED · ${locked}`);
      if (kind === 'expand' && expLvl >= expMax) notes.push(room.noExpand ? 'Inner crypt chamber: cannot expand' : 'Room cannot expand further (max 3 bays)');
      if (already) notes.push(cap === 1 ? 'Only one can be placed' : `Limit ${cap} placed`);
      const rateNum = toBig(this._buildRateNow.power).toNumber();
      if (def.cost.power) {
        notes.push(rateNum > 0
          ? `Charges in ${Math.ceil(def.cost.power / rateNum)} s at +${this._scaledRateText(this._buildRateNow.power, 1)} electric/s`
          : `Needs a Generator: level 1 makes +8 electric/s (${Math.ceil(def.cost.power / 8)} s)`);
      }
      if (!affordable && missText) notes.push(missText);
      const noteHtml = notes.length ? `<span class="need">${notes.join(' · ')}</span>` : '';
      const descText = this.game.gladiator && kind === 'generator'
        ? 'Produces electric to power your stations. Higher levels double electric output. Quarter production efficiency boosts it further.'
        : (def.desc || '');
      el.innerHTML = `<b>${tag} ${def.name}</b><span class="cost">${costParts(def.cost)}</span>${noteHtml}<small>${descText}</small>`;
      el.addEventListener('click', () => {
        this.game.audio.play('click');
        if (kind === '__door') this.game.upgradeDoor();
        else this.game.chooseBuild(kind);
      });
      grid.appendChild(el);
      this.buildEls.set(kind, el);
    };
    // Category tabs: Structures is always shown. Turrets, Traps, Ores, Security
    // and Guard appear only when at least one structure in them is unlocked.
    const available = this.game.gladiator ? [...GLADIATOR_STRUCTURES] : BUILD_ORDER.filter((id) => this.game.canBuildKind(id));
    if (selected && selected !== '__door' && available.includes(selected)) this._buildCat = buildCategory(selected);
    if (!this._buildCat || !BUILD_CATEGORIES.some((c) => c.id === this._buildCat)) this._buildCat = 'structures';
    const tabs = BUILD_CATEGORIES.map((cat) => {
      const count = available.filter((id) => buildCategory(id) === cat.id).length;
      return cat.id === 'structures' || count > 0 ? { ...cat, count } : null;
    }).filter(Boolean);
    if (!tabs.some((t) => t.id === this._buildCat)) this._buildCat = 'structures';
    const tabsEl = $('build-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = '';
      for (const cat of tabs) {
        const b = document.createElement('button');
        b.className = `build-tab${this._buildCat === cat.id ? ' active' : ''}`;
        b.dataset.buildCat = cat.id;
        b.textContent = cat.name;
        b.addEventListener('click', () => {
          this.game.audio.play('click');
          this._buildCat = cat.id;
          this.openBuild(room, null);
        });
        tabsEl.appendChild(b);
      }
    }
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
    if (this._buildCat === 'structures') addItem(doorDef, '__door', '▤');
    if (this.game.gladiator && this._buildCat === 'structures') this._addGladiatorExpandCard(room, grid);
    for (const id of available) {
      if (buildCategory(id) !== this._buildCat) continue;
      addItem(STRUCTURES[id], id, STRUCTURES[id].icon || '▪');
    }
  }

  /** Expansion card for the Gladiator quarter: shows cost, next tier and visible benefits. */
  _addGladiatorExpandCard(room, grid) {
    const level = Number(room.roomLevel) || 0;
    const cost = gladiatorRoomCost(level);
    const next = gladiatorRoomDef(level + 1);
    const current = gladiatorRoomDef(level);
    const can = Boolean(cost) && this.game.canAfford(cost);
    const el = document.createElement('button');
    el.className = `build-item build-expand${cost ? (can ? '' : ' cant') : ' cant locked'}`;
    el._cost = cost || null;
    el._locked = !cost;
    if (cost) {
      const miss = this._missingText(cost);
      el.innerHTML = `<b>⌂ EXPAND ROOM → ${next.name}</b><span class="cost">${this._costText(cost)}</span>${miss ? `<span class="need">${miss}</span>` : ''}<small>${next.benefit} The 3D quarter, its slots and the iron gate visibly expand. ${current.name} → ${next.name} (LV ${next.level}).</small>`;
    } else {
      el.innerHTML = `<b>⌂ QUARTER MAXED · ${current.name}</b><span class="cost">MAX</span><small>Your quarter has every expansion: ${room.slots.length} build spots, ${room.storage} ore storage, +${Math.round((room.efficiency - 1) * 100)}% production.</small>`;
    }
    el.addEventListener('click', () => {
      this.game.audio.play('click');
      if (!cost) return;
      this.game.expandGladiatorRoom();
    });
    grid.appendChild(el);
    this.buildEls.set('expand', el);
  }

  /* Electric and scrap rates from the player's built generators in one room. */
  _roomRates(room) {
    const g = this.game;
    let power = Big.zero, scrap = Big.zero, generators = 0;
    const theo = g.player?.def.id === 'theo' ? 1.2 : 1;
    const eff = Number(room?.efficiency) || 1;
    for (const s of g.structures) {
      if (s.dead || !s.built || s.room !== room || s.kind !== 'generator') continue;
      generators++;
      power = power.add(toBig(s.generatorPowerAt()).mulNum(theo * eff));
      scrap = scrap.add(g.gladiator ? Big.zero : toBig(s.generatorScrapAt()).mulNum(eff));
    }
    return { power, scrap, generators, eff };
  }

  _buildResourceLine(room) {
    const g = this.game;
    const rate = this._roomRates(room);
    if (g.gladiator) {
      const head = `You have ${fmt(g._resText ? g._resText('cash') : g.resources?.cash)} cash · ${fmt(g._resText ? g._resText('power') : g.resources?.power)} electric · ${fmt(g._resText ? g._resText('ore') : g.resources?.ore)} / ${room.storage} ore · ${fmt(g._resText ? g._resText('research') : g.resources?.research)} run research.`;
      const effLine = ` Quarter production +${Math.round((rate.eff - 1) * 100)}%.`;
      if (rate.generators) return `${head} Your ${rate.generators === 1 ? 'generator adds' : `${rate.generators} generators add`} +${this._scaledRateText(rate.power, 1)} electric/s.${effLine}`;
      return `${head} No generator yet: build one for +8 electric/s. Structures need electric to work.${effLine}`;
    }
    const head = `You have ${fmt(g._resText ? g._resText('cash') : g.resources?.cash)} cash · ${fmt(g._resText ? g._resText('scrap') : g.resources?.scrap)} scrap · ${fmt(g._resText ? g._resText('power') : g.resources?.power)} electric · ${fmt(g._resText ? g._resText('gold') : g.resources?.gold)} gold.`;
    if (rate.generators) return `${head} Your ${rate.generators === 1 ? 'generator adds' : `${rate.generators} generators add`} +${this._scaledRateText(rate.power, 1)} electric/s and +${this._scaledRateText(rate.scrap, 2)} scrap/s.`;
    return `${head} No generator yet: build one for +8 electric/s and +0.5 scrap/s.`;
  }

  refreshBuildLive() {
    const room = this.game.playerRoom;
    if (!room) return;
    const resEl = $('build-res');
    if (resEl) resEl.textContent = this._buildResourceLine(room);
    for (const [kind, el] of this.buildEls) {
      if (!el?._cost) continue;
      const can = this.game.canAfford(el._cost);
      el.classList.toggle('cant', Boolean(el._locked) || !can);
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
    const perkCat = ['turrets', 'traps', 'security'].includes(buildCategory(s.kind)) ? buildCategory(s.kind) : null;
    if (perkCat) {
      const perk = tierPerkInfo(perkCat, s.def.tier || 'common');
      if (perk && s.def?.rarity === 'mythic') {
        rows.push(['Rarity', 'Mythic']);
        rows.push(['Mythic perk', 'Every hit blasts nearby monsters with burn and chains to 6 more.']);
      } else if (perk) {
        rows.push(['Tier', `${perk.tierName} · ${perk.name}`]);
        rows.push(['Tier perk', perk.desc]);
      }
    }
    // Stats below include the tier perk bonuses.
    const P = s.tierPerks ? s.tierPerks() : {};
    const pDmg = P.dmg || 1, pRange = P.range || 1, pRate = P.rate || 1, pInterval = P.interval || 1, pDuration = P.duration || 1;
    if (s.kind === 'bed') {
      rows.push(['Cash income', `+${s.incomeAt().toFixed(0)} cash/s`]);
      if (up) rows.push(['Next level', `+${s.incomeAt(s.level + 1).toFixed(0)} cash/s`]);
    } else if (isTurretKind(s.kind)) {
      const b = s.def.behavior || s.kind;
      if (b === 'impaler') rows.push(['Effect', 'Pins a monster. It cannot move or attack.']);
      if (b === 'frostTurret') rows.push(['Effect', `Slows monsters by ${Math.round(Math.min(0.92, s.slowAt() + (P.slowBonus || 0)) * 100)}%`]);
      if (b === 'railTurret' || b === 'longshotTurret') rows.push(['Effect', 'Long-range heavy shot']);
      if (b === 'wayneTurret') {
        const dmgAt = (lv) => (s.wayneRevengeDamageAt ? s.wayneRevengeDamageAt(lv) : s.turretDamageAt(lv) * pDmg);
        const rateAt = (lv) => (s.wayneRevengeFireRateAt ? s.wayneRevengeFireRateAt(lv) : s.turretFireRateAt(lv) * pRate);
        rows.push(['Effect', 'Each upgrade doubles damage and fire rate. Range stays the same.']);
        rows.push(['Damage', dmgAt().toFixed(1)]);
        rows.push(['Fire rate', `${rateAt().toFixed(2)} /s`]);
        rows.push(['Range', `${s.turretRangeAt().toFixed(1)} m`]);
        if (up) rows.push(['Next level', `damage ${dmgAt(s.level + 1).toFixed(1)}, fire rate ${rateAt(s.level + 1).toFixed(2)}/s, range ${s.turretRangeAt(s.level + 1).toFixed(1)} m`]);
      } else {
        rows.push(['Damage', (s.turretDamageAt() * pDmg).toFixed(1)]);
        if (b === 'impaler') rows.push(['Bleed', `${(s.bleedAt() * pDmg).toFixed(1)} hp/s while pinned`]);
        rows.push(['Fire rate', `${(s.turretFireRateAt() * pRate).toFixed(2)} /s`]);
        rows.push(['Range', `${(s.turretRangeAt() * pRange).toFixed(1)} m`]);
        if (b === 'missile') rows.push(['Blast radius', `${Math.max(s.splashAt(), P.splash || 0).toFixed(1)} m`]);
        if (up) {
          const next = b === 'impaler'
            ? `damage ${(s.turretDamageAt(s.level + 1) * pDmg).toFixed(1)}, bleed ${(s.bleedAt(s.level + 1) * pDmg).toFixed(1)}/s, fire rate ${(s.turretFireRateAt(s.level + 1) * pRate).toFixed(2)}/s, range ${(s.turretRangeAt(s.level + 1) * pRange).toFixed(1)} m`
            : `damage ${(s.turretDamageAt(s.level + 1) * pDmg).toFixed(1)}, fire rate ${(s.turretFireRateAt(s.level + 1) * pRate).toFixed(2)}/s, range ${(s.turretRangeAt(s.level + 1) * pRange).toFixed(1)} m`;
          rows.push(['Next level', next]);
        }
      }
    } else if (isTrapKind(s.kind) && (s.def.behavior || s.kind) !== 'slowTrap') {
      const b = s.def.behavior || s.kind;
      rows.push(['Damage', (s.trapDamageAt() * pDmg).toFixed(1)]);
      if (b === 'flameTrap') rows.push(['Burn', `${(s.burnAt() * pDmg).toFixed(1)} hp/s for ${(3 * pDuration).toFixed(1)} s`]);
      if (b === 'spikeTrap') rows.push(['Power', 'None needed']);
      rows.push(['Trigger interval', `${((s.def.interval || 0) * pInterval).toFixed(2)} s`]);
      rows.push(['Range', `${(s.def.range * pRange).toFixed(1)} m`]);
      if (up) rows.push(['Next level', `damage ${(s.trapDamageAt(s.level + 1) * pDmg).toFixed(1)}`]);
    } else if (isTrapKind(s.kind)) {
      const slow = Math.min(0.92, s.slowAt() + (P.slowBonus || 0));
      rows.push(['Slow', `${Math.round(slow * 100)}%`]);
      rows.push(['Range', `${(s.def.range * pRange).toFixed(1)} m`]);
    } else if (['camera', 'thermalCamera', 'motionSensor', 'radarSensor', 'strobeLight', 'alarm'].includes(s.def.behavior || s.kind)) {
      const raw = s.def.behavior || s.kind;
      const b = raw === 'thermalCamera' ? 'camera' : raw === 'radarSensor' ? 'motionSensor' : raw;
      const range = s.def.range + (s.level - 1) * (s.def.rangePerLevel || (b === 'alarm' ? 1.5 : 0));
      rows.push(['Range', `${(range * (s.securityRangeMult ? s.securityRangeMult() : 1) * pRange).toFixed(1)} m`]);
      if (b === 'motionSensor') rows.push(['Effect', 'Reveals nearby monsters on the minimap']);
      if (b === 'strobeLight') rows.push(['Effect', `Slows monsters by ${Math.round(Math.min(0.92, s.slowAt() + (P.slowBonus || 0)) * 100)}%`]);
      if (b === 'alarm') rows.push(['Effect', `Warns of monsters and adds ${s.def.doorArmor || 25} door armour`]);
      if (b === 'camera') rows.push(['Effect', 'Reveals monsters on the minimap']);
    } else if (s.kind === 'guardHelper' || s.kind === 'assaultHelper') {
      const mode = this.game.helperMode === 'defend' ? 'defend' : 'hunt';
      rows.push(['Role', s.kind === 'guardHelper'
        ? 'Walks with you, takes hits and attacks monsters that come close'
        : (mode === 'hunt' ? 'Tracks and hunts monsters across the hall' : 'Patrols your hall and attacks monsters near your doors')]);
      rows.push(['Attack', s.helperDamageAt ? s.helperDamageAt().toFixed(1) : (s.def.damage || 0)]);
      rows.push(['Attack rate', `${s.helperRateAt ? s.helperRateAt().toFixed(2) : (s.def.fireRate || 0)} /s`]);
      rows.push(['Range', `${(s.helperRangeAt ? s.helperRangeAt() : (s.def.range || 0)).toFixed(1)} m`]);
      if (s.kind === 'guardHelper') rows.push(['Guard radius', `${(s.helperGuardRadiusAt ? s.helperGuardRadiusAt() : 4).toFixed(1)} m`]);
      else rows.push(['Hunt radius', `${(s.helperHuntRadiusAt ? s.helperHuntRadiusAt() : 15).toFixed(1)} m`]);
      const armLvl = s.armoryLevel ? s.armoryLevel() : 0;
      const gun = armoryGunFor(armLvl);
      rows.push(['Armory level', `${armLvl} (+${armLvl * 30}% attack and health)`]);
      rows.push(['Gear', gun ? `${gun.name} · Body armor (model packs)` : `No gun yet · Pistol and body armor at Armory LV ${ARMORY_GUN_LEVEL}`]);
      if (up) {
        rows.push(['Next level', s.kind === 'guardHelper'
          ? `guard radius ${s.helperGuardRadiusAt(s.level + 1).toFixed(1)} m`
          : `fire rate ${s.helperRateAt(s.level + 1).toFixed(2)} /s, range ${s.helperRangeAt(s.level + 1).toFixed(1)} m`]);
      }
    } else if (s.kind === 'armory') {
      const gun = armoryGunFor(s.level);
      const nextGun = HELPER_GUNS.find((g) => g.level > s.level);
      rows.push(['Effect', '+30% helper attack and health per level']);
      rows.push(['Gear', 'Every level changes helper armor and weapons']);
      rows.push(['Gun tier', gun
        ? `${gun.name} (helpers also wear body armor)`
        : `Body armor and Pistol at LV ${ARMORY_GUN_LEVEL}`]);
      if (HELPER_GUNS.some((g) => g.level > (gun ? gun.level : 0))) rows.push(['Next gun', `LV ${nextGun.level}: ${nextGun.name}`]);
      rows.push(['Order', this.game.helperMode === 'defend' ? 'DEFEND · patrol the hall and guard your doors' : 'HUNT · track and hunt monsters']);
      if (up) rows.push(['Next level', `+${Math.round((s.level + 1) * 30)}% helper attack and health`]);
    } else if (s.kind === 'repairStation') {
      rows.push(['Door repair', `+${s.repairAmountAt().toFixed(1)} hp every ${s.repairIntervalAt().toFixed(2)} s`]);
      rows.push(['Repair rate', `+${s.repairPerSecondAt().toFixed(1)} hp/s`]);
      if (up) rows.push(['Next level', `+${s.repairAmountAt(s.level + 1).toFixed(1)} hp every ${s.repairIntervalAt(s.level + 1).toFixed(2)} s (${s.repairPerSecondAt(s.level + 1).toFixed(1)} hp/s)`]);
    } else if (s.kind === 'researchStation') {
      const rate = s.researchAt ? s.researchAt() : (s.def.research || 0) * 2 ** (s.level - 1);
      if (this.game.gladiator) {
        rows.push(['Stored research', this._researchExact(toBig(s.researchStore).floor())]);
        rows.push(['Research rate', `+${rateText(rate, 2)} /s`]);
        rows.push(['Storage', 'No limit']);
        rows.push(['Power', s.powered ? 'POWERED' : 'NEEDS ELECTRIC (0.35/s)']);
        rows.push(['Collection', 'Stand at the station and press USE to collect']);
        if (up && s.researchAt) rows.push(['Next level', `+${rateText(s.researchAt(s.level + 1), 2)} /s, no storage cap`]);
      } else {
        rows.push(['Research', `+${rateText(rate, 2)} /s`]);
        rows.push(['Each upgrade', 'Doubles research output']);
        if (up && s.researchAt) rows.push(['Next level', `+${rateText(s.researchAt(s.level + 1), 2)} /s`]);
      }
    } else if (s.kind === 'computerStation') {
      rows.push(['Secret', 'Bram only · level-1 Health Station in a corner of the room or any expanded bay + level-1 Solar Crown in the same room']);
      rows.push(['USE', 'Permanently unlocks everything in Endgame & Collection']);
      rows.push(['Vanishes', 'If the Health Station or Solar Crown gains a level']);
    } else if (s.kind === 'cursedStation') {
      const rate = s.bloodAt ? s.bloodAt() : (s.def.blood || 0);
      rows.push(['Blood', `+${rate.toFixed(2)} /s in Wayne\'s campaign`]);
      rows.push(['Shop', 'Press EVOLVE (M) to spend blood on mutations and ability upgrades']);
      if (up && s.bloodAt) rows.push(['Next level', `+${s.bloodAt(s.level + 1).toFixed(2)} /s`]);
    } else if (s.kind === 'healthStation') {
      const cap = s.healthCapAt ? s.healthCapAt() : 75;
      const rate = s.healthRateAt ? s.healthRateAt() : 6;
      rows.push(['Health charge', `${Math.floor(s.charge || 0)} / ${cap}`]);
      rows.push(['Heal', 'USE heals you and spends charge (1 charge = 1 HP)']);
      rows.push(['Recharge', `+${rate.toFixed(1)} HP/s while powered`]);
      rows.push(['Power', s.powered ? 'POWERED' : 'NEEDS ELECTRIC (0.25/s)']);
      if (up) rows.push(['Next level', `capacity ${s.healthCapAt ? s.healthCapAt(s.level + 1) : cap + 25}, recharge +${(s.healthRateAt ? s.healthRateAt(s.level + 1) : rate + 2).toFixed(1)}/s`]);
    } else if (s.kind === 'oreMiningStation') {
      const rate = s.oreRateAt ? s.oreRateAt() : 0.28;
      const cashRate = s.oreCashRateAt ? s.oreCashRateAt() : rate * (s.def.oreCash || 20);
      const eff = Number(s.room?.efficiency) || 1;
      rows.push(['Cash income', `+${(cashRate * eff).toFixed(2)} cash/s`]);
      rows.push(['Mining rate', `+${(rate * eff).toFixed(2)} ore/s, converted to cash`]);
      rows.push(['Value', `${s.def.oreCash || 20} cash per ore`]);
      rows.push(['Power', s.powered ? 'POWERED' : 'NEEDS ELECTRIC (0.2/s)']);
      rows.push(['Collection', 'No need to collect: cash is added while powered']);
      if (up) rows.push(['Next level', `cash +${(((s.oreRateAt ? s.oreRateAt(s.level + 1) : rate + 0.16) * (s.def.oreCash || 20)) * eff).toFixed(2)}/s`]);
    } else if (s.kind === 'academy') {
      const run = this.game.academyState ? this.game.academyState() : { academyLevels: this.game.academyLevels || {}, research: 0 };
      const total = ACADEMY_UPGRADES.reduce((sum, u) => sum + academyLevel(run, u.id), 0);
      const baseTotal = ACADEMY_UPGRADES.reduce((sum, u) => sum + Math.max(0, Math.floor(Number(run.academyBase?.[u.id]) || 0)), 0);
      const eff = Number(s.room?.efficiency) || 1;
      const rate = s.academyResearchAt ? s.academyResearchAt() : 0.1 * 2 ** Math.max(0, s.level - 1);
      const nextRate = s.academyResearchAt ? s.academyResearchAt(s.level + 1) : 0.1 * 2 ** Math.max(0, s.level);
      rows.push(['Effect', 'Opens the Academy upgrade screen']);
      rows.push(['Passive research', `+${this._scaledRateText(rate, 2, eff)} /s (doubles each level)`]);
      rows.push(['Academy levels bought', `${total} (this run)`]);
      if (baseTotal > 0 || prestigeLevel(this.game.save) >= ACADEMY_KEEP_PRESTIGE) rows.push(['Permanent base', `${baseTotal} levels`]);
      const keepPct = Math.round(runResearchKeep(prestigeLevel(this.game.save)) * 100);
      rows.push(['Run research', `${this._researchExact(run.research)} · ${keepPct}% banked at run end`]);
      rows.push(['Power', s.powered ? 'POWERED' : 'NEEDS ELECTRIC (0.25/s)']);
      if (up) rows.push(['Next level', `passive research +${this._scaledRateText(nextRate, 2, eff)}/s`]);
    } else if (s.kind === 'diamondSwitch') {
      rows.push(['Switch', s.on ? 'ON · Diamond Doors active · base speed' : 'OFF · Diamond Doors inactive · normal speed']);
      rows.push(['Effect', 'Every owned room door and connecting door becomes an unbreakable Diamond Door']);
      rows.push(['Speed', s.on ? 'Movement speed returns to the original base speed (speed bonuses pause)' : 'Normal movement speed with all your speed bonuses']);
      rows.push(['Works', 'Any character · any mode · online co-op']);
      rows.push(['Control', 'Use the button below to turn Diamond Doors and base speed on or off']);
    } else if (s.kind === 'generator') {
      const eff = Number(s.room?.efficiency) || 1;
      if (this.game.gladiator) {
        rows.push(['Electric', `+${this._scaledRateText(s.generatorPowerAt(), 1, eff)} /s`]);
        rows.push(['Quarter efficiency', `+${Math.round((eff - 1) * 100)}%`]);
        rows.push(['Role', 'Powers the Health Station, Ore Mining Station, Research Station and Academy']);
        if (up) rows.push(['Next level', `electric ${this._scaledRateText(s.generatorPowerAt(s.level + 1), 1, eff)}/s`]);
      } else {
        rows.push(['Electric', `+${rateText(s.generatorPowerAt(), 1)} /s`]);
        rows.push(['Scrap', `+${rateText(s.generatorScrapAt(), 2)} /s`]);
        if (up) rows.push(['Next level', `electric ${rateText(s.generatorPowerAt(s.level + 1), 1)}/s, scrap ${rateText(s.generatorScrapAt(s.level + 1), 2)}/s`]);
      }
    } else if (s.def.kind === 'income' && s.def.income) {
      rows.push(['Cash income', `+${fmt(s.incomeAt())} cash/s`]);
      if (s.def.gold) rows.push(['Gold income', `+${fmt(s.goldAt())} gold/s`]);
      if (up) {
        const next = s.def.gold ? `cash ${fmt(s.incomeAt(s.level + 1))}/s, gold ${fmt(s.goldAt(s.level + 1))}/s` : `cash ${fmt(s.incomeAt(s.level + 1))}/s`;
        rows.push(['Next level', next]);
      }
    }
    const bulk = this.upgradeBulk || 1;
    let bulkLevels = 0;
    let bulkTotal = null;
    if (up && s.built && bulk !== 1) {
      const limit = bulk === 'max' ? Infinity : Math.max(1, Number(bulk) || 1);
      let total = { cash: 0, scrap: 0, gold: 0, power: 0 };
      for (let i = 0; i < limit; i++) {
        const c = doublingCost(s.def.upgrade, s.level + i);
        if (!c) break;
        const next = addCosts(total, c);
        if (!this.game.canAfford(next)) break;
        total = next;
        bulkLevels++;
      }
      bulkTotal = total;
    }
    rows.push(['Upgrade', up ? this._costText(up) : 'MAX LEVEL']);
    if (up && bulk !== 1) {
      rows.push(['Bulk upgrade', bulkLevels ? `${bulkLevels} level${bulkLevels === 1 ? '' : 's'} · ${this._costText(bulkTotal)}` : 'Not enough resources']);
    }
    rows.push(['Repair', rep ? this._costText(rep) : 'FULL HEALTH']);
    $('struct-stats').innerHTML = rows.map(([a, b]) => `<div class="row"><span>${a}</span><b>${b}</b></div>`).join('');
    $('btn-struct-upgrade').disabled = !up || !s.built || (bulk !== 1 && bulkLevels === 0);
    const bulkName = bulk === 'max' ? 'MAX' : `x${bulk}`;
    $('btn-struct-upgrade').textContent = !s.built ? 'BUILDING…' : !up ? 'MAX LEVEL' : bulk === 1 ? `UPGRADE TO LV ${s.level + 1}` : bulkLevels ? `UPGRADE ${bulkName} · LV ${s.level} → ${s.level + bulkLevels}` : `UPGRADE ${bulkName}`;
    document.querySelectorAll('#struct-bulk [data-bulk]').forEach((b) => {
      b.classList.toggle('active', b.dataset.bulk === String(bulk));
      b.disabled = !up || !s.built;
    });
    $('btn-struct-repair').disabled = !rep;
    const refundParts = [];
    const refund = (v) => toBig(v).mulNum(0.5).mulNum(s.level).round();
    const cashRefund = refund(s.def.cost.cash || 0);
    const scrapRefund = refund(s.def.cost.scrap || 0);
    const powerRefund = refund(s.def.cost.power || 0);
    const oreRefund = refund(s.def.cost.ore || 0);
    if (cashRefund.sign > 0) refundParts.push(`${formatBig(cashRefund)} CASH`);
    if (scrapRefund.sign > 0) refundParts.push(`${formatBig(scrapRefund)} SCRAP`);
    if (oreRefund.sign > 0) refundParts.push(`${formatBig(oreRefund)} ORE`);
    if (powerRefund.sign > 0) refundParts.push(`${formatBig(powerRefund)} ELECTRIC`);
    $('btn-struct-destroy').textContent = `SALVAGE +${refundParts.join(' · ')}`;
    const toggleBtn = $('btn-struct-toggle');
    if (toggleBtn) {
      const isSwitch = s.kind === 'diamondSwitch';
      toggleBtn.classList.toggle('hidden', !isSwitch);
      if (isSwitch) {
        toggleBtn.disabled = !s.built;
        toggleBtn.textContent = !s.built ? 'BUILDING…' : s.on ? 'TURN OFF' : 'TURN ON';
      }
    }
    const acBtn = $('btn-struct-academy');
    if (acBtn) {
      const isAcademy = s.kind === 'academy';
      acBtn.classList.toggle('hidden', !isAcademy);
      if (isAcademy) {
        acBtn.disabled = !s.built || !s.powered;
        acBtn.textContent = !s.built ? 'BUILDING…' : !s.powered ? 'ACADEMY NEEDS POWER' : 'OPEN ACADEMY';
      }
    }
    const modeBox = $('armory-mode');
    if (modeBox) {
      const isArmory = s.kind === 'armory';
      modeBox.classList.toggle('hidden', !isArmory);
      if (isArmory) {
        const mode = this.game.helperMode === 'defend' ? 'defend' : 'hunt';
        $('btn-mode-hunt')?.classList.toggle('active', mode === 'hunt');
        $('btn-mode-defend')?.classList.toggle('active', mode === 'defend');
        const desc = $('armory-mode-desc');
        if (desc) desc.textContent = mode === 'hunt'
          ? 'HUNT: Assault Team tracks and hunts monsters. Defenders attack monsters that come close.'
          : 'DEFEND: Assault Team patrols your hall and attacks monsters near any of your doors. Defenders attack monsters that come close.';
      }
    }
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
    if (on) this.closeRadial();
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
    this._cancelBindCapture();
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
    // Invite links open this screen at once; do not keep the loading cover over it.
    document.getElementById('loading')?.classList.add('hidden');
    this.showScreen('online-screen');
    this.accountNotice = { text: '', bad: false };
    this._onlineSig = '';
    this.renderOnline(true);
    const online = this.game.online;
    this.loadAccountBoard(this.accountBoard.sort);
    try {
      const q = online?.flushRunQueue?.();
      if (q && typeof q.then === 'function') q.then(() => { if (this.currentScreen === 'online-screen') this.loadAccountBoard(this.accountBoard.sort); }).catch(() => {});
    } catch { /* offline */ }
    if (online?.account?.token) {
      const token = online.account.token;
      online.resumeAccount().then(async (account) => {
        if (!account) {
          if (!online.account) {
            this.accountNotice = { text: 'Your login expired. Log in again to update your score.', bad: true };
            this.renderOnline(true);
          }
          return;
        }
        if (online.account?.token !== token) return;
        await this.game.syncAccountProgress?.();
        this.renderOnline(true);
        this.loadAccountBoard(this.accountBoard.sort);
      }).catch(() => {});
    }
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

  _accountMsg(text, bad = true) {
    this.accountNotice = { text: text || '', bad };
    const el = $('account-msg');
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
    if (st.ownGame || Number(st.v) >= 4) {
      if (st.ended || room?.status === 'ended') return '<p class="muted">The host ended the session. Each player keeps their own game and rewards.</p>';
      const mapName = MAPS.find((m) => m.id === room?.mapId)?.name || room?.mapId || '';
      return `<div class="stats-list"><div class="row"><span>Session</span><b>Live · everyone plays their own game</b></div><div class="row"><span>Map</span><b>${esc(mapName)}</b></div><div class="row"><span>Mode</span><b>${room?.mode === 'endless' ? 'Endless Run' : 'Standard'}</b></div><div class="row"><span>Rooms</span><b>Each player claims their own room</b></div></div>`;
    }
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
      online.notice, online._closed, online.feed.length, online.inviteCode,
      online.account?.username, online.account?.cash, online.account?.research, online.account?.prestige,
      this.accountBoard?.sort, this.accountBoard?.list?.length || 0, this.accountBoard?.error || '',
      this.accountNotice?.text || '', this.accountNotice?.bad ? 1 : 0
    ]);
    if (!force && sig === this._onlineSig) return;
    this._onlineSig = sig;
    const statusEl = $('online-status');
    if (statusEl) {
      statusEl.textContent = online.inRoom
        ? `Room ${online.room.code} · ${online.isHost ? 'you are the host' : `host: ${online.room.hostName}`}`
        : 'Co-op room link, cloud save, account login and public Endless / Daily and cash / research / prestige boards. Needs internet; every other mode stays offline.';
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
            <p class="muted small">Share this code or invite link. A friend opens PLAY ONLINE → JOIN ROOM. Friends can also join late while the session is running. Each player plays their own game in their own room. Dorm: ${esc(mapName)} · Mode: ${room.mode === 'endless' ? 'Endless Run (no final dawn)' : 'Standard'}.</p>
            ${online.isHost ? `<div class="panel-actions" style="justify-content:flex-start"><button id="btn-coop-invite" class="primary">SHARE INVITE</button><button id="btn-coop-copy">COPY CODE</button></div><p class="muted small online-invite-link" id="online-invite-link">${esc(online.inviteLink())}</p>` : ''}
            <h4>PLAYERS (${online.players.length}/4)</h4>
            <ul class="online-list">${playersHtml}</ul>
            ${online.isHost
              ? `<div class="panel-actions" style="justify-content:flex-start"><button id="btn-coop-start" class="primary">${online.guestCount > 0 ? `START ${room.mode === 'endless' ? 'ENDLESS ' : ''}ONLINE SESSION` : `START MATCH + LIVE LINK${room.mode === 'endless' ? ' (ENDLESS)' : ''}`}</button><button id="btn-room-leave" class="danger">CLOSE ROOM</button></div>`
              : `<p class="muted">Waiting for the host to start the session. When the host starts, you enter your own game as your own survivor and claim your own room. If you drop, open PLAY ONLINE again to rejoin. You can also join a room that is already running.</p><div class="panel-actions" style="justify-content:flex-start"><button id="btn-room-leave" class="ghost">LEAVE ROOM</button></div>`}
            <p class="muted small">${online.guestCount > 0 ? `${online.guestCount} friend${online.guestCount === 1 ? '' : 's'} ready. START ONLINE SESSION starts your own game. Each friend then starts their own game in their own room with their own cash, scrap, monsters and door. Friends can still join late while the session is running.` : 'No friend yet. Start your own game with a live link, or wait for up to 3 friends to join. Each player claims their own room. Friends can join late while the session is running.'}</p>
            ${online.notice ? `<p class="online-note">${esc(online.notice)}</p>` : ''}
          </div>
                      ${online.isHost ? `<div class="online-card"><h4>HOW ONLINE ROOMS WORK</h4><ul class="online-list"><li>You host the online room. Up to 3 friends join with the code or invite link.</li><li>When you press START, every player starts their own separate game on their own device.</li><li>Each player claims their own room and keeps their own cash, scrap, electric, door and structures.</li><li>Each player has their own monsters, nights and rewards. Friends play side by side, not in the same dorm.</li><li>Friends can join late while the session is running.</li><li>If you leave before the session starts, the next guest becomes host.</li><li>Use CHEER and HELP pings to talk in the room.</li><li>Results, XP, achievements and Endless / Daily board rows save on each player's own device.</li><li>Guests reconnect to the same online room after a short drop or app switch. If the host closes the room, a guest's own run keeps going offline.</li><li>You need internet for online rooms. Solo modes stay offline.</li></ul></div>` : ''}`;
        $('btn-room-leave')?.addEventListener('click', async () => { await online.leaveRoom(); this.renderOnline(true); });
        $('btn-coop-invite')?.addEventListener('click', () => this.shareCoopInvite());
        $('btn-coop-copy')?.addEventListener('click', () => this.copyText(room.code, 'Room code copied.'));
        $('btn-coop-start')?.addEventListener('click', async () => {
          const btn = $('btn-coop-start');
          if (btn) btn.disabled = true;
          try {
            const roomMode = room.mode === 'endless' ? 'endless' : 'solo';
            const picked = this.game.save.data.selected.survivor;
            const blocked = !survivorAllowedInMode(picked, roomMode);
            await online.setStatus('playing', {
              v: 4, ownGame: true, startedAt: Date.now(), hostName: online.you?.name,
              mapId: room.mapId, mode: roomMode
            });
            this.game.startMatch({
              mode: roomMode,
              mapId: room.mapId,
              survivorId: blocked ? 'mara' : picked,
              difficulty: this.game.save.settings.difficulty,
              coop: true
            });
            if (blocked) this.toast('That survivor cannot play this mode. Online uses Mara.', 'bad');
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
        const ownGame = Boolean(room.state?.ownGame || Number(room.state?.v) >= 4);
        const joining = !ended && !ownGame && room.state?.v >= 2;
        const note = ended
          ? 'The host finished the session. Your own game and rewards stay on your device.'
          : ownGame
            ? 'This session is live. Each player plays their own game in their own room. Leave the room if you want to stop sharing it.'
            : joining
              ? `Entering the session${room.mode === 'endless' ? ' for an Endless Run' : ''} as your own survivor…`
              : `${esc(room.hostName)} is waiting to start${room.mode === 'endless' ? ' an Endless Run' : ' a Standard run'}. When the host starts, you enter your own game in your own room. You can also join a running room with the code.`;
        body.innerHTML = `<div class="online-card"><h4>${ended ? 'SESSION ENDED' : ownGame ? `ONLINE SESSION LIVE · ${esc(room.code)}` : joining ? `JOINING SESSION · ${esc(room.code)}` : `WAITING FOR HOST · ${esc(room.code)}`}</h4>          <p class="muted small">${note}</p><div id="online-live">${this._liveSummaryHtml(room)}</div>${ended || joining ? '' : `<div class="panel-actions" style="justify-content:flex-start"><button id="btn-coop-cheer" class="primary">CHEER</button><button id="btn-coop-help" class="danger">SEND HELP PING</button></div>`}<p class="online-note" id="online-msg"></p><div id="online-feed">${this._feedHtml(online)}</div><div class="panel-actions" style="justify-content:flex-start"><button id="btn-room-leave" class="ghost">LEAVE ROOM</button></div></div>`;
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
    const account = online.account || null;
    const progress = this.game.accountProgress ? this.game.accountProgress() : { cash: 0, research: 0, prestige: 0 };
    const accountNotice = this.accountNotice || { text: '', bad: false };
    const boardSort = this.accountBoard?.sort === 'prestige' ? 'prestige' : this.accountBoard?.sort === 'research' ? 'research' : 'cash';
    body.innerHTML = `
      <div class="online-grid">
        <div class="online-card">
          <h4>CO-OP ROOM</h4>
          <label class="online-label" for="online-name">YOUR NAME</label>
          <input id="online-name" class="online-input" maxlength="24" value="${esc(online.name || '')}" placeholder="Survivor" autocomplete="off" />
          <label class="online-label" for="online-map">DORM FOR THE SESSION</label>
          <select id="online-map" class="online-input">${MAPS.map((m) => `<option value="${esc(m.id)}" ${m.id === selMap ? 'selected' : ''}>${esc(m.name)} (${m.nights} nights)</option>`).join('')}</select>
          <label class="online-label" for="online-mode">ROOM TYPE</label>
          <select id="online-mode" class="online-input">
            <option value="solo" ${this.onlineMode === 'solo' ? 'selected' : ''}>Standard — survive every night of the dorm</option>
            <option value="endless" ${this.onlineMode === 'endless' ? 'selected' : ''}>Endless Run — no final dawn</option>
          </select>
          <div class="panel-actions" style="justify-content:flex-start"><button id="btn-online-host" class="primary">HOST CO-OP ROOM</button></div>
          <p class="muted small">Each player plays their own game in their own room. Endless rooms never reach a final dawn. The run ends when that player falls.</p>
          <label class="online-label" for="online-code-input">JOIN WITH ROOM CODE</label>
          <div class="online-join"><input id="online-code-input" class="online-input online-code-input" maxlength="6" value="${esc(online.inviteCode || '')}" placeholder="ABC123" autocomplete="off" autocapitalize="characters" /><button id="btn-online-join">JOIN ROOM</button></div>
          ${online.inviteCode ? '<p class="muted small">Invite code loaded. Check your name, then press JOIN ROOM.</p>' : ''}
          <p class="muted small">You can join a room that is still running with the code. You then play your own game in your own room.</p>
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
        <div class="online-card">
          <h4>ACCOUNT · MONEY, RESEARCH &amp; PRESTIGE BOARD</h4>
          ${account ? `
            <p class="muted small">Signed in as <b>${esc(account.username)}</b>.</p>
            <div class="stats-list">
              <div class="row"><span>Money made</span><b>${this._accountCash(progress.cash)}</b></div>
              <div class="row"><span>Research points</span><b>${this._researchExact(progress.research)}</b></div>
              <div class="row"><span>Prestige</span><b>${Math.max(0, Math.floor(Number(progress.prestige) || 0))}</b></div>
            </div>
            <div class="panel-actions" style="justify-content:flex-start"><button id="btn-account-sync" class="primary">SYNC SCORE</button><button id="btn-account-logout">LOG OUT</button></div>
            <p class="muted small">Your totals cover all regular modes. They update when a run ends and when you prestige. The server keeps your highest totals.</p>
          ` : `
            <p class="muted small">Log in or create an account to put your username on the public board. The board shows your regular-mode totals: money made, research points and prestige. Your password is stored as a hash on the server, never as plain text.</p>
            <label class="online-label" for="account-username">USERNAME</label>
            <input id="account-username" class="online-input" maxlength="20" placeholder="3-20 letters, numbers, _ . -" autocomplete="username" autocapitalize="none" spellcheck="false" />
            <label class="online-label" for="account-password">PASSWORD</label>
            <input id="account-password" class="online-input" type="password" maxlength="72" placeholder="At least 6 characters" autocomplete="current-password" />
            <div class="panel-actions" style="justify-content:flex-start"><button id="btn-account-login" class="primary">LOG IN</button><button id="btn-account-register">CREATE ACCOUNT</button></div>
          `}
          <p class="online-note" id="account-msg" style="color:${accountNotice.bad ? 'var(--blood)' : 'var(--teal)'}">${esc(accountNotice.text || '')}</p>
          <h4>PUBLIC SCORE BOARD</h4>
          <p class="muted small">Everyone can see this board. Ranked by money made in regular modes, research points or prestige, with each player's username.</p>
          <div class="panel-actions" style="justify-content:flex-start"><button id="btn-account-board-cash" class="${boardSort === 'cash' ? 'primary' : ''}">MOST CASH</button><button id="btn-account-board-research" class="${boardSort === 'research' ? 'primary' : ''}">MOST RESEARCH</button><button id="btn-account-board-prestige" class="${boardSort === 'prestige' ? 'primary' : ''}">MOST PRESTIGE</button><button id="btn-open-leaderboards" class="primary">GLOBAL LEADERBOARDS</button></div>
          <div id="account-board" class="online-board">${this._accountBoardHtml()}</div>
        </div>
      </div>`;
    const readName = () => {
      const name = online.setPlayerName($('online-name')?.value || '');
      const s = this.game.save;
      if (s.data.profile.name !== name) { s.data.profile.name = name; s.save(); }
      return name;
    };
    $('online-mode')?.addEventListener('change', (e) => { this.onlineMode = e.target.value === 'endless' ? 'endless' : 'solo'; });
    $('btn-online-host')?.addEventListener('click', async () => {
      const btn = $('btn-online-host');
      if (btn) btn.disabled = true;
      try {
        readName();
        const mode = $('online-mode')?.value === 'endless' ? 'endless' : 'solo';
        this.onlineMode = mode;
        await online.createRoom({ mapId: $('online-map')?.value || 'blackwood', mode });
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
    $('btn-account-board-cash')?.addEventListener('click', () => this.loadAccountBoard('cash'));
    $('btn-account-board-research')?.addEventListener('click', () => this.loadAccountBoard('research'));
    $('btn-account-board-prestige')?.addEventListener('click', () => this.loadAccountBoard('prestige'));
    const submitAccount = async (mode) => {
      const username = $('account-username')?.value || '';
      const password = $('account-password')?.value || '';
      const buttons = [$('btn-account-login'), $('btn-account-register')];
      for (const b of buttons) if (b) b.disabled = true;
      this._accountMsg(mode === 'register' ? 'Creating your account…' : 'Logging in…', false);
      try {
        if (mode === 'register') await online.registerAccount(username, password);
        else await online.loginAccount(username, password);
        await this.game.syncAccountProgress?.();
        const acc = online.account;
        this._accountMsg(`Signed in as ${acc?.username || username}. Your score is on the public board.`, false);
        this.renderOnline(true);
        this.loadAccountBoard(this.accountBoard.sort);
      } catch (err) {
        this._accountMsg(err.message || 'Could not sign in.');
        for (const b of buttons) if (b) b.disabled = false;
      }
    };
    $('btn-open-leaderboards')?.addEventListener('click', () => this.openLeaderboard());
    $('btn-account-login')?.addEventListener('click', () => submitAccount('login'));
    $('btn-account-register')?.addEventListener('click', () => submitAccount('register'));
    $('account-password')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitAccount('login'); });
    $('btn-account-logout')?.addEventListener('click', async () => {
      await online.logoutAccount();
      this.accountNotice = { text: 'Logged out. You can still see the public score board.', bad: false };
      this.renderOnline(true);
      this.loadAccountBoard(this.accountBoard.sort);
    });
    $('btn-account-sync')?.addEventListener('click', async () => {
      const btn = $('btn-account-sync');
      if (btn) btn.disabled = true;
      this._accountMsg('Saving your score…', false);
      const acc = await this.game.syncAccountProgress?.();
      if (acc) {
        this._accountMsg(`Score saved: ${this._accountCash(acc.cash)} cash · ${this._researchExact(acc.research)} research · Prestige ${acc.prestige}.`, false);
        this.loadAccountBoard(this.accountBoard.sort);
      } else {
        this._accountMsg('Could not save your score. Check your internet connection and try again.');
      }
      const nowBtn = $('btn-account-sync');
      if (nowBtn) nowBtn.disabled = false;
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

  /* ---------------------------- leaderboards ---------------------------- */
  _lbState() {
    const online = this.game.online;
    const b = this.game.currencyMultiplierBreakdown?.() || { label: 'x1', survivorId: '', character: 1, doublers: 1, doublerLevel: 0, total: 1 };
    const lb = this.lb || {};
    const refreshIn = lb.nextRefreshAt ? Math.max(0, Math.ceil((lb.nextRefreshAt - Date.now()) / 1000)) : 0;
    return {
      tab: lb.tab === 'local' ? 'local' : 'online',
      category: lb.category || 'overall',
      loading: Boolean(lb.loading),
      error: lb.error || '',
      offline: Boolean(lb.offline),
      online: lb.online || { top: [], featured: [], total: 0, updatedAt: '', searchResults: [], me: null },
      local: lb.local || { top: [], me: null, total: 0 },
      search: lb.search || '',
      notice: lb.notice || { text: '', bad: false },
      account: online?.account?.username ? { username: online.account.username } : null,
      sync: { pending: Number(online?.pendingRuns?.() || 0), syncing: Boolean(online?._flushingRuns) },
      refreshIn,
      multiplier: b
    };
  }

  openLeaderboard() {
    const wasOpen = this.currentScreen === 'leaderboard-screen' && this.lb;
    if (!this.lb) {
      this.lb = {
        tab: 'online', category: 'overall', loading: false, error: '', offline: false,
        online: null, local: null, search: '', notice: { text: '', bad: false }, nextRefreshAt: 0
      };
    }
    this.lb.notice = { text: wasOpen ? '' : 'Rankings use server-checked runs from regular solo, Endless and Daily runs.', bad: false };
    this.showScreen('leaderboard-screen');
    this._bindLeaderboard();
    this.loadLocalBoard();
    // Upload any runs that finished offline, then reload the rankings when they land.
    try {
      const p = this.game.online?.flushRunQueue?.();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (this.lb && this.currentScreen === 'leaderboard-screen') {
            const pending = Number(this.game.online?.pendingRuns?.() || 0);
            if (pending === 0) this.refreshLeaderboard(true);
          }
        }).catch(() => {});
      }
    } catch { /* offline */ }
    this.refreshLeaderboard(true);
    if (this._lbTimer) clearInterval(this._lbTimer);
    this._lbTimer = setInterval(() => {
      if (this.currentScreen !== 'leaderboard-screen' || !this.lb) {
        clearInterval(this._lbTimer);
        this._lbTimer = 0;
        return;
      }
      const active = document.activeElement;
      if (active && active.id === 'lb-search') return;
      if (this.lb.nextRefreshAt && Date.now() >= this.lb.nextRefreshAt && !this.lb.loading) {
        this.refreshLeaderboard(false);
        return;
      }
      this.renderLeaderboardScreen();
    }, 1000);
  }

  closeLeaderboard() {
    if (this._lbTimer) { clearInterval(this._lbTimer); this._lbTimer = 0; }
    if (this._lbSearchTimer) { clearTimeout(this._lbSearchTimer); this._lbSearchTimer = 0; }
    this.showMenu();
  }

  loadLocalBoard() {
    if (!this.lb) return;
    const name = String(this.game.save?.data?.profile?.name || 'Survivor');
    const category = this.lb.category || 'overall';
    try {
      this.lb.local = category === 'overall'
        ? localBoardOverall(100, { you: name })
        : localBoardTop(category, 100, { you: name });
    } catch {
      this.lb.local = { top: [], me: null, total: 0 };
    }
  }

  async refreshLeaderboard(force = false) {
    const lb = this.lb;
    if (!lb) return;
    if (lb.loading && !force) return;
    lb.nextRefreshAt = Date.now() + 20000;
    lb.loading = true;
    lb.error = '';
    this.renderLeaderboardScreen(true);
    if ((lb.tab || 'online') === 'online') {
      const online = this.game.online;
      const q = String(lb.search || '').trim();
      try {
        const res = await online.fetchLeaderboard({
          category: lb.category || 'overall',
          limit: 100,
          search: q.length >= 2 ? q : ''
        });
        if (this.lb !== lb) return;
        lb.online = {
          top: Array.isArray(res?.top) ? res.top : [],
          featured: Array.isArray(res?.featured) ? res.featured : [],
          total: Math.max(0, Math.floor(Number(res?.total) || 0)),
          updatedAt: res?.updatedAt || '',
          searchResults: Array.isArray(res?.searchResults) ? res.searchResults : [],
          me: res?.me || null
        };
        lb.offline = false;
        if (online?.account?.token && !online.loggedIn) {
          lb.notice = { text: 'Your login expired. Log in again to see your personal rank.', bad: true };
        }
      } catch (err) {
        if (this.lb !== lb) return;
        lb.offline = true;
        lb.error = err?.message || 'Cannot reach the global leaderboard. Show the Local tab for this device.';
      }
    }
    lb.loading = false;
    this.loadLocalBoard();
    this.renderLeaderboardScreen(true);
  }

  renderLeaderboardScreen(force = false) {
    const body = $('leaderboard-body');
    if (!body || !this.lb) return;
    const state = this._lbState();
    const sig = leaderboardSig(state);
    if (!force && sig === this._lbSig) return;
    this._lbSig = sig;
    body.innerHTML = renderLeaderboard(state);
  }

  async _claimLeaderboardReward(id) {
    const online = this.game.online;
    if (!this.lb || !id) return;
    this.lb.notice = { text: 'Claiming reward…', bad: false };
    this.renderLeaderboardScreen(true);
    try {
      const res = await online.claimLeaderboardReward(id);
      const echoes = Math.max(0, Math.floor(Number(res?.echoes) || 0));
      if (echoes > 0) {
        this.game.save.addEchoes(echoes);
        this.game.save.save?.();
      }
      this.lb.notice = { text: `Reward claimed: +${formatBig(echoes)} echoes added to this device.`, bad: false };
      this.game.audio.play('win');
      await this.refreshLeaderboard(true);
    } catch (err) {
      if (!this.lb) return;
      this.lb.notice = { text: err?.message || 'Could not claim this reward. Try again when online.', bad: true };
      this.renderLeaderboardScreen(true);
    }
  }

  _bindLeaderboard() {
    const body = $('leaderboard-body');
    if (!body || body._lbBound) return;
    body._lbBound = true;
    body.addEventListener('click', (e) => {
      const t = e.target?.closest?.('[data-lb-tab],[data-lb-cat],[data-lb-refresh],[data-lb-close],[data-lb-claim],[data-lb-search-clear]');
      const lb = this.lb;
      if (!t || !lb) return;
      if (t.hasAttribute('data-lb-close')) { this.game.audio.play('click'); this.closeLeaderboard(); return; }
      if (t.hasAttribute('data-lb-refresh')) { this.game.audio.play('click'); this.refreshLeaderboard(true); return; }
      if (t.hasAttribute('data-lb-search-clear')) {
        this.game.audio.play('click');
        lb.search = '';
        this.refreshLeaderboard(true);
        return;
      }
      if (t.dataset.lbTab) {
        const tab = t.dataset.lbTab === 'local' ? 'local' : 'online';
        if (tab === (lb.tab || 'online')) return;
        this.game.audio.play('click');
        lb.tab = tab;
        lb.error = '';
        lb.notice = tab === 'local'
          ? { text: 'Local board: records from this device only. It works with no internet.', bad: false }
          : { text: '', bad: false };
        this.loadLocalBoard();
        this.renderLeaderboardScreen(true);
        if (tab === 'online') this.refreshLeaderboard(true);
        return;
      }
      if (t.dataset.lbCat && t.dataset.lbCat !== (lb.category || 'overall')) {
        this.game.audio.play('click');
        lb.category = t.dataset.lbCat;
        this.loadLocalBoard();
        this.renderLeaderboardScreen(true);
        this.refreshLeaderboard(true);
        return;
      }
      if (t.dataset.lbClaim) { this._claimLeaderboardReward(t.dataset.lbClaim); }
    });
    body.addEventListener('input', (e) => {
      if (e.target?.id !== 'lb-search' || !this.lb) return;
      this.lb.search = String(e.target.value || '').slice(0, 24);
      if (this._lbSearchTimer) clearTimeout(this._lbSearchTimer);
      this._lbSearchTimer = setTimeout(() => {
        this._lbSearchTimer = 0;
        if (!this.lb || this.currentScreen !== 'leaderboard-screen') return;
        this.refreshLeaderboard(true).then(() => {
          const el = $('lb-search');
          if (el && this.currentScreen === 'leaderboard-screen' && document.activeElement !== el) {
            el.focus();
            try { el.setSelectionRange(el.value.length, el.value.length); } catch { /* not a text input */ }
          }
        });
      }, 350);
    });
  }

  _accountCash(n) {
    try { return formatBig(Big.from(n ?? 0)); } catch { return '0'; }
  }

  /** Full exact research in words, so it never looks stuck at 9Qa or shows long zero runs. */
  _researchExact(n) {
    try { return formatBigExactWords(n ?? 0); } catch { return '0'; }
  }

  _accountBoardHtml() {
    const b = this.accountBoard || {};
    const sort = b.sort === 'prestige' ? 'prestige' : b.sort === 'research' ? 'research' : 'cash';
    if (b.error) return `<p class="online-note">${esc(b.error)}</p>`;
    if (!Array.isArray(b.list)) return '<p class="muted small">Loading public scores…</p>';
    if (!b.list.length) return '<p class="muted small">No scores yet. Create an account and finish a run to be first.</p>';
    const me = String(this.game.online?.account?.username || '').toLowerCase();
    return `<ol>${b.list.map((p) => {
      const mine = me && String(p.username || '').toLowerCase() === me;
      const stats = [
        ['cash', `${this._accountCash(p.cash)} cash`],
        ['research', `${this._researchExact(p.research)} research points`],
        ['prestige', `Prestige ${Math.max(0, Math.floor(Number(p.prestige) || 0))}`]
      ];
      const ordered = [stats.find(([key]) => key === sort), ...stats.filter(([key]) => key !== sort)];
      const [main, ...rest] = ordered.filter(Boolean);
      const sub = rest.map(([, text]) => text).join(' · ');
      return `<li><b>${esc(p.username)}</b>${mine ? ' <small>(you)</small>' : ''} · ${esc(main[1])} <small>· ${esc(sub)}</small></li>`;
    }).join('')}</ol>`;
  }

  async loadAccountBoard(sort = 'cash') {
    const nextSort = sort === 'prestige' ? 'prestige' : sort === 'research' ? 'research' : 'cash';
    const seq = (this._accountBoardSeq = (this._accountBoardSeq || 0) + 1);
    this.accountBoard.sort = nextSort;
    this.accountBoard.error = '';
    this.accountBoard.loading = true;
    $('btn-account-board-cash')?.classList.toggle('primary', nextSort === 'cash');
    $('btn-account-board-research')?.classList.toggle('primary', nextSort === 'research');
    $('btn-account-board-prestige')?.classList.toggle('primary', nextSort === 'prestige');
    const box = $('account-board');
    if (box) box.innerHTML = '<p class="muted small">Loading public scores…</p>';
    try {
      const list = await this.game.online.fetchAccountBoard(nextSort, 10);
      if (seq !== this._accountBoardSeq) return;
      this.accountBoard.list = Array.isArray(list) ? list : [];
    } catch (err) {
      if (seq !== this._accountBoardSeq) return;
      this.accountBoard.error = err.message || 'Could not load the public score board.';
    } finally {
      if (seq === this._accountBoardSeq) {
        this.accountBoard.loading = false;
        const now = $('account-board');
        if (now) now.innerHTML = this._accountBoardHtml();
      }
    }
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

  _num(v) {
    try { return formatBig(v ?? 0); } catch { return '0'; }
  }

  _buffLabel(b) {
    if (b.key === 'hp' || b.key === 'stamina') return `+${Math.round(b.value)} ${b.label}`;
    const pct = b.value * 100;
    return `+${Number(pct.toFixed(pct < 1 ? 1 : 0))}% ${b.label}`;
  }

  badgeStripHtml(stats) {
    return badgeList(stats).map((b) => {
      const cls = b.tier ? `tier-${b.tier}` : 'tier-0';
      const title = `${b.name}: ${b.tierName} · ${b.desc} ${this._num(b.value)}/${b.next ? this._num(b.next) : this._num(b.max) + ' MAX'}`;
      return `<span class="badge ${cls}" title="${title}" aria-label="${title}"><i>${b.icon}</i><em>${b.tier ? b.tierName : '—'}</em></span>`;
    }).join('');
  }

  badgeCardsHtml(stats) {
    return badgeList(stats).map((b) => {
      const cls = b.tier ? `tier-${b.tier}` : 'tier-0';
      const goal = b.next ? `${this._num(b.value)} / ${this._num(b.next)}` : `${this._num(b.max)} · MAX`;
      return `<div class="badge-card ${cls}">
        <div class="badge-card-head"><span class="badge-medal">${b.icon}</span><b>${b.name}</b><span class="badge-tier">${b.tier ? b.tierName : 'Unranked'}</span></div>
        <div class="badge-bar"><i style="width:${b.pct.toFixed(0)}%"></i></div>
        <p>${b.desc}: ${goal}</p>
      </div>`;
    }).join('');
  }

  /* ------------------------------ Academy ------------------------------ */
  openAcademy() {
    this._academyPending = null;
    this._academyFromGame = true;
    if (this.currentScreen !== 'academy-screen') this._academyReturn = this.currentScreen;
    this.showScreen('academy-screen');
    this.renderAcademy();
  }

  closeAcademy() {
    this._academyPending = null;
    const fromGame = Boolean(this._academyFromGame);
    this._academyFromGame = false;
    this.game.audio.play('click');
    if (fromGame) {
      this.showScreen(null);
      this.game.closeAcademyFromGame?.();
    } else {
      this.showMenu();
    }
  }

  renderAcademy() {
    const save = this.game.save;
    if (!save) return;
    const run = this.game.academyState ? this.game.academyState() : { academyLevels: this.game.academyLevels || {}, research: 0 };
    const total = ACADEMY_UPGRADES.reduce((sum, u) => sum + academyLevel(run, u.id), 0);
    const baseTotal = ACADEMY_UPGRADES.reduce((sum, u) => sum + Math.max(0, Math.floor(Number(run.academyBase?.[u.id]) || 0)), 0);
    const keepOpen = prestigeLevel(save) >= ACADEMY_KEEP_PRESTIGE;
    const bal = $('academy-balance');
    if (bal) {
      const balText = this._researchExact(run.research);
      bal.textContent = balText;
      bal.closest('.academy-top')?.classList.toggle('long', balText.length > 24);
    }
    const weapon = ALL_PLAYER_WEAPONS.find((w) => w.id === save.data?.selected?.weapon) || null;
    const stats = academyCharacterStats({ ...run, skillLevel: (id) => save.skillLevel(id) }, weapon);
    const p = this.game.state === 'playing' ? this.game.player : null;
    const liveMaxHp = p ? Math.round(p.maxHp) : Math.round(stats.maxHp);
    const liveArmor = p ? p.armor : stats.armor;
    const rows = [
      ['MAX HEALTH', p ? `${Math.ceil(p.hp)} / ${liveMaxHp}` : `${liveMaxHp}`],
      ['ARMOR', `${Math.round((liveArmor || 0) * 100)}% resistance`],
      [weapon ? weapon.name.toUpperCase() : 'WEAPON DAMAGE', `+${Math.round((stats.damageMult - 1) * 100)}% · ${stats.weaponDamage.toFixed(1)} base hit`],
      ['FIRE RATE', `+${Math.round((stats.fireRateMult - 1) * 100)}% · weapon limits apply`],
      ['WEAPON RANGE', `+${Math.round((stats.rangeMult - 1) * 100)}%${stats.weaponRange ? ` · ${stats.weaponRange.toFixed(1)} m` : ''}`],
      ['ACADEMY LEVEL', `${total} (this run · no cap)`],
      ['PERMANENT BASE', keepOpen ? `${baseTotal} levels · kept from earlier runs` : 'Locked · opens at Prestige 3'],
      ['BONUSES APPLY', keepOpen ? 'Run levels + base · run levels join your base at run end' : 'This run only · resets on a new run']
    ];
    const statsEl = $('academy-stats');
    if (statsEl) statsEl.innerHTML = rows.map(([a, b]) => `<div class="academy-stat"><small>${a}</small><b>${b}</b></div>`).join('');
    const list = $('academy-list');
    if (!list) return;
    list.innerHTML = '';
    const pending = this._academyPending ? academyUpgradeInfo(run, this._academyPending) : null;
    for (const u of ACADEMY_UPGRADES) {
      const info = academyUpgradeInfo(run, u.id);
      const isPending = pending && pending.id === info.id;
      const card = document.createElement('button');
      const stateClass = info.maxed ? ' maxed' : info.locked ? ' locked' : info.canBuy ? ' can' : ' cant';
      card.className = `academy-card${stateClass}${isPending ? ' selected' : ''}`;
      const researchBig = toBig(run.research).floor();
      const costBig = toBig(info.cost);
      const needBig = costBig.sub(researchBig);
      const needText = needBig.sign > 0 ? this._researchExact(needBig) : '0';
      let status;
      if (info.maxed) status = 'MAX LEVEL';
      else if (info.locked) status = `LOCKED · ${info.lock?.reason || 'Requires another upgrade'}`;
      else if (!info.afford) status = `NEED ${needText} MORE RUN RESEARCH`;
      else if (isPending) status = 'SELECTED · CONFIRM BELOW';
      else status = 'SELECT UPGRADE';
      card.innerHTML = `
        <div class="academy-card-head"><span class="academy-icon">${u.icon}</span><b>${u.name}</b><span class="academy-lv">LV ${info.level}${info.baseLevel ? ` · BASE ${info.baseLevel}` : ''}</span></div>
        <p>${u.desc}</p>
        <div class="academy-vals">
          <span><small>NOW</small><b>${info.currentValue}</b></span>
          <span><small>NEXT</small><b>${info.maxed ? 'MAX' : info.nextValue}</b></span>
          <span><small>COST</small><b>${info.maxed ? '—' : `${formatBig(info.cost)} research`}</b></span>
        </div>
        <span class="academy-next">${info.maxed ? 'All levels bought.' : `Next: ${info.nextText}`}</span>
        <span class="academy-status">${status}</span>`;
      card.addEventListener('click', () => {
        if (info.maxed || info.locked) {
          this.game.audio.play('click');
          const msg = $('academy-msg');
          if (msg) msg.textContent = info.maxed ? `${u.name} is at max level.` : (info.lock?.reason || 'Locked.');
          return;
        }
        this.game.audio.play('click');
        this._academyPending = info.id;
        const msg = $('academy-msg');
        if (msg) msg.textContent = info.canBuy ? 'Check the cost and press CONFIRM UPGRADE to spend run research.' : `You need ${needText} more run research for ${u.name} LV ${info.level + 1}.`;
        this.renderAcademy();
      });
      list.appendChild(card);
    }
    const confirm = $('academy-confirm');
    const text = $('academy-confirm-text');
    const okBtn = $('btn-academy-confirm');
    if (confirm && text && okBtn) {
      confirm.classList.toggle('hidden', !pending);
      if (pending) {
        const haveBig = toBig(run.research).floor();
        const needBig = toBig(pending.cost).sub(haveBig);
        const needText = needBig.sign > 0 ? this._researchExact(needBig) : '0';
        text.textContent = pending.canBuy
          ? `Spend ${formatBig(pending.cost)} research on ${pending.name} LV ${pending.level} → LV ${pending.level + 1}? Next benefit: ${pending.nextText}.`
          : `${pending.name} LV ${pending.level + 1} costs ${formatBig(pending.cost)} run research. You have ${this._researchExact(haveBig)}. Need ${needText} more run research.`;
        okBtn.disabled = !pending.canBuy;
        okBtn.textContent = pending.canBuy ? `CONFIRM · SPEND ${formatBig(pending.cost)} RESEARCH` : 'NOT ENOUGH RESEARCH';
      }
    }
  }

  confirmAcademyUpgrade() {
    const save = this.game.save;
    const id = this._academyPending;
    if (!save || !id) return false;
    const run = this.game.academyState ? this.game.academyState() : { academyLevels: this.game.academyLevels || {}, research: 0 };
    const info = academyUpgradeInfo(run, id);
    if (!info || info.maxed || info.locked || !info.canBuy) {
      this.renderAcademy();
      return false;
    }
    const paid = info.cost;
    const bought = this.game.buyAcademyUpgrade ? this.game.buyAcademyUpgrade(id) : false;
    if (!bought) { this.renderAcademy(); return false; }
    this._academyPending = null;
    const keepMsg = prestigeLevel(save) >= ACADEMY_KEEP_PRESTIGE
      ? 'Added to your permanent base when the run ends.'
      : 'Lasts for this run only.';
    const doneMsg = `${info.name} upgraded to LV ${info.level + 1}. Spent ${formatBig(paid)} run research. ${keepMsg}`;
    const msg = $('academy-msg');
    if (msg) msg.textContent = doneMsg;
    this.game.audio.play('build');
    this.renderAcademy();
    if (msg) msg.textContent = doneMsg;
    return true;
  }

  openSkillTree(tab = 'upgrades') {
    if (this.currentScreen !== 'menu' && this.currentScreen !== 'skill-screen') this.showMenu();
    // Show the screen first so the branching tree can measure its real width.
    this.showScreen('skill-screen');
    this.setSkillTab(tab);
  }

  setSkillTab(tab) {
    this._skillTab = ['equipment', 'shop', 'astra'].includes(tab) ? tab : 'upgrades';
    document.querySelectorAll('[data-skill-tab]').forEach((el) => {
      const active = el.dataset.skillTab === this._skillTab;
      el.classList.toggle('active', active);
      el.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    $('skill-tree-view')?.classList.toggle('hidden', this._skillTab !== 'upgrades');
    $('skill-equipment')?.classList.toggle('hidden', this._skillTab !== 'equipment');
    $('skill-shop')?.classList.toggle('hidden', this._skillTab !== 'shop');
    $('skill-astra')?.classList.toggle('hidden', this._skillTab !== 'astra');
    const title = $('skill-screen-title');
    if (title) title.textContent = this._skillTab === 'shop' ? 'SHOP' : this._skillTab === 'equipment' ? 'EQUIPMENT' : this._skillTab === 'astra' ? 'ASTRA ASCENSION' : 'SKILL TREE';
    const screen = $('skill-screen');
    if (screen) {
      screen.classList.toggle('shop-view-active', this._skillTab === 'shop');
      screen.classList.toggle('equipment-view-active', this._skillTab === 'equipment');
      screen.classList.toggle('astra-view-active', this._skillTab === 'astra');
    }
    this.renderSkillTree();
    if (this._skillTab === 'astra') this.renderAstra();
    const activeView = this._skillTab === 'shop' ? $('skill-shop') : this._skillTab === 'equipment' ? $('skill-equipment') : this._skillTab === 'astra' ? $('skill-astra') : $('skill-tree-view');
    if (activeView) activeView.scrollTop = 0;
  }

  /** Celestial / demonic artwork emblem; higher tiers get more rays and a larger aura. */
  _astraGlyphSvg(def) {
    const t = def.tier;
    const rays = 4 + t;
    let lines = '';
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2;
      const r1 = 15 + (t % 3) * 2;
      const r2 = 22 + Math.min(10, t * 0.6);
      lines += `<line x1="32" y1="32" x2="${(32 + Math.cos(ang) * r2).toFixed(1)}" y2="${(32 + Math.sin(ang) * r2).toFixed(1)}" />`;
    }
    const wings = def.tree === 'heavenly'
      ? `<path d="M14 34c-8-10-10-18-8-24 5 6 10 10 17 12M50 34c8-10 10-18 8-24-5 6-10 10-17 12" />`
      : `<path d="M18 22c-7-8-8-14-4-18 3 6 7 9 12 10M46 22c7-8 8-14 4-18-3 6-7 9-12 10" />`;
    const core = def.tree === 'heavenly'
      ? `<path d="M32 10l5 14 14 5-14 5-5 14-5-14-14-5 14-5z" />`
      : `<path d="M32 12l12 12-7 19-10 5-10-5-7-19z" />`;
    return `<svg class="astra-emblem" viewBox="0 0 64 64" aria-hidden="true"><circle class="astra-emblem-aura" cx="32" cy="32" r="${24 + Math.min(6, t * 0.4)}"/><g class="astra-emblem-rays">${lines}</g><g class="astra-emblem-wings">${wings}</g><g class="astra-emblem-core">${core}</g></svg>`;
  }

  _astraCostText(def) {
    try { return `${Big.from(def.cost).floor().toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')} AP`; } catch { return `${def.cost} AP`; }
  }

  /** Render the Heavenly / Demonic permanent endgame skill trees. */
  renderAstra() {
    const s = this.game.save;
    const treeEl = $('astra-tree');
    if (!treeEl || !s) return;
    const treeId = this._astraTree === 'demonic' ? 'demonic' : 'heavenly';
    const defs = ASTRA_TREES[treeId];
    const points = astraPointsOf(s);
    const kills = astraKillsOf(s);
    const owned = defs.filter((d) => astraStatusOf(s, d.id) === 'OWNED').length;
    const researchBig = toBig(s.researchBig ?? s.research ?? 0).floor();
    const bal = $('astra-balance');
    if (bal) bal.textContent = formatBig(points);
    const killEl = $('astra-kills');
    if (killEl) killEl.textContent = `${formatBig(kills)} kills recorded · ${owned}/15 owned on this path`;
    const conv = $('astra-convert-info');
    if (conv) {
      const affordable = astraPointsForCurrency(researchBig);
      conv.textContent = `Your research: ${formatBig(researchBig)} · converts to ${formatBig(affordable)} AP · 1 AP costs ${formatBig(ASTRA_CURRENCY_PER_POINT)} research (10 Googol)`;
    }
    document.querySelectorAll('[data-astra-tree]').forEach((el) => {
      const active = el.dataset.astraTree === treeId;
      el.classList.toggle('active', active);
      el.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const sub = $('astra-sub');
    if (sub) sub.textContent = `${treeId === 'heavenly' ? 'HEAVENLY' : 'DEMONIC'} PATH · 15 permanent one-time abilities · costs rise from 1 million to 999 trillion AP · abilities activate immediately and never expire · they stack with the other path and every existing upgrade.`;

    const selectedDef = (this._astraSelected && ASTRA_BY_ID[this._astraSelected]?.tree === treeId)
      ? ASTRA_BY_ID[this._astraSelected]
      : defs[0];
    this._astraSelected = selectedDef.id;

    treeEl.innerHTML = '';
    const path = document.createElement('div');
    path.className = `astra-path ${treeId}`;
    defs.forEach((def) => {
      const state = astraStatusOf(s, def.id);
      const tierClass = def.tier >= 13 ? 'ultimate' : def.tier >= 10 ? 'high' : def.tier >= 6 ? 'mid' : 'low';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.id = def.id;
      btn.className = `astra-node ${treeId} state-${state.toLowerCase()} ${tierClass} tier-${def.tier}${def.id === selectedDef.id ? ' selected' : ''}`;
      btn.setAttribute('aria-label', `${def.name}, tier ${def.tier}, ${state}, cost ${this._astraCostText(def)}`);
      btn.innerHTML = `
        <span class="astra-node-medal">${this._astraGlyphSvg(def)}<span class="astra-tier-no">${def.tier}</span></span>
        <span class="astra-node-body">
          <span class="astra-node-top"><span class="astra-tier-tag">TIER ${def.tier}</span><span class="astra-state state-${state.toLowerCase()}">${state}</span></span>
          <b class="astra-node-name">${esc(def.name)}</b>
          <span class="astra-node-cost">${def.icon} ${esc(this._astraCostText(def))}</span>
        </span>`;
      btn.addEventListener('click', () => {
        this.game.audio?.play?.('click');
        this._astraSelected = def.id;
        this.renderAstra();
      });
      path.appendChild(btn);
    });
    treeEl.appendChild(path);

    const detail = $('astra-detail');
    if (detail) {
      const def = selectedDef;
      const state = astraStatusOf(s, def.id);
      const can = s.canBuyAstraAbility ? s.canBuyAstraAbility(def.id) : false;
      const cost = astraCostBig(def.id);
      const need = cost.sub(points);
      const prev = def.tier > 1 ? defs[def.tier - 2] : null;
      const label = state === 'OWNED'
        ? 'OWNED · PERMANENTLY ACTIVE'
        : state === 'LOCKED'
          ? `LOCKED · OWN TIER ${def.tier - 1} FIRST`
          : can
            ? `BUY PERMANENT · ${this._astraCostText(def)}`
            : `NEED ${this._astraCostText({ cost: need.sign > 0 ? need.toStorage() : 0 })} MORE`;
      detail.innerHTML = `
        <div class="astra-detail-head ${treeId}">
          <div class="astra-detail-emblem">${this._astraGlyphSvg(def)}</div>
          <div>
            <span class="astra-tier-tag">${treeId === 'heavenly' ? 'HEAVENLY' : 'DEMONIC'} · TIER ${def.tier}</span>
            <h3 class="skill-detail-name"><em>${def.icon}</em> ${esc(def.name)}</h3>
            <span class="astra-state state-${state.toLowerCase()}">${state}</span>
          </div>
        </div>
        <p class="skill-detail-desc">${esc(def.desc)}</p>
        <div class="skill-detail-rule" aria-hidden="true"></div>
        <div class="skill-stat-row"><span>PERMANENT EFFECT</span><b class="gold">${esc(def.effect)}</b></div>
        <div class="skill-stat-row"><span>COST</span><b class="gold">${esc(this._astraCostText(def))}</b></div>
        <div class="skill-stat-row"><span>STATUS</span><b class="gold">${state}</b></div>
        <div class="skill-stat-row"><span>REQUIREMENT</span><b>${prev ? `${esc(prev.name)} (Tier ${def.tier - 1})` : 'None · open to all players'}</b></div>
        <div class="skill-stat-row"><span>DURATION</span><b>Permanent · never expires</b></div>
        <button type="button" class="skill-confirm astra-buy${can ? '' : ' cant'}"${can ? '' : ' disabled'}>${label}</button>
        <p class="skill-detail-note">One-time permanent purchase. Activates the moment you buy it. No equip, toggle, timer or cooldown. Stacks with every upgrade and with the other Astra path.</p>`;
      detail.querySelector('.astra-buy')?.addEventListener('click', () => this._buyAstraAbility(def.id));
    }
    const msg = $('astra-msg');
    if (msg) msg.textContent = this._astraMsg || '';
  }

  _buyAstraAbility(id) {
    const s = this.game.save;
    const def = ASTRA_BY_ID[id];
    if (!s || !def) return false;
    const already = s.astraHas(id);
    if (already) { this._astraMsg = `${def.name} is already owned permanently.`; this.renderAstra(); return false; }
    if (s.buyAstraAbility(id)) {
      this._astraSelected = id;
      this._astraMsg = `${def.name} purchased. ACTIVE permanently on your character.`;
      this.game.audio?.play?.('build');
      s.save?.();
      this.game.syncAstraCloud?.();
      this.refreshMenuProfile?.();
      this.renderAstra();
      document.querySelector(`.astra-node[data-id="${id}"]`)?.classList.add('just-bought');
      document.querySelector('.astra-detail')?.classList.add('just-bought');
      return true;
    }
    const state = astraStatusOf(s, id);
    const cost = astraCostBig(id);
    const need = cost.sub(astraPointsOf(s));
    this._astraMsg = state === 'LOCKED'
      ? `Locked: own Tier ${def.tier - 1} first.`
      : `Need ${this._astraCostText({ cost: need.sign > 0 ? need.toStorage() : 0 })} more. Convert research to Astra Points.`;
    this.renderAstra();
    return false;
  }

  _buyAstraPoints(mode) {
    const s = this.game.save;
    if (!s) return;
    const gained = mode === 'max' ? s.convertResearchToAstra() : s.buyAstraPoints(Math.max(1, Math.floor(Number(mode) || 1)));
    if (gained && gained.sign > 0) {
      this._astraMsg = `Converted research: +${formatBig(gained)} Astra Points.`;
      this.game.audio?.play?.('buy');
      s.save?.();
      this.game.syncAstraCloud?.();
    } else {
      this._astraMsg = 'Need 10 Googol research for 1 Astra Point.';
    }
    this.renderAstra();
  }

  _upgradeSkillBranch(b) {
    const s = this.game.save;
    const treeLvl = (id) => (typeof s.skillTreeLevel === 'function' ? s.skillTreeLevel(id) : s.skillLevel(id));
    if (s.upgradeSkill(b.id)) {
      s.save();
      this.game.audio.play('build');
      this._skillMsg = `${b.name} upgraded to rank ${treeLvl(b.id)}.`;
    } else {
      this._skillMsg = `Need ${formatBig(SKILL_COST)} research for the next rank.`;
    }
    this.renderSkillTree();
    this.refreshMenuProfile();
  }

  /**
   * Branching skill tree canvas: central Survivor Core medallion, four tier
   * boughs, glowing roots/veins and ten rank nodes per branch. Branches,
   * ranks, costs and prerequisites are the same data as before.
   */
  _renderSkillCanvas(tree, s) {
    const prev = { left: tree.scrollLeft, top: tree.scrollTop };
    tree.innerHTML = '';
    const NODE = 30, GAP = 32, LEFT = 84, HUBX = 48, ROOT_Y = 48;
    const cols = Math.max(...SKILL_TIERS.map((t) => t.ids.length));
    // Fit the seven widest branches into the visible tree column when possible.
    // 26px is reserved for the vertical scrollbar so no sideways scroll appears.
    const avail = Math.max(540, (tree.clientWidth || 1000) - 26);
    const COLW = Math.max(102, Math.min(162, Math.floor((avail - LEFT - 18) / cols)));
    const width = Math.max(avail, LEFT + cols * COLW + 18);
    const bandLabel = 26, headYOff = 62, nodesTop = 118, colTopOff = headYOff - 19;
    const lvlOf = (id) => (typeof s.skillTreeLevel === 'function' ? s.skillTreeLevel(id) : s.skillLevel(id));
    // Show at least the 10 classic nodes; extra ranks extend the branch (display capped at 30 nodes).
    const showNodes = (id) => Math.max(SKILL_SLOTS, Math.min(30, lvlOf(id) + 1));
    const tierLayout = SKILL_TIERS.map((tier) => {
      const nodes = Math.max(1, ...tier.ids.map(showNodes));
      return { nodes, bandH: nodesTop + (nodes - 1) * GAP + 50 };
    });
    const firstTierY = 150;
    const height = firstTierY + tierLayout.reduce((sum, t) => sum + t.bandH, 0) + 14;
    const rootX = HUBX;
    const canvas = document.createElement('div');
    canvas.className = 'skill-canvas';
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'skill-veins');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `<defs>
      <linearGradient id="veinLit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d08a"/><stop offset=".55" stop-color="#e04a3c"/><stop offset="1" stop-color="#ffb35c"/></linearGradient>
      <linearGradient id="veinDim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a5a72"/><stop offset="1" stop-color="#332d40"/></linearGradient>
      <filter id="veinGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>`;
    const addPath = (d, cls, lit = false) => {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', `vein ${cls}`);
      if (lit) p.setAttribute('filter', 'url(#veinGlow)');
      svg.appendChild(p);
      return p;
    };

    // Central starting node: the Survivor Core.
    const core = document.createElement('div');
    core.className = 'skill-core';
    core.style.left = '0px';
    core.style.top = `${ROOT_Y - 38}px`;
    core.innerHTML = '<span class="skill-core-ring" aria-hidden="true"></span><span class="skill-core-sigil" aria-hidden="true">✦</span><b>SURVIVOR CORE</b><small>BLOOD-BOUND TREE</small>';
    canvas.appendChild(core);

    let trunkFromY = ROOT_Y + 38;
    let tierTop = firstTierY;
    SKILL_TIERS.forEach((tier, ti) => {
      const ty = tierTop;
      tierTop += tierLayout[ti].bandH;
      const hubY = ty + 16;
      const litTier = tier.ids.some((id) => s.skillLevel(id) > 0);
      // Root spine from the Survivor Core down through the tier hubs.
      addPath(`M ${HUBX} ${trunkFromY} L ${HUBX} ${hubY}`, 'trunk');
      trunkFromY = hubY;
      // Occult tendrils curling away from the hub.
      addPath(`M ${HUBX} ${hubY + 6} C ${HUBX - 22} ${hubY + 44}, ${HUBX + 10} ${hubY + 74}, ${HUBX - 16} ${hubY + 118}`, `tendril${litTier ? ' lit' : ''}`, litTier);
      addPath(`M ${HUBX} ${hubY + 6} C ${HUBX + 16} ${hubY + 58}, ${HUBX - 12} ${hubY + 100}, ${HUBX + 8} ${hubY + 150}`, 'tendril');

      const hub = document.createElement('div');
      hub.className = `skill-hub${litTier ? ' lit' : ''}`;
      hub.style.left = `${HUBX}px`;
      hub.style.top = `${hubY}px`;
      hub.innerHTML = `<span>${tier.numeral}</span>`;
      hub.title = `${tier.name} · ${tier.sub}`;
      canvas.appendChild(hub);

      const label = document.createElement('div');
      label.className = 'skill-band-label';
      label.style.left = `${HUBX + 30}px`;
      label.style.top = `${ty + 2}px`;
      label.style.width = `${width - HUBX - 40}px`;
      label.innerHTML = `<span class="tier-ornament" aria-hidden="true">✦</span><b>${tier.numeral} · ${tier.name}</b><small>${tier.sub}</small><span class="tier-ornament" aria-hidden="true">✦</span>`;
      canvas.appendChild(label);

      const tierBranches = tier.ids.map((id) => SKILL_BRANCHES.find((b) => b.id === id)).filter(Boolean);
      tierBranches.forEach((b, ci) => {
        const colX = LEFT + ci * COLW + COLW / 2;
        const headY = ty + headYOff;
        const startY = ty + nodesTop;
        const lvl = lvlOf(b.id);
        const branchNodes = showNodes(b.id);
        const maxed = false;
        const selected = b.id === this._selectedSkill;
        // Bough from the tier hub to the branch crown; glows when ranks are owned.
        addPath(`M ${HUBX} ${hubY} C ${HUBX + 54} ${hubY}, ${colX - 44} ${headY - 10}, ${colX} ${headY - 8}`, `bough${lvl > 0 ? ' lit' : ''}`, lvl > 0);
        // Vein down the rank nodes, with the unlocked part glowing.
        const endY = startY + (branchNodes - 1) * GAP;
        addPath(`M ${colX} ${headY + 42} L ${colX} ${endY + 18}`, 'branch-vein');
        if (lvl > 0) addPath(`M ${colX} ${headY + 42} L ${colX} ${startY + (Math.min(lvl, branchNodes) - 1) * GAP}`, 'branch-vein lit', true);
        // Secondary roots linking neighbouring boughs (the occult lattice).
        if (ci > 0) {
          const px = LEFT + (ci - 1) * COLW + COLW / 2;
          const midY = startY + 4.5 * GAP;
          addPath(`M ${px} ${midY} C ${px + 34} ${midY + 26}, ${colX - 34} ${midY + 26}, ${colX} ${midY}`, 'link');
        }

        const col = document.createElement('div');
        col.className = `skill-branch-col${lvl > 0 ? ' unlocked' : ''}${maxed ? ' maxed' : ''}${selected ? ' selected' : ''}`;
        col.dataset.skillId = b.id;
        col.style.left = `${colX - COLW / 2 + 6}px`;
        col.style.top = `${ty + colTopOff}px`;
        col.style.width = `${COLW - 12}px`;
        col.style.height = `${nodesTop + (branchNodes - 1) * GAP + 28 - colTopOff}px`;
        col.tabIndex = 0;
        col.setAttribute('role', 'group');
        col.setAttribute('aria-label', `${b.name}: rank ${lvl}`);
        const selectBranch = () => {
          if (this._selectedSkill === b.id) return;
          this._selectedSkill = b.id;
          this.game.audio.play('click');
          this.renderSkillTree();
        };
        const head = document.createElement('button');
        head.type = 'button';
        head.className = 'skill-branch-head';
        head.title = `${b.name}: ${b.desc}`;
        head.innerHTML = `<span class="skill-glyph">${SKILL_GLYPH[b.id] || '◆'}</span><span class="skill-name"><b>${esc(b.name)}</b><small>${lvl} ranks</small></span>`;
        head.addEventListener('click', (ev) => { ev.stopPropagation(); selectBranch(); });
        col.appendChild(head);
        for (let i = 0; i < branchNodes; i++) {
          const btn = document.createElement('button');
          btn.type = 'button';
          const state = i < lvl ? ' owned' : i === lvl ? ' next' : ' locked';
          btn.className = `skill-node${state}${maxed && i < lvl ? ' maxed-node' : ''}${selected && i === lvl && !maxed ? ' selected' : ''}`;
          btn.textContent = i < lvl ? '★' : i === lvl ? '+' : '·';
          btn.style.top = `${nodesTop - colTopOff - NODE / 2 + i * GAP}px`;
          btn.title = i < lvl ? 'Unlocked' : i === lvl ? `Unlock rank ${i + 1} for ${formatBig(SKILL_COST)} research` : 'Unlock the earlier rank first';
          btn.setAttribute('aria-label', `${b.name} rank ${i + 1}${i < lvl ? ' (unlocked)' : ''}`);
          if (i !== lvl) {
            btn.setAttribute('aria-disabled', 'true');
            btn.addEventListener('click', (ev) => { ev.stopPropagation(); selectBranch(); });
          } else {
            if (!s.canUpgradeSkill(b.id)) btn.classList.add('cant');
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this._selectedSkill = b.id;
              this._upgradeSkillBranch(b);
            });
          }
          col.appendChild(btn);
        }
        col.addEventListener('click', (ev) => { if (ev.target.closest('.skill-node')) return; selectBranch(); });
        col.addEventListener('keydown', (ev) => {
          if (ev.target !== col) return;
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectBranch(); }
        });
        canvas.appendChild(col);
      });
    });
    canvas.appendChild(svg);
    tree.appendChild(canvas);
    tree.scrollLeft = prev.left;
    tree.scrollTop = prev.top;
  }

  renderSkillTree() {
    const s = this.game.save;
    const tree = $('skill-tree');
    if (!tree) return;
    const researchBig = toBig(s.researchBig ?? s.research).floor();
    const researchText = this._researchExact(researchBig);
    const echoes = s.echoes || 0;
    const total = s.skillSlotsTotal ? s.skillSlotsTotal() : 0;
    const baseTotal = s.skillBaseSlotsTotal ? s.skillBaseSlotsTotal() : 0;
    const bal = $('skill-balance');
    if (bal) bal.textContent = `${researchText} research · ${echoes.toLocaleString()} echoes`;
    $('skill-sub').textContent = `Research points: ${researchText} · Each rank costs ${formatBig(SKILL_COST)} research · ${total} ranks unlocked (no cap)${baseTotal > 0 ? ` · permanent base +${baseTotal} ranks` : ''}`;
    this._renderSkillCanvas(tree, s);
    const detail = $('skill-detail');
    const selB = SKILL_BRANCHES.find((b) => b.id === this._selectedSkill) || SKILL_BRANCHES[0];
    if (detail && selB) {
      const lvl = typeof s.skillTreeLevel === 'function' ? s.skillTreeLevel(selB.id) : s.skillLevel(selB.id);
      const baseLvl = typeof s.skillBaseLevel === 'function' ? s.skillBaseLevel(selB.id) : 0;
      const can = s.canUpgradeSkill(selB.id);
      const needBig = toBig(SKILL_COST).sub(researchBig);
      const missingText = needBig.sign > 0 ? this._researchExact(needBig) : '0';
      const nextRank = lvl + 1;
      const reqText = lvl > 0 ? `Rank ${lvl} unlocked. Rank ${nextRank} is next.` : 'No earlier rank needed.';
      const confirmLabel = can ? `CONFIRM RANK ${nextRank} · ${formatBig(SKILL_COST)} RESEARCH` : `NEED ${missingText} MORE RESEARCH`;
      detail.innerHTML = `
        <div class="skill-detail-glyph">${SKILL_GLYPH[selB.id] || '◆'}</div>
        <h3 class="skill-detail-name"><em>${selB.icon}</em> ${esc(selB.name)}</h3>
        <p class="skill-detail-desc">${esc(selB.desc)}</p>
        <div class="skill-detail-rule" aria-hidden="true"></div>
        <div class="skill-stat-row"><span>CURRENT RANK</span><b class="gold">${lvl}</b></div>
        <div class="skill-stat-row"><span>PERMANENT BASE · PRESTIGE ${SKILL_KEEP_PRESTIGE}+</span><b class="gold">+${baseLvl} ranks</b></div>
        <div class="skill-stat-row"><span>MAXIMUM RANK</span><b>No limit</b></div>
        <div class="skill-stat-row"><span>UPGRADE COST</span><b class="gold">${formatBig(SKILL_COST)} research</b></div>
        <div class="skill-stat-row"><span>REQUIREMENTS</span><b>${reqText}</b></div>
        <button type="button" class="skill-confirm${can ? '' : ' cant'}">${confirmLabel}</button>
        <p class="skill-detail-note">Confirming spends research through the existing skill upgrade system. Each rank is saved at once.</p>`;
      detail.querySelector('.skill-confirm')?.addEventListener('click', () => this._upgradeSkillBranch(selB));
    }
    const wbox = $('skill-weapons');
    if (wbox) {
      wbox.innerHTML = '';
      const cur = s.data.selected.weapon || 'pipe';
      for (const w of ALL_PLAYER_WEAPONS) {
        const owned = s.weaponOwned ? s.weaponOwned(w) : true;
        const item = w.shopItem ? SHOP_BY_ID[w.shopItem] : null;
        const isMythic = w.rarity === 'mythic';
        const btn = document.createElement('button');
        btn.className = `skill-weapon${w.id === cur ? ' selected' : ''}${owned ? '' : ' locked'}${isMythic ? ' mythic' : ''}`;
        const perk = tierPerkInfo('weapons', w.tier || 'common');
        const stat = w.storyReward
          ? `DMG ${(w.flatDamage || 500000000).toLocaleString()} · homing · converts zombies`
          : w.kind === 'gun' ? `DMG ×${w.damage} · range ${w.range} m` : `DMG ×${w.damage} · reach ${w.reach} m`;
        btn.textContent = owned
          ? `${w.icon} ${w.name} · ${stat} · ${isMythic ? 'MYTHIC' : perk.name}`
          : isMythic
            ? (w.storyReward ? `🔒 ${w.name} · Hell Story reward or Bram's Computer` : `🔒 ${w.name} · unlocks at Prestige ${w.prestigeReq}`)
            : `🔒 ${w.name} · ${(item?.cost || 0).toLocaleString()} echoes in SHOP`;
        btn.title = isMythic ? `${w.desc} ${stat}. Mythic rarity.` : `${w.desc} ${stat}. Tier perk ${perk.name}: ${perk.desc}`;
        btn.addEventListener('click', () => {
          if (!owned) {
            this._skillMsg = isMythic
              ? (w.storyReward
                ? `${w.name} unlocks when every campaign is beaten on Hell, or when Bram's Computer Station is used.`
                : `${w.name} unlocks at Prestige ${w.prestigeReq}.`)
              : `Buy ${w.name} in the SHOP tab for ${item?.cost || 0} echoes.`;
            this.renderSkillTree();
            return;
          }
          s.data.selected.weapon = w.id;
          s.markDirty();
          s.save();
          this.game.audio.play('click');
          this._skillMsg = `${w.name} equipped.`;
          this.renderSkillTree();
        });
        wbox.appendChild(btn);
      }
      // Armor kits: the best owned kit applies automatically.
      const ownedKits = ARMOR_KITS.filter((k) => s.shopOwned?.(k.shopItem));
      const activeKit = ownedKits.sort((a, b) => (b.reduction || 0) - (a.reduction || 0))[0] || null;
      const kitReduction = activeKit ? Math.min(0.75, activeKit.reduction * prestigeShopMult(s)) : 0;
      const armorNote = document.createElement('p');
      armorNote.className = 'muted small';
      armorNote.textContent = activeKit
        ? `Armor kit active: ${activeKit.name} (reduces damage by ${Math.round(kitReduction * 100)}%). Buy stronger kits in SHOP.`
        : 'Armor kit active: none. Buy armor kits in SHOP to reduce damage. Your best owned kit applies automatically.';
      wbox.appendChild(armorNote);
      for (const kit of ARMOR_KITS) {
        const owned = Boolean(s.shopOwned?.(kit.shopItem));
        const btn = document.createElement('button');
        btn.className = `skill-weapon${owned ? '' : ' locked'}${activeKit && activeKit.id === kit.id ? ' selected' : ''}`;
        btn.textContent = owned ? `🛡 ${kit.name} · -${Math.round(Math.min(0.75, kit.reduction * prestigeShopMult(s)) * 100)}% damage${activeKit && activeKit.id === kit.id ? ' · ACTIVE' : ''}` : `🔒 ${kit.name} · ${(kit.shopCost || 0).toLocaleString()} echoes in SHOP`;
        btn.title = kit.desc;
        btn.disabled = true;
        wbox.appendChild(btn);
      }
    }
    this.renderShop();
    const bgrid = $('skill-badges');
    if (bgrid) bgrid.innerHTML = this.badgeCardsHtml(s.badgeStats ? s.badgeStats() : s.stats);
    const msg = $('skill-msg');
    if (msg) msg.textContent = this._skillMsg || '';
  }

  renderShop() {
    const wrap = $('skill-shop');
    if (!wrap) return;
    const s = this.game.save;
    const echoes = s.echoes || 0;
    const researchBig = toBig(s.researchBig ?? s.data?.currency?.research ?? s.research).floor();
    const research = researchBig.toNumber();
    const categories = SHOP_CATEGORIES.filter((c) => SHOP_ITEMS.some((it) => it.category === c.id));
    if (prestigeLevel(s) >= 1) {
      categories.unshift({
        id: 'prestige', name: 'PRESTIGE LAB',
        desc: 'Prestige unlocks this tab. Spend echoes to make abilities last longer and cool down faster. Mythic rewards from Prestige 1–5 are listed here.'
      });
    }
    let cat = categories.find((c) => c.id === this._shopCategory) || categories[0] || SHOP_CATEGORIES[0];
    this._shopCategory = cat.id;
    const items = SHOP_ITEMS.filter((it) => it.category === cat.id);
    if (!items.some((it) => it.id === this._shopSelected)) this._shopSelected = items[0]?.id || null;
    const selected = items.find((it) => it.id === this._shopSelected) || items[0] || null;
    wrap.innerHTML = '';

    // Purse and research exchange
    const head = document.createElement('div');
    head.className = 'shop-topbar';
    const purse = document.createElement('div');
    purse.className = 'shop-purse';
    purse.innerHTML = `<span class="purse-label">ECHOES</span><strong class="purse-value">${echoes.toLocaleString()}</strong><span class="purse-note">Echoes come from matches. Buying an item unlocks it for every match on this device.</span>`;
    const conv = document.createElement('div');
    conv.className = 'research-convert';
    const convText = document.createElement('p');
    convText.className = 'muted small';
    convText.textContent = `Convert research to echoes: ${formatBig(RESEARCH_PER_ECHO)} research = one echo. You have ${this._researchExact(researchBig)} research.`;
    const convRow = document.createElement('div');
    convRow.className = 'research-convert-row';
    const input = document.createElement('input');
    input.type = 'number';
    input.min = String(RESEARCH_PER_ECHO);
    input.step = String(RESEARCH_PER_ECHO);
    input.placeholder = String(RESEARCH_PER_ECHO * 10);
    input.value = String(Math.min(Number.isFinite(research) ? research : RESEARCH_PER_ECHO * 10, RESEARCH_PER_ECHO * 10));
    input.setAttribute('aria-label', 'Research to convert');
    const btn = document.createElement('button');
    btn.className = 'primary';
    btn.textContent = 'CONVERT';
    btn.disabled = researchBig.cmp(RESEARCH_PER_ECHO) < 0;
    const btnAll = document.createElement('button');
    btnAll.textContent = 'CONVERT ALL';
    btnAll.disabled = researchBig.cmp(RESEARCH_PER_ECHO) < 0;
    const doConvert = (amount) => {
      const gain = s.convertResearchToEchoes(amount);
      if (gain > 0) {
        s.save();
        this.game.audio.play('cash');
        this._skillMsg = `${gain.toLocaleString()} ${gain === 1 ? 'echo' : 'echoes'} gained from research.`;
        this.refreshMenuProfile();
      } else {
        this._skillMsg = `Need at least ${RESEARCH_PER_ECHO.toLocaleString()} research to convert.`;
      }
      this.renderSkillTree();
    };
    btn.addEventListener('click', () => doConvert(Number(input.value)));
    btnAll.addEventListener('click', () => doConvert(research));
    convRow.append(input, btn, btnAll);
    conv.append(convText, convRow);
    head.append(purse, conv);
    wrap.appendChild(head);

    // Category tabs
    const tabs = document.createElement('div');
    tabs.className = 'shop-category-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Shop categories');
    for (const c of categories) {
      const list = SHOP_ITEMS.filter((it) => it.category === c.id);
      const count = c.id === 'prestige' ? SURVIVOR_ABILITY_IDS.length : list.length;
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = `shop-cat-tab${c.id === cat.id ? ' active' : ''}`;
      tb.setAttribute('role', 'tab');
      tb.setAttribute('aria-selected', c.id === cat.id ? 'true' : 'false');
      tb.innerHTML = `<span class="cat-sigil" aria-hidden="true">${SHOP_CATEGORY_ICONS[c.id] || '✦'}</span><span class="cat-name">${esc(c.name)}</span><small>${count}</small>`;
      tb.addEventListener('click', () => {
        this.game.audio.play('click');
        this._shopCategory = c.id;
        this._shopSelected = null;
        this._skillMsg = '';
        this.renderShop();
        wrap.scrollTop = 0;
        const msg = $('skill-msg');
        if (msg) msg.textContent = '';
      });
      tabs.appendChild(tb);
    }
    wrap.appendChild(tabs);
    const catDesc = document.createElement('p');
    catDesc.className = 'shop-category-desc';
    catDesc.textContent = cat.desc;
    wrap.appendChild(catDesc);

    if (cat.id === 'prestige') {
      this.renderPrestigeShop(wrap, s, echoes, research);
      return;
    }

    const layout = document.createElement('div');
    layout.className = 'shop-layout';
    const grid = document.createElement('div');
    grid.className = 'shop-grid';
    grid.setAttribute('role', 'tabpanel');
    for (const item of items) {
      const max = item.max || 1;
      const count = s.shopCount ? s.shopCount(item.id) : (s.shopOwned(item.id) ? 1 : 0);
      const maxed = count >= max;
      const canBuy = !maxed && echoes >= item.cost;
      const isSelected = selected && selected.id === item.id;
      const tier = item.tier || 'common';
      const tierName = item.tierName || tier;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `shop-item tier-${tier}${count > 0 ? ' owned' : ''}${maxed ? ' maxed' : ''}${!canBuy && !maxed ? ' unavailable' : ''}${isSelected ? ' selected' : ''}`;
      card.dataset.shopItem = item.id;
      card.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      card.setAttribute('aria-label', `${item.name}, ${tierName}, ${item.cost.toLocaleString()} echoes`);
      const preview = document.createElement('div');
      preview.className = 'shop-preview';
      const imgUrl = shopImageFor(item);
      if (imgUrl) {
        const img = document.createElement('img');
        img.src = imgUrl;
        img.alt = `${item.name} render`;
        img.loading = 'lazy';
        img.decoding = 'async';
        preview.appendChild(img);
        preview.classList.add('has-render');
      } else {
        preview.classList.add('no-render');
        preview.textContent = item.icon;
      }
      if (count > 0) {
        const badge = document.createElement('span');
        badge.className = `shop-owned-badge${maxed ? ' maxed' : ''}`;
        badge.textContent = max > 1 ? (maxed ? 'MAX' : `${count}/${max}`) : 'OWNED';
        preview.appendChild(badge);
      }
      const cardHead = document.createElement('div');
      cardHead.className = 'shop-item-head';
      cardHead.innerHTML = `<b><span class="shop-item-icon" aria-hidden="true">${esc(item.icon)}</span>${esc(item.name)}</b><span class="shop-tier tier-${tier}">${esc(tierName).toUpperCase()}</span>`;
      const meta = document.createElement('div');
      meta.className = 'shop-item-meta';
      meta.innerHTML = `<span class="shop-cost">${item.cost.toLocaleString()} <small>echoes</small></span>${max > 1 ? `<span class="shop-held">${count}/${max} held</span>` : ''}`;
      card.append(preview, cardHead, meta);
      card.addEventListener('click', () => {
        this.game.audio.play('click');
        this._shopSelected = item.id;
        this.renderShop();
        if (window.matchMedia?.('(max-width: 960px)').matches) {
          const reduce = Boolean(this.game.save.settings.reduceMotion);
          requestAnimationFrame(() => {
            $('skill-shop')?.querySelector('.shop-detail')?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
          });
        }
      });
      grid.appendChild(card);
    }
    layout.appendChild(grid);

    const detail = document.createElement('aside');
    detail.className = 'shop-detail';
    if (selected) {
      const max = selected.max || 1;
      const count = s.shopCount ? s.shopCount(selected.id) : (s.shopOwned(selected.id) ? 1 : 0);
      const maxed = count >= max;
      const canBuy = !maxed && echoes >= selected.cost;
      const tier = selected.tier || 'common';
      const tierName = selected.tierName || tier;
      const imgUrl = shopImageFor(selected);
      const buyLabel = maxed
        ? (max > 1 ? 'MAX HIRED' : 'OWNED')
        : (canBuy ? (max > 1 ? `BUY ONE · ${selected.cost.toLocaleString()} ECHOES` : `BUY · ${selected.cost.toLocaleString()} ECHOES`) : `NEED ${(selected.cost - echoes).toLocaleString()} MORE ECHOES`);
      const statusText = maxed ? (max > 1 ? 'Fully hired' : 'Owned') : (canBuy ? 'Ready to buy' : 'Not enough echoes');
      detail.className = `shop-detail tier-${tier}`;
      detail.innerHTML = `
        <div class="shop-detail-preview ${imgUrl ? 'has-render' : 'no-render'}">
          ${imgUrl ? `<img src="${esc(imgUrl)}" alt="${esc(selected.name)} render" decoding="async">` : `<span>${esc(selected.icon)}</span>`}
        </div>
        <div class="shop-detail-badges">
          <span class="shop-tier tier-${tier}">${esc(tierName).toUpperCase()}</span>
          ${count > 0 ? `<span class="shop-owned-tag">${max > 1 ? `${count}/${max} HIRED` : 'OWNED'}</span>` : ''}
        </div>
        <h3 class="shop-detail-name"><span aria-hidden="true">${esc(selected.icon)}</span> ${esc(selected.name)}</h3>
        <p class="shop-detail-desc">${esc(selected.desc)}</p>
        ${selected.perkName ? `<div class="shop-perk-panel"><b>TIER PERK · ${esc(selected.perkName)}</b><p>${esc(selected.perkDesc)}</p></div>` : ''}
        <div class="shop-detail-stats">
          <div><span>PRICE</span><b>${selected.cost.toLocaleString()} echoes</b></div>
          <div><span>STATUS</span><b>${statusText}</b></div>
          ${max > 1 ? `<div><span>HELD</span><b>${count} / ${max}</b></div>` : ''}
        </div>
        <button type="button" class="shop-buy${canBuy ? ' primary' : ''}" id="btn-shop-buy" ${maxed || !canBuy ? 'disabled' : ''}>${buyLabel}</button>
        <p class="shop-detail-note">${maxed ? (max > 1 ? 'You have hired the maximum for this item.' : 'This item is already in your collection.') : (canBuy ? 'Buying uses echoes and unlocks the item for every match on this device.' : `You need ${Math.max(0, selected.cost - echoes).toLocaleString()} more echoes to buy this item.`)}</p>`;
      const buyBtn = detail.querySelector('#btn-shop-buy');
      if (!maxed && canBuy && buyBtn) {
        buyBtn.addEventListener('click', () => {
          if (s.buyShopItem(selected.id)) {
            s.save();
            this.game.audio.play('cash');
            const now = s.shopCount ? s.shopCount(selected.id) : 1;
            this._skillMsg = max > 1 ? `${selected.name} hired (${now}/${max}).` : `${selected.name} bought. It is now in your game.`;
            this.refreshMenuProfile();
            this.renderSkillTree();
          } else {
            this._skillMsg = `Need ${selected.cost.toLocaleString()} echoes for ${selected.name}.`;
            this.renderSkillTree();
          }
        });
      }
    }
    layout.appendChild(detail);
    wrap.appendChild(layout);
    const msg = $('skill-msg');
    if (msg) msg.textContent = this._skillMsg || '';
  }

  /** Special prestige shop tab: ability mastery and unlocked mythic rewards. */
  renderPrestigeShop(wrap, s, echoes, research) {
    const level = prestigeLevel(s);
    const panel = document.createElement('div');
    panel.className = 'prestige-panel';
    const shopPct = Math.round((prestigeShopMult(s) - 1) * 100);
    const charPct = Math.round((prestigeCharMult(s, 'mara') - 1) * 100);
    const waynePct = Math.round((prestigeCharMult(s, 'wayne') - 1) * 100);
    const moneyPct = Math.round((prestigeMoneyMult(s) - 1) * 100);
    const next = mythicSetForPrestige(level + 1);
    const nextIsExtra = level + 1 > PRESTIGE_REWARD_CAP;

    const summary = document.createElement('div');
    summary.className = 'prestige-summary';
    summary.innerHTML = `
      <div><small>PRESTIGE</small><b>${level}</b></div>
      <div><small>STORE ITEMS</small><b>+${shopPct}%</b></div>
      <div><small>CHARACTER BUFF</small><b>+${charPct}%</b></div>
      <div><small>BASE DAMAGE · P6+</small><b>+${moneyPct}%</b></div>
      <div><small>MONEY GAIN · P6+</small><b>+${moneyPct}%</b></div>
      <div><small>WAYNE</small><b>${waynePct}% stats · +${moneyPct}% money</b></div>
      <div><small>NEXT COST</small><b>${formatBig(PRESTIGE_COST)} research</b></div>`;
    panel.appendChild(summary);

    const ritual = document.createElement('div');
    ritual.className = 'prestige-ritual';
    ritual.innerHTML = `
      <div>
        <h4>PRESTIGE RITUAL</h4>
        <p>Cost: ${formatBig(PRESTIGE_COST)} research. You have ${this._researchExact(toBig(s.researchBig ?? s.data?.currency?.research ?? research))} research and ${echoes.toLocaleString()} echoes.</p>
        ${nextIsExtra
          ? '<p>Next reward: <b>Prestige 6+ bonus</b> — +10% store item base stats, +10% character base stats, +10% base damage, +10% cash, gold, electric and scrap gain, and 100% of unspent run research kept at run end. Wayne loses 10% base stats and damage but gains +10% money gain.</p>'
          : `<p>Next reward: <b>${esc(next.ability.name)}</b> (Mythic ability), <b>${esc(next.weapon.name)}</b> (Mythic weapon) and <b>${esc(next.turret.name)}</b> (Mythic turret).</p>`}
        ${moneyPct > 0 ? `<p class="gold">Prestige 6+ bonus: +${moneyPct}% base damage and +${moneyPct}% cash, gold, electric and scrap gain. Store item buff is +${shopPct}%.</p>` : ''}
        ${level >= PRESTIGE_REWARD_CAP ? `<p class="muted small">No new mythic set unlocks after Prestige ${PRESTIGE_REWARD_CAP}. Store items, character stats, base damage and money gain keep growing.</p>` : ''}
        <p class="muted small">Prestige ${RESEARCH_FULL_KEEP_PRESTIGE}+: you keep 100% of unspent run research at run end.</p>
        <p class="muted small">Prestige ${SKILL_KEEP_PRESTIGE}+: your skill tree ranks become permanent base stats. The tree resets so you can buy all ranks again on top of that base.</p>
      </div>`;
    const ritualBtn = document.createElement('button');
    ritualBtn.type = 'button';
    ritualBtn.className = 'primary';
    ritualBtn.textContent = 'OPEN PRESTIGE RITUAL';
    ritualBtn.addEventListener('click', () => { this.game.audio.play('click'); this.openPrestigePanel(); });
    ritual.appendChild(ritualBtn);
    panel.appendChild(ritual);

    const rewardHead = document.createElement('h4');
    rewardHead.textContent = 'MYTHIC REWARDS · ONE ABILITY, ONE WEAPON AND ONE TURRET FOR PRESTIGE 1–5';
    panel.appendChild(rewardHead);
    const rewardGrid = document.createElement('div');
    rewardGrid.className = 'prestige-reward-grid';
    for (const set of PRESTIGE_MYTHIC_SETS) {
      const unlocked = level >= set.tier;
      const card = document.createElement('article');
      card.className = `prestige-reward-card tier-mythic${unlocked ? ' unlocked' : ' locked'}`;
      card.innerHTML = `
        <div class="prestige-reward-head"><span>PRESTIGE ${set.tier}</span><b class="shop-tier tier-mythic">MYTHIC</b></div>
        <h5>${esc(set.name)}</h5>
        <div class="prestige-reward-line"><em>${esc(set.ability.icon || '✦')}</em><span><small>ABILITY</small>${esc(set.ability.name)}</span></div>
        <div class="prestige-reward-line"><em>${esc(set.weapon.icon || '⚔')}</em><span><small>WEAPON</small>${esc(set.weapon.name)}</span></div>
        <div class="prestige-reward-line"><em>${esc(set.turret.icon || '⌖')}</em><span><small>TURRET</small>${esc(set.turret.name)}</span></div>
        <p class="prestige-reward-state">${unlocked ? 'UNLOCKED' : `LOCKED · REACH PRESTIGE ${set.tier}`}</p>`;
      rewardGrid.appendChild(card);
    }
    panel.appendChild(rewardGrid);

    const masteryHead = document.createElement('h4');
    masteryHead.textContent = 'ABILITY MASTERY · LONGER DURATION AND LESS COOLDOWN';
    panel.appendChild(masteryHead);
    const mastery = document.createElement('div');
    mastery.className = 'prestige-mastery-list';
    const timed = new Set(['adrenaline', 'vanish', 'undying', 'berserk', 'timeFreeze', 'mythicChronoDominion', 'mythicBloodAscension', 'mythicAbyssalCollapse', 'mythicGenesisMiracle']);
    for (const id of SURVIVOR_ABILITY_IDS) {
      const info = SURVIVOR_ABILITY_INFO[id];
      if (!info) continue;
      const unlocked = info.mythic
        ? level >= (info.prestigeReq || 1)
        : info.shopItem ? s.shopOwned?.(info.shopItem) : (s.skillLevel?.(info.skill) || 0) > 0;
      const row = document.createElement('div');
      row.className = `prestige-mastery-row${unlocked ? '' : ' locked'}${info.mythic ? ' mythic' : ''}`;
      const durKind = timed.has(id) ? 'Duration' : 'Potency';
      const dl = abilityUpgradeLevel(s, id, 'duration');
      const cl = abilityUpgradeLevel(s, id, 'cooldown');
      const durPct = Math.round((prestigeDurationMult(s, id) - 1) * 100);
      const cd = (Number(info.cooldown) || 0) * prestigeCooldownMult(s, id);
      const durCost = prestigeUpgradeCost(dl);
      const cdCost = prestigeUpgradeCost(cl);
      const lockText = info.mythic ? `Unlocks at Prestige ${info.prestigeReq}` : info.shopItem ? 'Buy it in the ABILITIES shop tab' : 'Unlock it in the SKILL TREE';
      row.innerHTML = `
        <div class="prestige-ability-info">
          <b>${esc(info.icon || '✦')} ${esc(info.name)} ${info.mythic ? '<span class="shop-tier tier-mythic">MYTHIC</span>' : ''}</b>
          <small>${unlocked ? `${durKind} +${durPct}% · cooldown ${cd.toFixed(1)}s` : `LOCKED · ${esc(lockText)}`}</small>
        </div>`;
      const buttons = document.createElement('div');
      buttons.className = 'prestige-ability-actions';
      const mkBtn = (kind, label, lv, cost) => {
        const b = document.createElement('button');
        b.type = 'button';
        const maxed = lv >= PRESTIGE_ABILITY_MAX;
        const can = unlocked && !maxed && echoes >= cost;
        b.className = `prestige-upgrade-btn${can ? '' : ' cant'}`;
        b.disabled = !can;
        b.textContent = maxed ? `${label} MAX` : `${label} LV ${lv}/${PRESTIGE_ABILITY_MAX} · ${cost.toLocaleString()} echoes`;
        b.title = maxed ? 'Maximum mastery reached.' : `Spend ${cost.toLocaleString()} echoes for the next level. This upgrade stays after prestige.`;
        if (can) b.addEventListener('click', () => {
          if (s.buyPrestigeAbilityUpgrade(id, kind)) {
            s.save();
            this.game.audio.play('build');
            this._skillMsg = `${info.name}: ${label.toLowerCase()} upgraded to level ${lv + 1}.`;
            this.refreshMenuProfile();
            this.renderSkillTree();
          } else {
            this._skillMsg = `Need ${cost.toLocaleString()} echoes for ${info.name}.`;
            this.renderSkillTree();
          }
        });
        return b;
      };
      buttons.append(mkBtn('duration', durKind, dl, durCost), mkBtn('cooldown', 'Cooldown', cl, cdCost));
      row.appendChild(buttons);
      mastery.appendChild(row);
    }
    panel.appendChild(mastery);
    wrap.appendChild(panel);
  }

  /** Prestige ritual with an explicit two-step confirmation before the reset. */
  /** Permanent x2 production doubler card for the prestige panel. */
  _prestigeDoublerHtml(s) {
    const owned = Math.max(0, Math.floor(Number(s.doublers) || 0));
    const cost = s.doublerCost ? s.doublerCost() : null;
    const can = Boolean(s.canBuyDoubler?.());
    const echoes = Math.max(0, Number(s.echoes) || 0);
    const survivor = s.data?.selected?.survivor || 'mara';
    const now = multiplierSummaryText(s, survivor);
    return `
      <h4>DOUBLE ALL PRODUCTION</h4>
      <p>A permanent x2 to all cash, scrap, gold, electric and research gain. Each doubler stacks multiplicatively with Shawn's permanent x2 and with every other bonus.</p>
      <div class="stats-list">
        <div class="row"><span>Current multiplier</span><b>${esc(now)}</b></div>
        <div class="row"><span>x2 doublers owned</span><b>${owned} / ${MAX_PRODUCTION_DOUBLERS}</b></div>
        <div class="row"><span>Next doubler</span><b>${cost === null ? 'MAX' : `${formatBig(cost)} echoes`}</b></div>
        <div class="row"><span>Echoes</span><b>${formatBig(echoes)}</b></div>
      </div>
      <div class="panel-actions">
        <button class="primary" id="btn-buy-doubler" ${can ? '' : 'disabled'}>${cost === null ? 'ALL DOUBLERS OWNED' : `BUY x2 DOUBLER · ${formatBig(cost)} ECHOES`}</button>
      </div>`;
  }

  openPrestigePanel(message = '') {
    const s = this.game.save;
    const level = prestigeLevel(s);
    const researchBig = toBig(s.researchBig ?? s.data?.currency?.research ?? s.research).floor();
    const can = s.canPrestige ? s.canPrestige() : researchBig.cmp(PRESTIGE_COST) >= 0;
    const armed = Boolean(this._prestigeArmed) && can;
    const nextLevel = level + 1;
    const next = mythicSetForPrestige(nextLevel);
    const nextIsExtra = nextLevel > PRESTIGE_REWARD_CAP;
    const nextReward = nextIsExtra
      ? 'Prestige 6+ bonus: +10% store item base stats, +10% character base stats, +10% base damage, +10% cash, gold, electric and scrap gain, and 100% of unspent run research kept at run end. Wayne loses 10% base stats and damage but gains +10% money gain'
      : `${next.ability.name} (Mythic ability), ${next.weapon.name} (Mythic weapon) and ${next.turret.name} (Mythic turret)`;
    const researchKeepPct = Math.round(runResearchKeep(level) * 100);
    const shopPct = level * 10;
    const moneyPct = Math.max(0, level - PRESTIGE_REWARD_CAP) * 10;
    const wayneLoss = Math.min(90, level * 10);
    const skillTreeTotal = s.skillSlotsTotal ? s.skillSlotsTotal() : 0;
    const skillBaseTotal = s.skillBaseSlotsTotal ? s.skillBaseSlotsTotal() : 0;
    const missingBig = toBig(PRESTIGE_COST).sub(researchBig);
    const missingText = missingBig.sign > 0 ? formatBigExactWords(missingBig) : '0';
    const label = !can
      ? `NEED ${missingText} MORE RESEARCH`
      : armed ? 'CONFIRM PRESTIGE — RESET ALL PROGRESS' : `PRESTIGE NOW · SPEND ${formatBig(PRESTIGE_COST)} RESEARCH`;
    const html = `
      <div class="stats-list">
        <div class="row"><span>Prestige level</span><b>${level}</b></div>
        <div class="row"><span>Research</span><b>${this._researchExact(researchBig)} / ${formatBig(PRESTIGE_COST)}</b></div>
        <div class="row"><span>Store item base stats</span><b>+10% per prestige (now +${shopPct}%)</b></div>
        <div class="row"><span>Character stats and perks (not movement speed)</span><b>+10% per prestige (now +${level * 10}%)</b></div>
        <div class="row"><span>Base damage · Prestige 6+</span><b>+10% per prestige (now +${moneyPct}%)</b></div>
        <div class="row"><span>Cash, gold, electric and scrap gain · Prestige 6+</span><b>+10% per prestige (now +${moneyPct}%)</b></div>
        <div class="row"><span>Run research kept · Prestige ${RESEARCH_FULL_KEEP_PRESTIGE}+</span><b>${researchKeepPct}% at run end</b></div>
        <div class="row"><span>Wayne</span><b>-10% stats and damage per prestige (now -${wayneLoss}%) · +${moneyPct}% money gain</b></div>
        <div class="row"><span>Skill tree · Prestige ${SKILL_KEEP_PRESTIGE}+</span><b>${skillTreeTotal} ranks this cycle (no cap) · permanent base +${skillBaseTotal} ranks</b></div>
      </div>
      <h4>NEXT PRESTIGE REWARD</h4>
      <p>${esc(nextReward)}. This unlocks automatically. Each prestige adds +10% to store item base stats, character stats and perks, and ability mastery. Prestige does not change movement speed. From Prestige 6, each prestige also adds +10% base damage and +10% cash, gold, electric and scrap gain, and 100% of unspent run research is kept at run end; no new mythic set unlocks. Wayne loses 10% stats and damage instead, but gets the money bonus.</p>
      ${this._prestigeDoublerHtml(s)}
      <h4>WHAT RESETS</h4>
      <p>Research, echoes, current skill tree ranks, shop items, unlocks, level and XP, normal stats, daily and weekly scores, raid layout, and saved run reset to the start. At Prestige ${SKILL_KEEP_PRESTIGE} and above, your skill tree ranks become permanent base stats before the tree resets, so each new cycle can buy all ranks again on top of that base. Prestige level, permanent skill base, ability mastery upgrades, mythic rewards, achievements and badges stay. Story progress, Story difficulty rewards (including the Hell completion buff) and collected lore stay too.</p>
      ${message ? `<p class="prestige-message">${esc(message)}</p>` : ''}
      ${armed ? '<p class="prestige-warning">Press confirm to reset everything now. This cannot be undone.</p>' : ''}
      <div class="panel-actions">
        <button class="primary" id="btn-prestige-action" ${can ? '' : 'disabled'}>${esc(label)}</button>
        ${armed ? '<button id="btn-prestige-cancel" type="button">CANCEL</button>' : ''}
      </div>`;
    this.showInfo('PRESTIGE', html);
    $('btn-prestige-action')?.addEventListener('click', () => {
      if (!can) return;
      if (!this._prestigeArmed) {
        this._prestigeArmed = true;
        this.openPrestigePanel('Prestige resets everything. Check the list and press confirm to continue.');
        return;
      }
      this._prestigeArmed = false;
      if (s.prestige?.()) {
        s.save?.();
        this.game.syncAccountProgress?.();
        this.game.audio.play('win');
        this.refreshMenuProfile();
        this._shopCategory = 'prestige';
        this.openPrestigePanel(`Prestige complete. You are now Prestige ${prestigeLevel(s)}.`);
      }
    });
    $('btn-buy-doubler')?.addEventListener('click', () => {
      if (!s.buyDoubler?.()) {
        this.openPrestigePanel('Not enough echoes for the next x2 doubler yet.');
        return;
      }
      s.save?.();
      this.game.audio.play('win');
      this.refreshMenuProfile();
      this.openPrestigePanel(`x2 doubler bought. All currency production is now ${multiplierLabel(s.doublers ? Math.pow(2, s.doublers) : 1)} from doublers.`);
    });
    $('btn-prestige-cancel')?.addEventListener('click', () => {
      this._prestigeArmed = false;
      this.openPrestigePanel();
    });
  }

  _profileAccountHtml() {
    const online = this.game.online;
    const account = online?.account || null;
    const progress = this.game.accountProgress ? this.game.accountProgress() : { cash: 0, research: 0, prestige: 0 };
    const notice = this.profileAccountNotice || { text: '', bad: false };
    const msg = `<p class="online-note" id="profile-account-msg" style="color:${notice.bad ? 'var(--blood)' : 'var(--teal)'}">${esc(notice.text || '')}</p>`;
    if (account) {
      return `
        <h4>ACCOUNT</h4>
        <p class="muted small">Signed in as <b>${esc(account.username)}</b>.</p>
        <div class="stats-list">
          <div class="row"><span>Money made</span><b>${this._accountCash(progress.cash)}</b></div>
          <div class="row"><span>Research points</span><b>${this._researchExact(progress.research)}</b></div>
          <div class="row"><span>Prestige</span><b>${Math.max(0, Math.floor(Number(progress.prestige) || 0))}</b></div>
        </div>
        <div class="panel-actions" style="justify-content:flex-start"><button id="btn-profile-sync" class="primary">SYNC SCORE</button><button id="btn-profile-logout">LOG OUT</button></div>
        <p class="muted small">Your totals cover all regular modes. They update on the public board when a run ends and when you prestige.</p>
        ${msg}`;
    }
    return `
      <h4>ACCOUNT</h4>
      <p class="muted small">Log in or create an account to put your username on the public score board. Your password is stored as a hash on the server, never as plain text.</p>
      <label class="online-label" for="profile-account-username">USERNAME</label>
      <input id="profile-account-username" class="online-input" maxlength="20" placeholder="3-20 letters, numbers, _ . -" autocomplete="username" autocapitalize="none" spellcheck="false" />
      <label class="online-label" for="profile-account-password">PASSWORD</label>
      <input id="profile-account-password" class="online-input" type="password" maxlength="72" placeholder="At least 6 characters" autocomplete="current-password" />
      <div class="panel-actions" style="justify-content:flex-start"><button id="btn-profile-login" class="primary">LOG IN</button><button id="btn-profile-register">CREATE ACCOUNT</button></div>
      ${msg}`;
  }

  _bindProfileAccount() {
    const online = this.game.online;
    if (!online || !$('profile-account-msg')?.isConnected) return;
    const setMsg = (text, bad = true) => {
      this.profileAccountNotice = { text: text || '', bad };
      const el = $('profile-account-msg');
      if (!el) return;
      el.textContent = text || '';
      el.style.color = bad ? 'var(--blood)' : 'var(--teal)';
    };
    const submit = async (mode) => {
      const username = $('profile-account-username')?.value || '';
      const password = $('profile-account-password')?.value || '';
      const buttons = [$('btn-profile-login'), $('btn-profile-register')];
      for (const b of buttons) if (b) b.disabled = true;
      setMsg(mode === 'register' ? 'Creating your account…' : 'Logging in…', false);
      try {
        if (mode === 'register') await online.registerAccount(username, password);
        else await online.loginAccount(username, password);
        await this.game.syncAccountProgress?.();
        this.profileAccountNotice = { text: `Signed in as ${online.account?.username || username}. Your score is on the public board.`, bad: false };
        this.openProfile();
      } catch (err) {
        setMsg(err.message || 'Could not sign in.');
        for (const b of buttons) if (b) b.disabled = false;
      }
    };
    $('btn-profile-login')?.addEventListener('click', () => submit('login'));
    $('btn-profile-register')?.addEventListener('click', () => submit('register'));
    $('profile-account-password')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit('login'); });
    $('btn-profile-logout')?.addEventListener('click', async () => {
      await online.logoutAccount();
      this.profileAccountNotice = { text: 'Logged out. Log in again to update your score.', bad: false };
      this.openProfile();
    });
    $('btn-profile-sync')?.addEventListener('click', async () => {
      const btn = $('btn-profile-sync');
      if (btn) btn.disabled = true;
      setMsg('Saving your score…', false);
      const acc = await this.game.syncAccountProgress?.();
      if (acc) {
        this.profileAccountNotice = { text: `Score saved: ${this._accountCash(acc.cash)} cash · ${this._researchExact(acc.research)} research · Prestige ${acc.prestige}.`, bad: false };
        this.openProfile();
      } else {
        setMsg('Could not save your score. Check your internet connection and try again.');
        if (btn) btn.disabled = false;
      }
    });
  }

  openProfile() {
    const s = this.game.save;
    const st = s.stats;
    const next = s.xpToNext();
    const achCount = Object.keys(s.achievements).length;
    this.showInfo('PROFILE', `
      ${this._profileAccountHtml()}
      <h4>BASE STATS</h4>
      <div class="stats-list">
        <div class="row"><span>Level</span><b>${s.level} / 100</b></div>
        <div class="row"><span>Prestige</span><b>${prestigeLevel(s)}</b></div>
        <div class="row"><span>Currency multiplier</span><b>${esc(multiplierSummaryText(s, s.data?.selected?.survivor || 'mara'))}</b></div>
        <div class="row"><span>Experience</span><b>${s.xp} XP</b></div>
        <div class="row"><span>To next level</span><b>${next ? `${next} XP` : 'MAX'}</b></div>
        <div class="row"><span>Matches</span><b>${st.matches || 0}</b></div>
        <div class="row"><span>Survivor wins</span><b>${st.survivorWins ?? st.wins ?? 0}</b></div>
        <div class="row"><span>Monster wins</span><b>${st.monsterWins || 0}</b></div>
        <div class="row"><span>Nights survived</span><b>${st.nights || 0}</b></div>
        <div class="row"><span>Monsters killed</span><b>${st.kills || 0}</b></div>
        <div class="row"><span>Structures built</span><b>${st.built || 0}</b></div>
        <div class="row"><span>Structure upgrades</span><b>${st.upgrades || 0}</b></div>
        <div class="row"><span>Research banked</span><b>${formatBig(st.researchEarned || 0)}</b></div>
        <div class="row"><span>Achievement buffs</span><b>${s.achievementBuffs().length} active</b></div>
        <div class="row"><span>Scrap collected</span><b>${st.scraps || 0}</b></div>
        <div class="row"><span>Achievements</span><b>${achCount} / ${ACHIEVEMENTS.length}</b></div>
        <div class="row"><span>Cloud save</span><b>PLAY ONLINE → CLOUD SAVE</b></div>
        <div class="row"><span>Version</span><b>${APP_VERSION}</b></div>
      </div>
      <h4>BADGES · ${BADGE_COUNT}</h4>
      <div class="badge-grid">${this.badgeCardsHtml(s.badgeStats ? s.badgeStats() : st)}</div>
      <h4>ACTIVE ACHIEVEMENT BUFFS</h4>
      <div class="ach-buffs">${s.achievementBuffs().length ? s.achievementBuffs().map((b) => this._buffLabel(b)).join(' · ') : 'No active achievement buffs yet. Unlock achievements to earn permanent buffs.'}</div>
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
      <p class="small" id="import-save-msg" role="status"></p>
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
    this._bindProfileAccount();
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
          const msg = $('import-save-msg');
          if (msg) { msg.textContent = 'That save file is not valid.'; msg.style.color = '#e88a7a'; }
          this.toast('That save file is not valid.', 'bad');
          e.target.value = '';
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
    const save = this.game.save;
    const list = save.achievementList();
    const done = list.filter((a) => a.unlocked).length;
    const buffs = save.achievementBuffs();
    const buffLine = buffs.length ? buffs.map((b) => this._buffLabel(b)).join(' · ') : 'No achievement buffs yet. Unlock achievements to earn permanent buffs.';
    const cards = list.map((a) => `<div class="achievement tier-${a.tier} ${a.unlocked ? 'done' : ''}">
      <span class="ach-tier">${a.tierName}</span> <span class="ach-buff">${a.buffText}</span><br>
      <b>${a.name}</b> — ${a.desc} <span class="muted">${a.unlocked ? '✓' : ''}</span>
    </div>`).join('');
    this.showInfo('ACHIEVEMENTS', `
      <p class="small">${done} of ${list.length} complete. Every achievement grants a permanent account buff. Harder achievements give stronger buffs.</p>
      <div class="ach-buffs"><b>ACTIVE BUFFS:</b> ${buffLine}</div>
      <div class="ach-grid">${cards}</div>`);
  }

  openHelp() {
    this.showInfo('HOW TO PLAY', `
      <h4>THE NIGHT</h4>
      <p>Find an empty bedroom, stand inside and press USE to claim it. Build a bed, sleep to earn cash, and spend it on doors, turrets, traps and power before midnight. Monsters hunt sound and sight. They must break your door before they can reach you. In Solo and Endless, the run saves as you play and when you pause or close the app without leaving the match. Press CONTINUE on the home screen to resume the same night, room, doors and structures.</p>
      <h4>THE FOUR DORMS</h4>
      <p><b>Blackwood Dormitory</b> has one long central hall. <b>Hollow Creek Hospital</b> has small wards and back halls behind them, so monsters can circle around. <b>Ashwood Academy</b> has two wings split by a middle hall, with back halls north and south and many large rooms. <b>Mourning Chapel</b> is a stone wing with tight cells, a ring of back halls and ten nights. Its quiet floors carry every footstep, and The Warden walks its cloister.</p>
      <h4>CONTROLS</h4>
      <p><b>Move</b> left stick or WASD · <b>Use / claim / sleep / collect</b> E · <b>Attack</b> Space · <b>Build</b> B · <b>Hide</b> H · <b>Evolve (monster)</b> M · <b>Camera</b> drag · <b>Zoom</b> pinch or wheel · <b>Pause</b> Esc · <b>Change song</b> PREV / NEXT on the main menu or in SETTINGS · <b>Mute music</b> ♪ in the HUD, the MUTE button on the menu, or SETTINGS.<br><b>In bed:</b> while you sleep the camera is free. Move the stick or WASD to look around the dorm, drag to turn and pinch or wheel to zoom. Press USE to wake up.<br><b>Touch layout:</b> open SETTINGS → EDIT TOUCH CONTROLS to drag every HUD control anywhere you like: joystick, action buttons, powers, minimap, door panel and top buttons. <b>Orientation:</b> open SETTINGS → ORIENTATION to pick PORTRAIT or LANDSCAPE.</p>
      <h4>RESOURCES</h4>
      <p>Cash buys structures, turret upgrades and door upgrades up to level 6. Beds pay cash when you sleep. Ores pay cash every second, but they cost electric. Gold Ore also pays 1 gold/s. Generators give scrap and electric only. Each upgrade doubles both outputs. Scrap is only for repairing equipment and Repair Station upgrades. The Repair Station heals your door while monsters hit it, and it repairs damaged structures. Each upgrade heals more and repairs faster. Electric runs turrets, missile batteries and traps. Door upgrades past level 6 cost gold and electric. The Missile Battery costs more than a turret but fires rockets with splash damage. Research unlocks technologies at a research station. Gold Ore upgrades double its cash and gold output each level. Resources have no cap: cash, scrap, electric, gold and research keep building past Googol.</p>
      <h4>ROOMS</h4>
      <p>Bedrooms come in different sizes. The smallest room has 10 build spots. The biggest room has 16 build spots. Expansion Gear costs 10000 cash and makes your room physically twice as deep with 2× build spots (for example 12 becomes 24); one per room. The walls move outward, so the new slots have the same clean spacing as the old ones. Each door upgrade adds health; levels 1–6 cost cash, then gold and electric. Upgrades have no cap, and each level costs twice as much as the last. Turrets and missile batteries fire through walls. Each upgrade adds range as well as damage and fire rate. Tap a turret or choose one in BUILD to see its range circle. Press PAUSE, then REARRANGE ROOM, to move your built structures to other free slots while the game stays paused. Build a Vent in two owned rooms (max 2 vents total): stand at one and press USE to travel to the other. Each owned hall door has a LOCK button in the door panel: a locked door blocks players, NPCs and monsters from passing through the doorway until you unlock it or monsters break it.</p>
      <p>NPC survivors claim free rooms and dead owners' rooms. They build a bed, turret, generator, gold ore and research station, add more turret types, upgrade their door and turrets, and sleep for cash. When every room is claimed, they fight monsters in the hall. In prep they break a door and fight the owner to take a claimed room. You can fight back against any NPC that attacks your room.</p>
      <h4>MONSTER MODE</h4>
      <p>You are the creature. Survivors barricade themselves in bedrooms. Break doors, smash equipment and kill survivors to earn blood. A broken door or smashed structure gives good blood; a dead survivor gives a lot more. Press EVOLVE (M) to spend blood on mutations. Chains: Thick Hide → Tank (+strength and health), Shade → Shadow (cameras and alarms cannot see you, turrets still target you), Soft Step → Mimic (DISGUISE as a survivor; ATK drops the disguise and you can only attack as a monster), Frenzy → Infiltrator (CLONES: fake clones attack a door with you), Whet → Reaver (+damage and faster attacks). Each finished chain can be upgraded again and again while you have blood. Turrets hurt you. Retreat to heal.</p>
      <h4>DIFFICULTY AND HAUNT LIST</h4>
      <p><b>Skill tree and shop:</b> press the SKILL TREE, EQUIPMENT or SHOP tab on the home page. The SKILL TREE tab opens the full skill tree. Each node costs 100,000 research. There are 21 branches with 10 ranks each (210 ranks): health, stamina, melee damage, speed, door health, turret damage, trap damage, security range, cash gain, research gain, scrap gain, Bank, Armor, Firearms, Precision, Guard Training, Quick Hands, and three survivor abilities: Adrenaline, Field Medic and Flashbang, plus Second Wind. Bank keeps 5% of all currency from your last run per rank, up to 50%. Survivor abilities appear as buttons in the HUD and on keys 1–9 and 0 (skill tree abilities first, then owned SHOP abilities). Adrenaline boosts speed and damage. Field Medic heals you. Flashbang stuns nearby monsters. Second Wind lets you survive killing blows. SHOP sells 10 active abilities for echoes: Blink, Scavenger, Payday, Shockwave, Repair Surge, Berserk, Vanish (invisibility for 10s), Time Freeze, Immortality (no damage for 8s) and Steal Room (take a nearby NPC room and throw its NPCs out into the hall). At run end you keep 10% of your unspent run research. At Prestige 6 and above, you keep 100%. Echoes from matches equal 10% of run XP. At Prestige 3 and above, Academy levels bought in a run become permanent base stats, and each new run can buy Academy again on top of that base. The EQUIPMENT tab holds your melee weapons, guns, armor kits and badges. The SHOP tab sells melee weapons, guns, armor kits, better turrets, better traps, better security and helper gear for echoes, with Common, Uncommon, Rare, Epic and Legendary tiers. Legendary items cost 100,000 to millions of echoes. Bought structures appear in the in-game BUILD menu. Guns hit the nearest monster in front of you at range. Your best owned armor kit reduces damage automatically. In SHOP you can convert research points to echoes: 1,000,000 research = 1 echo. SHOP also hires two helper types: a Defender who stays in its room and takes hits for you, and an Assault Team member who patrols the halls or hunts monsters. Each owned room holds up to 5 helpers and up to 2 Defenders. You buy Assault Team members one at a time, up to 5 in total, and can place one for each member you hired. SHOP also sells helper gear from Basic to Legendary. Click a helper in game to upgrade or repair it. Defenders and Assault Team members have their own brains and attack monsters that come close. Defender upgrades expand its guard radius. Assault Team upgrades raise fire rate and range. Buying any helper unlocks the Armory in BUILD. Armory upgrades raise helper attack and health and change their armor and weapon model. At Armory LV 10 helpers get body armor and a pistol from the model packs. They get an SMG at LV 12, an assault rifle at LV 14 and an LMG at LV 16. In the Armory panel choose HUNT or DEFEND for the Assault Team. HUNT tracks and hunts monsters. DEFEND patrols your hall and attacks monsters near any of your doors. Only one Armory can be placed. Defenders stay in the room where you place them. Placing a camera and motion sensor in one owned room unlocks a secret: you can then claim adjoining rooms, any empty room and rooms whose owner died.</p>
      <p><b>Badges, achievements and the Genie Bottle:</b> your player line shows 12 badges: Slayer (kills), Survivor (wins) and 10 more. Each badge ranks from Bronze to Silver, Gold and Platinum. There are ${ACHIEVEMENTS.length} achievements. Story Mode has three difficulties: Easy, Novice and Hell. Each achievement grants a permanent buff, such as more health, damage, cash or turret power. Harder achievements give stronger buffs. Survive nights without building any turret (traps are allowed) to earn the turret-free chain: Bronze Unplugged (1 night), Silver Trap Master (5 nights), Gold No Turrets Needed (10 nights) and Platinum Genie's Favour (ten 10-night turret-free runs). Platinum Genie's Favour unlocks the Genie Bottle. When unlocked, press GENIE in the HUD for 3 free drops per run: a random weapon carried for the run, or a free random trap, ore or structure placed in a free slot of your room.</p>
      <p><b>New defenses:</b> Frost Turret slows monsters and Rail Turret fires a long-range heavy shot. Spike Trap and Flame Trap damage monsters on the floor. Motion Sensor and Strobe Light are security systems that reveal or slow monsters. AI rooms glow blue when claimed, grey when unclaimed and red when the AI owner is dead.</p>
      <p><b>Build menu:</b> the BUILD drawer has tabs: STRUCTURES, TURRETS, TRAPS, ORES, SECURITY and GUARD. Structures holds the door upgrade, beds, barricades, generators and stations. Turrets, Traps, Ores, Security and Guard tabs appear only when you have unlocked at least one structure in that group. Shop unlocks and helpers go to their own tab.</p>
      <p>Choose Story, Standard, Hard or Nightmare on the dorm screen. Each difficulty has its own monster health, damage, speed, door damage, wave size, preparation time and XP. Story is the easiest. Hard adds one extra monster each night. Nightmare adds two extra monsters each night, gives monsters 2× health and damage, faster movement and stronger door hits, and each death makes a monster 15% stronger in health and strength. The Haunt List on the main menu holds fixed challenges that change the rules. A new monster player gets a short first-hunt guide. AI hunters grow stronger each night and get a small boost from your built upgrades, but their health, speed and damage all have caps so they stay beatable.</p>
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

  _cancelBindCapture() {
    if (!this._bindGrab) return;
    window.removeEventListener('keydown', this._bindGrab, true);
    this._bindGrab = null;
  }

  openSettings() {
    this._cancelBindCapture();
    const s = this.game.save.settings;
    const keyLabel = (code) => code === 'Space' ? 'SPACE' : code === 'Escape' ? 'ESC' : String(code).replace('Key', '').replace('Digit', '');
    this.afterInfo = () => this.game.applySettings();
    const quality = ['low', 'medium', 'high', 'ultra'].map((q) => `<button data-quality="${q}" class="${s.quality === q ? 'primary' : ''}">${q.toUpperCase()}</button>`).join('');
    const nativeUpdate = Boolean(window.Capacitor?.isNativePlatform?.());
    this.showInfo('SETTINGS', `
      <h4>UPDATE</h4>
      <p class="small" id="set-update-version">Current version: ${APP_VERSION} · ${nativeUpdate ? 'Android app' : 'Web app'}</p>
      <div class="panel-actions" style="margin-top:6px;justify-content:flex-start">
        <button id="set-update" class="primary" ${this._updating ? 'disabled' : ''}>UPDATE TO LATEST VERSION</button>
      </div>
      <p class="small" id="set-update-msg">${nativeUpdate ? 'Checks the latest version, downloads it and opens the Android installer. Your saves stay.' : 'Checks the latest version and reloads the page with the new build. Your saves stay.'}</p>
      <h4>GRAPHICS</h4>
      <div class="panel-actions" style="margin-top:6px;justify-content:flex-start">${quality}</div>
      <p class="small">Pixel ratio and shadows change at once. Light density, particles and ambience change on the next match. Low keeps the gothic look with fewer effects; Ultra adds more lights, more particles and full shadows.</p>
      <label class="muted">Exposure <b class="vol-val" id="set-exposure-val">${Math.round((s.exposure ?? 1.0) * 100)}%</b> <input type="range" id="set-exposure" min="0.8" max="1.3" step="0.05" value="${Math.max(0.8, Math.min(1.3, s.exposure ?? 1.0))}"></label>
      <label class="muted"><input type="checkbox" id="set-postfx" ${s.postFx !== false ? 'checked' : ''}> Film effects (soft bloom, vignette, damage flash)</label>
      <p class="small">100% exposure keeps natural colour and clean highlights. Film effects need Medium quality or higher and add soft bloom, a gentle vignette and clarity. They have no grain. Low uses lighter 512 px textures and no prop lights; Medium and above use 1024 px textures. Each run picks up the new texture tier when it starts. The game lowers film effects by itself when the frame rate drops.</p>
      <h4>AUDIO</h4>
      <label class="muted">Music <b class="vol-val" id="set-music-val">${Math.round(s.music * 100)}%</b> <input type="range" id="set-music" min="0" max="1" step="0.05" value="${s.music}"></label>
      <label class="muted">Effects <b class="vol-val" id="set-sfx-val">${Math.round(s.sfx * 100)}%</b> <input type="range" id="set-sfx" min="0" max="1" step="0.05" value="${s.sfx}"></label>
      <div class="panel-actions" style="margin-top:6px;justify-content:flex-start">
        <button id="set-mute" data-mute-label>${s.musicMuted ? 'UNMUTE MUSIC' : 'MUTE MUSIC'}</button>
      </div>
      <p class="small">Mute stops all music. Sound effects stay on. The MUTE action in the action wheel and the MUTE button on the main menu do the same.</p>
      <div class="track-row">
        <button id="set-prev" title="Previous song" aria-label="Previous song">‹ PREV</button>
        <span class="track-now"><small>NOW PLAYING</small><b id="set-track-title" data-track-title>${esc(this.game.audio.currentTrackTitle || '—')}</b></span>
        <button id="set-next" title="Next song" aria-label="Next song">NEXT ›</button>
      </div>
      <p class="small">Use PREV and NEXT to change the song. When a song ends, the next song in the playlist plays.</p>
      <h4>ORIENTATION</h4>
      <div class="panel-actions" style="margin-top:6px;justify-content:flex-start">
        <button data-orientation="portrait" class="${s.orientation === 'portrait' ? 'primary' : ''}">PORTRAIT</button>
        <button data-orientation="landscape" class="${s.orientation !== 'portrait' ? 'primary' : ''}">LANDSCAPE</button>
      </div>
      <p class="small">Pick how you hold the device. The Android app rotates at once. On the web, the browser tries to lock the screen; if it cannot, rotate your device or use fullscreen.</p>
      <h4>DISPLAY</h4>
      <label class="muted"><input type="checkbox" id="set-fps" ${s.showFps ? 'checked' : ''}> Show FPS and hints</label>
      <label class="muted"><input type="checkbox" id="set-minimap" ${s.showMinimap !== false ? 'checked' : ''}> Show minimap</label>
      <label class="muted"><input type="checkbox" id="set-haptics" ${s.haptics ? 'checked' : ''}> Haptics on damage</label>
      <h4>TOUCH CONTROLS</h4>
      <p class="small">Move the joystick and the ATTACK button. USE and the minimap stay on the screen. Every other action is in the round action menu button. Drag either control in the editor, then press SAVE. The layout is saved for every match.</p>
      <div class="panel-actions" style="margin-top:4px;justify-content:flex-start">
        <button id="set-layout-edit" class="primary">EDIT TOUCH CONTROLS</button>
        <button id="set-layout-reset" ${s.controlLayout ? '' : 'disabled'}>RESET TOUCH CONTROLS</button>
      </div>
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
      <label class="muted"><input type="checkbox" id="set-contrast" ${s.highContrast ? 'checked' : ''}> High-contrast cues (hatched health and door bars)</label>
      <h4>PRIVACY</h4>
      <label class="muted"><input type="checkbox" id="set-usage" ${s.usageStats ? 'checked' : ''}> Share anonymous usage data (app opens, runs, wins, losses, nights and app version)</label>
      <p class="small">Off by default. No name, email or location. Only sent when you turn this on.</p>
      <h4>SAVE</h4>
      <p class="small">Local save: active, checked on load, and kept with a backup copy. Cloud save: optional, in PLAY ONLINE → CLOUD SAVE. You can restore it on another device with your backup code. Bad saves are backed up and rebuilt.${this.game.save.saveFailed ? ' Storage is full. Export your save from Profile.' : ''}</p>
      ${this.game.save.restoredFromBackup ? '<p class="small" style="color:#e8a743">The main save was bad. The backup copy was restored.</p>' : ''}`);
    $('set-update')?.addEventListener('click', () => this.runUpdate());
    document.querySelectorAll('[data-quality]').forEach((b) => {
      b.addEventListener('click', () => {
        this.game.save.setSetting('quality', b.dataset.quality);
        this.game.applySettings();
        this.openSettings();
      });
    });
    $('set-exposure')?.addEventListener('input', (e) => {
      const v = clamp(Number(e.target.value) || 1.0, 0.8, 1.3);
      this.game.save.setSetting('exposure', v);
      this.game.applySettings();
      const val = $('set-exposure-val');
      if (val) val.textContent = `${Math.round(v * 100)}%`;
    });
    $('set-postfx')?.addEventListener('change', (e) => {
      this.game.audio.play('click');
      this.game.save.setSetting('postFx', e.target.checked);
      this.game.applySettings();
    });
    for (const [id, step] of [['set-prev', -1], ['set-next', 1]]) {
      $(id)?.addEventListener('click', () => this.skipSong(step));
    }
    $('set-music')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.game.save.setSetting('music', v);
      this.game.audio.setMusicVolume(v);
      const val = $('set-music-val');
      if (val) val.textContent = `${Math.round(v * 100)}%`;
      this.refreshVersionFooter();
    });
    $('set-sfx')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.game.save.setSetting('sfx', v);
      this.game.audio.setSfxVolume(v);
      const val = $('set-sfx-val');
      if (val) val.textContent = `${Math.round(v * 100)}%`;
      this.refreshVersionFooter();
    });
    document.querySelectorAll('button[data-orientation]').forEach((b) => {
      b.addEventListener('click', () => {
        this.game.audio.play('click');
        this.game.save.setSetting('orientation', b.dataset.orientation);
        this.game.save.save();
        this.game.applySettings();
        this.openSettings();
      });
    });
    $('set-fps')?.addEventListener('change', (e) => this.game.save.setSetting('showFps', e.target.checked));
    $('set-haptics')?.addEventListener('change', (e) => this.game.save.setSetting('haptics', e.target.checked));
    for (const [id, key] of [['set-captions', 'captions'], ['set-left', 'leftHanded'], ['set-big', 'bigHud'], ['set-controller', 'controller'], ['set-motion', 'reduceMotion'], ['set-minimap', 'showMinimap'], ['set-contrast', 'highContrast']]) {
      $(id)?.addEventListener('change', (e) => {
        this.game.save.setSetting(key, e.target.checked);
        this.game.applySettings();
      });
    }
    $('set-mute')?.addEventListener('click', () => {
      this.game.audio.play('click');
      this.toggleMusicMute();
    });
    $('set-layout-edit')?.addEventListener('click', () => {
      this.game.audio.play('click');
      this.openLayoutEditor();
    });
    $('set-layout-reset')?.addEventListener('click', () => {
      this.game.audio.play('click');
      this.game.save.setSetting('controlLayout', null);
      this.game.save.save();
      this.game.applySettings();
      this.toast('Touch controls reset to the default layout.', 'good');
      this.openSettings();
    });
    $('set-usage')?.addEventListener('change', (e) => {
      this.game.save.setSetting('usageStats', e.target.checked);
      this.game.save.save();
      if (e.target.checked) this.game.telemetry?.flush?.();
    });
    document.querySelectorAll('[data-bind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._cancelBindCapture();
        const action = btn.dataset.bind;
        btn.textContent = 'PRESS A KEY...';
        const grab = (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (e.code === 'Escape' && action !== 'pause') {
            this._cancelBindCapture();
            this.openSettings();
            return;
          }
          s.keys[action] = e.code;
          this.game.save.markDirty();
          this.game.save.save();
          this.game.input.keys = s.keys;
          this._cancelBindCapture();
          this.openSettings();
        };
        this._bindGrab = grab;
        window.addEventListener('keydown', grab, true);
      });
    });
  }

  /** Check the live site and update: Android installs the new APK, web reloads. */
  async runUpdate() {
    if (this._updating) return;
    this._updating = true;
    const btn = $('set-update');
    const msg = $('set-update-msg');
    const setMsg = (text, bad = false) => {
      if (!msg) return;
      msg.textContent = text;
      msg.style.color = bad ? '#e88a7a' : '#c9b586';
    };
    if (btn) btn.disabled = true;
    try {
      setMsg('Checking for the latest version…');
      const plugin = getNativeUpdater();
      let code = null;
      if (plugin?.getVersion) {
        try {
          const info = await plugin.getVersion();
          code = Number(info?.versionCode) || null;
        } catch { /* use the version string instead */ }
      }
      const res = await checkForUpdate({ currentVersion: APP_VERSION, currentCode: code });
      if (!res.ok) {
        // Web pages load fresh files from the site, so refresh even when the APK update file is missing.
        if (!plugin) {
          setMsg('Refreshing to the latest version…');
          this.toast('Refreshing to the latest version…', 'good');
          await reloadWebUpdate();
          return;
        }
        setMsg(res.error || 'Could not check for updates.', true);
        this.toast('Could not check for updates.', 'bad');
        return;
      }
      if (!res.newer) {
        setMsg(`You have the latest version (${APP_VERSION}).`);
        this.toast('You have the latest version.', 'good');
        return;
      }
      const latest = res.manifest.version;
      if (plugin?.downloadAndInstall) {
        const parts = resolveUpdateParts(res.manifest);
        const sha256 = String(res.manifest.sha256 || '').toLowerCase();
        if (!parts.length || !/^[0-9a-f]{64}$/.test(sha256)) {
          setMsg('The update file is not ready yet. Try again later.', true);
          return;
        }
        setMsg(`Downloading version ${latest}… Keep the app open.`);
        let listener = null;
        try {
          listener = await plugin.addListener?.('progress', (p) => {
            setMsg(`Downloading version ${latest}… ${Math.round(Number(p?.percent) || 0)}%`);
          });
          await plugin.downloadAndInstall({ parts, sha256, version: latest });
          setMsg(`Installer opened for version ${latest}. Tap UPDATE to finish. Your saves stay.`);
          this.toast(`Update ready: version ${latest}.`, 'good');
        } catch (err) {
          setMsg(String(err?.message || err || 'The update failed.'), true);
          this.toast('Update failed. See the message in Settings.', 'bad');
        } finally {
          try { await listener?.remove?.(); } catch { /* ignore */ }
        }
        return;
      }
      setMsg(`Updating to version ${latest}…`);
      this.toast(`Updating to version ${latest}…`, 'good');
      await reloadWebUpdate();
    } catch (err) {
      setMsg(String(err?.message || 'The update failed.'), true);
    } finally {
      this._updating = false;
      if (btn) btn.disabled = false;
    }
  }

  /* --------------------------- radial action menu --------------------------- */
  /** Build one small hub and one wheel. Every item calls the same action as its old HUD button. */
  _initRadial() {
    this.radialMenu = $('radial-menu');
    this.radialWheel = $('radial-wheel');
    this.radialHub = $('radial-hub');
    this.radialBackdrop = $('radial-backdrop');
    if (!this.radialMenu || !this.radialWheel || !this.radialHub) return;
    this._radialStatic = [];
    this._radialAbilities = [];
    this._radialAbilityEls = new Map();
    const defs = [
      { key: 'build', label: 'BUILD', icon: 'build', title: 'Open the build shop (B)', visible: () => $('btn-build')?.style.display !== 'none', run: () => $('btn-build')?.click() },
      { key: 'hide', label: 'HIDE', icon: 'hide', title: 'Hide in the shadows (H)', visible: () => $('btn-hide')?.style.display !== 'none', run: () => $('btn-hide')?.click() },
      { key: 'genie', label: 'GENIE', icon: 'genie', title: 'Genie Bottle: free random drop',
        visible: () => { const el = $('btn-genie'); return Boolean(el) && el.style.display !== 'none'; },
        state: () => { const el = $('btn-genie'); return { disabled: Boolean(el?.disabled), label: `GENIE ${Math.max(0, Number(this.game.genieUses) || 0)}` }; },
        run: () => $('btn-genie')?.click() },
      { key: 'evolve', label: 'EVOLVE', icon: 'evolve', title: 'Open mutations (M)', visible: () => $('btn-evolve')?.style.display !== 'none', run: () => $('btn-evolve')?.click() },
      { key: 'repair', label: 'REPAIR', icon: 'door', title: 'Repair, rebuild or reinforce your door',
        visible: () => Boolean($('door-widget')?.classList.contains('show')),
        state: () => { const el = $('btn-repair-door'); return { disabled: Boolean(el?.disabled), label: el?.textContent || 'REPAIR' }; },
        run: () => $('btn-repair-door')?.click() },
      { key: 'lock', label: 'LOCK', icon: 'lock', title: 'Lock or unlock your door',
        visible: () => Boolean($('door-widget')?.classList.contains('show')),
        state: () => { const el = $('btn-lock-door'); return { disabled: Boolean(el?.disabled), label: el?.textContent || 'LOCK', active: Boolean(el?.classList.contains('locked')) }; },
        run: () => $('btn-lock-door')?.click() },
      { key: 'map', label: 'MAP', icon: 'map', title: 'Show or hide the minimap',
        visible: () => this.game.save.settings.showMinimap !== false,
        state: () => ({ active: Boolean($('minimap')?.classList.contains('map-open')) }),
        run: () => $('minimap')?.classList.toggle('map-open') },
      { key: 'mute', label: 'MUTE', icon: 'mute', title: 'Mute or unmute music',
        state: () => ({ label: this.game.save.settings.musicMuted ? 'UNMUTE' : 'MUTE', active: Boolean(this.game.save.settings.musicMuted) }),
        run: () => $('btn-mute-hud')?.click() },
      { key: 'pause', label: 'PAUSE', icon: 'pause', title: 'Pause the game (Esc)', run: () => $('btn-pause')?.click() },
      { key: 'fullscreen', label: 'SCREEN', icon: 'fullscreen', title: 'Toggle fullscreen', run: () => $('btn-fullscreen')?.click() }
    ];
    for (const def of defs) {
      const slot = document.createElement('div');
      slot.className = 'radial-slot';
      slot.dataset.key = def.key;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'radial-item';
      btn.setAttribute('role', 'menuitem');
      btn.title = def.title || def.label;
      btn.setAttribute('aria-label', def.title || def.label);
      btn.innerHTML = `<span class="radial-item-icon">${RADIAL_ICONS[def.icon] || RADIAL_ICONS.ability}</span><span class="radial-item-label">${esc(def.label)}</span>`;
      btn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (btn.disabled) return;
        this.closeRadial();
        def.run?.();
      });
      slot.appendChild(btn);
      this.radialWheel.appendChild(slot);
      this._radialStatic.push({ def, slot, btn, labelEl: btn.querySelector('.radial-item-label'), cache: {} });
    }
    this.radialHub.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.game.audio.play('click');
      this.toggleRadial();
    });
    // Tapping outside the wheel closes it and does nothing else.
    this.radialBackdrop?.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.closeRadial();
    });
    window.addEventListener('resize', () => { if (this.radialOpen) this._positionRadial(); });
    this.refreshRadialState();
  }

  _syncRadialItem(item, st) {
    st = st || {};
    const c = item.cache;
    if (st.label !== undefined && c.label !== st.label) { item.labelEl.textContent = st.label; c.label = st.label; }
    const disabled = Boolean(st.disabled);
    if (c.disabled !== disabled) { item.btn.disabled = disabled; item.btn.setAttribute('aria-disabled', disabled ? 'true' : 'false'); c.disabled = disabled; }
    const active = Boolean(st.active);
    if (c.active !== active) { item.btn.classList.toggle('active', active); c.active = active; }
  }

  /** Show only actions that exist in the current mode and copy their live state. */
  refreshRadialState() {
    if (!this._radialStatic || !this._radialStatic.length) return;
    for (const item of this._radialStatic) {
      const d = item.def;
      let visible = true;
      try { visible = d.visible ? Boolean(d.visible()) : true; } catch { visible = false; }
      const hidden = !visible;
      if (item.cache.hidden !== hidden) { item.slot.classList.toggle('radial-hidden', hidden); item.cache.hidden = hidden; }
      let st = {};
      try { st = d.state ? (d.state(item) || {}) : {}; } catch { st = {}; }
      this._syncRadialItem(item, st);
    }
  }

  _buildRadialAbilities(def) {
    if (!this.radialWheel) return;
    for (const item of this._radialAbilities) item.slot.remove();
    this._radialAbilities = [];
    this._radialAbilityEls.clear();
    const survivor = this.game.mode === 'solo';
    (def || []).forEach((name, idx) => {
      const info = survivor ? SURVIVOR_ABILITY_INFO[name] : ABILITIES[name];
      if (!info) return;
      const label = RADIAL_SHORT_LABELS[name] || String(info.name || name).toUpperCase();
      const keyLabel = idx === 9 ? '0' : `${idx + 1}`;
      const slot = document.createElement('div');
      slot.className = 'radial-slot radial-ability';
      slot.dataset.key = `ability:${name}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'radial-item';
      btn.setAttribute('role', 'menuitem');
      btn.title = `${info.name} (${keyLabel})`;
      btn.setAttribute('aria-label', `${info.name} ability`);
      btn.innerHTML = `<span class="radial-item-icon">${ABILITY_ICONS[name] || RADIAL_ICONS.ability}<span class="cd" style="transform:scaleY(0)"></span></span><span class="radial-item-label">${esc(label)}</span>`;
      btn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (btn.disabled) return;
        this.closeRadial();
        if (survivor) this.game.useSurvivorAbility(name);
        else this.game.useMonsterAbility(name);
      });
      slot.appendChild(btn);
      this.radialWheel.appendChild(slot);
      const item = { slot, btn, labelEl: btn.querySelector('.radial-item-label'), cd: btn.querySelector('.cd'), cache: {}, def: { name } };
      this._radialAbilities.push(item);
      this._radialAbilityEls.set(name, item);
    });
    if (this.radialOpen) this._layoutRadial();
  }

  /** Inner ring: existing HUD actions. Outer ring: unlocked abilities. Empty slots stay absent. */
  _layoutRadial() {
    const place = (list, ring, rVar) => {
      const n = list.length;
      list.forEach((item, i) => {
        const deg = n ? (i / n) * 360 + (ring === 'outer' && n > 1 ? 180 / n : 0) : 0;
        item.slot.style.setProperty('--deg', `${deg}deg`);
        item.slot.style.setProperty('--r', `var(${rVar})`);
        item.slot.style.setProperty('--i', `${Math.min(i, 14) + (ring === 'outer' ? 8 : 0)}`);
      });
    };
    const inner = this._radialStatic.filter((it) => !it.slot.classList.contains('radial-hidden'));
    place(inner, 'inner', '--radial-inner');
    place(this._radialAbilities, 'outer', '--radial-outer');
  }

  /** Move the wheel centre just enough to keep every item on screen (small phones, notches). */
  _positionRadial() {
    const menu = this.radialMenu;
    if (!menu) return;
    const vw = window.innerWidth || 1, vh = window.innerHeight || 1;
    // Same responsive sizes as the CSS custom properties on .radial-menu.
    const vmin = Math.min(vw, vh);
    const size = (lo, v, hi) => Math.max(lo, Math.min(hi, v));
    const rIn = size(90, vmin * 0.245, 94);
    const rOut = size(140, vmin * 0.39, 152);
    const inner = this._radialStatic.some((it) => !it.slot.classList.contains('radial-hidden'));
    const outer = this._radialAbilities.length > 0;
    const r = outer ? rOut : inner ? rIn : 0;
    const cx = menu.offsetLeft, cy = menu.offsetTop;
    // Item buttons are about 56 x 55 and stay centred on the ring, so keep them on screen.
    const padX = r + 38;
    const padTop = r + 38;
    const padBottom = r + 38;
    const minX = Math.min(padX, vw / 2), maxX = Math.max(vw - padX, vw / 2);
    const minY = Math.min(padTop, vh / 2), maxY = Math.max(vh - padBottom, vh / 2);
    const tx = clamp(cx, minX, maxX);
    const ty = clamp(cy, minY, maxY);
    menu.style.setProperty('--shift-x', `${Math.round(tx - cx)}px`);
    menu.style.setProperty('--shift-y', `${Math.round(ty - cy)}px`);
  }

  openRadial() {
    const g = this.game;
    if (!this.radialMenu || this.radialOpen) return;
    if (g.state !== 'playing' || g.paused || g.editingControls) return;
    if (!this.buildPanel.classList.contains('hidden') || !this.structPanel.classList.contains('hidden')) return;
    this.refreshRadialState();
    this._layoutRadial();
    this._positionRadial();
    this.radialOpen = true;
    this.radialMenu.classList.add('open');
    this.radialHub?.setAttribute('aria-expanded', 'true');
    this.radialWheel?.setAttribute('aria-hidden', 'false');
    this.radialBackdrop?.classList.add('open');
  }

  closeRadial() {
    if (!this.radialOpen) return;
    this.radialOpen = false;
    this.radialMenu?.classList.remove('open');
    this.radialHub?.setAttribute('aria-expanded', 'false');
    this.radialWheel?.setAttribute('aria-hidden', 'true');
    this.radialBackdrop?.classList.remove('open');
  }

  toggleRadial() {
    if (this.radialOpen) this.closeRadial();
    else this.openRadial();
  }

  /* --------------------------- touch control layout --------------------------- */
  _layoutControls() {
    return Object.entries(CONTROL_IDS).map(([key, id]) => ({ key, el: $(id) })).filter((c) => c.el);
  }

  /** Measure where the default CSS layout puts each control, as 0..1 screen shares. */
  _measureDefaultLayout() {
    applyControlLayout(null);
    void this.hud.offsetWidth;
    const vw = window.innerWidth || 1, vh = window.innerHeight || 1;
    const layout = {};
    for (const { key, el } of this._layoutControls()) {
      const r = el.getBoundingClientRect();
      layout[key] = {
        x: Math.round(clamp((r.left + r.width / 2) / vw, 0, 1) * 10000) / 10000,
        y: Math.round(clamp((r.top + r.height / 2) / vh, 0, 1) * 10000) / 10000
      };
    }
    return layout;
  }

  _initLayoutDrag() {
    let drag = null;
    const findControl = (target) => {
      const el = target?.closest?.(CONTROL_SELECTOR);
      if (!el) return null;
      const key = Object.keys(CONTROL_IDS).find((k) => CONTROL_IDS[k] === el.id);
      return key ? { key, el } : null;
    };
    window.addEventListener('pointerdown', (e) => {
      if (!this.game.editingControls || !this._layoutDraft || e.target?.closest?.('#layout-bar')) return;
      const hit = findControl(e.target);
      if (!hit) return;
      // Stop the drag from reaching the joystick or button handlers below.
      e.preventDefault();
      e.stopPropagation();
      const r = hit.el.getBoundingClientRect();
      drag = {
        ...hit, id: e.pointerId, w: r.width, h: r.height,
        ox: e.clientX - (r.left + r.width / 2),
        oy: e.clientY - (r.top + r.height / 2)
      };
      hit.el.classList.add('dragging');
      try { hit.el.setPointerCapture?.(e.pointerId); } catch { /* pointer capture is optional */ }
    }, true);
    window.addEventListener('pointermove', (e) => {
      if (!this.game.editingControls || !this._layoutDraft || !drag || e.pointerId !== drag.id) return;
      e.preventDefault();
      e.stopPropagation();
      const vw = window.innerWidth || 1, vh = window.innerHeight || 1;
      const c = clampControlCenter(e.clientX - drag.ox, e.clientY - drag.oy, drag.w, drag.h, vw, vh);
      this._layoutDraft[drag.key] = { x: c.x / vw, y: c.y / vh };
      applyControlLayout(this._layoutDraft);
    }, true);
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.el.classList.remove('dragging');
      drag = null;
    };
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    this._cancelLayoutDrag = () => { if (drag) { drag.el.classList.remove('dragging'); drag = null; } };
    window.addEventListener('click', (e) => {
      if (!this.game.editingControls) return;
      if (e.target?.closest?.('#layout-bar')) return;
      if (findControl(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
      }
    }, true);
  }

  openLayoutEditor() {
    if (this._layoutDraft) return;
    const g = this.game;
    g.editingControls = true;
    document.body.classList.add('layout-editing');
    $('layout-bar')?.classList.remove('hidden');
    this.showScreen(null);
    this.showHud(true);
    void this.hud.offsetWidth;
    const defaults = this._measureDefaultLayout();
    const saved = sanitizeControlLayout(g.save.settings.controlLayout) || {};
    this._layoutDraft = { ...defaults, ...saved };
    applyControlLayout(this._layoutDraft);
    this.toast('Drag each control where you want it, then press SAVE.', 'good');
  }

  resetLayoutDraft() {
    if (!this.game.editingControls) return;
    this._layoutDraft = this._measureDefaultLayout();
    applyControlLayout(this._layoutDraft);
    this.toast('Positions reset. Press SAVE to keep them.', 'good');
  }

  closeLayoutEditor(save) {
    if (!this.game.editingControls) return;
    const g = this.game;
    g.editingControls = false;
    this._cancelLayoutDrag?.();
    document.body.classList.remove('layout-editing');
    $('layout-bar')?.classList.add('hidden');
    document.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'));
    if (save) {
      g.save.setSetting('controlLayout', sanitizeControlLayout(this._layoutDraft));
      g.save.save();
    }
    this._layoutDraft = null;
    g.applySettings();
    this.showHud(g.state === 'playing');
    g.audio.play('click');
    this.openSettings();
    this.toast(save ? 'Touch controls saved.' : 'Control changes cancelled.', save ? 'good' : '');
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
    $('story-note')?.classList.add('hidden');
    $('expansion-modal')?.classList.add('hidden');
    this.closeRadial();
    this.buildPanel.classList.add('hidden');
    this.structPanel.classList.add('hidden');
    $('pause').classList.add('hidden');
    $('arrange-bar')?.classList.add('hidden');
    this.hideMutation();
    this.prompt(null);
    this.warning(false);
  }
}
