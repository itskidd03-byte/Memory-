/**
 * Game.js — match orchestration.
 * Night cycle, spawning, economy, combat resolution, construction,
 * progression rewards, camera and the render loop.
 */
import * as THREE from 'three';
import { SaveManager } from '../save/SaveManager.js';
import { Audio } from '../systems/Audio.js';
import { Effects } from '../systems/Effects.js';
import { PostFX } from '../systems/PostFX.js';
import { MenuScene } from '../systems/MenuScene.js';
import { createEnvTexture } from '../systems/Environment.js';
import { ContactShadows } from '../systems/ContactShadows.js';
import { MaterialLibrary } from './MaterialLibrary.js';
import { resetRoomMaterials } from '../world/RoomStyles.js';
import { Input } from '../core/Input.js';
import { UI } from '../ui/UI.js';
import { World } from '../world/MapBuilder.js';
import { Player } from '../entities/Player.js';
import { SurvivorAI, PERSONALITY_LIST } from '../entities/SurvivorAI.js';
import { Monster } from '../entities/Monster.js';
import { Structure } from '../systems/Construction.js';
import { SURVIVORS, MONSTERS, MAPS, STRUCTURES, QUALITY, ABILITIES, ROOM_TRAITS, MUTATORS, MUTATIONS, MUTATION_CHAINS, CHAIN_UPGRADES, chainUpgradeCost, BLOOD_REWARD, DIFFICULTIES, GENIE_USES, ORE_KINDS, SECURITY_KINDS, GUARD_KINDS, SCENARIOS, NIGHTMARE_KILL_BUFF, doorUpgradeCost, doorTierName, survivorAllowedInMode, aiSurvivorTeam, killBuff, MELEE_WEAPONS, SHAWN, TIFF, JESS, MAX_ARMOR_REDUCTION, isTurretKind, isTrapKind, isBasicBotBuild, buildCategory, tierMods, tierRank } from '../data/content.js';
import { CLASSIC_MAPS } from '../data/content.js';
import { Tutorial } from '../systems/Tutorial.js';
import { logError, getErrors, clearErrors } from '../core/ErrorLog.js';
import { expansionSlotPositions, roomsTouchWalls, adjoiningWallTile, hasSecurityCorners, roomCornerSlots, hasBramComputerSetup, MAX_EXPANSIONS } from '../core/RoomLayout.js';
import { TILE } from '../core/Assets.js';
import { applyControlLayout } from '../core/ControlLayout.js';
import { SURVIVOR_ABILITY_INFO, SKILL_ABILITY_IDS, SHOP_ABILITY_IDS, MYTHIC_ABILITY_IDS } from '../core/SkillTree.js';
import { prestigeLevel, prestigeDurationMult, prestigeCooldownMult, prestigeCharMult, prestigeMythicMult, prestigeShopMult, prestigeMoneyMult } from '../core/Prestige.js';
import { clamp, damp, dist, lerp, addCosts, bigToPlain, toBig, scaleBig, rateText } from '../core/utils.js';
import { Wallet } from './Wallet.js';
import { Big, formatBig } from './BigNum.js';
import { currencyMultiplier, multiplierBreakdown, multiplierLabel, CURRENCY_RESOURCE_KEYS, productionDoublers } from './Multipliers.js';
import { astraMods, recordAstraKill } from './Astra.js';
import { recordLocalRun } from './LocalLeaderboard.js';
import { OnlineClient, buildCoopSnapshot } from '../net/Online.js';
import { CoopGuest } from '../net/CoopGuest.js';
import { Telemetry } from '../core/Telemetry.js';
import { HORDE_PREP_SECONDS, hordeZombieCount, hordeScale, hordeBossForWave, hordeWaveStatus, pickZombieDefs, convertedZombieDef } from '../data/horde.js';
import { ArenaWorld } from '../world/ArenaBuilder.js';
import { GladiatorFighter } from '../entities/GladiatorFighter.js';
import {
  GLADIATOR_MAP, GLADIATOR_VARIANTS, STANDARD_MAX_WAVES, GLADIATOR_PREP_SECONDS,
  GLADIATOR_STRUCTURES, gladiatorWaveCount, gladiatorWaveReward, gladiatorKillReward,
  pickGladiatorDefs, gladiatorRoomDef, gladiatorRoomCost, gladiatorCanBuild,
  gladiatorStructureLock, gladiatorEnemyRoomTier, gladiatorStartBonus
} from '../data/gladiator.js';
import {
  sanitizeAcademy, sanitizeAcademyBase, academyBonuses, academyUpgradeInfo, buyAcademyUpgrade,
  mergeAcademyBase, runResearchBanked, runResearchKeep, ACADEMY_KEEP_PRESTIGE
} from '../data/academy.js';

/** Share of run XP paid as echoes when a match ends. */
const ECHO_XP_SHARE = 0.10;
import {
  STORY_CAMPAIGNS, STORY_SURVIVORS, STORY_CHAPTERS, STORY_WAYNE_NIGHTS, STORY_PREP_SECONDS,
  STORY_CHAPTER_MAPS, STORY_ABILITY_INFO, defaultStorySave, storyCampaignDef, storyGlobalWave,
  storyWaveScale, storyZombieCount, storyWaveMonsters, storyWayneMonsters, storyNodeCountForWayneNight,
  storyNodeCountForChapter, storyNodeShare, storyRaiderCount, nextWayneAlert, storyWaveNote,
  storyStartChapter, storyRecordWave, storyCampaignUnlocked, storyContinueInfo, storyUnlockedIds,
  storyBossPair, storyHunterBoss, WAYNE_BLOOD_SHOP, wayneBloodOffers, WAYNE_AI_MUTATIONS,
  STORY_DIFFICULTIES, STORY_DIFFICULTY_IDS, storyDifficultyId, storyDifficultyScale, storySetDifficulty
} from '../data/story.js';
import { WAYNE_REVENGE_GUN_ID, WAYNE_REVENGE_GUN_DAMAGE, WAYNE_REVENGE_COLOR } from '../data/storyRewards.js';
import { StoryNode, StoryWayne } from '../entities/StoryNode.js';
import { Chapter6Mode } from './Chapter6.js';
import { CHAPTER6_HERO_ORDER, CHAPTER6_UNLOCK_NOTICE, chapter6Unlocked } from '../data/chapter6.js';
import {
  combinedMods, modsForGame, expansionEvent, tickResearch, syncMasteryRewards, checkProgression,
  eligibleHiddenRooms, grantMaterials, unlockLore, equipmentDrop, recordExpedition, recordBossRush,
  bossRushTierDef, bossRushTierUnlocked, difficultyUnlocked, recordDifficultyWin, expeditionTierDef,
  expeditionTierUnlocked, rollMutations, applyMonsterMutations, updateMonsterMutations, onMutantDeath,
  getExp, questState, unlockEndgameAndCollections
} from '../core/Expansion.js';
import {
  HIDDEN_ROOM_BY_ID, EXPEDITION_PATHS, EXPEDITION_UPGRADES, EXPEDITION_EVENTS, EXPEDITION_HAZARDS,
  EXPANSION_PREP, SECRET_BOSSES, BOSS_RUSH_BOSS_ORDER
} from '../data/expansionData.js';

/** Prestige character multiplier; safe for plain test doubles without charMult. */
function charMultFor(game, survivorId) {
  if (typeof game?.charMult === 'function') return game.charMult(survivorId);
  return game?.save?.prestigeCharMult?.(survivorId) ?? prestigeCharMult(game?.save, survivorId);
}

/** Prestige 6+ money gain multiplier; safe for plain test doubles. */
function moneyMultFor(game) {
  if (typeof game?.prestigeMoneyMult === 'function') return game.prestigeMoneyMult();
  return game?.save?.prestigeMoneyMult?.() ?? prestigeMoneyMult(game?.save);
}

/** Prep seconds before a night. Each night is 10 s shorter, down to 3 s. */
export function prepTimeForNight(night, prepMult = 1) {
  const n = Math.max(1, Math.floor(Number(night) || 1));
  const base = 70 - (n - 1) * 10;
  if (base <= 3) return 3;
  return Math.max(3, Math.round(base * (Number(prepMult) || 1)));
}
const NIGHT_LEN = 78;
// Max survivor roster: 9 survivors in a match (humans + AI), plus a hunter.
const MAX_SURVIVORS = 9;
// When a player takes the hunter in Monster Mode, 8 AI survivors fill the dorm.
const HUNTER_MODE_AI_SURVIVORS = 8;
const newMatchStats = () => ({ nights: 0, kills: 0, bossKills: 0, built: 0, repairs: 0, scraps: 0, survivorKills: 0, doorBreaks: 0, blood: 0, playerGenerator: false, turretBuilt: false, noTurretNights: 0, earned: { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 }, earnedBig: { cash: '0', scrap: '0', power: '0', gold: '0', research: '0' } });

/** ISO 8601 UTC week label and a stable slot that changes every week. */
function utcWeekInfo(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const year = d.getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const week = Math.ceil((((d.getTime() - start) / 86400000) + 1) / 7);
  return { year, week, label: `${year}-W${String(week).padStart(2, '0')}`, slot: year * 53 + week };
}

/** Exact Big view of one run resource for plain objects and Wallet alike. */
function bigOfResource(resources, key) {
  if (resources?.getBig) return resources.getBig(key);
  return toBig(resources?.[key]);
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.save = new SaveManager();
    this.audio = new Audio(this.save.settings);
    this.input = new Input(canvas);
    this.input.keys = this.save.settings.keys;
    this.state = 'menu';
    this.paused = false;
    this.arrangeMode = false;
    this.arrangeSelected = null;
    this.editingControls = false;
    this.freeCam = { active: false, x: 0, z: 0 };
    this.monsterIntel = null;
    this.blood = 0;
    this.rangeCircle = null;
    this.rangeCircleStruct = null;
    this.rangePreviewSlot = null;
    this.time = 0;
    this.tempObjects = [];
    this.corpses = [];
    this.buildMarkers = [];
    this.pendingBuild = null;
    this.selectedStructure = null;
    this.playerRoom = null;
    this.gladiator = null;
    this.expedition = null;
    this.bossRush = null;
    this.expMods = {};
    this.expRunMods = {};
    this.expModeKey = null;
    this._expHiddenFound = new Set();
    this.academyLevels = sanitizeAcademy({});
    this.academyBase = sanitizeAcademyBase(this.save?.data?.academyBase || {});
    this._academyKept = false;
    this.monsterPlayer = null;
    this.bannedBuilds = new Set();
    this.matchStats = newMatchStats();
    this.darkUntil = 0;
    this.shakeAmt = 0;
    this.fps = 60;
    this.errorCount = getErrors().length;
    this._damageFlash = 0;
    this.floats = [];
    this._sleepCashAcc = 0;
    this.hitStop = 0;
    this.nightIntro = 0;
    this.camFx = { kick: 0, bob: 0, bobT: 0, prevX: null, prevZ: null };

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor('#060608');
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Neutral tone mapping keeps colours true and highlights clean (ACES pushed saturation).
    this.renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    // Shared image-based lighting: marble, metal, polished wood and wet floors
    // pick up soft reflections instead of going flat.
    this.envTexture = createEnvTexture(this.renderer);
    if (this.envTexture) {
      this.scene.environment = this.envTexture;
      this.scene.environmentIntensity = 0.4;
    }
    // Soft dark pools under actors, monsters and structures (cheap contact AO).
    this.contactShadows = new ContactShadows(this.scene, 48);
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 260);
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();

    this.cam = { yaw: Math.PI * 0.26, pitch: 1.02, dist: 30, target: new THREE.Vector3(0, 0, 0), shake: 0 };
    this.effects = new Effects(this.scene, QUALITY[this.save.settings.quality] || QUALITY.medium);
    this.postfx = new PostFX(this.renderer, this.scene, this.camera);
    // Weak phones (Low quality) use the lighter 512 px texture set from the start.
    MaterialLibrary.setQuality(this.quality);
    this.menuScene = new MenuScene();

    this.sun = new THREE.DirectionalLight('#fff1de', 1.35);
    this.sun.position.set(14, 24, 10);
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.ui = new UI(this);
    this.online = new OnlineClient(this);
    this.online.onEvent = (ev) => {
      const kind = ev.kind === 'ping' ? 'cheer' : 'ping';
      const text = ev.payload?.text || (kind === 'cheer' ? 'Cheer!' : 'Ping!');
      this.ui.toast(`${ev.name} (${kind}): ${text}`, 'good');
      this.ui.caption(`${ev.name}: ${text}`);
    };
    this.online.onInput = (payload, ev) => this.applyCoopInput(payload, ev);
    this.online.onCommand = (payload, ev) => this.applyCoopCommand(payload, ev);
    this.online.onState = (state, status) => this.handleOnlineState(state, status);
    this.online.onChange = () => this.ui.onlineChanged?.();
    this.online.onReconnect = (down) => {
      if (this.state === 'playing' && (this.coop || this.coopGuest || this.online.inRoom)) {
        this.ui.toast(down ? 'Connection lost. Reconnecting…' : 'Connection restored.', down ? 'bad' : 'good');
      }
    };
    this.coop = false;
    this.coopPlayers = [];
    this.lastCoopReward = null;
    this.coopGuest = false;
    this.guestView = null;
    this.runToken = null;
    this._matchGen = 0;
    this.telemetry = new Telemetry(this);
    this.telemetry.track('open', {});
    this.tutorial = new Tutorial(this);
    this.chapter6 = null;
    this.input.attach();
    const saveContinueOnClose = () => {
      if (this.state === 'playing') this._saveRunState?.(true);
    };
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      if (this.state === 'playing' && !this.paused) this.setPaused(true);
      saveContinueOnClose();
    });
    window.addEventListener('pagehide', saveContinueOnClose);
    window.addEventListener('beforeunload', saveContinueOnClose);
    // Browsers block audio until a gesture. Start the menu theme on the first one.
    this.audio.playMusic('menu');
    const unlock = () => {
      this.audio.init();
      this.audio.resume();
      this.audio.unlockMusic();
      if (this.state === 'menu') this.audio.playMusic('menu');
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    this.input.onAction = (a) => this.uiAction(a);
    this.input.onTap = (x, y) => this.handleTap(x, y);
    this.input.onHover = (x, y) => this.handleHover(x, y);
    this.input.onCamera = (dx, dy) => {
      if (this.editingControls) return;
      this.cam.yaw -= dx * 0.006;
      this.cam.pitch = clamp(this.cam.pitch + dy * 0.004, 0.7, 1.35);
    };
    this.input.onZoom = (d) => {
      if (this.editingControls) return;
      this.cam.dist = clamp(this.cam.dist + d, 12, 40);
    };

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.applySettings();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  get quality() { return QUALITY[this.save.settings.quality] || QUALITY.medium; }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.postfx?.resize(w, h, this.renderer.getPixelRatio());
  }

  applySettings() {
    const q = this.quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    this.renderer.shadowMap.enabled = q.shadows;
    this.audio.setSfxVolume(this.save.settings.sfx);
    this.audio.setMusicVolume(this.save.settings.music);
    this.audio.setMusicMuted(Boolean(this.save.settings.musicMuted));
    this.input.keys = this.save.settings.keys;
    this.input.allowGamepad = this.save.settings.controller !== false;
    const exposure = clamp(Number(this.save.settings.exposure) || 1.0, 0.8, 1.3);
    this.renderer.toneMappingExposure = exposure;
    this.sun.intensity = 1.35;
    this.postfx?.setQuality(q, this.save.settings);
    // Texture tier: Low draws 512 px maps, Medium and up draw 1024 px maps.
    if (MaterialLibrary.setQuality(q)) resetRoomMaterials();
    if (this.effects) this.effects.quality = q;
    this.menuScene?.setReducedMotion(Boolean(this.save.settings.reduceMotion));
    this.menuScene?.setQuality(q);
    this._lowFxStepped = false;
    this.sun.castShadow = q.shadows;
    if (q.shadows) {
      const size = q.shadowSize || 1024;
      const r = clamp(this.cam.dist * 0.95, 16, 34);
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.camera.left = -r;
      this.sun.shadow.camera.right = r;
      this.sun.shadow.camera.top = r;
      this.sun.shadow.camera.bottom = -r;
      this.sun.shadow.camera.near = 0.5;
      this.sun.shadow.camera.far = 90;
      this.sun.shadow.camera.updateProjectionMatrix();
      this.sun.shadow.bias = -0.0008;
      this.sun.shadow.normalBias = 0.03;
      this.sun.shadow.radius = 2;
      this.sun.shadow.map?.dispose?.();
      this.sun.shadow.map = null;
    }
    if (this.world) {
      const fogHex = this.world.theme?.fog || this.world.def.palette.fog;
      this.scene.fog = new THREE.FogExp2(fogHex, q.fog);
      if (this.world.hemi) this.world.hemi.intensity = 1.35;
      if (this.world.ambientLight) this.world.ambientLight.intensity = 0.55;
    }
    document.body.classList.toggle('left-handed', Boolean(this.save.settings.leftHanded));
    document.body.classList.toggle('big-hud', Boolean(this.save.settings.bigHud));
    document.body.classList.toggle('reduce-motion', Boolean(this.save.settings.reduceMotion));
    document.body.classList.toggle('high-contrast', Boolean(this.save.settings.highContrast));
    document.body.classList.toggle('hide-minimap', this.save.settings.showMinimap === false);
    applyControlLayout(this.save.settings.controlLayout);
    this.applyOrientation();
    this.resize();
  }

  /** Save preference: portrait or landscape. Android changes at once; web tries the screen lock API. */
  applyOrientation() {
    const pref = this.save?.settings?.orientation === 'portrait' ? 'portrait' : 'landscape';
    document.body.classList.toggle('orientation-portrait', pref === 'portrait');
    document.body.classList.toggle('orientation-landscape', pref === 'landscape');
    document.body.dataset.orientationPref = pref;
    let sentNative = false;
    try {
      const cap = window.Capacitor;
      const plugin = cap?.Plugins?.AppOrientation || (cap?.registerPlugin ? cap.registerPlugin('AppOrientation') : null);
      if (plugin?.setOrientation) {
        const res = plugin.setOrientation({ value: pref });
        res?.catch?.(() => {});
        sentNative = true;
      }
    } catch { /* not running in the Android app */ }
    if (!sentNative && typeof screen !== 'undefined' && screen.orientation?.lock) {
      try {
        const res = screen.orientation.lock(pref);
        res?.catch?.(() => {});
      } catch { /* browsers may need fullscreen or refuse the lock */ }
    }
    this.ui?.refreshVersionFooter?.();
  }

  /* ============================== menus ============================== */
  toMenu() {
    if (this.state === 'menu' && !this.world) return;
    this.cleanup();
    this.audio.playMusic('menu', { fade: 1.4 });
    this.state = 'menu';
    this.paused = false;
    this.ui.hideAllOverlays();
    this.ui.showHud(false);
    this.startMenuScene();
  }

  /** Start the live 3D menu backdrop when the menu is visible. */
  startMenuScene() {
    if (!this.menuScene || this.menuScene.failed) return;
    this.menuScene.setReducedMotion(Boolean(this.save?.settings?.reduceMotion));
    this.menuScene.start();
  }

  pickMode(mode) {
    this.ui.selection.mode = mode;
    this.ui.showCharacters();
  }

  showOnlineInfo() { this.ui.openOnline(); }

  /** After boot, return to a saved guest room or open an invite link. */
  async resumeOnlineSession() {
    if (!this.online || this._onlineResuming) return;
    this._onlineResuming = true;
    try {
      const saved = this.online._savedRoom?.();
      if (saved) {
        const res = await this.online.resumeRoom().catch(() => null);
        if (this.state !== 'menu') return;
        if (res?.ok) {
          if (res.status === 'lobby') {
            this.ui.openOnline();
            this.ui.toast(`Back in room ${res.room.code}. Waiting for the host.`, 'good');
          } else if (this.ui.currentScreen !== 'online-screen' && !this.online.inviteCode) {
            this.ui.openOnline();
          }
          return;
        }
      }
      if (this.online.inviteCode && this.state === 'menu') this.ui.openOnline();
    } finally {
      this._onlineResuming = false;
    }
  }

  dailyInfo(now = new Date()) {
    const year = now.getUTCFullYear(), month = now.getUTCMonth(), dateOfMonth = now.getUTCDate();
    const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(dateOfMonth).padStart(2, '0')}`;
    const day = Math.floor(Date.UTC(year, month, dateOfMonth) / 86400000);
    return { date, mapId: CLASSIC_MAPS[day % CLASSIC_MAPS.length].id, survivorId: 'mara' };
  }

  /** One fixed Haunt List challenge each ISO week (UTC), the same for every player. */
  weeklyInfo(now = new Date()) {
    const { label, slot } = utcWeekInfo(now);
    const list = SCENARIOS.filter((sc) => sc.mode === 'solo');
    const sc = list[((slot % list.length) + list.length) % list.length] || list[0];
    return {
      week: label, scenarioId: sc.id, name: sc.name, mapId: sc.mapId, survivorId: sc.survivorId,
      nights: sc.nights, mutator: sc.mutator || null, desc: sc.desc
    };
  }

  startWeekly() {
    const w = this.weeklyInfo();
    this.startMatch({ mode: 'solo', scenarioId: w.scenarioId, weekly: true });
  }

  matchInfo() {
    if (this.gladiator) {
      const g = this.gladiator;
      return `${GLADIATOR_VARIANTS[g.variant].name} · Wave ${this.night} of ${g.variant === 'standard' ? STANDARD_MAX_WAVES : '∞'} · ${g.phase === 'fight' ? 'In the arena' : 'Prepare'} · ${g.kills} kills`;
    }
    if (this.expedition) {
      const e = this.expedition;
      return `Roguelike Expedition · Depth ${e.depth || 0} · ${e.paused ? 'Choose a path' : this.phase === 'prep' ? 'Prepare' : 'Explore'} · ${this.matchStats.kills || 0} kills`;
    }
    if (this.bossRush) {
      const b = this.bossRush;
      const nextBoss = Number.isFinite(b.total) ? Math.min(b.total, b.defeated + 1) : b.defeated + 1;
      return `${b.tier.name} · Boss ${nextBoss}${Number.isFinite(b.total) ? ` of ${b.total}` : ''} · ${b.defeated} defeated`;
    }
    const diff = this.difficulty && this.difficulty.id !== 'standard' ? ` · ${this.difficulty.name}` : '';
    if (this.mode === 'monster') return `${this.scenario ? this.scenario.name : 'Hunt'} · ${this.aiSurvivors.filter((s) => s.alive).length} survivors left · ${Math.ceil(this.timer)}s`;
    if (this.story) {
      const st = this.story;
      const phase = this.phase === 'prep' ? `Prepare · ${Math.ceil(this.timer)}s` : 'Night';
      if (st.isCorruption) return `Corruption Mode · Night ${st.wave} · ${phase}`;
      if (st.isWayne) return `Wayne's Cursed Campaign · Night ${st.wave} / ${STORY_WAYNE_NIGHTS} · ${phase}`;
      return `${st.def.name} · Chapter ${st.chapter}, Wave ${st.wave} / 10 · ${phase}`;
    }
    if (this.horde) return `Zombie Horde · Wave ${this.night} · ${this.phase === 'prep' ? `Wave cleared · ${Math.ceil(this.timer)}s` : 'Horde assault'}${diff}`;
    if (this.endless) return `Endless · Night ${this.night} · ${this.phase === 'prep' ? 'Preparation' : 'Night'} · ${Math.ceil(this.timer)}s${diff}`;
    const extra = this.scenario ? ` · ${this.scenario.name}` : diff;
    return `Night ${this.night} of ${this.maxNights} · ${this.phase === 'prep' ? 'Preparation' : 'Night'} · ${Math.ceil(this.timer)}s${extra}`;
  }

  /** Called by the Story Mode screen: open a campaign, chapter and wave. resume=true restores the saved base when it matches. */
  startStory(campaignId, chapter = 1, wave = 1, difficulty = null, resume = false) {
    const camp = storyCampaignDef(campaignId);
    if (!camp) return false;
    const snap = resume ? this.save?.data?.storyRun : null;
    const ch = Math.max(1, Math.min(STORY_CHAPTERS, Math.floor(Number(chapter) || 1)));
    const wv = Math.max(1, Math.min(10, Math.floor(Number(wave) || 1)));
    const diff = storyDifficultyId(difficulty ?? this.save?.data?.story?.difficulty ?? 'hell');
    const useSnap = Boolean(snap && snap.v === 1 && snap.opts?.mode === 'story'
      && snap.opts.storyCampaign === campaignId
      && Number(snap.opts.storyChapter) === ch && Number(snap.opts.storyWave) === wv
      && storyDifficultyId(snap.opts.storyDifficulty) === diff);
    const opts = { mode: 'story', storyCampaign: campaignId, storyChapter: chapter, storyWave: wave, storyDifficulty: difficulty };
    if (useSnap) opts._continue = snap;
    this.startMatch(opts);
    return Boolean(this.story);
  }

  /** Expansion endgame modes: Roguelike Expedition, Boss Rush and Corruption Mode. */
  startExpansionMode(kind, opts = {}) {
    if (kind === 'expedition') {
      const tierId = opts.tierId || 'novice';
      if (!expeditionTierUnlocked(this.save, tierId)) {
        this.ui?.toast?.('That expedition tier is locked. Extract deeper to unlock it.', 'bad');
        return false;
      }
      const survivorId = opts.survivorId || this.save.data.selected?.survivor || 'mara';
      this.startMatch({ mode: 'expedition', tierId, survivorId, mapId: opts.mapId || this.save.data.selected?.map || 'blackwood' });
      return Boolean(this.expedition);
    }
    if (kind === 'bossrush') {
      const tierId = opts.tierId || 'beginner';
      if (!opts.questBoss && !bossRushTierUnlocked(this.save, tierId)) {
        this.ui?.toast?.('That Boss Rush tier is locked. Clear the previous tier first.', 'bad');
        return false;
      }
      if (opts.questBoss) {
        const q = questState(this.save);
        if (!q || q.step !== 6) {
          this.ui?.toast?.('Finish the earlier Curse Origins steps first.', 'bad');
          return false;
        }
      }
      const survivorId = opts.survivorId || this.save.data.selected?.survivor || 'mara';
      const difficulty = opts.difficulty && DIFFICULTIES[opts.difficulty] && difficultyUnlocked(this.save, opts.difficulty) ? opts.difficulty : 'standard';
      this.startMatch({ mode: 'bossrush', tierId, questBoss: Boolean(opts.questBoss), survivorId, mapId: opts.mapId || 'blackwood', difficulty });
      return Boolean(this.bossRush);
    }
    if (kind === 'corruption') {
      this.startMatch({ mode: 'corruption', survivorId: 'wayne', mapId: opts.mapId || 'blackwood' });
      return Boolean(this.story?.isCorruption);
    }
    if (kind === 'curseOrigin') return this.startExpansionMode('bossrush', { ...opts, tierId: 'cursed', questBoss: true });
    return false;
  }

  startMatch(opts) {
    const cont = opts?._continue || null;
    this.input.reset();
    this.cleanup();
    this.menuScene?.stop();
    // Story Mode: pick the campaign, chapter and wave before the world is built.
    this.story = null;
    this.chapter6 = null;
    if (opts?.mode === 'story') {
      const camp = storyCampaignDef(opts.storyCampaign || opts.campaignId || 'mara');
      const ss = this.save?.data ? (this.save.data.story || (this.save.data.story = defaultStorySave())) : null;
      const isW = Boolean(camp?.isWayne);
      const ch = isW ? 1 : Math.max(1, Math.min(STORY_CHAPTERS, Math.floor(Number(opts.storyChapter ?? opts.chapter) || 1)));
      const wv = Math.max(1, Math.min(10, Math.floor(Number(opts.storyWave ?? opts.wave) || 1)));
      const diff = storyDifficultyId(opts.storyDifficulty ?? ss?.difficulty ?? 'hell');
      let started = ss && camp ? storyStartChapter(ss, camp.id, ch, wv, diff) : null;
      if (!started && ss && camp) started = storyStartChapter(ss, camp.id, 1, 1, diff);
      if (!started) {
        this.ui?.toast?.('That Story campaign is locked. Complete the previous campaign first.', 'bad');
        this.ui?.showStory?.();
        return;
      }
      this.story = {
        id: camp.id, def: camp, isWayne: isW,
        chapter: started.chapter, wave: started.wave,
        difficulty: started.difficulty || diff,
        guardianUntil: 0, guardianCharges: 2, convertReadyAt: 0,
        nodes: [], wayneEntity: null, claimedRoom: null, supportTimer: 0,
        raiderWave: 0, storyPaused: false, pendingNext: null,
        wayneUpgrades: { nodeHp: 0, guardianCharges: 0, convertCd: 0 }, ai: null
      };
      this.save.save?.();
    }
    // Expansion modes: reset their per-match state before anything reads this.mode.
    this.expedition = null;
    this.bossRush = null;
    this.expMods = {};
    this.expRunMods = {};
    this.expModeKey = opts?.mode || 'solo';
    this._expHiddenFound = new Set();
    this._expSecretRooms = [];
    // Corruption Mode reuses Wayne's cursed mechanics with a permanent territory and infinite nights.
    if (opts?.mode === 'corruption') {
      this.story = {
        id: 'corruption', isWayne: true, isCorruption: true,
        def: { id: 'corruption', name: 'Corruption Mode', role: 'Cursed', perk: 'Cursed territory, Convert, Guardian and growing survivor assaults' },
        chapter: 1, wave: 1, alert: 1,
        guardianUntil: 0, guardianCharges: 2, convertReadyAt: 0,
        nodes: [], wayneEntity: null, claimedRoom: null, supportTimer: 0,
        raiderWave: 0, storyPaused: false, pendingNext: null, converted: 0,
        wayneUpgrades: { nodeHp: 0, guardianCharges: 0, convertCd: 0 }, ai: null
      };
    }
    this.mutator = null;
    this.mutations = [];
    this.pendingMutation = false;
    // Astra endgame: internal effect clocks and summoned demonic allies reset per match.
    this._astraJudgmentT = 0;
    this._astraSingularityT = 0;
    this._astraContactT = 0;
    this.astraAllies = [];
    // What the monsters have learned about the rooms this match.
    this.monsterIntel = { rooms: {} };
    this._intelToastAt = -99;
    this.arrangeMode = false;
    this.arrangeSelected = null;
    this.pressure = 0.5;
    this.scenario = opts.scenarioId ? SCENARIOS.find((sc) => sc.id === opts.scenarioId) || null : null;
    if (this.scenario && opts.raid) this.scenario = null;
    this.audio.init();
    this.audio.resume();
    this.audio.startAmbient();
    this.audio.playMusic(opts.mode === 'monster' ? 'monster' : 'prep', { fade: 1.2 });
    this._gladiatorPrepMusic = true;
    this.audio.preloadTrack('night');
    this.audio.preloadTrack('boss');
    this.ui.showScreen(null);
    document.getElementById('loading')?.classList.add('hidden');
    this.ui.showHud(true);
    this.ui.clearHudState();
    this.ui.hideAllOverlays();

    // Endless Run uses all solo survivor rules, but has no final night.
    // Zombie Horde is a separate Endless variant: same solo systems, plus horde waves.
    // Gladiator mode shares the solo survivor systems but runs a dedicated arena world and wave loop.
    const gladMode = opts.mode === 'gladiator' || opts.mode === 'gladiator-endless';
    const storyMode = Boolean(this.story) && !gladMode;
    const expMode = !gladMode && (opts.mode === 'expedition' || opts.mode === 'bossrush' || opts.mode === 'corruption');
    // Secret Chapter 6: standalone hunt mode, playable only after Wayne's full campaign.
    const c6Want = opts.mode === 'chapter6' && !gladMode && !this.story && !opts.coop && !this.coopGuest;
    const c6Unlocked = c6Want && Boolean(this.save?.data?.story && chapter6Unlocked(this.save.data.story));
    if (c6Want && !c6Unlocked) {
      this.ui?.toast?.(CHAPTER6_UNLOCK_NOTICE, 'bad');
      this.ui?.showMenu?.();
      return;
    }
    const c6Hero = c6Unlocked && CHAPTER6_HERO_ORDER.includes(opts.heroId || opts.survivorId) ? (opts.heroId || opts.survivorId) : 'wayne';
    this.horde = (opts.mode === 'horde' || storyMode || expMode) && !gladMode && !c6Unlocked;
    this.endless = !gladMode && !c6Unlocked && (opts.mode === 'endless' || this.horde);
    this.mode = (c6Unlocked || this.endless || gladMode) ? 'solo' : (opts.mode || 'solo');
    this.gladiator = gladMode ? {
      variant: opts.mode === 'gladiator-endless' ? 'endless' : 'standard',
      phase: 'prep', wave: 1, timer: 0, phaseLen: 1, kills: 0,
      cashEarned: 0, researchEarned: 0, oreEarned: 0,
      waveTotal: 0, waveKills: 0, startAt: 0, waveStartedAt: 0,
      bonus: null, reachedWave: 1, roomLevel: 0, enemyRoomTier: 1
    } : null;
    this.raid = Boolean(opts.raid) && Boolean(this.save.data.raidLayout) && !gladMode;
    if (this.raid) { this.mode = 'monster'; this.endless = false; this.horde = false; this.gladiator = null; }
    this.daily = opts.daily && !this.raid && !gladMode ? this.dailyInfo() : null;
    this.weekly = opts.weekly && !this.raid && !gladMode ? this.weeklyInfo() : null;
    if (this.weekly && !this.scenario) this.scenario = SCENARIOS.find((sc) => sc.id === this.weekly.scenarioId) || null;
    const diffId = opts.difficulty || this.save.settings.difficulty || 'standard';
    this.difficulty = DIFFICULTIES[diffId] || DIFFICULTIES.standard;
    // Cursed tiers must be earned in real play. Locked tiers fall back to Normal.
    if (!difficultyUnlocked(this.save, this.difficulty.id)) this.difficulty = DIFFICULTIES.standard;
    // Daily runs, Weekly Haunt, Haunt List scenarios, monster hunts and Story keep fixed balance.
    if (this.mode === 'monster' || this.daily || this.weekly || this.scenario || this.story || opts.mode === 'expedition' || c6Unlocked) this.difficulty = DIFFICULTIES.standard;
    const storyMap = this.story ? (this.story.isCorruption ? 'blackwood' : STORY_CHAPTER_MAPS[this.story.isWayne ? (this.story.wave - 1) % STORY_CHAPTER_MAPS.length : this.story.chapter - 1]) : null;
    const mapId = c6Unlocked ? 'blackwood' : this.raid ? this.save.data.raidLayout.mapId : this.daily ? this.daily.mapId : this.story ? (opts.mapId || storyMap || 'blackwood') : (this.scenario?.mapId || opts.mapId || (expMode ? (this.save.data.selected?.map || 'blackwood') : undefined));
    // Wayne is solo/endless only. Other modes and co-op fall back to Mara.
    const requestedMode = this.raid ? 'monster' : ((this.story || opts.mode === 'endless' || opts.mode === 'horde' || c6Unlocked) ? 'endless' : (gladMode ? 'solo' : (opts.mode || 'solo')));
    const requestedSurvivor = c6Unlocked ? c6Hero : this.story ? (this.story.isCorruption ? 'wayne' : this.story.id) : (this.daily ? this.daily.survivorId : (this.scenario?.survivorId || opts.survivorId || (expMode ? (this.save.data.selected?.survivor || 'mara') : 'mara')));
    const coopRequest = Boolean(opts.coop) || Boolean(this.coopGuest);
    const survivorId = survivorAllowedInMode(requestedSurvivor, requestedMode, { coop: coopRequest }) ? requestedSurvivor : 'mara';
    this.mapDef = this.gladiator ? GLADIATOR_MAP : (MAPS.find((m) => m.id === mapId) || MAPS[0]);
    this.survivorDef = SURVIVORS.find((s) => s.id === survivorId) || SURVIVORS[0];
    this.monsterDef = MONSTERS.find((m) => m.id === (this.scenario?.monsterId || opts.monsterId)) || MONSTERS[0];
    // Chapter 6 never overwrites the regular map choice.
    if (!this.gladiator) this.save.select('map', c6Unlocked ? (this.save.data.selected?.map || 'blackwood') : this.mapDef.id);
    if (this.mode === 'monster') this.save.select('monster', this.monsterDef.id);
    else this.save.select('survivor', this.survivorDef.id);

    if (this.gladiator) {
      const gs = this.save.data.gladiator || (this.save.data.gladiator = {});
      this.world = new ArenaWorld(this.quality, {
        roomLevel: Math.max(0, Math.floor(Number(gs.roomLevel) || 0)),
        enemyTier: Math.max(1, Math.floor(Number(gs.enemyRoomTier) || 1))
      });
    } else {
      // Visual map skin chosen on the map screen (looks only; layout is unchanged).
      this.themeId = opts.themeId || this.save.settings.mapTheme || 'classic';
      this.world = new World(this.mapDef, this.quality, this.themeId);
    }
    this.scene.add(this.world.group);
    this.tempObjects.push(this.world.group);
    this.scene.fog = new THREE.FogExp2(this.world.theme?.fog || this.mapDef.palette.fog, this.quality.fog);
    this.world.group.traverse((o) => {
      if (o.isMesh) {
        o.receiveShadow = this.quality.shadows;
        // Walls, doors and props block lamp light when shadowed lamps are on.
        o.castShadow = Boolean(this.quality.shadows && this.quality.lampShadows);
      }
    });
    this.postfx?.setThemeGrade(this.world.theme?.id || 'classic');

    // Academy run levels reset every run. At Prestige 3+ the saved permanent base still applies.
    this.academyLevels = sanitizeAcademy({});
    this.academyBase = sanitizeAcademyBase(this.save?.data?.academyBase || {});
    this._academyKept = false;
    this.expMods = combinedMods(this.save, { corruption: Boolean(this.story?.isCorruption) });
    this.resources = new Wallet({ cash: 500, scrap: 100, power: 0, research: 0, gold: 0 });
    if (opts.mode === 'expedition') {
      // Roguelike Expedition: limited starting kit. No bank carry and no permanent loadout.
      this.resources = new Wallet({ cash: 180, scrap: 30, power: 0, research: 0, gold: 0 });
    } else {
      this.resources.add('cash', Math.round(this.expMods.startCash || 0));
    }
    this.blood = 0;
    if (this.gladiator) {
      // Gladiator starts with 500 cash plus a non-draining bank bonus and keeps saved ore.
      const gs = this.save.data.gladiator;
      // Bank any pending research left by an app close before this new run starts.
      const pending = runResearchBanked(gs.pendingResearch, prestigeLevel(this.save));
      if (pending > 0) {
        this.save.addResearch?.(pending);
        gs.pendingResearch = 0;
        this.save.save?.();
      }
      const bonus = gladiatorStartBonus(this.save);
      this.resources = new Wallet({
        cash: bonus.total, scrap: 0, power: 0, research: 0, gold: 0,
        ore: Math.max(0, Math.floor(Number(gs.ore) || 0))
      });
      this.gladiator.bonus = bonus;
      this.gladiator.roomLevel = this.world.playerRoom.roomLevel;
      this.gladiator.startOre = this.resources.ore;
      gs.lastBonus = { base: bonus.base, bank: bonus.bank, bankBonus: bonus.bankBonus, total: bonus.total, pct: bonus.pct, at: Date.now() };
      gs.lastVariant = this.gladiator.variant;
      gs.totalRuns = Math.max(0, Math.floor(Number(gs.totalRuns) || 0)) + 1;
    } else if (this.survivorDef.id === 'mara') {
      this.addResource('cash', 50 * charMultFor(this, 'mara'));
    }
    // Shawn funds Wayne's campaign: extra starting cash on top of doubled resource gain.
    if (this.story?.isWayne) this.resources.add('cash', 250);
    if (this.scenario?.startResources) this.resources.merge(this.scenario.startResources);
    // Bank skill: keep a share of the last run's currency (5% per Bank slot). Gladiator uses its own start bonus instead.
    if (this.mode === 'solo' && !this.gladiator && !expMode && !c6Unlocked) {
      const carry = this.save?.carryCurrency?.();
      if (carry) {
        let kept = Big.zero;
        for (const k of ['cash', 'scrap', 'power', 'gold']) {
          const v = toBig(carry[k]).floor();
          if (v.isZero()) continue;
          this.resources.add(k, v);
          kept = kept.add(v);
        }
        if (kept.sign > 0) this.ui?.toast?.(`Bank kept ${Math.round(carry.pct * 100)}% of your last run.`, 'good');
      }
    }
    // Cursed difficulty tiers reduce starting resources.
    if (this.difficulty?.scarcity && opts.mode !== 'expedition' && !this.story) {
      this.resources.mul('cash', this.difficulty.scarcity);
      this.resources.roundInt('cash');
      this.resources.mul('scrap', this.difficulty.scarcity);
      this.resources.roundInt('scrap');
    }
    this.resources.clampAll(0);
    this.monsters = [];
    this.corpses = [];
    this.aiSurvivors = [];
    this.structures = [];
    this.player = null;
    this.monsterPlayer = null;
    this.playerRoom = null;
    this.selectedStructure = null;
    this.pendingBuild = null;
    if (this.raid) this.restoreRaidLayout();
    if (this.gladiator) {
      this.playerRoom = this.world.playerRoom;
      this.playerRoom.owner = 'player';
      this.playerRoom.ownerIsPlayer = true;
      this.playerRoom.ownerDead = false;
      this._restoreGladiatorRoom(this.save.data.gladiator);
    }
    // Expansion mode state is built before the player spawns so UI and claim logic can read it.
    if (opts.mode === 'expedition') {
      const tier = expeditionTierDef(opts.tierId || 'novice');
      this.expedition = {
        tierId: tier.id, tier, depth: 0, paused: false, hazard: null, rewardMult: 1,
        upgrades: [], enemyDelta: 0, nextElite: false, pending: null, paths: [], extracted: false, loot: {}
      };
      this._assignHiddenRooms(true);
    } else if (opts.mode === 'bossrush') {
      const tier = bossRushTierDef(opts.tierId || 'beginner');
      const questBoss = Boolean(opts.questBoss);
      this.bossRush = {
        tierId: tier.id, tier, total: questBoss ? 1 : tier.bosses, defeated: 0, packsCleared: 0,
        paused: false, questBoss, timeStart: Date.now(), elapsed: 0, packSize: 1
      };
      this._assignHiddenRooms(false);
    } else if (!this.gladiator && opts.mode !== 'corruption' && !c6Unlocked) {
      this._assignHiddenRooms(false);
    }
    this.night = this.story ? this.story.wave : 1;
    this.hordeKills = 0;
    this.hordeBossKills = 0;
    this.hordePrep = false;
    this._hordeStuck = new Map();
    this._hordeAnchors = null;
    this._hordeAnchorsWave = 0;
    this.hordeStartTime = 0;
    this.maxNights = this.gladiator ? (this.gladiator.variant === 'standard' ? STANDARD_MAX_WAVES : 9999)
      : (this.expedition || this.bossRush) ? 9999
        : this.story ? (this.story.isCorruption ? 9999 : (this.story.isWayne ? STORY_WAYNE_NIGHTS : STORY_CHAPTERS * 10))
          : (this.scenario?.nights || this.mapDef.nights);
    this.phase = (this.mode === 'monster' || c6Unlocked) ? 'hunt' : 'prep';
    this.timer = (this.gladiator || c6Unlocked) ? 0 : this.mode === 'monster' ? (this.scenario?.timer || 420)
      : this.expedition ? EXPANSION_PREP.expedition
        : this.bossRush ? EXPANSION_PREP.bossRush
          : this.story ? (this.story.isCorruption ? EXPANSION_PREP.corruption : STORY_PREP_SECONDS)
            : prepTimeForNight(1, this.difficulty.prep);
    this.phaseLen = this.timer || 1;
    this.bannedBuilds = new Set(this.scenario?.banned || []);
    this.time = 0;
    this.darkUntil = 0;
    this.matchStats = newMatchStats();
    this.matchStats.turretBuilt = false;
    // Wayne's Revenge conversions this run: each one adds +2000% attack and health to the Assault Team.
    this.assaultConversions = 0;
    // Genie Bottle: 3 free drops in a run, once the turret-free platinum achievement is earned.
    this.genieUses = this.mode !== 'monster' && !this.gladiator && !this.expedition && !this.bossRush && !this.story?.isCorruption && this.save?.specialUnlocked?.('genieBottle') ? GENIE_USES : 0;
    // Survivor mode: each kill makes that monster slightly stronger on its next spawn.
    this.monsterKillBuffs = {};
    this._researchBanked = false;
    this._bankedResearch = 0;
    this.wayneDiamondUnlocked = false;
    this.helperMode = this.save?.settings?.helperMode === 'defend' ? 'defend' : 'hunt';
    this.survivorAbilityCd = {};
    this._securityUnlocked = false;
    this.revealUntil = 0;
    this.respawnTimer = 0;
    this.cam.target.set(this.world.start.x, 1, this.world.start.z);

    // Online rooms with friends are separate games: every player plays a normal
    // solo/endless match on their own device, claims their own room and keeps
    // their own cash, scrap, electric, doors and monsters.
    this.coop = false;
    this.lastCoopReward = null;
    if (this.mode === 'solo') {
      this.player = new Player(this, this.survivorDef, this.world.start);
      this.player.room = this.playerRoom;
      if (this.story?.isWayne) {
        // Tiff fights beside Wayne: 2x damage for the player.
        this.player.damageMult = (this.player.damageMult || 1) * TIFF.damageMult;
        this.player.isStoryWayne = true;
      }
      this.tempObjects.push(this.player.mesh);
      if (this.expedition) {
        // Limited equipment: every expedition starts with the basic Iron Pipe.
        const basic = MELEE_WEAPONS.find((w) => w.id === 'pipe') || MELEE_WEAPONS[0];
        this.player.weaponDef = basic;
        this.player.attackHitAt = (basic.swing || 0.42) * 0.52;
        this.player._buildWeaponMesh?.();
      }
      if (this.story?.isCorruption) this._startCorruptionTerritory();
      if (!this.gladiator && !this.story && !expMode && !c6Unlocked) this.spawnBots(MAX_SURVIVORS - 1);
    } else {
      const spawn = this.world.monsterSpawns[0] || this.world.start;
      this.monsterPlayer = new Monster(this, this.monsterDef, spawn, { playerControlled: true, night: 1 });
      // The player monster lives in the same list as AI monsters so turrets,
      // traps and survivor AI treat it with the same rules.
      this.monsters.push(this.monsterPlayer);
      this.tempObjects.push(this.monsterPlayer.mesh);
      this.spawnBots(HUNTER_MODE_AI_SURVIVORS);
    }

    if (this.mode === 'solo' && !this.gladiator && !this.story && !expMode && !c6Unlocked && !this.save.data.tutorialDone) this.tutorial.start('survivor');
    else if (this.mode === 'monster' && !this.save.data.monsterGuideDone) this.tutorial.start('monster');
    if (this.weekly) this.ui.toast(`Weekly Haunt ${this.weekly.week}: ${this.scenario.name}. New challenge every Monday (UTC).`, 'good');
    else if (this.daily) this.ui.toast(`Daily Run ${this.daily.date}. Same map for everyone today.`, 'good');
    this.ui.setMode(this.mode);
    this.ui.setAbilities(c6Unlocked ? [] : (this.mode === 'monster' ? this.monsterAbilities() : this.survivorAbilities()));
    if (c6Unlocked) {
      this.chapter6 = new Chapter6Mode(this, { heroId: c6Hero });
      this.chapter6.setup();
    }
    this.ui.initMinimap(this.world);
    this.ui.showHud(true);
    this.audio.play('click');
    this.state = 'playing';
    this.paused = false;
    if (this.gladiator) {
      const gv = GLADIATOR_VARIANTS[this.gladiator.variant];
      this.ui.toast(`${gv.name}. ${gv.desc}`, 'good');
      this.ui.toast(`${this.gladiator.bonus.note}. Use BUILD to raise your quarter. Enter the arena through your iron gate to start Wave 1.`, 'good');
    } else if (this.expedition) this.ui.toast(`Roguelike Expedition — ${this.expedition.tier.name}. Clear rooms, choose a room path, then go deeper or extract.`, 'good');
    else if (this.bossRush) this.ui.toast(this.bossRush.questBoss ? 'The Curse Origin waits in the original medical bay.' : `${this.bossRush.tier.name}. ${this.bossRush.tier.desc}`, 'good');
    else if (this.story?.isCorruption) this.ui.toast('CORRUPTION MODE. Claim rooms, raise cursed nodes and convert survivors. Protect your nodes until every raider falls.', 'bad');
    else if (c6Unlocked) this.ui.toast('CHAPTER 6 — THE ONES WHO MADE HIM', 'bad');
    else this.ui.toast(this.scenario
      ? `${this.scenario.name}. ${this.scenario.desc}`
      : this.mode === 'monster'
        ? 'Hunt them all. Break the doors. They are afraid of you.'
        : this.horde
          ? 'ZOMBIE HORDE. Survive the outbreak. Original monsters walk with the dead.'
          : this.endless
            ? 'Endless Run. Build, sleep and survive. There is no final dawn.'
            : 'Find an empty bedroom and press USE to claim it.', this.mode === 'monster' ? 'bad' : 'good');
    this.audio.setTension(c6Unlocked ? 0.35 : (this.mode === 'monster' ? 0.8 : 0.1));
    const cleanOpts = { ...opts };
    delete cleanOpts._continue;
    this.matchOpts = cleanOpts;
    const matchGen = this._matchGen;
    const board = this.daily ? 'daily' : (this.mode === 'solo' && this.endless ? 'endless' : null);
    if (board && !this.coopGuest) {
      this._startRunToken({
        board, mode: this.mode, mapId: this.mapDef.id,
        survivorId: this.survivorDef.id, monsterId: this.monsterDef?.id || null
      }, matchGen);
    }
    this._startProgressSession();
    this.telemetry?.track('run_start', {
      mode: this.gladiator ? 'gladiator' : this.daily ? 'daily' : this.horde ? 'horde' : this.endless ? 'endless' : this.mode,
      mapId: this.mapDef.id, survivorId: this.survivorDef.id
    });
    if (opts.coop && this.online?.isHost && this.online.inRoom) {
      this.ui.toast(`Online session live · room ${this.online.room.code}. Every player has their own game and own room.`, 'good');
    }
    if (!cont) this.save.addStat('matches');
    if (this.gladiator) this.save.addStat('gladiatorRuns');
    if (cont) {
      const restored = this.restoreContinue(cont);
      if (!restored) {
        if (this.story) this.save.data.storyRun = null;
        else this.save.data.continueRun = null;
      } else if (this.story && cont.story) {
        this._restoreStoryRun(cont);
      }
    } else {
      this.save.data.continueRun = null;
      if (this.story) this.save.data.storyRun = null;
    }
    this.save.save();
  }

  /* ========================== continue run ========================== */
  /** Solo and Endless runs can be resumed after the app is closed without leaving the match. */
  _continueEligible() {
    return this.state === 'playing' && this.mode === 'solo' && !this.coopGuest && !this.coop
      && !this.raid && !this.daily && !this.weekly && !this.gladiator && !this.story && !this.expedition && !this.bossRush && !this.chapter6 && !this.matchOpts?.onlineOwn
      && Boolean(this.player?.alive) && Boolean(this.world);
  }

  /** A Story run (not Corruption) can be resumed with its full base: rooms, structures, traps, security and guards. */
  _storyRunEligible() {
    return this.state === 'playing' && Boolean(this.story) && !this.story.isCorruption && !this.story.storyPaused
      && this.mode === 'solo' && !this.coopGuest && !this.coop
      && Boolean(this.player?.alive) && Boolean(this.world);
  }

  /** Save the current run or the Story base, whichever mode is active. */
  _saveRunState(immediate = false) {
    if (this._storyRunEligible()) return this._saveStoryRun(immediate);
    if (this._continueEligible()) return this._saveContinue(immediate);
    return false;
  }

  /** Rooms with doors and every built structure (kind, level, slot, hp, on state). Story also keeps converted allies' rooms. */
  _runSnapshotRooms(story = false) {
    const w = this.world;
    const rooms = [];
    for (const room of w.rooms) {
      if (story) {
        if (room.owner !== 'player' && room.owner !== 'bot') continue;
      } else if (room.owner !== 'player') continue;
      const d = room.door;
      const entry = {
        i: w.rooms.indexOf(room),
        owner: room.owner === 'bot' ? 'bot' : 'player',
        expandLevel: Math.min(MAX_EXPANSIONS, Math.max(0, Math.floor(Number(room.expandLevel) || (room.expanded ? 1 : 0)))),
        door: {
          level: d.level, hp: d.hp, maxHp: d.maxHp, broken: Boolean(d.broken), locked: Boolean(d.locked),
          diamond: Boolean(d.diamond), bonus: d.bonus || 1, shieldHp: d.shieldHp || 0, shieldMax: d.shieldMax || 0
        },
        structures: (room.structures || []).filter((s) => s && !s.dead && s.kind !== 'computerStation').map((s) => ({
          kind: s.kind, level: s.level, slot: room.slots.indexOf(s.slot), built: Boolean(s.built), hp: s.hp,
          progress: s.built ? 0 : s.buildProgress, on: Boolean(s.on)
        }))
      };
      if (room.wayneOwned) entry.wayneOwned = true;
      rooms.push(entry);
    }
    return rooms;
  }

  /** Shared run snapshot: resources, player, rooms, doors and all structures. */
  _buildRunSnapshot(story = false) {
    const p = this.player;
    const w = this.world;
    return {
      v: 1, savedAt: Date.now(),
      opts: {
        mode: this.horde ? 'horde' : this.endless ? 'endless' : 'solo',
        mapId: this.mapDef.id, survivorId: this.survivorDef.id,
        difficulty: this.difficulty?.id || 'standard',
        ...(this.scenario?.id ? { scenarioId: this.scenario.id } : {})
      },
      horde: this.horde ? { wave: this.night, kills: this.hordeKills || 0, bossKills: this.hordeBossKills || 0 } : null,
      night: this.night, maxNights: this.maxNights, phase: this.phase === 'night' ? 'night' : 'prep',
      timer: Math.max(0, this.timer), phaseLen: this.phaseLen, time: this.time,
      resources: this.resources?.toStorage ? this.resources.toStorage() : { ...this.resources }, blood: this.blood,
      matchStats: { ...this.matchStats }, monsterKillBuffs: { ...this.monsterKillBuffs },
      genieUses: this.genieUses, survivorAbilityCd: { ...this.survivorAbilityCd },
      wayneDiamondUnlocked: Boolean(this.wayneDiamondUnlocked),
      assaultConversions: Math.max(0, Math.floor(Number(this.assaultConversions) || 0)),
      playerRoomIndex: w.rooms.indexOf(this.playerRoom),
      player: p ? { x: p.x, z: p.z, facing: p.facing, hp: p.hp, stamina: p.stamina, hunger: p.hunger } : null,
      rooms: this._runSnapshotRooms(story)
    };
  }

  /** Store a compact snapshot of the current run in the local save. */
  _saveContinue(immediate = false) {
    if (!this._continueEligible()) return false;
    this.save.data.continueRun = this._buildRunSnapshot(false);
    this.save.save();
    return true;
  }

  /** Save the Story base in the local save so CONTINUE brings everything back where it was. */
  _saveStoryRun(immediate = false, overrides = null) {
    if (!this._storyRunEligible() || !this.save?.data) return false;
    const st = this.story;
    const snap = this._buildRunSnapshot(true);
    const ov = overrides || {};
    const campaignId = ov.campaignId || st.id;
    const chapter = Math.max(1, Math.floor(Number(ov.chapter ?? st.chapter) || 1));
    const wave = Math.max(1, Math.floor(Number(ov.wave ?? st.wave) || 1));
    const difficulty = storyDifficultyId(ov.difficulty ?? st.difficulty ?? 'hell');
    snap.opts = {
      mode: 'story', mapId: this.mapDef.id, survivorId: this.survivorDef.id,
      difficulty: this.difficulty?.id || 'standard',
      storyCampaign: campaignId, storyChapter: chapter, storyWave: wave, storyDifficulty: difficulty
    };
    snap.horde = null;
    snap.night = wave;
    snap.phase = 'prep';
    snap.timer = STORY_PREP_SECONDS;
    snap.phaseLen = STORY_PREP_SECONDS;
    snap.story = {
      campaignId, chapter, wave, difficulty,
      converted: Math.max(0, Math.floor(Number(st.converted) || 0)),
      assaultConversions: Math.max(0, Math.floor(Number(this.assaultConversions) || 0)),
      alert: Math.max(0, Math.floor(Number(st.alert) || 0)),
      guardianCharges: Math.max(0, Math.floor(Number(st.guardianCharges) || 0)),
      wayneUpgrades: { ...(st.wayneUpgrades || {}) }
    };
    snap.bots = (this.aiSurvivors || []).filter((b) => b && b.alive && b.wayneConverted).map((b) => ({
      def: b.def?.id || 'mara', personality: b.personality || 'Builder', name: b.name || 'Converted ally',
      x: b.x, z: b.z, cash: b.cash, scrap: b.scrap, hp: b.hp, maxHp: b.maxHp,
      wayneConverted: true, room: this.world.rooms.indexOf(b.room)
    }));
    this.save.data.storyRun = snap;
    this.save.save();
    return true;
  }

  /** Resume the saved Solo or Endless run from the main menu. */
  continueRun() {
    const snap = this.save?.data?.continueRun;
    if (!snap || snap.v !== 1 || !snap.opts?.mapId || snap.opts?.mode === 'gladiator' || snap.opts?.mode === 'gladiator-endless') {
      this.ui?.toast?.('No saved run to continue.', 'bad');
      return false;
    }
    try {
      this.startMatch({ ...snap.opts, _continue: snap });
      if (this.state === 'playing') {
        this.ui?.toast?.(this.horde
          ? `Continued: Zombie Horde wave ${this.night} · ${this.mapDef?.name || ''}.`
          : `Continued: Night ${this.night} · ${this.mapDef?.name || ''}.`, 'good');
        return true;
      }
    } catch (err) {
      console.error('Continue failed', err);
      logError('continue', err);
      this.errorCount = getErrors().length;
      this.save.data.continueRun = null;
      this.save.save();
      this.state = 'menu';
      this.ui?.showMenu?.();
      this.ui?.toast?.('That saved run could not be resumed.', 'bad');
    }
    return false;
  }

  /** Rebuild the saved rooms, doors, structures, player and phase inside the fresh match. */
  restoreContinue(snap) {
    if (!snap || !this.world || this.mode !== 'solo' || this.coopGuest) return false;
    const w = this.world;
    const p = this.player;
    const savedRooms = Array.isArray(snap.rooms) ? snap.rooms : [];
    const owned = [];
    for (const r of savedRooms) {
      const room = w.rooms[Number(r.i)];
      if (!room) continue;
      const exp = Math.min(MAX_EXPANSIONS, Math.max(0, Math.floor(Number(r.expandLevel) || 0)));
      for (let k = 0; k < exp; k++) this.expandRoom(room, true);
      // Story runs also keep rooms claimed by converted allies.
      const botRoom = Boolean(this.story) && r.owner === 'bot';
      room.owner = botRoom ? 'bot' : 'player';
      room.ownerIsPlayer = !botRoom;
      room.ownerDead = false;
      room.ai = null;
      if (r.wayneOwned) room.wayneOwned = true;
      if (!botRoom) owned.push(room);
    }
    for (const r of savedRooms) {
      const room = w.rooms[Number(r.i)];
      if (!room) continue;
      for (const ss of r.structures || []) {
        if (!ss || !STRUCTURES[ss.kind]) continue;
        const slot = room.slots[Math.max(0, Math.floor(Number(ss.slot) || 0))];
        if (!slot || slot.structure) continue;
        const st = new Structure(this, room, ss.kind, slot, Math.max(1, Math.floor(Number(ss.level) || 1)));
        // Taps find the structure through this reference, so set it on restored models too.
        st.group.userData.structure = st;
        st.built = ss.built !== false;
        st.on = Boolean(ss.on);
        st.buildProgress = st.built ? st.def.buildTime : Math.max(0, Number(ss.progress) || 0);
        st.hp = st.built ? Math.max(1, Math.min(st.maxHp, Number(ss.hp) || st.maxHp)) : st.maxHp;
        if (st.built) {
          st.group.position.y = 0;
          st.group.scale.setScalar(1);
        } else {
          const t = Math.min(1, st.buildProgress / (st.def.buildTime || 1));
          st.group.scale.setScalar(0.5 + 0.5 * t);
          st.group.position.y = (1 - t) * 0.15;
        }
        st.dead = false;
      }
      const sd = r.door || {};
      const d = room.door;
      d.level = Math.max(1, Math.floor(Number(sd.level) || 1));
      d.bonus = Number(sd.bonus) || 1;
      d.diamond = Boolean(sd.diamond);
      w.refreshDoor(room);
      d.maxHp = Math.max(1, Number(sd.maxHp) || d.maxHp);
      d.hp = sd.broken ? 0 : Math.max(1, Math.min(d.maxHp, Number(sd.hp) || d.maxHp));
      d.broken = Boolean(sd.broken) && !d.diamond;
      d.locked = Boolean(sd.locked) && !d.broken;
      d.open = 0;
      d.shieldMax = Math.max(0, Number(sd.shieldMax) || 0);
      d.shieldHp = Math.max(0, Math.min(d.shieldMax, Number(sd.shieldHp) || 0));
      if (d.leaf) {
        if (d.broken) { d.leaf.rotation.set(0, -1.9, 0.5); d.leaf.position.y = -0.35; }
        else { d.leaf.rotation.set(0, 0, 0); d.leaf.position.y = 0; }
      }
      w._doorVisual?.(room);
      w._doorShieldVisual?.(room);
    }
    for (let i = 0; i < owned.length; i++) {
      for (let j = i + 1; j < owned.length; j++) {
        if (roomsTouchWalls(owned[i], owned[j])) w.addAdjoiningDoor?.(owned[i], owned[j]);
      }
    }
    const idx = Number(snap.playerRoomIndex);
    this.playerRoom = owned.find((r) => w.rooms.indexOf(r) === idx) || owned[0] || null;
    if (p) {
      const sp = snap.player || {};
      p.x = Number.isFinite(Number(sp.x)) ? Number(sp.x) : w.start.x;
      p.z = Number.isFinite(Number(sp.z)) ? Number(sp.z) : w.start.z;
      p.facing = Number(sp.facing) || 0;
      p.hp = Math.max(1, Math.min(p.maxHp, Number(sp.hp) || p.maxHp));
      p.stamina = Math.max(0, Math.min(p.maxStamina, Number(sp.stamina) || p.maxStamina));
      p.hunger = Math.max(0, Math.min(100, Number(sp.hunger) || 100));
      p.sleeping = false;
      p.hidden = false;
      p.alive = true;
      p.invuln = 0;
      p.invisibleUntil = 0;
      p.invincibleUntil = 0;
      p.berserkUntil = 0;
      p.room = this.playerRoom;
      p.mesh?.position?.set(p.x, 0, p.z);
    }
    this.resources = Wallet.from(snap.resources || {}).clampAll(0);
    this.blood = Math.max(0, Number(snap.blood) || 0);
    this.matchStats = { ...this.matchStats, ...(snap.matchStats || {}) };
    this.monsterKillBuffs = snap.monsterKillBuffs && typeof snap.monsterKillBuffs === 'object' ? { ...snap.monsterKillBuffs } : {};
    this.genieUses = Number.isFinite(Number(snap.genieUses)) ? Math.max(0, Number(snap.genieUses)) : this.genieUses;
    this.survivorAbilityCd = snap.survivorAbilityCd && typeof snap.survivorAbilityCd === 'object' ? { ...snap.survivorAbilityCd } : {};
    this.wayneDiamondUnlocked = Boolean(snap.wayneDiamondUnlocked);
    this.assaultConversions = Math.max(0, Math.floor(Number(snap.assaultConversions) || 0));
    this.night = Math.max(1, Math.floor(Number(snap.night) || 1));
    if (Number(snap.maxNights) > 0) this.maxNights = Math.floor(Number(snap.maxNights));
    this.time = Math.max(0, Number(snap.time) || 0);
    this.monsters = [];
    this.corpses = [];
    if (this.story) {
      // Story base comes back exactly as saved. The current wave starts again from its prep timer.
      this.story.wave = this.night;
      this.phase = 'prep';
      this.timer = STORY_PREP_SECONDS;
      this.phaseLen = STORY_PREP_SECONDS;
      this.hordePrep = true;
    } else if (this.horde) {
      this.hordeKills = Number(snap.horde?.kills) || 0;
      this.hordeBossKills = Number(snap.horde?.bossKills) || 0;
      this.phase = 'prep';
      this.timer = HORDE_PREP_SECONDS;
      this.phaseLen = HORDE_PREP_SECONDS;
      this.hordePrep = this.night > 1;
    } else if (snap.phase === 'night') {
      this.startNight();
      this.phase = 'night';
      this.timer = Math.max(0.5, Math.min(this.phaseLen || this.timer, Number(snap.timer) || this.phaseLen || this.timer));
    } else {
      this.phase = 'prep';
      this.timer = Math.max(0.01, Number(snap.timer) || 0);
      this.phaseLen = Math.max(1, Number(snap.phaseLen) || this.timer || 1);
    }
    this.applyWayneDiamond?.();
    if (this.hasActiveDiamondSwitch?.()) this.refreshDiamondDoors?.();
    this.ui.initMinimap?.(this.world);
    this.syncPlayerRoom?.();
    this.ui.setAbilities?.(this.survivorAbilities());
    return true;
  }

  /** Rebuild saved Story extras: converted allies and their rooms, conversion bounties and Wayne alert. */
  _restoreStoryRun(snap) {
    const st = this.story;
    if (!st || !snap?.story) return;
    const s = snap.story;
    if (Number.isFinite(Number(s.converted))) st.converted = Math.max(0, Math.floor(Number(s.converted)));
    if (Number.isFinite(Number(s.assaultConversions))) this.assaultConversions = Math.max(0, Math.floor(Number(s.assaultConversions)));
    if (Number.isFinite(Number(s.alert))) st.alert = Math.max(0, Math.floor(Number(s.alert)));
    if (Number.isFinite(Number(s.guardianCharges))) st.guardianCharges = Math.max(0, Math.floor(Number(s.guardianCharges)));
    if (s.wayneUpgrades && typeof s.wayneUpgrades === 'object') {
      st.wayneUpgrades = { ...(st.wayneUpgrades || {}), ...s.wayneUpgrades };
    }
    const team = aiSurvivorTeam();
    const taken = new Set();
    for (const b of Array.isArray(snap.bots) ? snap.bots : []) {
      if (!b || !b.def) continue;
      const def = team.find((d) => d.id === b.def) || SURVIVORS.find((d) => d.id === b.def) || SURVIVORS[0];
      const x = Number(b.x) || this.world.start.x, z = Number(b.z) || this.world.start.z;
      let spawn = { x, z };
      try { spawn = this.world.nearestOpen?.(x, z) || spawn; } catch { /* keep the saved position */ }
      const bot = new SurvivorAI(this, def, spawn, PERSONALITY_LIST.includes(b.personality) ? b.personality : 'Builder');
      bot.wayneConverted = Boolean(b.wayneConverted);
      bot.waveTag = 0;
      bot.name = String(b.name || 'Converted ally').slice(0, 60);
      bot.cash = Math.max(0, Number(b.cash) || 0);
      bot.scrap = Math.max(0, Number(b.scrap) || 0);
      const roomIdx = Math.floor(Number(b.room));
      const room = Number.isInteger(roomIdx) && roomIdx >= 0 ? this.world.rooms[roomIdx] : null;
      if (room && !taken.has(room) && (room.owner === 'bot' || !room.owner)) {
        room.owner = 'bot';
        room.ownerIsPlayer = false;
        room.ai = bot;
        bot.room = room;
        taken.add(room);
      }
      this.aiSurvivors.push(bot);
      this.tempObjects.push(bot.mesh);
    }
    this.refreshAssaultTeam?.();
  }

  /**
   * Open a server-validated leaderboard session for this run (regular solo,
   * endless and daily modes, logged-in players). The session id lets the API
   * cap the run's stats by elapsed time when the run ends.
   */
  _startProgressSession() {
    this.progressSessionPromise = null;
    this._progressMode = this.daily ? 'daily' : (this.endless ? 'endless' : 'solo');
    const regular = this.mode === 'solo' && !this.coopGuest && !this.story && !this.gladiator
      && !this.chapter6 && !this.expedition && !this.bossRush && !this.corruption;
    if (!regular || !this.online?.beginProgressRun || !this.online?.loggedIn) return;
    try {
      const p = this.online.beginProgressRun({
        mode: this._progressMode,
        mapId: this.mapDef?.id || 'blackwood',
        survivorId: this.survivorDef?.id || 'mara',
        character: this.survivorDef?.id || 'mara'
      });
      if (p) this.progressSessionPromise = Promise.resolve(p).then((sess) => sess || null).catch(() => null);
    } catch { this.progressSessionPromise = null; }
  }

  /**
   * Record a finished run for the leaderboards:
   * - lifetime career totals and the on-device local board (always, offline too)
   * - a validated online submission when the run had a server session
   */
  _recordRunForLeaderboards(win, bankedResearch = 0, bankedResearchBig = null) {
    if (this.mode === 'monster' || this.coopGuest) return null;
    const ms = this.matchStats || {};
    const earned = ms.earned || {};
    const earnedBig = ms.earnedBig || {};
    const pts = (v) => {
      const n = Number(v) || 0;
      return n > 0 ? Big.from(n).floor().toString() : '0';
    };
    const exact = (key) => {
      if (earnedBig[key] === undefined || earnedBig[key] === null || earnedBig[key] === '') return pts(earned[key]);
      try {
        const b = Big.from(earnedBig[key]);
        return b.sign > 0 ? b.floor().toString() : '0';
      } catch { return pts(earned[key]); }
    };
    const researchText = (() => {
      if (bankedResearchBig === null || bankedResearchBig === undefined || bankedResearchBig === '') return pts(bankedResearch);
      try { const b = Big.from(bankedResearchBig); return b.sign > 0 ? b.floor().toString() : '0'; } catch { return pts(bankedResearch); }
    })();
    const summary = {
      name: String(this.save?.data?.profile?.name || 'Survivor').slice(0, 24) || 'Survivor',
      character: this.survivorDef?.id || 'mara',
      nights: Math.max(0, Math.floor(Number(ms.nights) || 0)),
      kills: Math.max(0, Math.floor(Number(ms.kills) || 0)),
      bossKills: Math.max(0, Math.floor(Number(ms.bossKills) || 0)),
      cash: exact('cash'),
      scrap: exact('scrap'),
      gold: exact('gold'),
      electric: exact('power'),
      research: researchText,
      playSeconds: Math.min(86400, Math.max(0, Math.round(Number(this.time) || 0))),
      prestige: typeof this.save?.prestigeLevel === 'number' ? this.save.prestigeLevel : 0,
      win: Boolean(win)
    };
    // Banked research already adds to lifetime career.research in addResearch. Do not count it twice here.
    try { this.save?.addCareer?.({ ...summary, research: 0 }); } catch { /* keep the run playable */ }
    try { recordLocalRun(summary); } catch { /* storage may be full or blocked */ }
    this.lastRunSummary = summary;
    const pending = this.progressSessionPromise;
    const mode = this._progressMode || 'solo';
    const mapId = this.mapDef?.id || 'blackwood';
    if (pending && this.online?.queueRunSummary) {
      Promise.resolve(pending).then((sess) => {
        if (!sess?.sessionId || typeof this.online?.queueRunSummary !== 'function') return;
        this.online.queueRunSummary({
          ...summary, sessionId: sess.sessionId, mode, mapId,
          survivorId: summary.character
        });
      }).catch(() => { /* offline: the run stays on the local board */ });
    }
    this.progressSessionPromise = null;
    return summary;
  }

  /** Ask the API for a one-time run token that binds this run's details. */
  _startRunToken(run, matchGen) {
    if (!this.online?.startRun) return;
    this.online.startRun(run).then((res) => {
      if (res?.token && matchGen === this._matchGen) this.runToken = res.token;
    }).catch(() => { /* offline: the run stays local */ });
  }

  /* ============================== real co-op ============================== */
  /** Host side: add one real survivor for each guest in the room. */
  setupCoopPartners() {
    const guests = (this.online.players || []).filter((p) => p.role === 'guest');
    this.coopPlayers = [];
    if (!guests.length) return;
    const used = new Set([this.survivorDef.id]);
    const team = aiSurvivorTeam();
    guests.slice(0, 3).forEach((guest, i) => {
      let def = team.find((s) => !used.has(s.id) && s.unlock <= 1);
      if (!def) def = team.find((s) => !used.has(s.id));
      if (!def) def = team.find((s) => s.id !== this.survivorDef.id) || team[0];
      used.add(def.id);
      const spawn = this.world.nearestOpen(this.world.start.x + 1.6 + i * 0.9, this.world.start.z + 0.6 + (i % 2) * 0.8);
      const p = new Player(this, def, spawn);
      p.coopPartner = true;
      p.coopId = guest.id || `guest-${i}`;
      p.name = guest.name || 'Guest';
      p.coopInput = { x: 0, z: 0, sprint: false, at: this.time };
      p.downIn = 0;
      this.tempObjects.push(p.mesh);
      this.coopPlayers.push(p);
    });
    const names = this.coopPlayers.map((p) => `${p.name} (${p.def.name})`).join(', ');
    const fill = Math.max(0, MAX_SURVIVORS - 1 - this.coopPlayers.length);
    const aiNote = fill > 0 ? ` AI fills ${fill} survivor spot${fill === 1 ? '' : 's'} for a total of ${MAX_SURVIVORS}.` : '';
    this.ui.toast(`Co-op on: ${names}.${aiNote} A hunter comes at night. You share cash, room, doors, monsters and building.`, 'good');
  }

  /** Host side: add guests who join while the match is already running, and remove guests who leave. */
  syncCoopDropIns() {
    if (!this.coop || this.coopGuest || !this.online?.inRoom || this.mode !== 'solo') return;
    const guests = (this.online.players || []).filter((p) => p.role === 'guest' && p.id);
    let changed = false;
    const guestIds = new Set(guests.map((g) => g.id));
    for (const p of [...this.coopPlayers]) {
      if (guestIds.has(p.coopId)) continue;
      p.alive = false;
      p.mesh?.removeFromParent?.();
      this.tempObjects = this.tempObjects.filter((o) => o !== p.mesh);
      this.coopPlayers = this.coopPlayers.filter((x) => x !== p);
      this.ui.toast(`${p.name} left the match.`, '');
      changed = true;
    }
    for (const guest of guests) {
      if (this.coopPlayers.some((p) => p.coopId === guest.id)) continue;
      if (this.coopPlayers.length >= 3) break;
      const used = new Set([
        this.survivorDef?.id,
        ...this.coopPlayers.map((p) => p.def?.id),
        ...this.aiSurvivors.filter((b) => b.alive).map((b) => b.def?.id)
      ].filter(Boolean));
      const team = aiSurvivorTeam();
      const def = team.find((s) => !used.has(s.id) && s.unlock <= 1)
        || team.find((s) => !used.has(s.id))
        || team.find((s) => s.id !== this.survivorDef?.id)
        || team[0];
      const aliveBots = this.aiSurvivors.filter((b) => b.alive);
      if (1 + this.coopPlayers.length + aliveBots.length >= MAX_SURVIVORS) {
        const bot = aliveBots[0];
        if (bot) {
          bot.alive = false;
          bot.mesh?.removeFromParent?.();
          this.tempObjects = this.tempObjects.filter((o) => o !== bot.mesh);
          this.aiSurvivors = this.aiSurvivors.filter((b) => b !== bot);
        }
      }
      const base = this.player?.alive ? this.player : this.world.start;
      const spawn = this.world.nearestOpen(base.x + 1.3, base.z + 0.5);
      const p = new Player(this, def, spawn);
      p.coopPartner = true;
      p.coopId = guest.id;
      p.name = guest.name || 'Guest';
      p.coopInput = { x: 0, z: 0, sprint: false, at: this.time };
      p.downIn = 0;
      this.tempObjects.push(p.mesh);
      this.coopPlayers.push(p);
      this.ui.toast(`${p.name} joined the match as ${def.name}.`, 'good');
      changed = true;
    }
    if (changed) this.online.publishState(buildCoopSnapshot(this)).catch(() => {});
  }

  /** Route a guest event to that guest's own survivor by public id, then name. */
  _coopPartnerFor(ev) {
    if (!this.coopPlayers?.length) return null;
    const id = ev?.playerId || '';
    if (id) {
      const byId = this.coopPlayers.find((p) => p.coopId === id);
      if (byId) return byId;
    }
    const name = ev?.name || '';
    if (name) {
      const byName = this.coopPlayers.find((p) => p.name === name);
      if (byName) return byName;
    }
    return this.coopPlayers.length === 1 ? this.coopPlayers[0] : null;
  }

  /** Host receives one guest's move input and applies it to that guest's survivor. */
  applyCoopInput(payload, ev) {
    if (!this.coopPlayers?.length || this.mode !== 'solo') return;
    const p = this._coopPartnerFor(ev);
    if (!p) return;
    const data = payload && typeof payload === 'object' ? payload : {};
    const clampAxis = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0; };
    p.coopInput = { x: clampAxis(data.mx), z: clampAxis(data.mz), sprint: Boolean(data.sp), at: this.time };
  }

  /** The owned room the player stands in, or the last active room. */
  activeOwnedRoom() {
    const p = this.player;
    const here = p && this.world?.roomAt ? this.world.roomAt(p.x, p.z) : null;
    if (here && here.owner === 'player') return here;
    return this.playerRoom;
  }

  /** Keep the build shop on the owned room the player is currently in. */
  syncPlayerRoom() {
    const p = this.player;
    if (this.mode !== 'solo' || !p?.alive || !this.world?.roomAt) return false;
    const here = this.world.roomAt(p.x, p.z);
    if (!here || here.owner !== 'player' || here === this.playerRoom) return false;
    this.playerRoom = here;
    p.room = here;
    for (const cp of this.coopPlayers || []) cp.room = here;
    if (this.pendingBuild) { this.clearBuildMarkers(); this.showBuildMarkers(); }
    return true;
  }

  /** An unowned room whose wall touches this owned room, near a given point. */
  adjacentClaimTarget(room, x = this.player?.x, z = this.player?.z) {
    if (!room || room.owner !== 'player' || !this.world?.rooms || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    let best = null, bd = 3.2;
    for (const other of this.world.rooms) {
      if (other.owner) continue;
      const wall = adjoiningWallTile(room, other);
      if (!wall) continue;
      const wx = (wall.tx + 0.5) * TILE, wz = (wall.tz + 0.5) * TILE;
      const d = dist(wx, wz, x, z);
      if (d < bd) { bd = d; best = other; }
    }
    return best;
  }

  /**
   * Secret room unlock: once a built camera and motion sensor sit in the two
   * original back corners of one owned room, claiming is unlocked for this run.
   * It stays unlocked even if that gear is later removed.
   */
  securityUnlocked() {
    if (this._securityUnlocked) return true;
    const rooms = this.world?.rooms || [];
    if (rooms.some((r) => r && r.owner === 'player' && hasSecurityCorners(r))) {
      this._securityUnlocked = true;
      return true;
    }
    return false;
  }

  /** Adjoining claim needs the secret unlock. One owned room with the pair is enough. */
  touchingClaimTarget(room, x = this.player?.x, z = this.player?.z) {
    if (!room || room.owner !== 'player' || !this.securityUnlocked?.()) return null;
    return this.adjacentClaimTarget(room, x, z);
  }

  /** Host applies a discrete guest action to the shared dorm, for that guest's survivor. */
  applyCoopCommand(payload, ev) {
    if (!this.coopPlayers?.length || this.mode !== 'solo' || this.state !== 'playing') return;
    const cmd = payload && typeof payload === 'object' ? payload : {};
    const act = String(cmd.act || '');
    const p = this._coopPartnerFor(ev);
    if (!p) return;
    if (act === 'interact') { this.coopInteract(p); return; }
    if (act === 'helperMode') { this.setHelperMode(cmd.mode); return; }
    if (act === 'attack') {
      if (p.alive) p.attack();
      return;
    }
    if (act === 'hide') {
      if (p.alive) p.toggleHide();
      return;
    }
    if (act === 'build') {
      const room = this.playerRoom;
      const slot = room?.slots?.[Number(cmd.slot)];
      const kind = String(cmd.kind || '');
      if (!room || !slot || slot.structure || !STRUCTURES[kind]) return;
      if (this.bannedBuilds.has(kind)) return;
      const prevPrestige = this._coopGuestPrestige;
      this._coopGuestPrestige = Math.max(0, Math.min(9999, Math.floor(Number(cmd.prestige) || 0)));
      try { this.buildAt(slot, kind); } finally { this._coopGuestPrestige = prevPrestige; }
      return;
    }
    if (act === 'toggleSwitch') {
      const s = this._coopStructAt(Number(cmd.slot));
      if (!s || s.dead || s.kind !== 'diamondSwitch' || !s.built) return;
      this.setDiamondSwitch(s, cmd.on === undefined ? !s.on : Boolean(Number(cmd.on)));
      return;
    }
    if (act === 'upgrade' || act === 'repair' || act === 'salvage') {
      const s = this._coopStructAt(Number(cmd.slot));
      if (!s || s.dead) return;
      if (act === 'upgrade') {
        const cost = s.upgradeCost;
        if (!cost || !s.built) return;
        if (!this.spend(cost)) return;
        if (!s.upgrade()) return;
        this.audio.play('build');
        this.save?.addStat?.('upgrades');
        this._checkAchievements?.();
        this.ui.toast(`${s.def.name} upgraded to LV ${s.level}.`, 'good');
      } else if (act === 'repair') {
        const cost = s.repairCost;
        if (!cost || !this.spend(cost)) return;
        s.hp = s.maxHp;
        this.audio.play('repair');
        this.ui.toast(`${s.def.name} repaired.`, 'good');
      } else {
        const refund = s.salvage();
        this.addResource('cash', refund.cash || 0);
        this.addResource('scrap', refund.scrap || 0);
        this.addResource('power', refund.power || 0);
        this.ui.toast(`${p.name} salvaged ${s.def.name}.`, 'good');
      }
      return;
    }
    if (act === 'upgradeDoor') {
      const room = this.playerRoom;
      if (!room) return;
      const cost = doorUpgradeCost(room.door.level);
      if (!this.spend(cost)) return;
      this.world.upgradeDoor(room);
      this.audio.play('build');
      this.ui.toast(`${p.name} upgraded the door to ${doorTierName(room.door.level)}.`, 'good');
      return;
    }
    if (act === 'repairDoor') {
      const room = this.playerRoom;
      if (!room) return;
      const missing = room.door.broken ? room.door.maxHp : room.door.maxHp - room.door.hp;
      if (missing < 1) return;
      const cost = { scrap: Math.max(4, Math.ceil(missing * 0.06)) };
      if (!this.spend(cost)) return;
      this.world.repairDoor(room, missing);
      this.audio.play('repair');
      this.matchStats.repairs++;
      this.save.addStat('repairs');
      this.ui.toast(`${p.name} repaired the door.`, 'good');
    }
  }

  _coopStructAt(slotIdx) {
    const room = this.playerRoom;
    if (!room) return null;
    return room.structures.find((s) => !s.dead && room.slots.indexOf(s.slot) === slotIdx) || null;
  }

  /** Prestige character buff: +10% per level, or -10% for Wayne. */
  charMult(survivorId) {
    return this.save?.prestigeCharMult?.(survivorId) ?? prestigeCharMult(this.save, survivorId);
  }

  /** A guest survivor uses doors, scrap, beds and rooms just like the host player. */
  coopInteract(p = this.coopPlayers?.[0]) {
    if (!p?.alive) return;
    if (p.sleeping) { p.wake(); this.ui.toast(`${p.name} gets up.`); return; }
    if (p.hidden) { p.toggleHide(); return; }
    const scrap = this.world.scrap.find((s) => !s.taken && dist(s.x, s.z, p.x, p.z) < 2.1);
    if (scrap) {
      const bonus = p.def.role === 'Scavenger' ? 1 + 0.25 * charMultFor(this, 'ivo') : 1;
      const amount = Math.round(scrap.amount * bonus);
      this.addResource('scrap', amount);
      scrap.taken = true;
      scrap.mesh.visible = false;
      this.matchStats.scraps++;
      this.audio.play('collect');
      this.effects.spawnBurst(scrap.x, 0.4, scrap.z, '#d8c68a', 8, 1.6);
      this.ui.toast(`${p.name} found +${amount} scrap.`, 'good');
      return;
    }
    const room = this.world.roomAt(p.x, p.z);
    if (room && !room.owner) {
      if (this.claimRoom(room, 'player', false)) {
        p.room = this.playerRoom;
        this.ui.toast(`${p.name} claimed ${room.name}. It is your shared room.`, 'good');
      }
      return;
    }
    if (room && room.owner === 'player') {
      const bed = room.structures.find((s) => s.kind === 'bed' && s.built && !s.dead);
      if (bed && dist(bed.slot.x, bed.slot.z, p.x, p.z) < 2.4) {
        if (this.phase === 'night' && this.monsters.some((m) => m.alive && dist(m.x, m.z, p.x, p.z) < 9)) {
          this.ui.toast(`${p.name}: not with a monster this close.`, 'bad');
          return;
        }
        p.room = room;
        if (p.startSleep()) this.ui.toast(`${p.name} sleeps at the bed.`, 'good');
        return;
      }
      if (dist(room.door.x, room.door.z, p.x, p.z) < 2.6 && room.door.hp < room.door.maxHp) {
        const missing = room.door.broken ? room.door.maxHp : room.door.maxHp - room.door.hp;
        const cost = { scrap: Math.max(4, Math.ceil(missing * 0.06)) };
        if (this.spend(cost)) {
          this.world.repairDoor(room, missing);
          this.audio.play('repair');
          this.matchStats.repairs++;
          this.ui.toast(`${p.name} repaired the door.`, 'good');
        }
        return;
      }
      const touch = this.touchingClaimTarget(room, p.x, p.z);
      if (touch && this.claimRoom(touch, 'player', false)) {
        p.room = this.activeOwnedRoom();
        this.ui.toast(`${p.name} claimed adjoining ${touch.name}.`, 'good');
        return;
      }
      this.ui.toast(`${p.name}: nothing to use here.`, '');
      return;
    }
    if (room && room.owner) {
      if (room.ownerDead && this.securityUnlocked() && this.claimRoom(room, 'player', false)) {
        p.room = this.activeOwnedRoom();
        this.ui.toast(`${p.name} took over ${room.name}.`, 'good');
        return;
      }
      this.ui.toast(`${p.name}: this room belongs to another survivor.`, '');
      return;
    }
    this.ui.toast(`${p.name}: find a bedroom and press USE inside it.`, '');
  }

  updateCoopPartners(dt) {
    for (const p of this.coopPlayers || []) {
      const inp = p.coopInput;
      if (inp && this.time - inp.at > 1.5) { inp.x = 0; inp.z = 0; }
      // Dead co-op survivors stay dead for the rest of the match.
      if (p.alive) p.update(dt, { x: inp?.x || 0, z: inp?.z || 0, sprint: Boolean(inp?.sprint) });
      else { p.char.setAnim('dead'); p.char.update(dt); p.mesh.updateMatrixWorld(true); p._placeWeapon(); }
    }
  }

  onCoopGuestDown(who) {
    if (!who || who._downHandled) return;
    who._downHandled = true;
    who.alive = false;
    who.downIn = 0;
    who.sleeping = false;
    who.hidden = false;
    who.hp = 0;
    this.caption(`${who.name} has died`);
    this.ui.toast(`${who.name} has died. Dead survivors do not respawn this match.`, 'bad');
  }

  /** Guest side: the host started the online session, so start your own separate match. */
  startOnlineGuestGame(state = {}) {
    if (this.state !== 'menu' || !this.online || this.online.isHost) return false;
    const room = this.online.room || {};
    const startedAt = Number(state?.startedAt) || 0;
    const runKey = `${room.code || ''}:${startedAt || 'live'}`;
    if (this._onlineGuestRunKey === runKey) return false;
    this._onlineGuestRunKey = runKey;
    this._onlineHostEndedNoted = false;
    const roomMode = room.mode === 'endless' ? 'endless' : 'solo';
    const picked = this.save?.data?.selected?.survivor || 'mara';
    const survivorId = survivorAllowedInMode(picked, roomMode) ? picked : 'mara';
    this.startMatch({
      mode: roomMode,
      mapId: room.mapId || state?.mapId || 'blackwood',
      survivorId,
      difficulty: this.save?.settings?.difficulty,
      onlineOwn: true
    });
    const name = SURVIVORS.find((s) => s.id === survivorId)?.name || survivorId;
    this.ui?.toast?.(`Online session: your own game and your own room as ${name}. Claim a bedroom inside it.`, 'good');
    return true;
  }

  /** Legacy helper kept for model tests; new online rooms use separate games. */
  startCoopGuest(state) {
    if (this.coopGuest || this.online?.isHost) return;
    this.cleanup();
    this.coopGuest = true;
    this._researchBanked = false;
    this._bankedResearch = 0;
    this.wayneDiamondUnlocked = false;
    this.guestView = new CoopGuest(this);
    try {
      this.guestView.start(state);
      this.state = 'playing';
      const isEndless = Boolean(state.endless);
      const board = state.daily ? 'daily' : isEndless ? 'endless' : null;
      if (board) {
        this._startRunToken({
          board, mode: isEndless ? 'endless' : 'solo', mapId: state.mapId || 'blackwood',
          survivorId: this.guestView?._guestDef?.id || null, monsterId: null
        }, this._matchGen);
      }
    } catch (err) {
      console.error('Co-op join failed', err);
      logError('coop', err);
      this.errorCount = getErrors().length;
      this.cleanup();
      this.coopGuest = false;
      this.state = 'menu';
      this.ui.showMenu();
      this.ui.toast('Could not join the co-op match.', 'bad');
    }
  }

  updateCoopGuest(dt) {
    this.guestView?.tick(dt);
  }

  handleOnlineState(state, status) {
    if (!this.online || this.online.isHost) return;
    if (status === 'closed') {
      const notice = this.online.notice || 'The host closed the room.';
      if (this.state === 'playing' || this.state === 'ending') {
        // Guests play their own game, so a closed room does not stop their run.
        this.ui.toast(`${notice} Your own game continues offline.`, 'bad');
        return;
      }
      this.online.notice = notice;
      this.ui.openOnline();
      return;
    }
    if (status === 'live' && this.state === 'menu') {
      this.startOnlineGuestGame(state || {});
      return;
    }
    if (status === 'ended' && this.state === 'playing' && !this._onlineHostEndedNoted) {
      this._onlineHostEndedNoted = true;
      this.ui.toast('The host finished the session. Your own game continues.', '');
    }
  }

  /** Guest side: award local progress, then show the shared result screen. */
  endCoopGuest(state) {
    if (this.state !== 'playing') return;
    this.state = 'ending';
    this.guestView?.finish();
    this.audio.play(state.win ? 'win' : 'lose');
    this.audio.setTension?.(0);
    const mapName = MAPS.find((m) => m.id === state.mapId)?.name || '';
    const nights = state.night ? Math.max(0, state.night - 1) : 0;
    const kills = Number(state.kills) || 0;
    const win = Boolean(state.win);
    const isEndless = Boolean(state.endless);
    const ended = Boolean(state.ended || this.online?.room?.status === 'ended' || state.win !== undefined);
    const guests = Array.isArray(state.guests) ? state.guests : state.guest ? [state.guest] : [];
    const myId = this.online?.you?.id || '';
    const me = guests.find((g) => myId && g.id === myId) || state.guest || guests[0] || {};
    const myDef = SURVIVORS.find((s) => s.id === me.survivorId) || this.guestView?._guestDef || null;
    const survivorName = myDef?.name || me.name || 'Guest';
    const s = this.save;
    const rewards = [];
    let xp = 0;
    const echoes = Math.max(0, Math.round(Number(state.echoes) || 0));
    if (ended) {
      const base = 100 + nights * (isEndless ? 200 : 160) + kills * 70 + (win ? 300 : 0);
      xp = Math.max(20, Math.round(Number(state.xp) || base));
      const levelBefore = s.level;
      const res = s.addXp(xp);
      const echoGain = echoes || Math.round(xp * ECHO_XP_SHARE);
      s.addEchoes(echoGain);
      const researchGain = Math.max(0, Math.floor(Number(state.research) || Number(state.res?.[4]) || 0));
      if (researchGain > 0) {
        this._bankedResearch = Math.round(Number(s.addResearch(researchGain)) || 0);
        this._researchBanked = true;
      }
      if (this.resources) this.resources.set('research', 0);
      const resArr = Array.isArray(state.res) ? state.res : [];
      s.setLastRun({
        cash: resArr[0] ?? state.cash ?? 0,
        scrap: resArr[1] ?? state.scrap ?? 0,
        power: resArr[2] ?? state.power ?? 0,
        gold: resArr[3] ?? state.gold ?? 0
      });
      s.addStat('matches');
      s.addStat(win ? 'wins' : 'losses');
      if (win && !state.monster) s.addStat('survivorWins');
      if (win && state.monster) s.addStat('monsterWins');
      s.addStat('nights', nights);
      if (kills > 0) s.addStat('kills', kills);
      if (Number.isFinite(Number(state.elapsed))) s.addStat('playSeconds', Math.max(0, Math.round(Number(state.elapsed))));
      s.stats.bestNight = Math.max(s.stats.bestNight || 0, nights);
      if (isEndless) s.stats.bestEndless = Math.max(s.stats.bestEndless || 0, nights);
      const newAch = [];
      for (const a of (s.checkAchievements?.() || [])) newAch.push(a.name);
      const award = (id, cond) => {
        if (!cond) return;
        const a = s.achievement(id);
        if (a) newAch.push(a.name);
      };
      award('first_night', nights >= 1);
      award('full_match', win);
      award('killer', kills >= 1);
      if (isEndless) {
        award('endless_5', nights >= 5);
        award('endless_10', nights >= 10);
        award('endless_20', nights >= 20);
      }
      s.addReport({
        mode: isEndless ? 'endless' : 'solo', monster: false, map: mapName, nights, kills, built: 0,
        cash: Math.round(state.cash || 0), door: state.door ? Math.round(state.door.hp || 0) : 0,
        seconds: Math.max(0, Math.round(Number(state.elapsed) || 0)), win, cause: null
      });
      const unlocks = [...new Set([
        ...SURVIVORS.filter((x) => x.unlock > levelBefore && x.unlock <= s.level).map((x) => x.name),
        ...MONSTERS.filter((x) => x.unlock > levelBefore && x.unlock <= s.level).map((x) => x.name)
      ])];
      s.save();
      try { this.syncAccountProgress?.(); } catch { /* offline: score sync is optional */ }
      rewards.push(`+${xp} XP`, `+${echoGain} echoes`, 'Co-op rewards saved on your device');
      if (researchGain > 0) rewards.push(`+${researchGain} research banked`);
      if (res.leveled) rewards.push(`Level up: ${levelBefore} → ${s.level}`);
      for (const a of newAch) rewards.push(`Achievement: ${a}`);
      for (const u of unlocks) rewards.push(`Unlocked: ${u}`);
      const board = state.daily ? 'daily' : isEndless ? 'endless' : null;
      if (board) {
        const runToken = this.runToken;
        this.runToken = null;
        this.online?.submitRun({
          name: s.data.profile?.name || 'Survivor', board,
          mode: isEndless ? 'endless' : 'solo', mapId: state.mapId || 'blackwood',
          survivorId: myDef?.id || this.guestView?._guestDef?.id || null, nights, score: nights,
          runToken,
          meta: { coop: true, host: state.host?.name || 'Host', win, survivor: survivorName }
        }).catch(() => { /* offline: the local rewards stay */ });
      }
      this.telemetry?.track('run_end', {
        mode: state.daily ? 'daily' : isEndless ? 'endless' : 'solo',
        mapId: state.mapId || 'blackwood', survivorId: myDef?.id || this.guestView?._guestDef?.id || '', nights, win
      });
    } else {
      rewards.push('Co-op match ended');
    }
    this.ui.showResults({
      win,
      title: win ? 'DAWN BREAKS' : 'THE DORM KEEPS YOU',
      sub: `${state.host?.name || 'Your partner'} hosted ${mapName}. Co-op match ended.`,
      stats: [
        ['Nights survived', `${nights}${isEndless ? '' : ` / ${state.maxNights || 1}`}`],
        ['Host', state.host?.name || 'Host'],
        ['Your survivor', survivorName],
        ['Shared cash', `${state.cash ?? 0}`],
        ['Monsters killed', `${kills}`],
        ['Match result', win ? 'SURVIVED' : 'DIED']
      ],
      rewards,
      recap: ''
    });
  }

  /** Lifetime regular-mode totals (cash earned and research points through prestiges) and prestige level for the public score board. */
  accountProgress() {
    const s = this.save;
    if (!s) return { cash: 0, research: 0, prestige: 0 };
    const big = (v) => { try { const b = Big.from(v ?? 0); return b.sign < 0 ? Big.zero : b.floor(); } catch { return Big.zero; } };
    let cashBig = Big.zero;
    let researchBig = Big.zero;
    try {
      const c = s.careerStats?.() || {};
      cashBig = big(c.cash);
      researchBig = big(c.research);
    } catch { /* fall back to the numeric stats below */ }
    try {
      const badges = s.badgeStats?.();
      if (badges) {
        cashBig = Big.max(cashBig, big(badges.cashEarned));
        // Old badge stats can hold rounded floats. Only use them when no exact career total exists.
        if (researchBig.isZero()) researchBig = big(badges.researchEarned);
      } else {
        cashBig = Big.max(cashBig, big(s.stats?.cashEarned));
        if (researchBig.isZero()) researchBig = big(s.stats?.researchEarned);
      }
    } catch { /* keep the exact career totals */ }
    // Sync the exact research balance you have now, even when an old saved
    // lifetime value (including the old 9Qa cap) was higher.
    try {
      const hasBal = typeof s.researchBig !== 'undefined' || s.data?.currency?.research !== undefined;
      if (hasBal) {
        researchBig = big(typeof s.researchBig !== 'undefined' ? s.researchBig : s.data.currency.research);
      }
    } catch { /* keep the lifetime career total */ }
    const out = (b) => {
      const safe = b.toBigIntSafe();
      return Big.compare(b, Big.from(safe)) === 0 ? Number(safe) : b.toString();
    };
    const prestige = typeof s.prestigeLevel === 'number'
      ? s.prestigeLevel
      : (Number(s.data?.prestige?.level) || 0);
    return {
      cash: out(cashBig),
      research: out(researchBig),
      prestige: Math.max(0, Math.floor(Number(prestige) || 0))
    };
  }

  /**
   * Sync the account: legacy profile totals and the validated prestige level,
   * then flush any runs that are waiting to upload. Fails soft offline.
   */
  async syncAccountProgress() {
    const online = this.online;
    if (!online?.account?.token || typeof online.syncAccount !== 'function') return null;
    const progress = this.accountProgress();
    try {
      const p = online.syncPrestige?.(progress.prestige);
      if (p && typeof p.catch === 'function') p.catch(() => null);
    } catch { /* the validated prestige check is optional */ }
    try {
      const q = online.flushRunQueue?.();
      if (q && typeof q.catch === 'function') q.catch(() => null);
    } catch { /* queued runs retry on the next online event */ }
    try {
      return await online.syncAccount(progress);
    } catch {
      return null;
    }
  }

  startScenario(id) {
    const sc = SCENARIOS.find((s) => s.id === id);
    if (sc) this.startMatch({ mode: sc.mode, scenarioId: id });
  }

  restoreRaidLayout() {
    const layout = this.save.data.raidLayout;
    if (!layout) return;
    let count = 0;
    for (const saved of layout.rooms || []) {
      const room = this.world.rooms.find((r) => r.name === saved.name);
      if (!room) continue;
      room.owner = 'bot';
      room.ownerIsPlayer = false;
      if (ROOM_TRAITS[saved.trait]) room.trait = saved.trait;
      if (saved.door?.level) room.door.level = Math.max(1, saved.door.level);
      this.world.refreshDoor(room);
      room.door.hp = room.door.maxHp;
      const wantExp = Math.max(saved.expanded ? 1 : 0, Math.min(MAX_EXPANSIONS, Number(saved.expandLevel) || 0));
      for (let i = 0; i < wantExp; i++) this.expandRoom(room, true);
      for (const st of saved.structures || []) {
        const slot = room.slots[st.slot];
        if (!slot || slot.structure) continue;
        const s = new Structure(this, room, st.kind, slot, st.level || 1);
        // Taps find the structure through this reference, so set it on restored models too.
        s.group.userData.structure = s;
        s.built = st.built !== false;
        s.buildProgress = s.def.buildTime;
        if (s.built) { s.group.scale.setScalar(1); s.group.position.y = 0; }
        count++;
      }
    }
    if (count) this.ui.toast(`Raid: ${count} structures stand in your way.`, 'bad');
  }

  spawnBots(count) {
    // Use different survivor models for the AI so every survivor in the dorm is distinct.
    const used = new Set([
      this.survivorDef?.id,
      ...(this.coopPlayers || []).map((p) => p.def?.id)
    ].filter(Boolean));
    const team = aiSurvivorTeam();
    const pool = team.filter((s) => !used.has(s.id));
    const list = pool.length ? pool : team;
    const count2 = Math.min(count, list.length);
    for (let i = 0; i < count2; i++) {
      const def = list[i % list.length];
      const personality = PERSONALITY_LIST[(i + (this.mode === 'monster' ? 1 : 0)) % PERSONALITY_LIST.length];
      const base = this.world.survivorSpawns[i % this.world.survivorSpawns.length];
      const spawn = this.world.nearestOpen(base.x + (Math.random() - 0.5) * 2, base.z + (Math.random() - 0.5) * 2);
      const bot = new SurvivorAI(this, def, spawn, personality);
      this.aiSurvivors.push(bot);
      this.tempObjects.push(bot.mesh);
    }
  }

  cleanup() {
    if (this.chapter6) {
      try { this.chapter6.dispose(); } catch { /* visual only */ }
      this.chapter6 = null;
    }
    // Story Mode ends on leaving the match: progress is saved, not reset.
    if (this.story) {
      if (this.save?.data?.story) this.save.save?.();
      this.story = null;
    }
    this.expedition = null;
    this.bossRush = null;
    this.expMods = {};
    this.expRunMods = {};
    this.expModeKey = null;
    this._expSecretRooms = [];
    this.ui?.hideExpansionModal?.();
    this.cancelBuild();
    this.hideRangeCircle();
    this.arrangeMode = false;
    this.arrangeSelected = null;
    this.monsterIntel = null;
    this.blood = 0;
    this.ui?.showArrange?.(false);
    // Geometry and materials are shared caches, so only detach the objects.
    for (const obj of this.tempObjects) {
      obj.removeFromParent?.();
    }
    this.tempObjects = [];
    for (const s of this.structures || []) s.group?.removeFromParent();
    this.structures = [];
    this.monsters = [];
    this.corpses = [];
    this.aiSurvivors = [];
    this.player = null;
    this.monsterPlayer = null;
    this.playerRoom = null;
    this.selectedStructure = null;
    this.endless = false;
    this.horde = false;
    this.gladiator = null;
    this.hordeKills = 0;
    this.hordeBossKills = 0;
    this.hordePrep = false;
    this._hordeStuck = new Map();
    this.raid = false;
    this.daily = null;
    this.weekly = null;
    this.runToken = null;
    this._matchGen = (this._matchGen || 0) + 1;
    this.scenario = null;
    this.bannedBuilds = new Set();
    this.pendingMutation = false;
    this.mutator = null;
    this.menuScene?.stop();
    this._clearFloats();
    this.effects?.clearFloorDecals?.();
    this._clearFloats();
    this._damageFlash = 0;
    this.hitStop = 0;
    this.nightIntro = 0;
    this._sleepCashAcc = 0;
    this.camFx.kick = 0;
    this.camFx.prevX = null;
    this.camFx.prevZ = null;
    this.postfx?.setAtmosphere({ damage: 0, lowHealth: 0, monster: 0 });
    this.postfx?.setThemeGrade('classic');
    this.contactShadows?.clear();
    if (this.guestView) { this.guestView.stop(); this.guestView = null; }
    this.coopGuest = false;
    this.coop = false;
    this.coopPlayers = [];
    this.lastCoopReward = null;
    this.wayneDiamondUnlocked = false;
    this.tutorial?.stop();
    this.ui?.hideMutation();
    if (this.world) {
      this.world.dispose();
      this.world = null;
    }
    this.scene.fog = null;
    this.ui?.hideAllOverlays();
    this.ui?.showHud(false);
    this.audio.stopAmbient();
    // The music playlist keeps playing through menus, matches and results.
    if (this._endTimer) { clearTimeout(this._endTimer); this._endTimer = null; }
  }

  quitMatch(silent = false) {
    if (this.gladiator) this._saveGladiatorProgress();
    if (this.save?.data) {
      // Story runs keep their saved base so CONTINUE restores it after leaving the match.
      if (this._storyRunEligible()) this._saveStoryRun(true);
      this.save.data.continueRun = null;
      if (this.save.data.story) this.save.data.story.current = this.save.data.story.current || null;
      this.save.save();
    }
    this.syncAccountProgress?.();
    if (this.state === 'playing' || this.state === 'ending' || this.coopGuest) {
      const raw = (typeof this._runResearchBig === 'function' ? this._runResearchBig() : toBig(this.resources?.research ?? 0)).floor();
      const banked = this.bankRunResearch();
      const keptAcademy = this.keepAcademyBase();
      if (raw.sign > 0 && banked > 0) this.ui?.toast?.(`+${banked} research banked.`, 'good');
      if (keptAcademy > 0) this.ui?.toast?.(`+${keptAcademy} Academy levels kept as permanent base.`, 'good');
    }
    if (this.online?.inRoom && (this.online.isHost || this.coopGuest)) this.online.leaveRoom();
    this.coop = false;
    this.state = 'menu';
    this.paused = false;
    this.cleanup();
    if (silent) this.ui.showMenu();
    else this.ui.showMenu();
    this.audio.stopAmbient();
    this.audio.playMusic('menu', { fade: 1.4 });
  }

  /** Secret Chapter 6: start or replay the hunt as one of the four playable hunters. */
  startChapter6(heroId = 'wayne') {
    const id = CHAPTER6_HERO_ORDER.includes(heroId) ? heroId : 'wayne';
    this.startMatch({ mode: 'chapter6', heroId: id, mapId: 'blackwood' });
    return Boolean(this.chapter6);
  }

  rematch() {
    if (this.coopGuest || !this.matchOpts) { this.quitMatch(true); return; }
    if (this.online?.inRoom && this.online.isHost) this.online.leaveRoom();
    this.matchOpts = { ...this.matchOpts, coop: false };
    this.startMatch(this.matchOpts);
  }

  setPaused(paused) {
    if (this.state !== 'playing' || this.arrangeMode) return;
    this.paused = paused;
    this.ui.showPause(paused);
    if (paused) {
      this.audio.suspend(); this.audio.pauseMusic();
      this._saveRunState(true);
    } else { this.audio.resumeCtx(); this.audio.resumeMusic(); }
  }

  /* ---------------------- pause + rearrange room ---------------------- */
  /** Pause the game and let the player move built structures between free slots. */
  startArrange() {
    if (this.state !== 'playing' || this.mode !== 'solo' || !this.playerRoom || this.coopGuest) return;
    this.cancelBuild();
    this.closeStructure?.();
    this.ui.buildPanel?.classList.add('hidden');
    this.paused = true;
    this.arrangeMode = true;
    this.arrangeSelected = null;
    this.ui.showPause(false);
    this.ui.showArrange?.(true);
    this.showBuildMarkers();
    this.audio.suspend?.();
    this.audio.pauseMusic?.();
    this.ui.toast('Paused. Tap a structure in your room, then tap a glowing slot.', 'good');
  }

  stopArrange() {
    if (!this.arrangeMode) return;
    this.arrangeMode = false;
    this.arrangeSelected = null;
    this.clearBuildMarkers();
    this.ui.showArrange?.(false);
    this.paused = false;
    this.audio.resumeCtx?.();
    this.audio.resumeMusic?.();
    this.audio.play('click');
  }

  /** Move a built structure of the player room to a free slot. */
  moveStructureToSlot(struct, slot) {
    if (!struct || !slot || !struct.room || struct.room !== this.playerRoom) return false;
    if (struct.dead || !struct.built || slot.structure) return false;
    const from = struct.slot;
    if (from === slot) return false;
    if (from) from.structure = null;
    slot.structure = struct;
    struct.slot = slot;
    if (struct.group) struct.group.position.set(slot.x, 0, slot.z);
    this.arrangeSelected = null;
    this.clearBuildMarkers();
    this.audio.play('build', { volume: 0.6 });
    this.effects.spawnBurst(slot.x, 0.5, slot.z, '#e8a743', 8, 1.6);
    this.ui.toast(`${struct.def.name} moved. Tap another structure or DONE.`, 'good');
    return true;
  }

  _arrangeStructureAtRay() {
    const groups = this.playerRoom ? this.playerRoom.structures.filter((s) => !s.dead && s.group).map((s) => s.group) : [];
    const hits = this.raycaster.intersectObjects(groups, true);
    if (!hits.length) return null;
    let obj = hits[0].object;
    while (obj && !obj.userData.structure) obj = obj.parent;
    return obj?.userData?.structure || null;
  }

  _handleArrangeTap() {
    const struct = this._arrangeStructureAtRay();
    if (struct && struct.room === this.playerRoom && struct.built && !struct.dead) {
      this.arrangeSelected = struct;
      this.showBuildMarkers();
      this.audio.play('click');
      this.ui.toast(`${struct.def.name} picked up. Tap a glowing slot to move it.`);
      return;
    }
    if (this.arrangeSelected) {
      if (this.buildMarkers.length) {
        const hits = this.raycaster.intersectObjects(this.buildMarkers, false);
        if (hits.length) {
          const slot = hits[0].object.userData.slot;
          this.moveStructureToSlot(this.arrangeSelected, slot);
          return;
        }
      }
      // Tap on the room floor snaps to the nearest free slot.
      const room = this.playerRoom;
      const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const point = new THREE.Vector3();
      if (room && this.raycaster.ray.intersectPlane(floor, point)
        && point.x > room.minX && point.x < room.maxX && point.z > room.minZ && point.z < room.maxZ) {
        let best = null, bd = 1e9;
        for (const s of room.slots) {
          if (s.structure) continue;
          const d = dist(s.x, s.z, point.x, point.z);
          if (d < bd) { bd = d; best = s; }
        }
        if (best) { this.moveStructureToSlot(this.arrangeSelected, best); return; }
      }
      this.arrangeSelected = null;
      this.clearBuildMarkers();
      this.ui.toast('Move cancelled.');
    }
  }

  /* ============================== actions ============================== */
  uiAction(action) {
    if (action === 'pointer') { this.audio.resume(); return; }
    if (this.editingControls) return;
    if (action === 'fullscreen') { this.toggleFullscreen(); return; }
    if (this.state !== 'playing') return;
    if (action === 'pause') {
      if (this.ui?.currentScreen === 'info-screen') { this.ui.hideInfo?.(); return; }
      if (this.story?.storyPaused) return;
      if (this.pendingMutation) { this.closeMutation(); return; }
      if (this.arrangeMode) { this.stopArrange(); return; }
      this.setPaused(!this.paused);
      return;
    }
    if (action === 'doneArrange') { this.stopArrange(); return; }
    if (this.paused) return;

    // Chapter 6 has no building, hiding or door locks: it is a pure hunt mode.
    if (this.chapter6 && ['build', 'evolve', 'hide', 'repairDoor', 'lockDoor'].includes(action)) return;
    switch (action) {
      case 'interact': this.interact(); break;
      case 'attack':
        if (this.mode === 'solo') {
          this.player?.attack();
          if (this.coopGuest) this.coopCommand('attack');
        } else this.monsterPlayer?.playerAttack();
        break;
      case 'build': this.openBuild(); break;
      case 'evolve': this.openMutation(); break;
      case 'hide': this.toggleHide(); break;
      case 'repairDoor': this.repairDoor(); break;
      case 'lockDoor': this.toggleDoorLock(); break;
      default:
        if (action.startsWith('ability:')) {
          const idx = Number(action.split(':')[1]);
          if (this.chapter6) {
            this.chapter6.useSpecial();
          } else if (this.mode === 'solo') {
            const name = this.survivorAbilities()[idx];
            if (name) this.useSurvivorAbility(name);
          } else {
            const name = this.monsterAbilities()[idx];
            if (name) this.useMonsterAbility(name);
          }
        }
        break;
    }
  }

  toggleFullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else el.requestFullscreen?.().catch(() => {});
  }

  /** Abilities for the player monster: base abilities plus tier 2 mutation unlocks. */
  monsterAbilities() {
    const list = [...(this.monsterDef?.abilities || [])];
    const m = this.monsterPlayer;
    if (m?.hasMimic) list.push('disguise');
    if (m?.hasInfiltrator) list.push('clones');
    return list;
  }

  /** Survivor abilities: skill tree, owned shop abilities and unlocked mythic abilities. */
  survivorAbilities() {
    if (this.story?.isWayne) return ['guardian', 'convert'];
    const list = SKILL_ABILITY_IDS.filter((id) => this.skillLevel(id) > 0);
    for (const id of SHOP_ABILITY_IDS) {
      const item = SURVIVOR_ABILITY_INFO[id]?.shopItem;
      if (item && this.save?.shopOwned?.(item)) list.push(id);
    }
    for (const id of MYTHIC_ABILITY_IDS) {
      const info = SURVIVOR_ABILITY_INFO[id];
      if (info && prestigeLevel(this.save) >= (info.prestigeReq || 99)) list.push(id);
    }
    return list;
  }

  /** Effective cooldown after permanent prestige mastery. */
  abilityCooldown(name) {
    const info = SURVIVOR_ABILITY_INFO[name];
    if (!info) return 0;
    return Math.max(0.1, (Number(info.cooldown) || 0) * prestigeCooldownMult(this.save, name));
  }

  /** Steal the nearest NPC-owned room and throw its NPCs out into the hall. */
  stealRoom() {
    const p = this.player;
    const w = this.world;
    if (!p || !w || this.mode !== 'solo') return false;
    const here = w.roomAt(p.x, p.z);
    let target = here && here.owner && here.owner !== 'player' && !here.ownerDead ? here : null;
    if (!target) {
      let bd = 9;
      for (const r of w.rooms) {
        if (!r.owner || r.owner === 'player' || r.ownerDead) continue;
        const d = dist(p.x, p.z, r.center.x, r.center.z);
        if (d < bd) { bd = d; target = r; }
      }
    }
    if (!target) {
      this.ui?.toast?.('No NPC room nearby to steal. Stand in or near an NPC room.', 'bad');
      return false;
    }
    const oldOwner = target.ai;
    const oldName = oldOwner?.name || 'the NPC';
    const door = target.door;
    const out = w.nearestOpen(door.approachX ?? door.x, door.approachZ ?? door.z);
    let thrown = 0;
    for (const b of this.aiSurvivors || []) {
      if (!b || !b.alive) continue;
      const inside = target.contains?.(b.x, b.z) || b.room === target || (oldOwner && b === oldOwner);
      if (!inside) continue;
      b.x = out.x + (Math.random() - 0.5) * 0.9;
      b.z = out.z + (Math.random() - 0.5) * 0.9;
      b.mesh?.position?.set(b.x, 0, b.z);
      b.room = null;
      if (b.homeRoom === target) b.homeRoom = null;
      thrown++;
    }
    target.ai = null;
    target.owner = 'player';
    target.ownerIsPlayer = true;
    target.ownerDead = false;
    target.door.broken = false;
    target.door.locked = false;
    w.refreshDoor(target);
    target.door.hp = target.door.maxHp;
    if (target.door.leaf) { target.door.leaf.rotation.set(0, 0, 0); target.door.leaf.position.y = 0; }
    for (const other of w.rooms) {
      if (other !== target && other.owner === 'player' && roomsTouchWalls(other, target)) w.addAdjoiningDoor?.(other, target);
    }
    if (this.wayneDiamondUnlocked) this.applyWayneDiamond?.(target);
    else if (this.hasActiveDiamondSwitch?.()) this.refreshDiamondDoors?.();
    if (here === target || !this.playerRoom) { this.playerRoom = target; p.room = target; }
    this.syncPlayerRoom?.();
    this.effects?.spawnBurst?.(target.center.x, 1.2, target.center.z, '#e8a743', 18, 2.6);
    this.audio?.play?.('cash');
    this.ui?.toast?.(`Stole ${target.name} from ${oldName}. ${thrown} NPC${thrown === 1 ? '' : 's'} thrown into the hall.`, 'good');
    return true;
  }

  useSurvivorAbility(name) {
    if (this.mode !== 'solo' || this.coopGuest || !this.player?.alive) return false;
    const info = SURVIVOR_ABILITY_INFO[name];
    if (!info) return false;
    const isShop = Boolean(info.shopItem);
    const isMythic = Boolean(info.mythic);
    const storyWayneAbility = Boolean(info.storyOnly) && Boolean(this.story?.isWayne);
    const lvl = isMythic
      ? (prestigeLevel(this.save) >= (info.prestigeReq || 1) ? 1 : 0)
      : isShop ? (this.save?.shopOwned?.(info.shopItem) ? 1 : 0) : this.skillLevel(info.skill);
    if (lvl <= 0 && !storyWayneAbility) return false;
    if (info.storyOnly && !storyWayneAbility) return false;
    const now = this.time || 0;
    this.survivorAbilityCd = this.survivorAbilityCd || {};
    if ((this.survivorAbilityCd[name] || 0) > now) {
      this.ui.toast(`${info.name} is not ready`, 'bad');
      return false;
    }
    const p = this.player;
    // Store abilities get the +10% store-item buff per prestige; mastery upgrades stack on top.
    const shopBuff = isShop ? (this.save?.prestigeShopMult?.() ?? prestigeShopMult(this.save)) : 1;
    const durMult = prestigeDurationMult(this.save, name) * shopBuff;
    const powMult = durMult;
    let cdMult = Math.max(0.15, prestigeCooldownMult(this.save, name) / shopBuff);
    if (name === 'convert') {
      cdMult *= Math.max(0.25, 1 - (modsForGame(this).convertCooldown || 0));
      cdMult *= Math.pow(0.8, Math.max(0, this.story?.wayneUpgrades?.convertCd || 0));
    }
    let ok = true;
    if (name === 'adrenaline') {
      const dur = (6 + (lvl - 1) * 0.5) * durMult;
      p.adrenalineUntil = now + dur;
    } else if (name === 'fieldMedic') {
      p.heal((30 + (lvl - 1) * 8) * powMult);
    } else if (name === 'flashbang') {
      const radius = (5 + (lvl - 1) * 0.5) * (0.9 + 0.1 * powMult);
      const dur = (2.5 + (lvl - 1) * 0.25) * durMult;
      for (const m of this.monsters || []) {
        if (!m.alive || dist(m.x, m.z, p.x, p.z) > radius) continue;
        m.stunUntil = Math.max(m.stunUntil || 0, now + dur);
        m.applySlow?.(0.9, dur);
      }
      this.effects?.spawnBurst?.(p.x, 1.1, p.z, '#e8fbff', 18, radius);
    } else if (name === 'vanish') {
      p.invisibleUntil = now + 10 * durMult;
      p.hidden = false;
      this.effects?.spawnBurst?.(p.x, 1.1, p.z, '#9fe8ff', 18, 2.4);
      this.ui?.toast?.(`You vanish for ${Math.round(10 * durMult)}s. Monsters cannot see or hear you.`, 'good');
    } else if (name === 'undying') {
      p.invincibleUntil = now + 8 * durMult;
      this.effects?.spawnBurst?.(p.x, 1.1, p.z, '#ffd76a', 18, 2.4);
      this.ui?.toast?.(`Immortality: no damage for ${Math.round(8 * durMult)}s.`, 'good');
    } else if (name === 'evict') {
      ok = this.stealRoom();
    } else if (name === 'blink') {
      const distance = 9 * powMult;
      const tx = p.x + Math.sin(p.facing || 0) * distance;
      const tz = p.z + Math.cos(p.facing || 0) * distance;
      const spot = this.world?.nearestOpen ? this.world.nearestOpen(tx, tz) : { x: tx, z: tz };
      this.effects?.spawnBurst?.(p.x, 1, p.z, '#b69cff', 14, 1.8);
      p.x = spot.x; p.z = spot.z;
      p.mesh?.position?.set(spot.x, 0, spot.z);
      this.syncPlayerRoom?.();
      this.effects?.spawnBurst?.(spot.x, 1, spot.z, '#b69cff', 14, 1.8);
      this.ui?.toast?.('Blink!', 'good');
    } else if (name === 'shockwave') {
      const radius = 6.5 * (0.9 + 0.1 * powMult);
      const dmg = (45 + (this.night || 1) * 10) * powMult;
      const stun = 2.5 * durMult;
      let hit = 0;
      for (const m of this.monsters || []) {
        if (!m.alive || dist(m.x, m.z, p.x, p.z) > radius) continue;
        m.takeDamage?.(dmg, 'ability');
        m.stunUntil = Math.max(m.stunUntil || 0, now + stun);
        m.applySlow?.(0.5, stun);
        hit++;
      }
      this.effects?.spawnBurst?.(p.x, 1.1, p.z, '#ffcf7a', 22, radius);
      this.ui?.toast?.(hit ? `Shockwave hit ${hit} monster${hit === 1 ? '' : 's'}.` : 'Shockwave: no monsters in range.', hit ? 'good' : '');
    } else if (name === 'berserk') {
      const dur = 12 * durMult;
      p.berserkUntil = now + dur;
      this.effects?.spawnBurst?.(p.x, 1.1, p.z, '#ff6b5c', 16, 2.2);
      this.ui?.toast?.(`Berserk: double damage for ${Math.round(dur)}s.`, 'good');
    } else if (name === 'timeFreeze') {
      const dur = 6 * durMult;
      let hit = 0;
      for (const m of this.monsters || []) {
        if (!m.alive) continue;
        m.applySlow?.(0.85, dur);
        hit++;
      }
      this.effects?.spawnBurst?.(p.x, 1.2, p.z, '#9fd8ff', 22, 7);
      this.ui?.toast?.(hit ? `Time Freeze slowed ${hit} monster${hit === 1 ? '' : 's'} for ${Math.round(dur)}s.` : 'Time Freeze: no monsters awake.', hit ? 'good' : '');
    } else if (name === 'repairSurge') {
      const healAmt = 60 * powMult;
      p.heal?.(healAmt);
      let fixed = 0;
      for (const room of this.world?.rooms || []) {
        if (room.owner !== 'player') continue;
        for (const s of room.structures || []) {
          if (s && !s.dead) { s.hp = s.maxHp; fixed++; }
        }
        const d = room.door;
        if (d && !d.diamond) {
          if (d.broken) { this.world.repairDoor?.(room, d.maxHp); fixed++; }
          else if (d.hp < d.maxHp) { d.hp = d.maxHp; this.world._doorVisual?.(room); fixed++; }
        }
      }
      this.effects?.spawnBurst?.(p.x, 1.1, p.z, '#8fd6ff', 18, 2.4);
      this.ui?.toast?.(`Repair Surge: healed ${Math.round(healAmt)} and repaired ${fixed} item${fixed === 1 ? '' : 's'}.`, 'good');
    } else if (name === 'payday') {
      const cash = Math.round((250 + (this.night || 1) * 100) * powMult);
      const scrap = Math.round((80 + (this.night || 1) * 30) * powMult);
      this.addResource('cash', cash);
      this.addResource('scrap', scrap);
      this.audio?.play?.('cash');
      this.ui?.toast?.(`Payday: +${cash} cash, +${scrap} scrap.`, 'good');
    } else if (name === 'scavenger') {
      let total = 0, count = 0;
      for (const s of this.world?.scrap || []) {
        if (s.taken) continue;
        s.taken = true;
        if (s.mesh) s.mesh.visible = false;
        const amount = Math.round(Number(s.amount) || 0);
        total += amount; count++;
        this.effects?.spawnBurst?.(s.x, 0.4, s.z, '#d8c68a', 5, 1.2);
      }
      total = Math.round(total * powMult);
      if (total > 0) this.addResource('scrap', total);
      this.ui?.toast?.(count ? `Scavenger collected ${count} pile${count === 1 ? '' : 's'}: +${total} scrap.` : 'Scavenger: no scrap piles left.', count ? 'good' : '');
    } else if (name === 'mythicSoulNova') {
      const radius = 18;
      const dmg = (400 + (this.night || 1) * 150) * powMult;
      const stun = 4 * durMult;
      let hit = 0;
      for (const m of this.monsters || []) {
        if (!m.alive || dist(m.x, m.z, p.x, p.z) > radius) continue;
        m.takeDamage?.(dmg, 'ability');
        m.stunUntil = Math.max(m.stunUntil || 0, now + stun);
        m.applySlow?.(0.8, stun);
        hit++;
      }
      const heal = (p.maxHp || 100) * 0.35;
      p.heal?.(heal);
      this.effects?.spawnBurst?.(p.x, 1.2, p.z, '#8fe8ff', 34, radius);
      this.effects?.spawnBurst?.(p.x, 1.4, p.z, '#ffffff', 20, 4);
      this.ui?.toast?.(`Soul Nova: ${dmg.toFixed(0)} damage to ${hit} monster${hit === 1 ? '' : 's'} and +${Math.round(heal)} health.`, 'good');
    } else if (name === 'mythicChronoDominion') {
      const stun = 6 * durMult;
      const slowDur = 10 * durMult;
      let hit = 0;
      for (const m of this.monsters || []) {
        if (!m.alive) continue;
        m.stunUntil = Math.max(m.stunUntil || 0, now + stun);
        m.applySlow?.(0.98, slowDur);
        hit++;
      }
      const cut = 15 * powMult;
      for (const k of Object.keys(this.survivorAbilityCd)) {
        if (k === name) continue;
        this.survivorAbilityCd[k] = Math.max(now, (this.survivorAbilityCd[k] || 0) - cut);
      }
      this.effects?.spawnBurst?.(p.x, 1.3, p.z, '#b8a0ff', 32, 9);
      this.ui?.toast?.(`Chrono Dominion stopped ${hit} monster${hit === 1 ? '' : 's'} for ${Math.round(stun)}s and cut other cooldowns by ${Math.round(cut)}s.`, 'good');
    } else if (name === 'mythicBloodAscension') {
      const dur = 15 * durMult;
      const inv = 5 * durMult;
      p.ascensionUntil = now + dur;
      p.ascensionMult = 4;
      p.invincibleUntil = Math.max(p.invincibleUntil || 0, now + inv);
      this.effects?.spawnBurst?.(p.x, 1.2, p.z, '#ff4a4a', 26, 3.2);
      this.effects?.spawnBurst?.(p.x, 0.8, p.z, '#ffd76a', 16, 1.8);
      this.ui?.toast?.(`Blood Ascension: 4× damage for ${Math.round(dur)}s and invulnerable for ${Math.round(inv)}s.`, 'good');
    } else if (name === 'mythicAbyssalCollapse') {
      const radius = 22;
      const dmg = (600 + (this.night || 1) * 200) * powMult;
      const stun = 4 * durMult;
      let hit = 0;
      for (const m of this.monsters || []) {
        if (!m.alive) continue;
        const dx = p.x - m.x, dz = p.z - m.z;
        const d = Math.hypot(dx, dz);
        if (d > radius) continue;
        if (d > 1.5) {
          const pull = Math.min(d - 1.2, 6);
          m.x += (dx / d) * pull;
          m.z += (dz / d) * pull;
          m.mesh?.position?.set(m.x, m.mesh.position.y || 0, m.z);
        }
        m.takeDamage?.(dmg, 'ability');
        m.stunUntil = Math.max(m.stunUntil || 0, now + stun);
        m.applyMark?.(1, 0.6, now + 10 * durMult);
        hit++;
      }
      this.effects?.spawnBurst?.(p.x, 1.2, p.z, '#7a5aff', 36, radius);
      this.ui?.toast?.(`Abyssal Collapse crushed ${hit} monster${hit === 1 ? '' : 's'} for ${dmg.toFixed(0)} damage and marked them.`, 'good');
    } else if (name === 'mythicGenesisMiracle') {
      const dmg = (800 + (this.night || 1) * 300) * powMult;
      const stun = 5 * durMult;
      if (p.maxHp) p.hp = p.maxHp;
      p.invincibleUntil = Math.max(p.invincibleUntil || 0, now + 6 * durMult);
      p.secondWindUses = (p.secondWindUses || 0) + 1;
      let fixed = 0;
      for (const room of this.world?.rooms || []) {
        if (room.owner !== 'player') continue;
        for (const s of room.structures || []) {
          if (s && !s.dead) { s.hp = s.maxHp; fixed++; }
        }
        const d = room.door;
        if (d && !d.diamond) {
          if (d.broken) { this.world.repairDoor?.(room, d.maxHp); fixed++; }
          else if (d.hp < d.maxHp) { d.hp = d.maxHp; this.world._doorVisual?.(room); fixed++; }
        }
      }
      let hit = 0;
      for (const m of this.monsters || []) {
        if (!m.alive) continue;
        m.takeDamage?.(dmg, 'ability');
        m.stunUntil = Math.max(m.stunUntil || 0, now + stun);
        m.applyBurn?.(dmg * 0.25, 4);
        hit++;
      }
      this.effects?.spawnBurst?.(p.x, 1.4, p.z, '#ffe07a', 40, 12);
      this.ui?.toast?.(`Genesis Miracle: full heal, repaired ${fixed} item${fixed === 1 ? '' : 's'}, and ${dmg.toFixed(0)} damage to ${hit} monster${hit === 1 ? '' : 's'}.`, 'good');
    } else if (name === 'guardian') {
      if ((this.story?.guardianCharges || 0) <= 0) {
        ok = false;
        this.ui?.toast?.('Jess has no Guardian charges left this night.', 'bad');
      } else {
        this.story.guardianCharges--;
        this.story.guardianUntil = now + 8;
        if (this.save?.data?.story?.wayne) this.save.data.story.wayne.guardianUses = (this.save.data.story.wayne.guardianUses || 0) + 1;
        this.effects?.spawnBurst?.(p.x, 1.4, p.z, '#ffd76a', 26, 3.6);
        this.effects?.spawnBurst?.(p.x, 0.9, p.z, '#8fe8ff', 16, 2.2);
        for (const n of this.story?.nodes || []) if (n.alive) this.effects?.spawnBurst?.(n.x, 1.2, n.z, '#ffd76a', 14, 2);
        this.audio?.play?.('win', { volume: 0.45 });
        this.audio?.play?.('click', { volume: 0.5 });
        this.shake?.(0.15);
        this.ui?.toast?.(`JESS GUARDIAN: Wayne and his nodes are immune for 8s. (${this.story.guardianCharges} charge${this.story.guardianCharges === 1 ? '' : 's'} left)`, 'good');
        this.caption('Jess raises her guardian light');
      }
    } else if (name === 'convert') {
      let target = null, bd = 9;
      for (const b of this.aiSurvivors || []) {
        if (!b || !b.alive) continue;
        const d = dist(b.x, b.z, p.x, p.z);
        if (d <= bd) { bd = d; target = b; }
      }
      if (!target) {
        ok = false;
        this.ui?.toast?.('No survivor NPC within 9 m to convert.', 'bad');
      } else {
        const expMods = modsForGame(this);
        const tier = (this.story.converted || 0) + (this.story.isCorruption ? Math.max(0, Math.round(expMods.convertTier || 0)) : 0);
        const pair = storyBossPair(Math.min(5, 1 + Math.floor(((this.night || 1) - 1) / 2)));
        let def;
        if (tier < 2) def = convertedZombieDef(target.def, 1 + tier * 0.45);
        else if (tier < 4) def = { ...pair.mini, id: `converted_${pair.mini.id}_${tier}`, name: `Converted ${pair.mini.name}` };
        else def = { ...pair.boss, id: `converted_${pair.boss.id}_${tier}`, name: `Cursed ${pair.boss.name}`, title: 'Cursed Conversion' };
        const x = target.x, z = target.z;
        target.alive = false;
        target._converted = true;
        if (target.mesh) target.mesh.visible = false;
        this.aiSurvivors = (this.aiSurvivors || []).filter((b) => b !== target);
        const m = new Monster(this, def, { x, z }, {
          zombie: tier < 2, boss: tier >= 4, mini: tier >= 2 && tier < 4, converted: true,
          convertedDef: target.def, night: this.night, waveTag: 0,
          hpMult: 1 + Math.max(0, expMods.allyHp || 0), damageMult: 1 + Math.max(0, expMods.allyDamage || 0), doorMult: 1
        });
        m.team = 'wayne';
        m.isWayneAlly = true;
        m.cursed = true;
        this.monsters.push(m);
        this.tempObjects.push(m.mesh);
        m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = false; });
        this.effects?.spawnBurst?.(x, 1.1, z, '#c98bff', 26, 3.2);
        this.effects?.spawnBurst?.(x, 0.5, z, '#8fe8ff', 14, 2.2);
        this.audio?.play?.('zombieTurn', { volume: 0.8 });
        this.shake?.(0.2);
        this.story.converted = tier + 1;
        if (this.save?.data?.story?.wayne) this.save.data.story.wayne.conversions = (this.save.data.story.wayne.conversions || 0) + 1;
        this.ui?.toast?.(`Converted ${target.name} into ${def.name}!`, 'good');
        this.caption(`${target.name} joins Wayne's army`);
      }
    }
    if (!ok) return false;
    if (this.save) {
      if (name === 'guardian') expansionEvent(this.save, 'guardianUse', {}, this, { skipSave: true });
      else expansionEvent(this.save, 'ability', { name }, this, { skipSave: true });
    }
    this.survivorAbilityCd[name] = now + Math.max(0.1, info.cooldown * cdMult);
    this.audio?.play?.('click', { volume: 0.4 });
    if (!isShop && !isMythic) this.ui?.toast?.(`${info.name} used.`, 'good');
    return true;
  }

  useMonsterAbility(name) {
    if (this.mode !== 'monster' || !this.monsterPlayer?.alive) return;
    const m = this.monsterPlayer;
    if (!ABILITIES[name]) return;
    if (m.disguised && name !== 'disguise') {
      // Monster actions are blocked while disguised: the disguise drops, the action does not fire.
      m.useAbility(name);
      return;
    }
    if (!m.useAbility(name)) {
      this.ui.toast(`${ABILITIES[name].name} is not ready`, 'bad');
    } else {
      this.tutorial?.event('ability');
    }
  }

  /* ------------------------- monster blood ------------------------- */
  /** Blood for the player monster or for Wayne in his own campaign. Survivors give a lot. */
  addBlood(amount, loud = true) {
    if ((this.mode !== 'monster' && !this.story?.isWayne) || !amount) return 0;
    const gain = Math.max(0, Math.round(amount));
    if (!gain) return 0;
    this.blood = (this.blood || 0) + gain;
    this.matchStats.blood = (this.matchStats.blood || 0) + gain;
    if (loud) this.ui.toast(`+${gain} blood`, 'good');
    return gain;
  }

  /** Called when a structure is destroyed. Smashing it as the player monster gives blood. */
  onStructureDestroyed(struct, attacker = null) {
    if (struct?.kind === 'diamondSwitch') this.refreshDiamondDoors?.();
    if ((this.mode !== 'monster' && !this.story?.isWayne) || !attacker) return;
    if (!(attacker.isPlayer || attacker.cloneOwner?.isPlayer)) return;
    this.addBlood(attacker.isClone ? Math.round(BLOOD_REWARD.structure * 0.5) : BLOOD_REWARD.structure);
  }

  /* --------------------- monster defence learning --------------------- */
  intelEntry(room) {
    if (!this.monsterIntel) this.monsterIntel = { rooms: {} };
    const key = room?.id || room?.name || 'room';
    return this.monsterIntel.rooms[key] || (this.monsterIntel.rooms[key] = {
      attempts: 0, breaks: 0, fails: 0, hurts: 0, threat: 0, smash: 0, seen: {}
    });
  }

  /** Record what the monsters learned about a room. First time events tell the player. */
  noteMonsterIntel(room, kind, amount = 1) {
    if (!room || this.mode !== 'solo') return null;
    const e = this.intelEntry(room);
    if (kind === 'hurt') {
      e.hurts += 1;
      e.threat = Math.min(24, e.threat + Math.min(3, 0.8 + amount / 40));
    } else if (kind === 'fail') {
      e.fails += 1;
      e.threat = Math.min(24, e.threat + 3);
    } else if (kind === 'break') {
      e.breaks += 1;
      e.threat = Math.max(0, e.threat - 2);
    } else if (kind === 'smash') {
      e.smash += amount;
      e.threat = Math.max(0, e.threat - 1.5);
    }
    if (!e.seen[kind]) {
      e.seen[kind] = true;
      if (this.time - (this._intelToastAt ?? -99) > 5) {
        this._intelToastAt = this.time;
        const msg = {
          hurt: `Monsters learned that ${room.name} is defended.`,
          fail: `Monsters will think twice about ${room.name}.`,
          break: `Monsters remember the way into ${room.name}.`,
          smash: `A monster is breaking defences in ${room.name}.`
        }[kind];
        if (msg) this.ui.toast(msg, 'bad');
      }
    }
    return e;
  }

  /** Guest sends a discrete action to the host. */
  coopCommand(act, data = {}) {
    if (!this.coopGuest) return;
    this.online?.sendCommand({ act, ...data }).catch((err) => {
      this.ui.toast(err.message || 'The host did not get that action.', 'bad');
    });
  }

  interact() {
    if (this.coopGuest) { this.coopCommand('interact'); return; }
    if (this.chapter6) { this.chapter6.interact(); return; }
    const p = this.player;
    if (!p || !p.alive) return;
    if (p.sleeping) { p.wake(); this.ui.toast('You get up.'); return; }
    if (p.hidden) { p.toggleHide(); return; }

    // scrap first
    const scrap = this.world.scrap.find((s) => !s.taken && dist(s.x, s.z, p.x, p.z) < 2.1);
    if (scrap) {
      const bonus = p.def.role === 'Scavenger' ? 1 + 0.25 * charMultFor(this, 'ivo') : 1;
      const amount = Math.round(scrap.amount * bonus);
      this.addResource('scrap', amount);
      scrap.taken = true;
      scrap.mesh.visible = false;
      this.matchStats.scraps++;
      this.save.addStat('scraps');
      expansionEvent(this.save, 'scrap', {}, this, { skipSave: true });
      this.audio.play('collect');
      this.effects.spawnBurst(scrap.x, 0.4, scrap.z, '#d8c68a', 8, 1.6);
      this.ui.toast(`+${amount} scrap`, 'good');
      return;
    }

    const room = this.world.roomAt(p.x, p.z);
    if (room && !room.owner) {
      this.claimRoom(room, 'player');
      return;
    }
    if (room && room.owner === 'player') {
      if (this.gladiator) {
        if (this.useNearbyStation(p)) return;
        this.ui.toast('Stand near a station to use it, or step into the arena to fight.');
        return;
      }
      if (this.useNearbyStation(p)) return;
      const vent = room.structures.find((s) => s.kind === 'vent' && s.built && !s.dead && dist(s.slot.x, s.slot.z, p.x, p.z) < 2.3);
      if (vent) { this.useVent(vent); return; }
      const bed = room.structures.find((s) => s.kind === 'bed' && s.built && !s.dead);
      if (bed && dist(bed.slot.x, bed.slot.z, p.x, p.z) < 2.4) {
        if (this.phase === 'night' && this.monsters.some((m) => m.alive && dist(m.x, m.z, p.x, p.z) < 9)) {
          this.ui.toast('Not with a monster this close.', 'bad');
          return;
        }
        p.startSleep();
        this.ui.toast(`Sleeping. Cash: +${(bed.incomeAt() * this.resourceGainMult('cash')).toFixed(1)}/s`, 'good');
        return;
      }
      if (dist(room.door.x, room.door.z, p.x, p.z) < 2.6 && room.door.hp < room.door.maxHp) {
        this.repairDoor(room);
        return;
      }
      const touch = this.touchingClaimTarget(room);
      if (touch) { this.claimRoom(touch, 'player', false); return; }
      this.ui.toast('Nothing to use here. Build something with B.');
      return;
    }
    if (this.gladiator) {
      if (this.useNearbyStation(p)) return;
      this.ui.toast(this.world.isInArena(p.x, p.z) ? 'You are in the arena. Defeat every enemy.' : 'Stand near a station in your quarter to use it, or enter the arena through the iron gate.', '');
      return;
    }
    if (room && room.owner && room.owner !== 'player') {
      if (room.ownerDead && this.securityUnlocked()) {
        if (this.claimRoom(room, 'player')) return;
      }
      this.ui.toast('This room belongs to another survivor.');
      return;
    }
    this.ui.toast('Find a bedroom and press USE inside it.');
  }

  toggleHide() {
    const p = this.player;
    if (!p || !p.alive) return;
    const hidden = p.toggleHide();
    this.ui.toast(hidden ? 'Hidden. Monsters can still find you up close.' : 'You come out.', hidden ? 'good' : '');
    if (this.coopGuest) this.coopCommand('hide');
  }

  openBuild() {
    if (this.mode !== 'solo' || !this.player?.alive) return;
    if (!this.playerRoom) {
      this.ui.toast('Claim a bedroom first.', 'bad');
      return;
    }
    this.hideRangeCircle();
    this.ui.openBuild(this.playerRoom, this.pendingBuild);
  }

  /** True when a human player in this match uses this survivor. */
  hasPlayerSurvivor(id) {
    if (this.mode !== 'solo') return false;
    // In Wayne's campaign Shawn, Tiff and Jess fight beside him.
    if (this.story?.isWayne && ['shawn', 'tiff', 'jess'].includes(id)) return true;
    if (this.survivorDef?.id === id || this.player?.def?.id === id) return true;
    return Boolean((this.coopPlayers || []).some((p) => p.def?.id === id));
  }

  skillLevel(id) { return this.save?.skillLevel?.(id) || 0; }
  skillMult(id, perLevel) { return 1 + this.skillLevel(id) * perLevel; }
  achievementBuff(key) { return this.save?.achievementBuff?.(key) || 0; }

  /** The survivor whose permanent currency multiplier applies to this match. */
  currencySurvivorId() {
    if (this.mode && this.mode !== 'solo') return '';
    if (this.hasPlayerSurvivor('shawn')) return 'shawn';
    return this.survivorDef?.id || this.player?.def?.id || this.save?.data?.selected?.survivor || 'mara';
  }

  /** Multiplier breakdown for the HUD and profile (character x doublers). */
  currencyMultiplierBreakdown() {
    const b = multiplierBreakdown(this.save, this.currencySurvivorId());
    return { ...b, label: multiplierLabel(b.total) };
  }

  /**
   * Every currency gain goes through this one function. The stack is
   * multiplicative: character (Shawn x2) x permanent x2 doublers x prestige
   * money bonus (Prestige 6+) x story reward x skill/achievement bonuses.
   * Non-currency resources (ore, blood) only get the story reward.
   */
  resourceGainMult(key) {
    let mult = 1;
    const isCurrency = CURRENCY_RESOURCE_KEYS.includes(key);
    if (isCurrency) {
      let survivorId = '';
      if (typeof this.currencySurvivorId === 'function') survivorId = this.currencySurvivorId();
      else if (!this.mode || this.mode === 'solo') {
        survivorId = this.hasPlayerSurvivor?.('shawn') ? 'shawn' : (this.survivorDef?.id || this.player?.def?.id || this.save?.data?.selected?.survivor || 'mara');
      }
      if (survivorId) mult *= currencyMultiplier(this.save, survivorId, key);
      if (this.hasPlayerSurvivor?.('shawn')) mult *= charMultFor(this, 'shawn');
    }
    // Prestige 6+: cash, gold, electric and scrap gain +10% per extra prestige for everyone, including Wayne.
    if (['cash', 'gold', 'power', 'scrap'].includes(key)) mult *= moneyMultFor(this);
    // Story difficulty rewards: +20% (Novice) or +1000% (Hell, or Bram's Computer) to all stats, including gains.
    mult *= Math.max(1, Number(this.save?.storyStatMult?.() ?? 1) || 1);
    if (key === 'cash') mult *= (1 + (this.save?.skillLevel?.('industry') || 0) * 0.08) * (1 + (this.save?.achievementBuff?.('cash') || 0));
    else if (key === 'scrap') mult *= (1 + (this.save?.skillLevel?.('scavenging') || 0) * 0.08) * (1 + (this.save?.achievementBuff?.('scrap') || 0));
    else if (key === 'research') mult *= (1 + (this.save?.skillLevel?.('research') || 0) * 0.10) * (1 + (this.save?.achievementBuff?.('research') || 0));
    // Astra: permanent resource multipliers (Holy Overlord, Demon Overlord, kill scaling, ultimate forms).
    const a = this._astraMods?.() || null;
    if (a && a.resourceMult > 1) mult *= a.resourceMult;
    return Number.isFinite(mult) ? Math.min(mult, 1e100) : 1e100;
  }

  /** Aggregated permanent Astra modifiers for the active profile. */
  _astraMods() {
    try { return astraMods(this.save); } catch { return astraMods(null); }
  }

  /** Upload the profile after an Astra purchase when online. Fails soft offline. */
  syncAstraCloud() {
    try {
      const p = this.online?.uploadSave?.(this.save.data);
      if (p && typeof p.catch === 'function') p.catch(() => null);
      return p || null;
    } catch { return null; }
  }

  /** Lossless storage text for one run resource (HUD and API payloads). */
  _resText(key) {
    if (this.resources?.text) return this.resources.text(key);
    return String(this.resources?.[key] ?? 0);
  }

  /** Exact run research as a Big value. */
  _runResearchBig() {
    if (this.resources?.getBig) return this.resources.getBig('research');
    try { return Big.from(this.resources?.research ?? 0); } catch { return Big.zero; }
  }

  /** Tiff doubles all damage from the player's side in the shared room, plus permanent Astra damage. */
  playerDamageMult(room = null) {
    const inPlayerRoom = !room || !this.playerRoom || room === this.playerRoom;
    let mult = 1;
    if (inPlayerRoom && this.hasPlayerSurvivor?.('tiff')) mult = TIFF.damageMult * charMultFor(this, 'tiff');
    const a = typeof this._astraMods === 'function' ? this._astraMods() : null;
    if (inPlayerRoom && a && a.damageMult > 1) mult *= a.damageMult;
    return Number.isFinite(mult) ? Math.min(mult, 1e100) : 1e100;
  }

  /** Base damage for passive Astra strikes, scaled with the player's power. */
  _astraStrikeDamage() {
    const a = this._astraMods();
    const p = this.player;
    const base = Math.max(1, Number(p?.maxHp) || 100) * 10 * Math.max(1, a.damageMult || 1);
    return Number.isFinite(base) ? Math.max(1, Math.min(base, 1e100)) : 1e100;
  }

  /** True for any boss-class enemy. */
  _isBossMonster(m) {
    return Boolean(m && (m.isBoss || m.isMini || m.isSecretBoss || m.isStoryBoss));
  }

  /**
   * Battlefield-wide Astra strike. Normal enemies are annihilated when a form
   * ability is active; bosses take amplified damage.
   */
  astraFieldStrike(origin, baseDmg, source = 'ability', opts = {}) {
    const a = this._astraMods();
    const x = Number(origin?.x ?? this.player?.x ?? 0);
    const z = Number(origin?.z ?? this.player?.z ?? 0);
    const color = (a.ownedHeavenly || 0) >= (a.ownedDemonic || 0) ? '#ffe6a0' : '#ff4a26';
    let hits = 0;
    for (const m of [...(this.monsters || [])]) {
      if (!m || !m.alive || m.isStoryWayne || m.isNode || m.isClone) continue;
      const boss = this._isBossMonster(m);
      const dmg = Math.max(1, Number.isFinite(baseDmg) ? baseDmg : this._astraStrikeDamage());
      const annihilate = !boss && (opts.annihilate || a.contactKill || a.battlefieldAnnihilation);
      const amount = annihilate ? Math.max(m.hp || 0, dmg) + dmg : dmg * (boss ? 100 : 1);
      m.takeDamage(amount, source, origin || this.player || null);
      hits++;
      if (hits <= 8) this.effects?.spawnBurst?.(m.x, 1.2, m.z, color, 10, 2.4);
    }
    if (hits) {
      this.effects?.spawnBurst?.(x, 1.4, z, color, 24, 4.2);
      this.effects?.spawnBurst?.(x, 0.4, z, '#ffffff', 14, 3.4);
      this.audio?.play?.('ability', { volume: 0.35 });
    }
    return hits;
  }

  /** Every attack with an area/form ability releases explosions and chains. */
  applyAstraOnHit(target, dmg, from = null, source = 'player') {
    const a = this._astraMods();
    if (!a || !a.totalOwned) return;
    const x = Number(target?.x ?? from?.x ?? 0);
    const z = Number(target?.z ?? from?.z ?? 0);
    if (a.battlefieldAnnihilation) {
      this.astraFieldStrike(target || from, Math.max(1, Number(dmg) || 1) * 10, source);
      return;
    }
    if (!a.aoeOnHit || !(a.explosionRadius > 0)) return;
    const radius = a.explosionRadius;
    const mult = Math.min(a.explosionMult || 1, 1e12);
    const ed = Math.max(1, Math.min(1e100, (Number(dmg) || 1) * mult));
    const color = (a.ownedHeavenly || 0) >= (a.ownedDemonic || 0) ? '#ffe6a0' : '#ff5a22';
    let chain = 0;
    for (const m of [...(this.monsters || [])]) {
      if (!m || m === target || !m.alive || m.isStoryWayne || m.isNode || m.isClone) continue;
      if (dist(x, z, m.x, m.z) > radius) continue;
      m.takeDamage(ed, source, from || target || this.player || null);
      chain++;
      if (chain <= 6) this.effects?.spawnBurst?.(m.x, 1.2, m.z, color, 7, 2.0);
    }
    this.effects?.spawnBurst?.(x, 0.8, z, color, 12, radius * 0.35);
    this.effects?.spawnBurst?.(x, 0.3, z, '#ffffff', 6, radius * 0.25);
  }

  /** Infernal Dominion: turret hits explode and heal the player through lifesteal. */
  astraTurretStrike(target, dmg, room = null) {
    const a = this._astraMods();
    if (!a || !a.totalOwned) return;
    const inRoom = !room || !this.playerRoom || room === this.playerRoom;
    if (!inRoom) return;
    if (a.turretLifesteal > 0 && this.player?.alive && Number.isFinite(dmg)) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.min(this.player.maxHp, dmg * a.turretLifesteal));
      this.effects?.spawnBurst?.(this.player.x, 1.2, this.player.z, '#ff5a22', 4, 1.4);
    }
    if (a.aoeOnHit && a.explosionRadius > 0 && target && a.ownedDemonic > 0) this.applyAstraOnHit(target, dmg, { x: target.x, z: target.z }, 'turret');
  }

  /** Called for every enemy killed on the player's side. */
  _astraOnKill(monster) {
    if (!this.save?.data || this.mode === 'monster' || this.coopGuest) return;
    try {
      const res = recordAstraKill(this.save, { boss: this._isBossMonster(monster) });
      if (res.points && res.points.sign > 0) {
        this.save.markDirty?.();
        this.ui?.toast?.(`Soul Harvest: +${formatBig(res.points)} Astra Points.`, 'good');
        this.floatText?.(`+${formatBig(res.points)} AP`, monster?.x ?? this.player?.x ?? 0, monster?.z ?? this.player?.z ?? 0, 'gold', { y: 2.1, maxLife: 1.2 });
      }
      if (res.resourceMult > 1) {
        const boss = this._isBossMonster(monster);
        this.addResource('cash', (boss ? 500 : 40) * res.resourceMult);
        this.addResource('research', (boss ? 200 : 5) * res.resourceMult);
      }
    } catch { /* Astra rewards must never break a kill */ }
  }

  /** Passive permanent Astra effects: regeneration, creation, allies, contact kills, judgment, implosion. */
  updateAstra(dt) {
    const p = this.player;
    if (!p || !p.alive || this.mode === 'monster' || this.coopGuest) return;
    const a = this._astraMods();
    if (!a || !a.totalOwned) return;
    const color = a.ownedHeavenly >= a.ownedDemonic ? '#ffe6a0' : '#ff4a26';

    // Permanent regeneration from immortality / fortress abilities.
    if (a.regenFrac > 0) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * a.regenFrac * dt);

    // Infinite Creation / ultimate forms: permanent resource generation every second.
    for (const key of ['cash', 'scrap', 'power', 'gold', 'research']) {
      const rate = a.passiveResources[key] || 0;
      if (rate > 0) this.addResource(key, rate * dt);
    }

    // Lord of the Apocalypse: battlefield-wide demonic destruction on every attack is applied in applyAstraOnHit.
    // Army of the Damned: permanent demonic allies that fight and are always replenished.
    if (a.allies > 0) {
      if (!this.astraAllies) this.astraAllies = [];
      const count = Math.min(12, Math.max(0, Math.floor(a.allies)));
      while (this.astraAllies.length < count) {
        const i = this.astraAllies.length;
        const ang = (i / count) * Math.PI * 2;
        this.astraAllies.push({ x: p.x + Math.cos(ang) * 2, z: p.z + Math.sin(ang) * 2, cd: 0 });
      }
      if (this.astraAllies.length > count) this.astraAllies.length = count;
      const strike = this._astraStrikeDamage() * 0.5;
      this.astraAllies.forEach((ally, i) => {
        ally.cd = Math.max(0, (ally.cd || 0) - dt);
        let target = null, bd = Infinity;
        for (const m of this.monsters || []) {
          if (!m.alive || m.isNode || m.isStoryWayne || m.isClone) continue;
          const d = dist(ally.x, ally.z, m.x, m.z);
          if (d < 18 && d < bd) { bd = d; target = m; }
        }
        if (target) {
          if (bd > 1.6) {
            const dx = target.x - ally.x, dz = target.z - ally.z;
            const len = Math.hypot(dx, dz) || 1;
            const step = Math.min(bd - 1.4, 5 * dt);
            ally.x += (dx / len) * step; ally.z += (dz / len) * step;
          } else if (ally.cd <= 0) {
            ally.cd = 0.45;
            target.takeDamage(strike, 'ability', { x: ally.x, z: ally.z });
            this.effects?.tracer?.(ally.x, 1.1, ally.z, target.x, target.hitY ?? 1.2, target.z, color);
            this.effects?.spawnBurst?.(target.x, 1.2, target.z, color, 5, 1.8);
          }
        } else {
          const ang = (i / count) * Math.PI * 2;
          const tx = p.x + Math.cos(ang) * 2, tz = p.z + Math.sin(ang) * 2;
          ally.x += (tx - ally.x) * Math.min(1, dt * 2);
          ally.z += (tz - ally.z) * Math.min(1, dt * 2);
        }
      });
    }

    // Absolute Divinity / ultimate forms: standard enemies die on contact.
    if (a.contactKill) {
      this._astraContactT = Math.max(0, (this._astraContactT || 0) - dt);
      if (this._astraContactT <= 0) {
        this._astraContactT = 0.2;
        const strike = this._astraStrikeDamage();
        for (const m of [...(this.monsters || [])]) {
          if (!m.alive || m.isNode || m.isStoryWayne || m.isClone) continue;
          if (dist(p.x, p.z, m.x, m.z) > 2.4) continue;
          const boss = this._isBossMonster(m);
          m.takeDamage(boss ? strike * 10 : Math.max(m.hp || 0, strike) + strike, 'ability', p);
          this.effects?.spawnBurst?.(m.x, 1.0, m.z, color, 10, 2.4);
        }
      }
    }

    // Judgment of Heaven: periodic passive divine strike on every enemy.
    if (a.judgment) {
      this._astraJudgmentT = (this._astraJudgmentT || 0) - dt;
      if (this._astraJudgmentT <= 0) {
        this._astraJudgmentT = 4;
        this.astraFieldStrike({ x: p.x, z: p.z }, this._astraStrikeDamage(), 'ability', { annihilate: true });
        this.caption?.('Judgment of Heaven strikes the battlefield');
      }
    }

    // Unholy Singularity: pull nearby enemies in, annihilate normals and hit bosses hard.
    if (a.singularity) {
      this._astraSingularityT = (this._astraSingularityT || 0) - dt;
      if (this._astraSingularityT <= 0) {
        this._astraSingularityT = 5;
        const strike = this._astraStrikeDamage() * 100;
        for (const m of [...(this.monsters || [])]) {
          if (!m.alive || m.isNode || m.isStoryWayne || m.isClone) continue;
          const d = dist(p.x, p.z, m.x, m.z);
          if (d > 24) continue;
          if (d > 1.2 && !this._isBossMonster(m)) {
            const dx = p.x - m.x, dz = p.z - m.z, len = Math.hypot(dx, dz) || 1;
            const step = Math.min(d - 0.8, Math.max(1.5, d * 0.35));
            m.x += (dx / len) * step;
            m.z += (dz / len) * step;
          }
          const boss = this._isBossMonster(m);
          m.takeDamage(boss ? strike : Math.max(m.hp || 0, strike) + strike, 'ability', p);
          this.effects?.spawnBurst?.(m.x, 1.1, m.z, '#b02cff', 10, 2.4);
        }
        this.effects?.spawnBurst?.(p.x, 1.2, p.z, '#6a1020', 22, 4.2);
        this.audio?.play?.('ability', { volume: 0.35 });
      }
    }
  }

  /** Save the kept share of this match's unspent research once: 10%, or 100% at Prestige 6+. */
  bankRunResearch() {
    if (!this.resources || this.mode === 'monster' || this.coopGuest) return 0;
    if (this._researchBanked) return this._bankedResearch || 0;
    this._researchBanked = true;
    // Exact share of the run research, rounded down, keeps every digit for huge values.
    let runResearch;
    try {
      runResearch = this.resources?.getBig
        ? this.resources.getBig('research')
        : Big.from(this.resources?.research ?? 0);
    } catch { runResearch = Big.zero; }
    const fullKeep = runResearchKeep(prestigeLevel(this.save)) >= 1;
    let gainBig = fullKeep ? runResearch.floor() : runResearch.floor().divNum(10, 0).floor();
    // Astra resource multipliers (Holy Overlord, Demon Overlord, ultimate forms) boost banked research too.
    const astraRes = typeof this._astraMods === 'function' ? (this._astraMods().resourceMult || 1) : 1;
    if (gainBig.sign > 0 && astraRes > 1 && Number.isFinite(astraRes)) gainBig = gainBig.mulNum(astraRes).floor();
    if (this.resources?.set) this.resources.set('research', 0);
    else this.resources.research = 0;
    this._bankedResearch = 0;
    this._bankedResearchBig = gainBig.sign > 0 ? gainBig.toStorage() : '0';
    if (gainBig.sign > 0) {
      const gainNum = gainBig.toNumber();
      const arg = Number.isSafeInteger(gainNum) ? gainNum : gainBig.toStorage();
      const added = Number(this.save?.addResearch?.(arg)) || 0;
      this._bankedResearch = Math.max(0, Math.round(Number.isFinite(added) ? added : 0));
      this.save?.save?.();
    }
    if (this.gladiator && this.save?.data?.gladiator) {
      this.save.data.gladiator.pendingResearch = 0;
      this.save.save?.();
    }
    return this._bankedResearch;
  }

  /**
   * Add to a shared run resource, keep it between 0 and the cap, and record
   * the exact credited amount for the lifetime stats and the leaderboards.
   */
  addResource(key, amount) {
    if (!this.resources) return 0;
    // Exact Big gain keeps every digit and keeps stacking past 9Qa, Googol and beyond.
    const baseGain = toBig(amount);
    if (baseGain.sign <= 0) return 0;
    const mult = Number(this.resourceGainMult?.(key) ?? 1);
    const gain = Number.isFinite(mult) ? baseGain.mulNum(mult) : baseGain;
    // Shared resources have no cap: values keep building past Googol with exact Big numbers.
    // Gladiator ore still respects the room storage limit.
    const oreCap = key === 'ore' && this.gladiator ? this.playerRoom?.storage : null;
    let delta = 0;
    let deltaBig = Big.zero;
    if (this.resources instanceof Wallet) {
      deltaBig = this.resources.add(key, gain, oreCap ? Big.from(oreCap) : null);
      const d = deltaBig.toNumber();
      delta = Number.isFinite(d) ? d : 0;
    } else {
      const curBig = toBig(this.resources[key]);
      let next = curBig.add(gain);
      if (oreCap) {
        const cap = Big.from(oreCap);
        if (next.cmp(cap) > 0) next = cap;
      }
      deltaBig = next.sub(curBig);
      const nextNum = next.toNumber();
      this.resources[key] = Number.isFinite(nextNum) ? nextNum : next.toStorage();
      delta = deltaBig.toNumber();
      if (!Number.isFinite(delta)) delta = 0;
    }
    if (delta > 0 || deltaBig.sign > 0) {
      if (key === 'cash') this.save?.addStat?.('cashEarned', delta);
      const ms = this.matchStats;
      if (ms) {
        if (!ms.earned) ms.earned = { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 };
        if (key in ms.earned) ms.earned[key] += delta;
        if (!ms.earnedBig) ms.earnedBig = { cash: '0', scrap: '0', power: '0', gold: '0', research: '0' };
        if (deltaBig.sign > 0 && ms.earnedBig[key] !== undefined) {
          let prev = Big.zero;
          try { prev = Big.from(ms.earnedBig[key] ?? 0); } catch { prev = Big.zero; }
          ms.earnedBig[key] = prev.add(deltaBig).toStorage();
        }
      }
    }
    if (key === 'research' && this.gladiator && this.save?.data?.gladiator) {
      this.save.data.gladiator.pendingResearch = bigToPlain((typeof this._runResearchBig === 'function' ? this._runResearchBig() : toBig(this.resources?.research ?? 0)).floor());
      this.save.markDirty?.();
    }
    return delta;
  }

  _resBig(key) {
    if (this.resources?.getBig) return this.resources.getBig(key);
    return toBig(this.resources?.[key]);
  }

  _bigRes(key) {
    if (typeof this._resBig === 'function') return this._resBig(key);
    if (this.resources?.getBig) return this.resources.getBig(key);
    return toBig(this.resources?.[key]);
  }

  canAfford(cost) {
    const has = (key) => bigOfResource(this.resources, key).cmp(toBig(cost?.[key] ?? 0)) >= 0;
    return has('cash') && has('scrap') && has('power') && has('ore') && has('gold');
  }

  spend(cost, quiet = false) {
    if (!this.canAfford(cost)) {
      if (!quiet) {
        const need = [];
        const miss = (key, label) => {
          const d = toBig(cost?.[key] ?? 0).sub(bigOfResource(this.resources, key));
          if (d.sign > 0) need.push(`${formatBig(d)} more ${label}`);
        };
        miss('cash', 'cash'); miss('scrap', 'scrap'); miss('power', 'electric'); miss('ore', 'ore'); miss('gold', 'gold');
        this.ui.toast(`Need ${need.join(' and ')}.`, 'bad');
      }
      return false;
    }
    if (this.resources instanceof Wallet) {
      if (cost.cash) this.resources.sub('cash', cost.cash);
      if (cost.scrap) this.resources.sub('scrap', cost.scrap);
      if (cost.power) this.resources.sub('power', cost.power);
      if (cost.ore) this.resources.sub('ore', cost.ore);
      if (cost.gold) this.resources.sub('gold', cost.gold);
      return true;
    }
    for (const key of ['cash', 'scrap', 'power', 'ore', 'gold']) {
      if (!cost[key]) continue;
      const next = bigOfResource(this.resources, key).sub(toBig(cost[key]));
      const num = next.toNumber();
      this.resources[key] = Number.isFinite(num) && Math.abs(num) <= Number.MAX_SAFE_INTEGER ? num : next.toStorage();
    }
    return true;
  }

  usePower(amount) {
    const cut = Math.min(0.5, this.save?.achievementBuff?.('power') || 0);
    const need = amount * (1 - cut);
    if (this.resources instanceof Wallet) {
      const needBig = Big.from(need);
      if (!this.resources.hasAtLeast('power', needBig)) return false;
      this.resources.sub('power', needBig);
      return true;
    }
    if (this.resources.power < need) return false;
    this.resources.power -= need;
    return true;
  }

  clearErrors() {
    clearErrors();
    this.errorCount = 0;
    this.ui.toast('Error log cleared.');
  }

  /** Structures the current survivor can build (banned, shop and Wayne-only rules). In Gladiator, room tier unlocks structures. */
  canBuildKind(kind) {
    const def = STRUCTURES[kind];
    if (!def) return false;
    if (this.gladiator) {
      const lvl = this.playerRoom?.roomLevel ?? this.gladiator.roomLevel ?? 0;
      return gladiatorCanBuild(kind, lvl);
    }
    if (this.bannedBuilds?.has(kind)) return false;
    if (def.onlyFor && def.onlyFor !== this.survivorDef?.id) return false;
    const prestige = Math.max(prestigeLevel(this.save), Number(this._coopGuestPrestige) || 0);
    if (def.prestigeReq && prestige < def.prestigeReq) return false;
    if (def.storyReward && !(this.save?.storyHellUnlocked?.() ?? false)) return false;
    if (kind === 'diamondSwitch' && !this.hasRepairBenchLv3?.()) return false;
    if (def.shopItem && !this.save?.shopOwned?.(def.shopItem)) return false;
    if (kind === 'armory' && !this.save?.shopOwned?.('guardHelper') && !this.save?.shopOwned?.('assaultHelper')) return false;
    return true;
  }

  /** Max placed copies for helpers and Armory. Assault Team copies match hires bought in SHOP. */
  structureLimit(kind) {
    if (kind === 'assaultHelper') return Math.max(1, Math.min(5, this.save?.shopCount?.(kind) || 1));
    if (kind === 'armory') return 1;
    if (kind === 'academy') return 1;
    if (kind === 'diamondSwitch') return 1;
    if (kind === 'vent') return 2;
    if (kind === 'cursedStation') return 3;
    // Story restrictions and all runs: one Generator, one Research Station, and one ore building total.
    if (kind === 'generator' || kind === 'researchStation' || ORE_KINDS.includes(kind)) return 1;
    return Infinity;
  }

  /** Helpers are capped per room: 5 helpers total, with at most 2 Defenders in one room. */
  helperRoomLimit(room, kind) {
    const helpers = (room?.structures || []).filter((s) => !s.dead && STRUCTURES[s.kind]?.kind === 'helper');
    if (helpers.length >= 5) return `Each room can hold up to 5 helpers.`;
    if (kind === 'guardHelper' && helpers.filter((s) => s.kind === 'guardHelper').length >= 2) return 'Each room can hold up to 2 Defenders.';
    return null;
  }

  chooseBuild(kind) {
    if (!this.playerRoom) return;
    if (this.bannedBuilds.has(kind)) {
      this.ui.toast(`${STRUCTURES[kind].name} is banned in this challenge.`, 'bad');
      return;
    }
    if (!this.canBuildKind(kind)) {
      if (this.gladiator) {
        const lock = gladiatorStructureLock(kind, this.playerRoom?.roomLevel || 0);
        this.ui.toast(lock || `${STRUCTURES[kind].name} is locked.`, 'bad');
      } else this.ui.toast(`${STRUCTURES[kind].name} is not available to this survivor.`, 'bad');
      return;
    }
    this.pendingBuild = kind;
    this.ui.markBuildSelected(kind);
    this.ui.buildPanel.classList.add('hidden');
    this.showBuildMarkers();
    this.rangePreviewSlot = null;
    if (isTurretKind(kind)) {
      // Show the range circle while placing, starting on the nearest free slot.
      const p = this.player || this.playerRoom.center;
      const slot = this._nearestFreeSlot(p.x, p.z) || this.playerRoom.slots.find((s) => !s.structure);
      if (slot) {
        this.rangePreviewSlot = slot;
        this.showRangeCircle(slot.x, slot.z, STRUCTURES[kind].range, this._rangeColor(kind));
      }
    }
    this.ui.toast(`Tap a glowing slot to place ${STRUCTURES[kind].name}.`, 'good');
  }

  cancelBuild() {
    this.pendingBuild = null;
    this.rangePreviewSlot = null;
    this.hideRangeCircle();
    this.clearBuildMarkers();
    this.ui.markBuildSelected(null);
  }

  /* --------------------- turret range circle --------------------- */
  _rangeColor(kind) {
    if (kind === 'impaler') return '#8fe8ff';
    if (kind === 'longshotTurret') return '#c8a0ff';
    return kind === 'missile' ? '#ff9b5a' : '#ffd27a';
  }

  /** Show a range ring on the floor. It is only shown while placing or for a clicked turret. */
  showRangeCircle(x, z, range, color = '#ffd27a', struct = null) {
    this.hideRangeCircle();
    const r = Math.max(0.6, Number(range) || 0);
    const group = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.1, r - 0.14), r, 64),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, depthTest: false })
    );
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(r, 48),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, depthTest: false })
    );
    for (const m of [fill, ring]) {
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.03;
      m.renderOrder = 998;
      group.add(m);
    }
    group.position.set(x, 0.09, z);
    group.userData.rangeCircle = true;
    this.scene.add(group);
    this.rangeCircle = group;
    this.rangeCircleStruct = struct;
  }

  hideRangeCircle() {
    if (this.rangeCircle) {
      this.rangeCircle.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
      this.rangeCircle.removeFromParent();
    }
    this.rangeCircle = null;
    this.rangeCircleStruct = null;
  }

  _nearestFreeSlot(x, z) {
    const room = this.playerRoom;
    if (!room) return null;
    let best = null, bd = Infinity;
    for (const slot of room.slots) {
      if (slot.structure) continue;
      const d = dist(slot.x, slot.z, x, z);
      if (d < bd) { bd = d; best = slot; }
    }
    return best;
  }

  /** While placing a turret, hovering moves the preview ring to the nearest free slot. */
  handleHover(clientX, clientY) {
    if (this.state !== 'playing' || this.paused) return;
    const kind = this.pendingBuild;
    if (!isTurretKind(kind)) return;
    const room = this.playerRoom;
    if (!room) return;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const point = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), point);
    if (!hit) return;
    if (point.x <= room.minX || point.x >= room.maxX || point.z <= room.minZ || point.z >= room.maxZ) return;
    const slot = this._nearestFreeSlot(point.x, point.z);
    if (!slot || slot === this.rangePreviewSlot) return;
    this.rangePreviewSlot = slot;
    this.showRangeCircle(slot.x, slot.z, STRUCTURES[kind].range, this._rangeColor(kind));
  }

  closeBuild() { this.ui.buildPanel.classList.add('hidden'); this.cancelBuild(); }

  showBuildMarkers() {
    this.clearBuildMarkers();
    if (!this.playerRoom) return;
    const geo = new THREE.RingGeometry(0.5, 0.72, 16);
    const matr = new THREE.MeshBasicMaterial({ color: '#e8a743', transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    for (const slot of this.playerRoom.slots) {
      if (slot.structure) continue;
      const m = new THREE.Mesh(geo, matr);
      m.rotation.x = -Math.PI / 2;
      m.position.set(slot.x, 0.06, slot.z);
      m.userData.slot = slot;
      m.userData.marker = true;
      this.scene.add(m);
      this.buildMarkers.push(m);
    }
    this._markerGeo = geo;
    this._markerMat = matr;
  }

  clearBuildMarkers() {
    for (const m of this.buildMarkers) m.removeFromParent();
    this.buildMarkers = [];
  }

  handleTap(clientX, clientY) {
    if (this.state !== 'playing') return;
    if (this.paused && !this.arrangeMode) return;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.arrangeMode) { this._handleArrangeTap(); return; }
    if (this.buildMarkers.length) {
      const hits = this.raycaster.intersectObjects(this.buildMarkers, false);
      if (hits.length) {
        const slot = hits[0].object.userData.slot;
        this.buildAt(slot, this.pendingBuild);
        return;
      }
      // tapping inside the room picks the nearest free slot
      const room = this.playerRoom;
      if (room && this.pendingBuild) {
        const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const point = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(floor, point)) {
          if (point.x > room.minX && point.x < room.maxX && point.z > room.minZ && point.z < room.maxZ) {
            let best = null, bd = 1e9;
            for (const s of room.slots) {
              if (s.structure) continue;
              const d = dist(s.x, s.z, point.x, point.z);
              if (d < bd) { bd = d; best = s; }
            }
            if (best) { this.buildAt(best, this.pendingBuild); return; }
          }
        }
      }
    }

    const groups = this.structures.map((s) => s.group).filter(Boolean);
    const hits = this.raycaster.intersectObjects(groups, true);
    if (hits.length) {
      let obj = hits[0].object;
      while (obj && !obj.userData.structure) obj = obj.parent;
      const struct = obj?.userData?.structure;
      if (struct) {
        if (struct.room === this.playerRoom) {
          this.selectedStructure = struct;
          if (isTurretKind(struct.kind)) {
            this.showRangeCircle(struct.slot.x, struct.slot.z, struct.turretRangeAt(), this._rangeColor(struct.kind), struct);
          } else {
            this.hideRangeCircle();
          }
          this.ui.openStructure(struct);
        } else {
          this.ui.toast('You can only manage structures in your own room.', 'bad');
        }
        return;
      }
    }
    // Tapping empty ground or a wall closes the structure panel.
    if (this.selectedStructure) this.closeStructure();
  }

  buildAt(slot, kind) {
    if (!kind || !slot || !this.playerRoom) return;
    if (!this.canBuildKind(kind)) return;
    if (this.coopGuest) {
      if (this.bannedBuilds.has(kind)) return;
      if (!this.canAfford(STRUCTURES[kind].cost)) { this.spend(STRUCTURES[kind].cost); return; }
      const idx = this.playerRoom.slots.indexOf(slot);
      if (idx < 0) return;
      this.coopCommand('build', { kind, slot: idx, prestige: prestigeLevel(this.save) });
      this.audio.play('click');
      this.ui.toast(`${STRUCTURES[kind].name}: building…`, 'good');
      this.cancelBuild();
      this.ui.closeBuild?.();
      return;
    }
    const struct = this.createStructure(this.playerRoom, kind, slot, 'player');
    if (struct) {
      this.audio.play('build');
      this.ui.toast(`${struct.def.name} under construction.`, 'good');
      this.cancelBuild();
      this.ui.closeBuild?.();
    }
  }

  createStructure(room, kind, slot, payer) {
    const def = STRUCTURES[kind];
    if (!def || !slot || slot.structure) return null;
    if (kind === 'computerStation') return null; // secret station only: see syncSecretComputer
    const aiWayne = Boolean(payer && typeof payer === 'object' && payer.isEnemyWayne);
    if (def.onlyFor && def.onlyFor !== this.survivorDef?.id && !(def.onlyFor === 'wayne' && aiWayne)) return null;
    if (payer === 'player' && room.owner !== 'player') return null;
    const expCap = room.noExpand ? 0 : MAX_EXPANSIONS;
    if (kind === 'expand' && (Number(room.expandLevel) || (room.expanded ? 1 : 0)) >= expCap) {
      if (payer === 'player') this.ui.toast(room.noExpand ? 'Inner crypt chambers cannot expand.' : `This room cannot expand further (max ${MAX_EXPANSIONS} bays).`, 'bad');
      return null;
    }
    if (def.kind === 'helper') {
      const roomMsg = this.helperRoomLimit?.(room, kind);
      if (roomMsg) {
        if (payer === 'player') this.ui.toast(roomMsg, 'bad');
        return null;
      }
    }
    const botPayer = payer !== 'player';
    // Ore buildings: one per run for the player, one per room for NPCs.
    if (ORE_KINDS.includes(kind)) {
      const roomOre = (room.structures || []).some((s) => s && !s.dead && ORE_KINDS.includes(s.kind));
      const placed = (this.structures || []).filter((s) => s && !s.dead && ORE_KINDS.includes(s.kind)).length;
      if (botPayer ? roomOre : placed >= 1) {
        if (!botPayer) this.ui.toast('Only one ore building can be placed in a run.', 'bad');
        return null;
      }
    }
    // NPCs keep one generator, research station, Armory and Academy in each room.
    if (botPayer && ['generator', 'researchStation', 'armory', 'academy'].includes(kind)
      && (room.structures || []).some((s) => s && !s.dead && s.kind === kind)) return null;
    const limit = botPayer ? Infinity : (this.structureLimit ? this.structureLimit(kind) : Infinity);
    if (Number.isFinite(limit)) {
      const placed = (this.structures || []).filter((s) => s.kind === kind && !s.dead).length;
      if (placed >= limit) {
        if (payer === 'player') this.ui.toast(limit === 1 ? `Only one ${def.name} can be placed.` : `Limit reached: ${limit} ${def.name} can be placed.`, 'bad');
        return null;
      }
    }
    if (payer === 'player') {
      if (!this.spend(def.cost)) return null;
    } else if (!payer.spend(def.cost)) {
      return null;
    }
    const s = new Structure(this, room, kind, slot);
    s.group.userData.structure = s;
    s.group.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
    this.tempObjects.push(s.group);
    this.matchStats.built++;
    if (room.owner === 'player' && isTurretKind(kind)) this.matchStats.turretBuilt = true;
    if (room === this.playerRoom && kind === 'generator') this.matchStats.playerGenerator = true;
    this.save.addStat('built');
    this.emitNoise(slot.x, slot.z, 12, 'building');
    if (payer !== 'player') this.effects.spawnBurst(slot.x, 0.4, slot.z, '#c9a86a', 5, 1.2);
    if (payer === 'player' && room.owner === 'player') expansionEvent(this.save, 'build', { kind, turret: isTurretKind(kind) }, this, { skipSave: true });
    if (this.gladiator && room === this.playerRoom) this._saveGladiatorProgress();
    return s;
  }

  buildForBot(bot, room, kind) {
    // AI survivors build basic items only: never shop, legendary, mythic or prestige gear.
    if (!isBasicBotBuild(kind)) return null;
    // One ore node per NPC room.
    if (ORE_KINDS.includes(kind) && (room.structures || []).some((s) => s && !s.dead && ORE_KINDS.includes(s.kind))) return null;
    const slot = (room.slots || []).find((s) => !s.structure);
    if (!slot) return null;
    return this.createStructure(room, kind, slot, bot);
  }

  collectScrapForBot(bot, pile) {
    if (pile.taken) return;
    pile.taken = true;
    pile.mesh.visible = false;
    const amount = Math.round(pile.amount * 0.8);
    bot.scrap += amount;
    this.effects.spawnBurst(pile.x, 0.4, pile.z, '#d8c68a', 4, 1);
  }

  claimRoom(room, actor, openPanel = true) {
    const isPlayer = actor === 'player';
    // The player needs the security room to take over a dead owner's room. NPCs can take it at any time.
    const deadTakeover = Boolean(room && room.owner && room.ownerDead && (isPlayer ? this.securityUnlocked?.() : true));
    if (!room || (room.owner && !deadTakeover)) return false;
    const prevOwnerName = deadTakeover ? (room.ai?.name || 'the dead owner') : null;
    if (deadTakeover) { room.door.broken = false; room.door.locked = false; }
    const ownedBefore = isPlayer ? (this.world?.rooms || []).filter((r) => r !== room && r.owner === 'player') : [];
    room.owner = isPlayer ? 'player' : 'bot';
    room.ownerIsPlayer = isPlayer;
    room.ownerDead = false;
    room.ai = isPlayer ? null : actor;
    if (isPlayer && this.survivorDef?.id === 'ellis') room.door.bonus = 1 + 0.10 * charMultFor(this, 'ellis');
    const fort = this.save?.skillLevel?.('fortification') || 0;
    if (isPlayer && fort > 0) room.door.bonus = (room.door.bonus || 1) * (1 + fort * 0.08);
    const doorBuff = isPlayer ? 1 + (this.save?.achievementBuff?.('door') || 0) : 1;
    if (doorBuff > 1) room.door.bonus = (room.door.bonus || 1) * doorBuff;
    if (isPlayer && this.hasPlayerSurvivor('jess')) {
      const shield = JESS.shieldHp * charMultFor(this, 'jess');
      room.door.shieldMax = shield;
      room.door.shieldHp = shield;
    }
    if (isPlayer && (this.wayneDiamondUnlocked || this.hasActiveDiamondSwitch?.())) {
      room.door.diamond = true;
      room.door.visualLevel = 0;
      room.door.broken = false;
    }
    // Wayne's campaign: every room he claims becomes cursed territory with a Diamond Door.
    if (isPlayer && this.story?.isWayne) {
      room.wayneOwned = true;
      room.door.diamond = true;
      room.door.visualLevel = 0;
      room.door.broken = false;
      const sw = this.save?.data?.story?.wayne;
      if (sw && !this.story.isCorruption) {
        const idx = (this.world?.rooms || []).indexOf(room);
        if (idx >= 0 && !sw.claimedRooms.includes(idx)) sw.claimedRooms.push(idx);
      }
    }
    this.world.refreshDoor(room);
    room.door.hp = room.door.maxHp;
    this.audio.play('cash');
    this.effects.spawnBurst(room.center.x, 1.2, room.center.z, '#e8a743', 12, 2);
    if (isPlayer) {
      // Claiming a room whose wall touches an owned room adds a connecting door.
      const linked = [];
      for (const other of ownedBefore) {
        if (!roomsTouchWalls(other, room)) continue;
        const door = this.world?.addAdjoiningDoor?.(other, room);
        if (door) linked.push(other);
      }
      if (this.wayneDiamondUnlocked) this.applyWayneDiamond?.(room);
      else if (this.hasActiveDiamondSwitch?.()) this.refreshDiamondDoors?.();
      const inside = Boolean(this.player && room.contains?.(this.player.x, this.player.z));
      if (!this.playerRoom || inside) {
        this.playerRoom = room;
        if (this.player) this.player.room = room;
        for (const cp of this.coopPlayers || []) cp.room = room;
      }
      this.ui.toast(deadTakeover
        ? `You took over ${room.name} from ${prevOwnerName}.`
        : linked.length
          ? `${room.name} is yours. A door now connects it to ${linked.map((r) => r.name).join(' and ')}.`
          : `${room.name} is yours. Build a bed, then sleep for cash.`, 'good');
      // Fire the guide step after playerRoom is set, so the next-step toast is right.
      this.tutorial?.event('claim');
      if (openPanel) this.ui.openBuild(room, null);
      // Expansion: claiming a marked room uncovers its hidden room and rewards.
      if (this.save) {
        if (this.story?.isCorruption) {
          const ce = getExp(this.save); if (ce) ce.corruption.rooms = (ce.corruption.rooms || 0) + 1;
        }
        expansionEvent(this.save, 'claim', { variant: this.story?.isWayne ? 'wayneOwned' : 'room' }, this, { skipSave: true });
        if (room._hiddenVariant && !room._hiddenClaimed && !this.story?.storyPaused) {
          room._hiddenClaimed = true;
          this._discoverHiddenRoom(room._hiddenVariant, room);
        }
      }
    } else {
      this.ui.toast(deadTakeover
        ? `${actor.name} took over ${room.name} from ${prevOwnerName}.`
        : `${actor.name} claimed ${room.name}.`, '');
    }
    return true;
  }

  upgradeDoor() {
    if (this.coopGuest) { this.coopCommand('upgradeDoor'); return; }
    const room = this.playerRoom;
    if (!room) { this.ui.toast('Claim a bedroom first.', 'bad'); return; }
    const cost = doorUpgradeCost(room.door.level);
    if (!this.spend(cost)) return;
    this.world.upgradeDoor(room);
    this.audio.play('build');
    this.ui.toast(room.door.diamond
      ? `Diamond Door upgraded to ${doorTierName(room.door.level)}. It can never break.`
      : `Door upgraded to ${doorTierName(room.door.level)}. Health: ${Math.round(room.door.maxHp)}.`, 'good');
    this.ui.openBuild(room, this.pendingBuild);
  }

  /** Lock or unlock your hall door. A locked door blocks passage while it stands. */
  toggleDoorLock(roomArg = null) {
    const room = roomArg || this.activeOwnedRoom();
    if (!room || room.owner !== 'player') {
      this.ui?.toast?.('Claim a bedroom first.', 'bad');
      return false;
    }
    if (room.door.broken) {
      this.ui?.toast?.('Rebuild the door before locking it.', 'bad');
      return false;
    }
    room.door.locked = !room.door.locked;
    this.world?._doorVisual?.({ door: room.door });
    this.audio?.play?.('click');
    this.ui?.toast?.(room.door.locked ? `${room.name} hall door locked.` : `${room.name} hall door unlocked.`, room.door.locked ? 'good' : '');
    return room.door.locked;
  }

  /** The other built vent in another owned room, if one exists. */
  otherVent(vent) {
    for (const r of this.world?.rooms || []) {
      for (const s of r.structures || []) {
        if (s !== vent && s.kind === 'vent' && s.built && !s.dead) return s;
      }
    }
    return null;
  }

  /** Teleport the player between the two built vents. */
  useVent(vent) {
    const p = this.player;
    if (!p || !vent) return false;
    const other = this.otherVent(vent);
    if (!other) {
      this.ui?.toast?.('Build a second vent in another room to travel.', 'bad');
      return false;
    }
    const spot = this.world.nearestOpen(other.slot.x, other.slot.z + 0.9);
    this.effects?.spawnBurst?.(p.x, 0.9, p.z, '#7fe0d0', 16, 1.6);
    p.x = spot.x; p.z = spot.z;
    p.mesh?.position?.set(spot.x, 0, spot.z);
    p.sleeping = false; p.hidden = false;
    this.syncPlayerRoom?.();
    this.effects?.spawnBurst?.(spot.x, 0.9, spot.z, '#7fe0d0', 16, 1.6);
    this.audio?.play?.('click');
    this.ui?.toast?.(`Vent: ${other.room?.name || 'another room'}.`, 'good');
    return true;
  }

  repairDoor(roomArg = null) {
    if (this.coopGuest) { this.coopCommand('repairDoor'); return; }
    const room = roomArg || this.activeOwnedRoom();
    if (!room) return;
    if (room.door.diamond) { this.ui.toast('The Diamond Door cannot break.'); return; }
    const wasBroken = Boolean(room.door.broken);
    const missing = wasBroken ? room.door.maxHp : room.door.maxHp - room.door.hp;
    if (missing < 1) { this.ui.toast('The door is unharmed.'); return; }
    const cost = { scrap: Math.max(4, Math.ceil(missing * 0.06)) };
    if (!this.spend(cost)) return;
    this.world.repairDoor(room, missing);
    this.audio.play('repair');
    this.matchStats.repairs++;
    this.save.addStat('repairs');
    expansionEvent(this.save, 'repair', {}, this, { skipSave: true });
    this.checkRepairAchievement();
    this.ui.toast(wasBroken ? 'Door rebuilt as a base Wooden Door.' : 'Door repaired.', 'good');
  }

  repairDoorForBot(bot, room) {
    const missing = room.door.maxHp - room.door.hp;
    if (missing < 1) return;
    const cost = { scrap: Math.max(3, Math.ceil(missing * 0.05)) };
    if (!bot.spend(cost)) return;
    this.world.repairDoor(room, missing);
    this.effects.spawnBurst(room.door.x, 1.2, room.door.z, '#c9a86a', 5, 1.4);
  }

  /** Choose the Assault Team order: hunt monsters, or defend your doors. */
  setHelperMode(mode) {
    if (this.coopGuest) { this.coopCommand('helperMode', { mode }); return; }
    const m = mode === 'defend' ? 'defend' : 'hunt';
    this.helperMode = m;
    this.save?.setSetting?.('helperMode', m);
    this.save?.save?.();
    this.audio?.play?.('click');
    this.ui?.refreshStructure?.();
    this.ui?.toast?.(m === 'hunt'
      ? 'Helper order: HUNT. Assault Team tracks and hunts monsters.'
      : 'Helper order: DEFEND. Assault Team patrols your hall and guards your doors.', 'good');
  }

  /** Upgrade the selected structure. amount is 1, 10, 100 or 'max'. */
  upgradeSelected(amount = 1) {
    const s = this.selectedStructure;
    if (this.coopGuest) {
      const idx = s && this.playerRoom ? this.playerRoom.slots.indexOf(s.slot) : -1;
      if (idx >= 0) this.coopCommand('upgrade', { slot: idx });
      return;
    }
    if (!s || s.dead) return;
    if (!s.built) { this.ui.toast('Wait until it is built.', 'bad'); return; }
    if (!s.upgradeCost) return;
    const maxTries = amount === 'max' ? Infinity : Math.max(1, Math.floor(Number(amount) || 1));
    let done = 0;
    for (let i = 0; i < maxTries; i++) {
      if (s.dead || !s.built) break;
      const cost = s.upgradeCost;
      if (!cost || !this.spend(cost, true)) break;
      if (!s.upgrade(true)) break;
      done++;
    }
    if (!done) return;
    s.rebuild();
    if (this.survivorDef?.id === 'bram') this.syncSecretComputer?.();
    if (this.gladiator) this._saveGladiatorProgress();
    this.audio.play('build');
    if (s.level >= 5 && !this.save.data.achievements.upgrader) {
      const a = this.save.achievement('upgrader');
      this._toastAchievement(a);
    }
    this.save?.addStat?.('upgrades', done);
    if (this.save) expansionEvent(this.save, 'upgrade', { amount: done, turret: isTurretKind(s.kind), kind: s.kind, level: s.level }, this, { skipSave: true });
    this._checkAchievements?.();
    this.ui.refreshStructure();
    if (s === this.selectedStructure && isTurretKind(s.kind)) {
      this.showRangeCircle(s.slot.x, s.slot.z, s.turretRangeAt(), this._rangeColor(s.kind), s);
    }
  }

  repairSelected() {
    if (this.coopGuest) {
      const s = this.selectedStructure;
      const idx = s && this.playerRoom ? this.playerRoom.slots.indexOf(s.slot) : -1;
      if (idx >= 0) this.coopCommand('repair', { slot: idx });
      return;
    }
    const s = this.selectedStructure;
    if (!s || s.dead) return;
    const cost = s.repairCost;
    if (!cost || !this.spend(cost)) return;
    s.hp = s.maxHp;
    this.audio.play('repair');
    this.matchStats.repairs++;
    this.save.addStat('repairs');
    expansionEvent(this.save, 'repair', {}, this, { skipSave: true });
    this.checkRepairAchievement();
    this.ui.refreshStructure();
  }

  salvageSelected() {
    if (this.coopGuest) {
      const s = this.selectedStructure;
      const idx = s && this.playerRoom ? this.playerRoom.slots.indexOf(s.slot) : -1;
      if (idx >= 0) this.coopCommand('salvage', { slot: idx });
      this.closeStructure();
      return;
    }
    const s = this.selectedStructure;
    if (!s || s.dead) return;
    const refund = s.salvage();
    this.addResource('cash', refund.cash || 0);
    this.addResource('scrap', refund.scrap || 0);
    this.addResource('power', refund.power || 0);
    if (refund.ore) this.addResource('ore', refund.ore);
    const parts = [];
    const paid = {
      cash: (refund.cash || 0) * this.resourceGainMult('cash'),
      scrap: (refund.scrap || 0) * this.resourceGainMult('scrap'),
      power: (refund.power || 0) * this.resourceGainMult('power'),
      ore: Math.round(refund.ore || 0)
    };
    if (paid.cash) parts.push(`+${paid.cash} cash`);
    if (paid.scrap) parts.push(`+${paid.scrap} scrap`);
    if (paid.power) parts.push(`+${paid.power} electric`);
    if (paid.ore) parts.push(`+${paid.ore} ore`);
    this.ui.toast(`Salvaged ${parts.join(', ')}.`, 'good');
    if (this.gladiator) this._saveGladiatorProgress();
    this.closeStructure();
  }

  closeStructure() { this.hideRangeCircle(); this.ui.closeStructure(); }

  _toastAchievement(a) {
    if (!a) return;
    this.ui?.toast?.(`Achievement: ${a.name}${a.buffText ? ` · ${a.buffText}` : ''}`, 'good');
  }

  _checkAchievements() {
    const list = this.save?.checkAchievements?.() || [];
    for (const a of list) this._toastAchievement(a);
    return list;
  }

  checkRepairAchievement() {
    if ((this.save.stats.repairs || 0) >= 10 && !this.save.data.achievements.repair) {
      const a = this.save.achievement('repair');
      if (a) this.ui.toast(`Achievement: ${a.name}`, 'good');
    }
  }

  /* ============================== systems ============================== */
  allSurvivors() {
    const list = [];
    // In Wayne's campaign the monsters hunt the survivor raiders, never Wayne himself.
    if (!this.story?.isWayne && this.player?.alive) list.push(this.player);
    for (const cp of this.coopPlayers || []) if (cp.alive) list.push(cp);
    for (const b of this.aiSurvivors) if (b.alive) list.push(b);
    return list;
  }

  emitNoise(x, z, radius, type = 'noise') {
    if (this.coopGuest) return;
    const pl = this.player;
    if (pl && pl.alive && (this.time || 0) < (pl.invisibleUntil || 0) && dist(x, z, pl.x, pl.z) < 1.2) return;
    this.lastNoise = { x, z, radius, type };
    for (const m of this.monsters) {
      if (m.alive && !m.isPlayer && !m.isGladiator && typeof m.hear === 'function') m.hear(x, z, radius);
    }
  }

  revealMonster(m, duration = 1) {
    m.revealedUntil = Math.max(m.revealedUntil, this.time + duration);
  }

  triggerAlarm(room) {
    if (room.alarm) return;
    room.alarm = true;
    room.alarmUntil = this.time + 10;
    this.audio.play('alarm');
    if (room === this.playerRoom) {
      this.ui.toast('Alarm! Something is near your door.', 'bad');
      this.ui.warning(true, 'ALARM — SOMETHING IS NEAR');
    }
  }

  sabotage(monster, duration) {
    const room = this.world.roomAt(monster.x, monster.z) || monster.target?.room || null;
    let count = 0;
    const affected = room ? room.structures : this.structures.filter((s) => dist(s.slot.x, s.slot.z, monster.x, monster.z) < 8);
    for (const s of affected) {
      if (s.dead) continue;
      s.disabledUntil = this.time + duration;
      count++;
      this.effects.spawnBurst(s.slot.x, 0.8, s.slot.z, '#9fd8ff', 7, 2);
    }
    if (count) this.ui.toast(`${monster.name} disabled ${count} structures.`, 'bad');
  }

  darkness(monster, duration) {
    this.darkUntil = Math.max(this.darkUntil, this.time + duration);
    this.ui.toast('The lights die. Something moves in the dark.', 'bad');
  }

  bloodHunt(monster, duration) {
    this.revealUntil = Math.max(this.revealUntil, this.time + duration);
    this.ui.toast(`${monster.name} smells blood.`, 'bad');
  }

  roarReveal(monster) {
    const near = this.allSurvivors().filter((s) => dist(s.x, s.z, monster.x, monster.z) < 18);
    if (near.length) {
      const target = near[0];
      monster.memory = { x: target.x, z: target.z, t: this.time, lost: false, room: target.room };
      monster.state = 'investigate';
      this.ui.toast('It found someone by sound.', 'bad');
    }
    this.revealUntil = Math.max(this.revealUntil, this.time + 4);
  }

  onMonsterAbility(monster, name) {
    if (this.mode === 'monster') this.ui.toast(`${ABILITIES[name].name} used.`, 'good');
  }

  /** Assault Team buff: each Wayne's Revenge turret or pistol conversion adds +2000% attack and health. */
  assaultTeamMult() {
    return 1 + 20 * Math.max(0, this.assaultConversions || 0);
  }

  /** Give every hired Assault Team member and converted ally the new conversion buff. */
  refreshAssaultTeam() {
    const mult = this.assaultTeamMult();
    for (const s of this.structures || []) {
      if (!s || s.dead || s.kind !== 'assaultHelper' || !s.built) continue;
      s.maxHp = s.helperMaxHpAt ? s.helperMaxHpAt(s.level) : Math.round((s.def?.hp || 130) * mult);
      s.hp = s.maxHp;
    }
    for (const b of this.aiSurvivors || []) {
      if (!b || !b.alive || !b.wayneConverted) continue;
      b.maxHp = Math.round(160 * mult);
      b.hp = b.maxHp;
    }
  }

  /** Bot door upgrade. Bots pay cash only, so they stop when a door starts to cost gold and power. */
  upgradeDoorForBot(bot, room) {
    const door = room?.door;
    if (!bot || !door || door.broken || door.diamond) return false;
    if (room.owner === 'player') return false;
    const cost = doorUpgradeCost(door.level || 1);
    if (!cost || cost.gold || cost.power) return false;
    if (!bot.spend(cost)) return false;
    if (this.world?.upgradeDoor?.(room) === false) return false;
    this.effects?.spawnBurst?.(door.x, 1.2, door.z, '#c9a86a', 6, 1.4);
    return true;
  }

  /** Wayne's Revenge: turn a living zombie into an allied NPC. It claims a free room and builds, or fights zombies when all rooms are claimed. */
  convertEnemyToNpc(target, source = 'wayne') {
    if (!target || !target.alive || target.isNode || target.isStoryWayne || target.isWayneAlly || target.isPlayer) return null;
    if (target.isBoss || target.isMini || target.isSecretBoss || target.isStoryBoss) return null;
    const x = Number(target.x) || 0, z = Number(target.z) || 0;
    const pool = (typeof aiSurvivorTeam === 'function' ? aiSurvivorTeam() : []).filter((d) => d && d.id !== 'wayne');
    this._convertedSeq = (this._convertedSeq || 0) + 1;
    this.assaultConversions = (this.assaultConversions || 0) + 1;
    const assaultMult = this.assaultTeamMult?.() ?? (1 + 20 * this.assaultConversions);
    const def = pool[(this._convertedSeq - 1) % Math.max(1, pool.length)] || SURVIVORS[0];
    const personality = ['Fighter', 'Builder', 'Leader'][(this._convertedSeq - 1) % 3];
    let spawn = { x, z };
    try { spawn = this.world?.nearestOpen?.(x, z) || spawn; } catch { /* keep the zombie's position */ }
    const bot = new SurvivorAI(this, def, spawn, personality);
    bot.wayneConverted = true;
    bot.waveTag = 0;
    bot.name = `Converted ${target.name || 'Zombie'}`;
    bot.maxHp = Math.round(160 * assaultMult);
    bot.hp = bot.maxHp;
    bot.cash = 450;
    bot.scrap = 80;
    bot.char.setAnim('idle');
    (this.aiSurvivors || (this.aiSurvivors = [])).push(bot);
    (this.tempObjects || (this.tempObjects = [])).push(bot.mesh);
    // Remove the zombie at once: no kill credit, corpse, loot or drop.
    target.alive = false;
    if (target.state !== undefined) target.state = 'dead';
    target.aggro = null;
    if (target.mesh) { target.mesh.visible = false; target.mesh.removeFromParent?.(); }
    if (target.disguiseRig?.group?.parent) target.disguiseRig.group.parent.remove(target.disguiseRig.group);
    this.monsters = (this.monsters || []).filter((m) => m !== target);
    this.effects?.spawnBurst?.(x, 1.0, z, '#8fe8ff', 18, 2.8);
    this.effects?.spawnBurst?.(x, 0.5, z, WAYNE_REVENGE_COLOR, 10, 2.0);
    this.audio?.play?.('ability', { volume: 0.4 });
    this.ui?.toast?.(`${target.name || 'A zombie'} became an ally NPC. Assault Team +2000% attack and health.`, 'good');
    if (this.story) this.story.converted = (this.story.converted || 0) + 1;
    this.refreshAssaultTeam?.();
    return bot;
  }

  /** Survivors the player can hit: Wayne's raiders in his campaign, or hostile NPCs who raided a room. */
  _playerTargetableNpc(b) {
    return Boolean(b && b.alive && !b.wayneConverted && (this.story?.isWayne || b.hostile));
  }

  resolvePlayerAttack(p = this.player) {
    if (this.chapter6) { this.chapter6.onPlayerAttack(p); return; }
    if (this.coopGuest || !p) return;
    this.audio.play('hit', { volume: 0.7 });
    this.emitNoise(p.x, p.z, 12, 'combat');
    let hit = false;
    const weapon = p.weaponDef || MELEE_WEAPONS[0];
    const isPlayer = p === this.player;
    const P = isPlayer ? tierMods('weapons', weapon.tier || 'common') : {};
    const critChance = (isPlayer ? (this.save?.skillLevel?.('precision') || 0) * 0.04 : 0) + (P.crit || 0);
    const crit = critChance > 0 && Math.random() < critChance;
    // Academy bonuses apply to all compatible player weapons and projectiles.
    const academyDmg = isPlayer ? (p.academy?.damageMult ?? 1) : 1;
    const academyRange = isPlayer ? (p.academy?.rangeMult ?? 1) : 1;
    // Prestige buffs store weapons by +10% per level; mythic weapons ascend after five prestiges.
    const weaponMult = isPlayer
      ? (weapon.shopItem ? (p.shopStatMult ?? 1) : (weapon.rarity === 'mythic' ? prestigeMythicMult(this.save) : 1))
      : 1;
    const ascension = (this.time || 0) < (p.ascensionUntil || 0) ? (p.ascensionMult || 4) : 1;
    const boost = (p.adrenalineUntil && (this.time || 0) < p.adrenalineUntil ? 1.5 : 1)
      * ((this.time || 0) < (p.berserkUntil || 0) ? 2 : 1) * ascension * (P.dmg || 1);

    // Guns: hitscan shot at the nearest monster in front of the player.
    if (weapon.kind === 'gun') {
      // Wayne's Revenge Pistol: homing bullets find the nearest enemy. Bosses and mini bosses take 500,000,000 damage; other zombies become ally NPCs.
      if (weapon.storyReward === 'hell' || weapon.id === WAYNE_REVENGE_GUN_ID) {
        let best = null, bd = Infinity;
        for (const m of this.monsters || []) {
          if (!m.alive || m.isStoryWayne || m.isNode || m.isWayneAlly || m.team === 'wayne') continue;
          const d = dist(p.x, p.z, m.x, m.z);
          if (d < bd) { bd = d; best = m; }
        }
        // In Wayne's campaign the pistol also hunts the survivor raiders.
        if (!best && this.story?.isWayne) {
          for (const b of this.aiSurvivors || []) {
            if (!b || !b.alive || b.wayneConverted) continue;
            const d = dist(p.x, p.z, b.x, b.z);
            if (d < bd) { bd = d; best = b; }
          }
        }
        const muzzleY = 1.2;
        if (best) {
          const tx = best.x, ty = best.hitY ?? 1.25, tz = best.z;
          this.effects?.tracer?.(p.x, muzzleY, p.z, tx, ty, tz, WAYNE_REVENGE_COLOR);
          this.effects?.spawnBurst?.(tx, ty, tz, WAYNE_REVENGE_COLOR, 16, 2.6);
          this.effects?.spawnBurst?.(p.x + Math.sin(p.facing || 0) * 0.6, muzzleY, p.z + Math.cos(p.facing || 0) * 0.6, WAYNE_REVENGE_COLOR, 5, 1.4);
          const bossLike = Boolean(best.isBoss || best.isMini || best.isSecretBoss || best.isStoryBoss);
          const isNpc = best instanceof SurvivorAI || best.isRaider;
          if (!bossLike && !isNpc && (best.isZombie || best.isConverted)) {
            if (this.convertEnemyToNpc) this.convertEnemyToNpc(best, 'gun');
            else { best.alive = false; if (this.monsters) this.monsters = this.monsters.filter((m) => m !== best); }
          } else {
            const flat = weapon.flatDamage || WAYNE_REVENGE_GUN_DAMAGE;
            best.takeDamage?.(flat, isPlayer ? 'player' : 'coop', { x: p.x, z: p.z });
          }
          this.shake?.(0.08);
          hit = true;
        } else {
          const fx = p.facing || 0;
          this.effects?.tracer?.(p.x, muzzleY, p.z, p.x + Math.sin(fx) * 14, muzzleY, p.z + Math.cos(fx) * 14, WAYNE_REVENGE_COLOR);
        }
        return;
      }
      const range = (weapon.range || 12) * (P.reach || 1) * academyRange * weaponMult;
      const cone = weapon.cone || 0.28;
      const firearms = isPlayer ? 1 + (this.save?.skillLevel?.('firearms') || 0) * 0.10 : 1;
      let best = null, bd = Infinity;
      for (const m of this.monsters) {
        if (!m.alive || m.isStoryWayne) continue;
        if (this.story?.isWayne && m.isNode) continue; // Wayne does not shoot his own nodes.
        const d = dist(p.x, p.z, m.x, m.z);
        if (d > range) continue;
        const ang = Math.atan2(m.x - p.x, m.z - p.z);
        const diff = Math.abs(((ang - p.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (diff > cone) continue;
        if (d < bd) { bd = d; best = m; }
      }
      // The player can also shoot Wayne's raiders and any hostile NPC.
      if (!best) {
        for (const b of this.aiSurvivors || []) {
          if (!this._playerTargetableNpc(b)) continue;
          const d = dist(p.x, p.z, b.x, b.z);
          if (d > range) continue;
          const ang = Math.atan2(b.x - p.x, b.z - p.z);
          const diff = Math.abs(((ang - p.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          if (diff > cone) continue;
          if (d < bd) { bd = d; best = b; }
        }
      }
      if (best) {
        let dmg = ((weapon.damage || 1) * 12) * weaponMult * (p.damageMult || 1) * firearms * boost * (crit ? 2 : 1) * academyDmg;
        if (P.execute && best.hp / best.maxHp <= (P.executeBelow || 0.4)) dmg *= 1 + P.execute;
        best.takeDamage(dmg, isPlayer ? 'player' : 'coop', { x: p.x, z: p.z });
        if (isPlayer) this.applyAstraOnHit?.(best, dmg, { x: p.x, z: p.z }, 'player');
        let dealt = dmg;
        if (P.bleed) best.applyBurn?.(dmg * P.bleed, 3);
        if (P.splash) {
          for (const m of [...this.monsters]) {
            if (m === best || !m.alive) continue;
            if (dist(best.x, best.z, m.x, m.z) > P.splash) continue;
            const sd = dmg * (P.splashFrac || 0.5);
            m.takeDamage(sd, isPlayer ? 'player' : 'coop', { x: p.x, z: p.z });
            if (P.bleed) m.applyBurn?.(sd * P.bleed, 3);
            dealt += sd;
          }
        }
        const gunSteal = (P.lifesteal || 0) + (isPlayer ? (p.astraLifesteal || 0) : 0);
        if (gunSteal > 0 && p.hp != null) p.hp = Math.min(p.maxHp || p.hp, p.hp + dealt * gunSteal);
        const pellets = Math.max(1, weapon.pellets || 1);
        for (let i = 0; i < pellets; i++) {
          const off = (i - (pellets - 1) / 2) * 0.09;
          this.effects.tracer(p.x, 1.2, p.z, best.x + off, 1.3, best.z + (i % 2 ? 0.07 : -0.07), weapon.color || '#ffd27a');
        }
        if (crit) this.effects.spawnBurst(best.x, 1.3, best.z, '#ffe07a', 8, 1.4);
        this.shake?.(0.05);
        hit = true;
      } else {
        this.effects.tracer(p.x, 1.2, p.z, p.x + Math.sin(p.facing) * range * 0.6, 1.2, p.z + Math.cos(p.facing) * range * 0.6, weapon.color || '#ffd27a');
        this.effects.spawnBurst(p.x + Math.sin(p.facing) * 1.2, 1.1, p.z + Math.cos(p.facing) * 1.2, '#9a948a', 3, 0.9);
      }
      return;
    }

    const reach = (weapon.reach || 2.4) * (P.reach || 1) * academyRange * weaponMult;
    const strength = isPlayer ? (1 + (this.save?.skillLevel?.('strength') || 0) * 0.10) * (1 + (this.save?.achievementBuff?.('melee') || 0)) : 1;
    let dealt = 0;
    const struck = [];
    for (const m of this.monsters) {
      if (!m.alive || m.isStoryWayne) continue;
      if (this.story?.isWayne && m.isNode) continue; // Wayne does not strike his own nodes.
      const d = dist(p.x, p.z, m.x, m.z);
      if (d > reach) continue;
      const ang = Math.atan2(m.x - p.x, m.z - p.z);
      let diff = Math.abs(((ang - p.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > 1.3) continue;
      const fighterBonus = p.def.role === 'Fighter' ? 8 * charMultFor(this, 'juno') : 0;
      let dmg = (((weapon.damage || 1) * 14 + fighterBonus)) * weaponMult * (p.damageMult || 1) * strength * boost * (crit ? 2 : 1) * academyDmg;
      if (P.execute && m.hp / m.maxHp <= (P.executeBelow || 0.4)) dmg *= 1 + P.execute;
      m.takeDamage(dmg, isPlayer ? 'player' : 'coop', { x: p.x, z: p.z });
      if (P.bleed) m.applyBurn?.(dmg * P.bleed, 3);
      dealt += dmg;
      struck.push({ m, dmg });
      hit = true;
      this.effects.tracer(p.x, 1.2, p.z, m.x, 1.3, m.z, weapon.color || '#f2ede3');
      if (crit) this.effects.spawnBurst(m.x, 1.3, m.z, '#ffe07a', 8, 1.4);
      this.shake?.(0.08);
    }
    if (struck.length && isPlayer) this.applyAstraOnHit?.(struck[0].m, struck[0].dmg, { x: p.x, z: p.z }, 'player');
    // Melee can also strike Wayne's raiders and any hostile NPC.
    for (const b of [...(this.aiSurvivors || [])]) {
      if (!this._playerTargetableNpc(b)) continue;
      const d = dist(p.x, p.z, b.x, b.z);
      if (d > reach) continue;
      const ang = Math.atan2(b.x - p.x, b.z - p.z);
      const diff = Math.abs(((ang - p.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > 1.3) continue;
      const rd = ((weapon.damage || 1) * 14) * weaponMult * (p.damageMult || 1) * boost * academyDmg * 0.75;
      b.takeDamage(rd, 'player', p);
      dealt += rd;
      hit = true;
      this.effects.tracer(p.x, 1.2, p.z, b.x, 1.3, b.z, weapon.color || '#8fe8ff');
      this.effects.spawnBurst(b.x, 1.2, b.z, '#c98bff', 8, 1.5);
      this.shake?.(0.08);
    }
    // Legendary weapon perk: hits splatter nearby monsters.
    if (P.splash && struck.length) {
      const splashed = new Set(struck.map((x) => x.m));
      for (const { m: primary, dmg } of struck) {
        for (const m of this.monsters) {
          if (!m.alive || splashed.has(m) || m.isStoryWayne) continue;
          if (dist(primary.x, primary.z, m.x, m.z) > P.splash) continue;
          splashed.add(m);
          const sd = dmg * (P.splashFrac || 0.5);
          m.takeDamage(sd, isPlayer ? 'player' : 'coop', { x: p.x, z: p.z });
          if (P.bleed) m.applyBurn?.(sd * P.bleed, 3);
          dealt += sd;
          this.effects.tracer(primary.x, 1.2, primary.z, m.x, 1.3, m.z, weapon.color || '#f2ede3');
        }
      }
    }
    const meleeSteal = (P.lifesteal || 0) + (isPlayer ? (p.astraLifesteal || 0) : 0);
    if (meleeSteal > 0 && dealt > 0 && p.hp != null) p.hp = Math.min(p.maxHp || p.hp, p.hp + dealt * meleeSteal);
    if (!hit) this.effects.spawnBurst(p.x + Math.sin(p.facing) * 1.2, 1.1, p.z + Math.cos(p.facing) * 1.2, '#9a948a', 3, 0.9);
  }

  damagePlayer(amount, source) {
    if (!this.player?.alive) return;
    this._damageFlash = 1;
    this.camFx.kick = Math.max(this.camFx.kick || 0, 0.85);
    this.player.takeDamage(amount, source);
    if (this.save.settings.haptics) navigator.vibrate?.(35);
    this.caption('You take damage');
  }

  /** A nearby Defender steps in and takes a monster hit meant for a player survivor. */
  helperIntercept(target, amount) {
    if (!target || target.alive === false) return null;
    let guard = null, gd = Infinity;
    for (const s of this.structures || []) {
      if (s.kind !== 'guardHelper' || !s.built || s.dead || s.room?.owner !== 'player') continue;
      const d = Math.hypot(s.x - target.x, s.z - target.z);
      const radius = s.helperGuardRadiusAt ? s.helperGuardRadiusAt() : 4;
      if (d < radius && d < gd) { gd = d; guard = s; }
    }
    if (!guard) return null;
    const dmg = amount * 0.85;
    guard.damage(dmg, 'monster', null);
    this.effects.spawnBurst(guard.x, 1.1, guard.z, '#8fb4ff', 8, 1.6);
    this.audio.play('hit', { volume: 0.5 });
    this.caption('Your Defender takes the hit');
    return guard;
  }

  shake(amount) {
    if (this.save.settings.reduceMotion) return;
    this.shakeAmt = Math.min(1, this.shakeAmt + amount);
  }

  onDoorBroken(room, monster) {
    this.caption(`Door broken: ${room?.name || 'a room'}`);
    if ((this.mode === 'monster' || this.story?.isWayne) && monster && (monster.isPlayer || monster.cloneOwner?.isPlayer)) {
      this.addBlood(monster.isClone ? Math.round(BLOOD_REWARD.door * 0.5) : BLOOD_REWARD.door);
    }
    if (this.mode === 'monster' && monster?.isPlayer) this.tutorial?.event('door');
    if (room === this.playerRoom) this.matchStats.doorBreaks++;
    if (this.save.settings.haptics) navigator.vibrate?.([20, 40, 20]);
    // The monster now knows the room is occupied: walk in and search it.
    if (monster && room) {
      monster.memory = { x: room.center.x, z: room.center.z, t: this.time, lost: false, room };
      monster.state = 'investigate';
      monster.path = null;
      monster.repathTimer = 0;
      monster.doorRoom = null;
    }
    if (room === this.playerRoom) {
      this.ui.toast('Your door is gone. Fight or run!', 'bad');
      this.ui.warning(true, 'YOUR DOOR IS DOWN');
      setTimeout(() => this.ui.warning(false), 2600);
      this.shake(0.5);
    } else if (room.owner) {
      this.ui.toast(`${room.ai?.name || 'A survivor'}'s door broke.`, 'bad');
    }
    this.effects.spawnBurst(room.door.x, 1.2, room.door.z, '#6a4a2a', 18, 3);
  }

  onSurvivorDied(who, killer = null) {
    if (who._deathHandled) return;
    who._deathHandled = true;
    who.alive = false;
    if (who.isPlayer) {
      if (who.coopPartner || (this.coopPlayers || []).includes(who)) this.onCoopGuestDown(who);
      else this.onPlayerDied(who);
      return;
    }
    if (this.world?.rooms) {
      for (const r of this.world.rooms) {
        if (r.owner === 'bot' && r.ai === who) r.ownerDead = true;
      }
    }
    this.ui.toast(`${who.name} has been killed.`, 'bad');
    this.caption(`${who.name} is dead`);
    if (this.mode === 'monster' || this.story?.isWayne) {
      this.tutorial?.event('kill');
      const gain = this.addBlood(BLOOD_REWARD.survivor, false);
      if (gain) this.ui.toast(`+${gain} blood! A survivor is dead.`, 'good');
    }
    // Wayne's campaign: Feast heals his cursed nodes when he kills a raider himself.
    if (this.story?.isWayne && this.player?.feast && killer && (killer.isPlayer || killer === this.player)) {
      for (const n of this.story.nodes || []) {
        if (n.alive) n.hp = Math.min(n.maxHp, n.hp + n.maxHp * 0.12);
      }
      this.effects?.spawnBurst?.(this.player.x, 1.2, this.player.z, '#c8382f', 10, 2);
    }
    this.audio.play('scream', { volume: 0.6 });
    if (this.mode === 'monster') {
      this.matchStats.survivorKills++;
      if (this.aiSurvivors.every((s) => !s.alive)) {
        this.endMatch(true, 'Every survivor in the dorm is dead.');
      }
    }
    // Zombie Horde: an NPC killed by a zombie or monster rises as an intelligent zombie. Story Mode uses its own conversion rules.
    if (this.horde && !this.story && !who.isPlayer) this._convertFallenNpc(who, killer);
  }

  /** Turn a dead NPC into an intelligent zombie that keeps its original look. */
  _convertFallenNpc(who, killer) {
    if (!who || who.isPlayer || who._converted) return null;
    if (!killer || killer.isPlayer || !killer.def?.stats) return null;
    const def = convertedZombieDef(who.def, hordeScale(this.night));
    who._converted = true;
    if (who.mesh) who.mesh.visible = false;
    const m = new Monster(this, def, { x: who.x, z: who.z }, {
      zombie: true, converted: true, convertedDef: who.def, night: this.night, waveTag: 0,
      scale: { hp: 1, speed: 1, damage: 1, doorDamage: 1 }, hpMult: 1, damageMult: 1, doorMult: 1
    });
    this.monsters.push(m);
    this.tempObjects.push(m.mesh);
    m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    this.effects.spawnBurst(who.x, 1.0, who.z, '#8fbf4a', 18, 2.8);
    this.audio.play('zombieTurn', { volume: 0.75 });
    this.ui.toast(`${def.baseName} has turned into an intelligent zombie.`, 'bad');
    this.caption(`${def.baseName} has turned`);
    return m;
  }

  onPlayerDied(who = this.player) {
    if (this.state !== 'playing') return;
    if (who && who !== this.player && (who.coopPartner || (this.coopPlayers || []).includes(who))) { this.onCoopGuestDown(who); return; }
    if (this.coopGuest) { this.onCoopGuestDown(who); return; }
    // Chapter 6: death is not the end. The curse raises the hunter back up, stronger.
    if (this.chapter6) { this.chapter6.onPlayerDeath(); return; }
    // The player stays dead: owned rooms turn red and the run's research is banked now.
    for (const room of this.world?.rooms || []) {
      if (room.owner === 'player') room.ownerDead = true;
    }
    if (this.gladiator) {
      this._saveGladiatorProgress();
      this._finalizeGladiatorRun(false);
      this.audio.play('lose');
      this.audio.setTension(0);
      this.ui.toast('You fell in the arena.', 'bad');
      const g = this.gladiator;
      const variantName = GLADIATOR_VARIANTS[g.variant].name;
      const best = g.variant === 'standard' ? this.save.data.gladiator.standardBest : this.save.data.gladiator.endlessBest;
      setTimeout(() => {
        if (this.state === 'playing' && this.gladiator) {
          this.endMatch(false, `${variantName} ended on Wave ${this.night} with ${this.matchStats.nights} wave${this.matchStats.nights === 1 ? '' : 's'} cleared. Best: ${best}. Cash earned: ${Math.round(g.cashEarned)}. Research earned: ${Math.round(g.researchEarned)}. Ore earned: ${Math.round(g.oreEarned)}.`);
        }
      }, 900);
      return;
    }
    this.bankRunResearch();
    this.audio.play('lose');
    this.audio.setTension(0);
    this.ui.toast('You died in the dark.', 'bad');
    setTimeout(() => this.endMatch(false, 'The dorm keeps you.'), 900);
  }

  onMonsterKilled(monster) {
    if (monster?.isClone) {
      this.caption('A fake clone fades away');
      return;
    }
    // Astra permanent kill tracking, Soul Harvest and Devourer of Worlds scaling.
    this._astraOnKill?.(monster);
    if (monster?.isGladiator && this.gladiator) {
      const g = this.gladiator;
      g.kills = (g.kills || 0) + 1;
      g.waveKills = (g.waveKills || 0) + 1;
      this.matchStats.kills = (this.matchStats.kills || 0) + 1;
      if (monster.isBoss || monster.isSecretBoss) this.matchStats.bossKills = (this.matchStats.bossKills || 0) + 1;
      this.save.addStat('kills');
      const reward = gladiatorKillReward(this.night);
      const cashAdded = Math.max(0, this.addResource('cash', reward.cash));
      const researchAdded = Math.max(0, this.addResource('research', reward.research));
      const oreAdded = reward.ore > 0 ? Math.max(0, this.addResource('ore', reward.ore)) : 0;
      g.cashEarned += cashAdded;
      g.researchEarned += researchAdded;
      g.oreEarned += oreAdded;
      this.shake?.(monster.isChampion ? 0.3 : 0.12);
      this.audio.play('hit', { volume: 0.5 });
      this.ui.toast(`${monster.name} defeated: +${cashAdded} cash, +${researchAdded} research${oreAdded ? `, +${oreAdded} ore` : ''}.`, 'good');
      this.caption(`${monster.name} falls`);
      this._checkAchievements?.();
      return;
    }
    if (this.horde && monster?.isZombie) {
      this.hordeKills = (this.hordeKills || 0) + 1;
      if (monster.isBoss) {
        this.hordeBossKills = (this.hordeBossKills || 0) + 1;
        const bonus = 600 + this.night * 40;
        this.addResource('cash', bonus);
        this.ui.toast(`${monster.name} is defeated! +${bonus} cash.`, 'good');
        this.caption(`${monster.name} falls`);
        this.audio.play('win', { volume: 0.45 });
        this.shake(0.4);
      }
    }
    // Expansion: codex kills, mutations, secret bosses, contracts, lore, quest, mastery and rewards.
    if (this.save && monster) {
      const rawDef = monster.def || {};
      const def = monster.secretBossId ? { ...rawDef, id: monster.secretBossId, name: monster.name } : rawDef;
      const boss = Boolean(monster.isBoss || monster.isSecretBoss);
      const mini = Boolean(monster.isMini);
      if (monster.mutations?.length) onMutantDeath(monster, this);
      const msgs = expansionEvent(this.save, 'kill', {
        def, id: def.id, boss: boss || mini, mini,
        secretBossId: monster.secretBossId || null, questBoss: Boolean(monster.isQuestBoss),
        mutations: monster.mutations || [], zombie: Boolean(monster.isZombie)
      }, this, { skipSave: true });
      for (const m of msgs.slice(0, 2)) if (m) this.ui?.toast?.(m, 'good');
    }
    this.caption(`${monster?.name || 'A monster'} is destroyed`);
    this.matchStats.kills++;
    if (monster?.isBoss || monster?.isSecretBoss) this.matchStats.bossKills = (this.matchStats.bossKills || 0) + 1;
    this.save.addStat('kills');
    this._checkAchievements?.();
    if (this.mode === 'solo') {
      const id = monster?.modelDef?.id || monster?.def?.id;
      if (id) {
        if (!this.monsterKillBuffs) this.monsterKillBuffs = {};
        this.monsterKillBuffs[id] = (this.monsterKillBuffs[id] || 0) + 1;
      }
      this.ui.toast(`${monster.name} is destroyed.`, 'good');
      this.addResource('cash', 60);
      const a = this.save.achievement('killer');
      if (a) this.ui.toast(`Achievement: ${a.name}`, 'good');
    } else {
      this.ui.toast('You were destroyed. Reform in a moment…', 'bad');
      this.respawnTimer = 8;
    }
  }

  /* =============================== loop =============================== */
  loop() {
    requestAnimationFrame(this.loop);
    this.input.pollGamepad?.();
    const dtRaw = this.clock.getDelta();
    let dt = Math.min(dtRaw, 0.05);
    // Hit stop: a heavy blow briefly slows the action for impact.
    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - dtRaw);
      dt *= 0.12;
    }
    this.fps = lerp(this.fps, dtRaw > 0 ? 1 / dtRaw : 60, 0.05);
    // Adaptive resolution: lower the pixel ratio when the device struggles.
    // Endless runs go on for hours, so they react sooner and may drop lower.
    this._perfTimer = (this._perfTimer || 0) + dtRaw;
    const perfEvery = this.endless ? 2 : 3;
    if (this.state === 'playing' && this._perfTimer > perfEvery) {
      this._perfTimer = 0;
      const cap = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio);
      const cur = this.renderer.getPixelRatio();
      const floor = this.endless ? 0.55 : 0.7;
      const lowFps = this.endless ? this.fps < 30 : this.fps < 27;
      if (lowFps && cur > floor + 0.01) {
        this.renderer.setPixelRatio(Math.max(floor, cur - (this.endless ? 0.2 : 0.15)));
        this.postfx?.resize(window.innerWidth, window.innerHeight, this.renderer.getPixelRatio());
      } else if (lowFps) {
        // Resolution is already at the floor: drop lamp shadows first, then post effects.
        if (!this._lowFxStepped) {
          this._lowFxStepped = true;
          this.world?.downgradeLampShadows?.();
        } else {
          this.postfx?.degrade();
        }
      } else if (this.fps > 55 && cur < cap - 0.01) {
        this.renderer.setPixelRatio(Math.min(cap, cur + 0.1));
        this.postfx?.resize(window.innerWidth, window.innerHeight, this.renderer.getPixelRatio());
      }
    }
    if (this.state === 'playing' && !this.paused) {
      try {
        if (this.coopGuest) this.updateCoopGuest(dt);
        else this.update(dt);
      } catch (err) {
        console.error('Game update failed', err);
        logError('update', err);
        this.errorCount = getErrors().length;
        this.paused = true;
        this.ui.toast('A game error occurred. Paused to protect your save. Details are in Profile.', 'bad');
      }
    } else {
      this.effects.update(dt);
      this.world?.update(dt, this.cam.target);
    }
    this.updateCamera(dt);
    this._updateGoalMarker();
    this._updateContactShadows();
    this._updatePostFX(dtRaw);
    this.postfx.render(dt);
    this.save.tick(dt);
    this.online?.tick(dt);
    if (this.save.saveFailed && !this._saveWarned) {
      this._saveWarned = true;
      this.ui.toast('Storage is full. Progress may not save. Export your save from Profile.', 'bad');
    } else if (!this.save.saveFailed) {
      this._saveWarned = false;
    }
  }

  update(dt) {
    // Story note pause and Expedition path pause: the game waits for the player choice.
    if (this.story?.storyPaused || this.expedition?.paused) { this.updateHud(1 / 60); return; }
    this.time += dt;
    if (this.survivorDef?.id === 'bram' && this.state === 'playing') {
      this._secretComputerT = (this._secretComputerT || 0) - dt;
      if (this._secretComputerT <= 0) { this._secretComputerT = 0.25; this.syncSecretComputer?.(); }
    }
    if (this.state === 'playing' && (this._continueEligible() || this._storyRunEligible())) {
      this._continueTick = (this._continueTick || 0) + dt;
      if (this._continueTick >= 2) { this._continueTick = 0; this._saveRunState(); }
    }
    if (this.coop && this.mode === 'solo' && this.state === 'playing') this.syncCoopDropIns();
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.6);
    this._damageFlash = Math.max(0, (this._damageFlash || 0) - dt * 2.2);
    this.camFx.kick = Math.max(0, (this.camFx.kick || 0) - dt * 3.2);
    // First-run grace: the prep timer waits while a new survivor reads the guide.
    if (!this.tutorial?.holdPrep?.()) this.timer = Math.max(0, this.timer - dt);

    // ---- phase timers ----
    if (this.chapter6) {
      // Chapter 6 runs its own hunt flow inside chapter6.update(dt).
    } else if (this.gladiator) {
      this._updateGladiator(dt);
    } else if (this.mode === 'solo') {
      if (this.phase === 'prep' && this.timer <= 0) this.startNight();
      else if (this.horde && this.phase === 'night') this._updateHorde(dt);
      else if (this.phase === 'night' && (this.timer <= 0 || (this.phase !== 'prep' && this.nightCleared?.()))) this.endNight();
    } else {
      if (this.timer <= 0) {
        if (this.aiSurvivors.some((s) => s.alive)) this.endMatch(false, 'Dawn came. The survivors lived.');
        return;
      }
      if (this.respawnTimer > 0) {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0) this.respawnPlayerMonster();
      }
    }

    // ---- player ----
    const move = this.input.readMove();
    if (this.mode === 'solo' && this.player) {
      const cy = Math.cos(this.cam.yaw), sy = Math.sin(this.cam.yaw);
      const worldMove = {
        x: cy * move.x + sy * move.z,
        z: -sy * move.x + cy * move.z,
        sprint: move.sprint
      };
      this.player.update(dt, worldMove);
      if (!this.chapter6) {
        this.syncPlayerRoom();
        this.collectSleepIncome(dt);
      }
      if (this.coopPlayers?.length) this.updateCoopPartners(dt);
    }
    if (this.story) this._updateStory(dt);
    this._updateExpansion(dt);
    this.updateAstra(dt);

    // ---- AI survivors ----
    const actor = this.actor();
    for (const b of this.aiSurvivors) {
      if (!b.alive) { b.char.update(dt); continue; }
      const far = actor && dist(b.x, b.z, actor.x, actor.z) > 22;
      if (far && !this._aiFrame) { b.char.update(dt); continue; }
      b.update(dt);
    }
    this._aiFrame = !this._aiFrame;

    // ---- monsters ----
    // Horde performance: near enemies update every frame, mid every 2nd frame, far every 3rd.
    this._monsterFrame = (this._monsterFrame || 0) + 1;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      if (m.isPlayer) { m.update(dt); continue; }
      const dActor = actor ? dist(m.x, m.z, actor.x, actor.z) : 0;
      if (this.horde) {
        // Far zombies skip frames but keep the full elapsed time, so they move at normal speed.
        const skip = (dActor > 42 && this._monsterFrame % 3 !== 0) || (dActor > 26 && this._monsterFrame % 2 !== 0);
        if (skip) { m._pendingDt = Math.min(0.15, (m._pendingDt || 0) + dt); continue; }
        const step = Math.min(0.15, dt + (m._pendingDt || 0));
        m._pendingDt = 0;
        m.update(step);
        continue;
      }
      const far = actor && dActor > 28;
      if (far && this._aiFrame) continue;
      m.update(dt);
    }
    // Dead monsters stay on the floor: settle the fall once, then keep the body.
    for (const c of this.corpses || []) {
      if ((c.rig?.deadT ?? 1) < 1) c.rig.update(dt);
    }

    // ---- structures ----
    for (const s of [...this.structures]) s.update(dt);

    // ---- world & effects ----
    this.world.update(dt, actor || this.cam.target);
    if (this.world.consumeLightning?.()) {
      this.audio.play('thunder', { volume: 0.6 });
      this.caption('Thunder rolls');
      if (this.phase === 'night') this.shake(0.14);
    }
    if (this.chapter6) this.chapter6.update(dt);
    this.effects.update(dt);
    this._updateFloats(dt);
    this.updateAlarms();
    this.updateDarkness();
    this.updateBuildMarkers(dt);
    if (this.rangeCircleStruct && (this.rangeCircleStruct.dead || !this.rangeCircleStruct.built)) {
      const dead = this.rangeCircleStruct;
      if (this.selectedStructure === dead) this.closeStructure();
      else this.hideRangeCircle();
    }
    this.updateInteractionPrompt();
    this.updateHud(dt);

    // ---- audio tension ----
    if (!this.chapter6) {
      const tension = this.mode === 'monster' ? 0.8 : this.nightTension();
      this.audio.setTension(tension);
    }

    if (dt > 0) this.save.tick(dt);
  }

  collectSleepIncome(dt) {
    const p = this.player;
    if (!p?.sleeping) return;
    const bed = p.room?.structures.find((s) => s.kind === 'bed' && s.built && !s.dead);
    if (bed) {
      const traitIncome = ROOM_TRAITS[p.room?.trait]?.income || 1;
      const rate = bed.incomeAt() * traitIncome;
      this.addResource('cash', rate * dt);
      this._cashTick = (this._cashTick || 0) + dt;
      this._sleepCashAcc = (this._sleepCashAcc || 0) + rate * dt;
      if (this._cashTick > 2) {
        this._cashTick = 0;
        this.audio.play('cash', { volume: 0.5 });
        const gain = Math.max(1, Math.round(this._sleepCashAcc));
        this._sleepCashAcc = 0;
        this.floatText(`+$${gain}`, p.x, p.z, 'cash', { y: 2.1, maxLife: 1.2 });
      }
    }
    // wake if danger arrives
    const danger = this.monsters.some((m) => m.alive && p.room && dist(m.x, m.z, p.room.center.x, p.room.center.z) < 6.5);
    if (danger) {
      p.wake();
      this.ui.toast('You wake. Something is in the room.', 'bad');
    }
    if (this.phase === 'night' && p.room && p.room.door.hp < p.room.door.maxHp * 0.5) {
      p.wake();
    }
  }

  nightTension() {
    const p = this.player;
    if (!p) return 0;
    let nearest = 1e9;
    for (const m of this.monsters) if (m.alive) nearest = Math.min(nearest, dist(m.x, m.z, p.x, p.z));
    if (this.phase === 'prep') return nearest < 20 ? 0.35 : 0.1;
    if (nearest < 10) return 1;
    if (nearest < 24) return 0.6;
    return 0.25;
  }

  actor() {
    if (this.mode === 'monster') return this.monsterPlayer;
    return this.player;
  }

  updateAlarms() {
    for (const room of this.world.rooms) {
      if (room.alarm && this.time > (room.alarmUntil || 0)) room.alarm = false;
    }
  }

  updateDarkness() {
    const dark = this.time < this.darkUntil;
    const mut = this.mutator?.id;
    const expFog = this.phase === 'night' && this.expedition?.hazard === 'fog';
    const base = this.quality.fog;
    if (this.scene.fog) this.scene.fog.density = base * (dark ? 2.7 : (mut === 'fog' || expFog) ? 2.4 : 1);
    const hemiBase = mut === 'blackout' ? 0.18 : 1.35;
    const ambientBase = mut === 'blackout' ? 0.1 : 0.55;
    // Lightning adds a short wash on top of the current room light (whiteout, night or blackout).
    const flash = Math.max(0, Number(this.world?.lightningFlash) || 0);
    if (this.world?.hemi) this.world.hemi.intensity = (dark ? 0.4 : hemiBase) + flash * 1.6;
    if (this.world?.ambientLight) this.world.ambientLight.intensity = (dark ? 0.15 : ambientBase) + flash * 0.6;
  }

  /* ---- floating feedback text, post effects and camera life ---- */
  /** Queue a world-space floating label (damage, cash, repairs). */
  floatText(text, x, z, kind = 'info', opts = {}) {
    if (!text || !this.ui?.floatText) return;
    if (this.floats.length > 28) {
      const old = this.floats.shift();
      old.el?.remove?.();
    }
    const el = this.ui.floatText(text, kind);
    if (!el) return;
    this.floats.push({
      el, x, z, y: opts.y ?? 2.0, kind, life: 0,
      maxLife: opts.maxLife ?? 1.05, rise: opts.rise ?? 1.1
    });
  }

  _clearFloats() {
    for (const f of this.floats || []) f.el?.remove?.();
    this.floats = [];
    this.ui?.clearFloats?.();
  }

  _updateFloats(dt) {
    if (!this.floats?.length) return;
    const w = window.innerWidth, h = window.innerHeight;
    const v = this._floatVec || (this._floatVec = new THREE.Vector3());
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life += dt;
      if (f.life >= f.maxLife) {
        f.el.remove();
        this.floats.splice(i, 1);
        continue;
      }
      f.y += f.rise * dt;
      v.set(f.x, f.y, f.z).project(this.camera);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) {
        f.el.style.opacity = '0';
        continue;
      }
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      const fade = Math.min(1, f.life * 8) * Math.min(1, (f.maxLife - f.life) * 4);
      const grow = 0.86 + Math.min(1, f.life * 7) * 0.2;
      f.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${grow.toFixed(2)})`;
      f.el.style.opacity = fade.toFixed(2);
    }
  }

  /** Soft dark pools under the player, monsters and built structures. */
  _updateContactShadows() {
    const cs = this.contactShadows;
    if (!cs) return;
    cs.begin();
    const p = this.player;
    if (p && p.alive !== false && !p.sleeping) cs.add(p.x, p.z, 0.52, 0.95);
    const mp = this.monsterPlayer;
    if (mp && mp.alive) cs.add(mp.x, mp.z, Math.max(0.5, mp.radius || 0.45), 0.9);
    for (const m of this.monsters || []) {
      if (!m || !m.alive || m.isClone || m.mesh?.visible === false) continue;
      cs.add(m.x, m.z, Math.max(0.38, m.radius || 0.48), 0.85);
    }
    for (const s of this.structures || []) {
      if (!s || s.dead || !s.group || s.group.visible === false) continue;
      const g = s.group;
      if (s.isHelper) { cs.add(g.position.x, g.position.z, 0.42, 0.8); continue; }
      // Built structures sit at 0.5 scale while they are under construction.
      const built = s.built !== false;
      cs.add(g.position.x, g.position.z, built ? 0.62 : 0.4, built ? 0.75 : 0.45);
    }
    cs.end();
  }

  /** Push damage, low-health and monster-vision state into the post grade. */
  _updatePostFX(dt) {
    if (!this.postfx) return;
    let low = 0;
    let mon = 0;
    if (this.state === 'playing') {
      const actor = this.actor();
      if (this.mode === 'monster' && actor && actor === this.monsterPlayer) mon = 1;
      const hp = actor?.hp, max = actor?.maxHp;
      if (!this.chapter6 && hp != null && max > 0 && actor.alive !== false && hp < max * 0.35) {
        low = clamp(1 - hp / (max * 0.35), 0, 1) * 0.85;
      }
    }
    this.postfx.setAtmosphere({ damage: this._damageFlash || 0, lowHealth: low, monster: mon });
  }

  updateBuildMarkers(dt) {
    const t = performance.now() * 0.003;
    for (const m of this.buildMarkers) {
      m.material.opacity = 0.55 + Math.sin(t + m.position.x) * 0.25;
      m.scale.setScalar(1 + Math.sin(t * 1.3 + m.position.z) * 0.06);
    }
  }

  updateInteractionPrompt() {
    const p = this.player;
    if (this.chapter6) { this.chapter6.updatePrompt(); return; }
    if (this.mode !== 'solo') {
      this.ui.prompt(null);
      const tip = this.mode === 'monster' ? this.tutorial?.hint?.() : null;
      this.ui.setHint(tip || '');
      return;
    }
    if (!p?.alive || this.paused) { this.ui.prompt(null); return; }
    // The hint line always says what to do next, even while a USE prompt is shown.
    if (p.sleeping) {
      this.ui.setHint('Free camera: move the stick or WASD to look around. Drag to turn. USE wakes you.');
    } else if (p.hidden) {
      this.ui.setHint('You are hidden. Press USE or H to come out.');
    } else if (this.pendingBuild) {
      this.ui.setHint('Tap a glowing slot to build');
    } else {
      const tip = this.guidanceHint();
      if (tip) this.ui.setHint(tip);
    }
    if (p.sleeping) { this.ui.prompt('Wake up', 'E'); return; }
    if (p.hidden) { this.ui.prompt('Come out', 'E'); return; }
    if (this.gladiator) {
      const g = this.gladiator;
      const inArena = this.world.isInArena(p.x, p.z);
      if (inArena) {
        const alive = this._gladiatorAlive().length;
        if (g.phase === 'prep') {
          this.ui.prompt(null);
          if (!this.pendingBuild) this.ui.setHint(this.timer > 0.05 ? `Next wave starts in ${Math.ceil(this.timer)} s. Stay in the arena.` : 'Get ready: the next wave starts now.');
        } else {
          this.ui.prompt(null);
          if (!this.pendingBuild) this.ui.setHint(`Defeat all enemies in the arena (${alive} left).`);
        }
        return;
      }
      const station = this._nearestStation(p);
      const sp = this._stationPrompt(station);
      if (sp) {
        this.ui.prompt(sp.label, 'E');
        this.ui.setHint(sp.hint);
        return;
      }
      this.ui.prompt(null);
      if (!this.pendingBuild) {
        this.ui.setHint(g.phase === 'prep'
          ? `Build with B, expand your quarter, then enter the arena through the east iron gate to start Wave ${this.night}.`
          : `Step into the arena and defeat all enemies (${this._gladiatorAlive().length} left).`);
      }
      return;
    }
    const scrap = this.world.scrap.find((s) => !s.taken && dist(s.x, s.z, p.x, p.z) < 2.1);
    if (scrap) { this.ui.prompt('Collect scrap', 'E'); return; }
    const room = this.world.roomAt(p.x, p.z);
    if (room && !room.owner) {
      const trait = room.trait && room.trait !== 'normal' ? ` · ${ROOM_TRAITS[room.trait].name}` : '';
      this.ui.prompt(`Claim ${room.name}${trait}`, 'E');
      return;
    }
    if (room && room.owner === 'player') {
      const vent = room.structures.find((s) => s.kind === 'vent' && s.built && !s.dead && dist(s.slot.x, s.slot.z, p.x, p.z) < 2.3);
      if (vent) {
        const other = this.otherVent(vent);
        this.ui.prompt(other ? `Enter vent to ${other.room?.name || 'the other room'}` : 'Vent needs a second built vent', 'E');
        return;
      }
      const bed = room.structures.find((s) => s.kind === 'bed' && s.built && !s.dead);
      if (bed && dist(bed.slot.x, bed.slot.z, p.x, p.z) < 2.4) { this.ui.prompt('Sleep — earn cash', 'E'); return; }
      if (dist(room.door.x, room.door.z, p.x, p.z) < 2.6 && room.door.hp < room.door.maxHp) {
        this.ui.prompt(room.door.broken ? 'Rebuild broken door (base door)' : 'Repair door', 'E');
        return;
      }
      const touch = this.touchingClaimTarget(room);
      if (touch) { this.ui.prompt(`Claim adjoining ${touch.name}`, 'E'); return; }
      if (!room.structures.some((s) => s.kind === 'bed')) { this.ui.prompt('Press B to build a bed', 'B'); return; }
    }
    if (room && room.owner && room.owner !== 'player') {
      if (room.ownerDead && this.securityUnlocked()) { this.ui.prompt(`Take over ${room.name}`, 'E'); return; }
      this.ui.prompt(`${room.name} is taken`, '');
      return;
    }
    this.ui.prompt(null);
  }

  /** One short "what to do next" line for the HUD hint area. */
  guidanceHint() {
    if (this.mode !== 'solo' || !this.player?.alive) return null;
    const tip = this.tutorial?.hint?.();
    if (tip) return tip;
    const room = this.playerRoom;
    if (!room) {
      return this.phase === 'night'
        ? 'Find an empty bedroom. Claim it with USE, then build a bed.'
        : 'Walk into a bedroom and press USE to claim it';
    }
    const mine = this.structures.filter((s) => s.room === room && !s.dead);
    if (!mine.some((s) => s.kind === 'bed')) return 'Open BUILD (B), choose Bed and tap a glowing slot';
    const built = mine.filter((s) => s.built);
    const has = (k) => built.some((s) => s.kind === k);
    const generators = built.filter((s) => s.kind === 'generator');
    const theo = this.player.def.id === 'theo' ? 1.2 : 1;
    let powerRate = Big.zero;
    for (const s of generators) powerRate = powerRate.add(toBig(s.generatorPowerAt()));
    powerRate = powerRate.mulNum(theo);
    const secBehavior = (s) => s.def?.behavior || s.kind;
    const usesPower = built.some((s) => isTurretKind(s.kind) || ['electricTrap', 'flameTrap'].includes(secBehavior(s)) || ['camera', 'thermalCamera', 'motionSensor', 'radarSensor', 'strobeLight', 'repairStation', 'medStation'].includes(secBehavior(s)));
    const hasDefense = built.some((s) => isTurretKind(s.kind) || isTrapKind(s.kind) || ['barricade', 'motionSensor', 'radarSensor', 'strobeLight', 'alarm'].includes(secBehavior(s)));
    const ores = ['copperOre', 'silverOre', 'goldOre', 'crystalOre'];
    if (this.phase === 'prep') {
      if (usesPower && powerRate.sign <= 0) {
        const gc = STRUCTURES.generator.cost;
        return this.resources.cash >= gc.cash
          ? 'Your defenses need electric. Open BUILD (B) and build a Generator.'
          : `Save ${gc.cash} cash for a Generator (B). Turrets need electric.`;
      }
      if (!hasDefense) return 'Open BUILD (B) and add a gun turret or barricade before nightfall';
      const owned = ores.some(has);
      const affordableOre = ores.find((k) => !this.bannedBuilds.has(k) && this.resources.power >= STRUCTURES[k].cost.power);
      if (!owned && affordableOre) {
        return `You have ${formatBig(this._resBig('power'))} electric. Build ${STRUCTURES[affordableOre].name} (B) to turn electric into cash.`;
      }
      const nextOre = ores.find((k) => !this.bannedBuilds.has(k) && !has(k));
      if (powerRate.sign > 0 && nextOre && this.timer > 12) {
        return `Ores cost electric: ${STRUCTURES[nextOre].name} needs ${STRUCTURES[nextOre].cost.power}. You have ${formatBig(this._resBig('power'))}.`;
      }
      if (powerRate.sign <= 0 && !usesPower && this.timer > 20) return 'Generators make +8 electric/s and +0.5 scrap/s. Build one (B) for turrets and ores';
      if (this.timer > 25) return 'Stand at your bed and press USE to sleep for cash';
      return `Night falls in ${Math.ceil(this.timer)} s. Hold your door.`;
    }
    if (usesPower && powerRate.sign <= 0) return 'Your defenses have no electric. Build a Generator (B).';
    if (room.door.hp < room.door.maxHp) return 'Your door is damaged. Press REPAIR or USE at the door';
    return `Survive until dawn: ${Math.ceil(this.timer)} s`;
  }

  onStructureBuilt(struct) {
    this.tutorial?.event('build');
    if (struct.def.kind === 'defense' || struct.def.doorArmor) this.tutorial?.event('defend');
    if (struct.kind === 'expand') this.expandRoom(struct.room);
    if (struct.kind === 'healthStation' && struct.room === this.playerRoom) struct.charge = struct.healthCapAt();
    if (this.survivorDef?.id === 'bram' && struct.kind !== 'computerStation') this.syncSecretComputer?.();
    if (this.gladiator && struct.room === this.playerRoom) this._saveGladiatorProgress();
    if (struct.kind === 'diamondSwitch' && struct.on) this.refreshDiamondDoors?.();
    if (struct.kind === 'repairStation' && struct.level >= 3 && this.playerRoom
      && this.ui?.buildPanel && !this.ui.buildPanel.classList.contains('hidden')) {
      this.ui.openBuild?.(this.playerRoom, this.pendingBuild);
    }
    this.checkWayneDiamond(struct.room);
  }

  /** True when any owned room has a built Repair Station at LV 3 or higher. */
  hasRepairBenchLv3() {
    const rooms = this.world?.rooms?.length
      ? this.world.rooms.filter((r) => r.owner === 'player')
      : (this.playerRoom ? [this.playerRoom] : []);
    for (const r of rooms) {
      if ((r.structures || []).some((s) => (
        s && s.kind === 'repairStation' && s.built && !s.dead && (s.level || 1) >= 3
      ))) return true;
    }
    return false;
  }

  /** True when a built Toggle Switch is turned on. Works for every character and mode. */
  hasActiveDiamondSwitch() {
    return (this.structures || []).some((s) => (
      s && s.kind === 'diamondSwitch' && s.built && !s.dead && s.on
    ));
  }

  /** Diamond Doors are active from Wayne's permanent latch or an ON Toggle Switch. */
  diamondDoorActive() {
    return Boolean(this.wayneDiamondUnlocked || this.hasActiveDiamondSwitch());
  }

  /**
   * Set or clear Diamond Doors on every owned room entrance and connecting door.
   * Works for any character, any mode and online co-op while a Toggle Switch is
   * on, or after Wayne's Repair Station latch unlocks.
   */
  refreshDiamondDoors() {
    const active = this.diamondDoorActive();
    let changed = 0;
    const rooms = this.world?.rooms?.length
      ? this.world.rooms.filter((r) => r.owner === 'player')
      : (this.playerRoom ? [this.playerRoom] : []);
    for (const r of rooms) {
      if (!r || r.owner !== 'player' || !r.door) continue;
      if (active) {
        if (r.door.diamond && !r.door.broken) continue;
        r.door.diamond = true;
        r.door.visualLevel = 0;
        r.door.broken = false;
        this.world?.refreshDoor?.(r);
        changed++;
      } else if (r.door.diamond) {
        r.door.diamond = false;
        r.door.visualLevel = 0;
        this.world?.refreshDoor?.(r);
        changed++;
      }
    }
    for (const d of this.world?.adjoiningDoors || []) {
      if (!d) continue;
      if (d.a?.owner !== 'player' && d.b?.owner !== 'player') continue;
      if (active) {
        if (d.diamond && !d.broken) continue;
        d.diamond = true;
        d.broken = false;
        d.level = 1;
        if (this.world._doorVisual) this.world._doorVisual({ door: d });
        changed++;
      } else if (d.diamond) {
        d.diamond = false;
        if (this.world._doorVisual) this.world._doorVisual({ door: d });
        changed++;
      }
    }
    return changed;
  }

  /** Turn a built Toggle Switch on or off. Guests ask the host and get the result in the snapshot. */
  setDiamondSwitch(struct, on = !struct?.on) {
    if (!struct || struct.dead || struct.kind !== 'diamondSwitch') return false;
    if (!struct.built) {
      this.ui?.toast?.('Finish building the Toggle Switch first.', 'bad');
      return false;
    }
    const want = Boolean(on);
    if (this.coopGuest) {
      const idx = this.playerRoom ? this.playerRoom.slots.indexOf(struct.slot) : -1;
      if (idx >= 0) this.coopCommand('toggleSwitch', { slot: idx, on: want ? 1 : 0 });
      return want;
    }
    struct.on = want;
    this.refreshDiamondDoors();
    this.audio?.play?.('click');
    this.ui?.toast?.(want
      ? 'Toggle Switch ON: Diamond Doors active and movement speed set to base speed.'
      : 'Toggle Switch OFF: Diamond Doors turned off and normal speed restored.', want ? 'good' : '');
    this.ui?.refreshStructure?.();
    return want;
  }

  /** UI action: flip the selected Toggle Switch. */
  toggleSelectedSwitch() {
    const s = this.selectedStructure;
    if (!s || s.dead || s.kind !== 'diamondSwitch') return false;
    return this.setDiamondSwitch(s, !s.on);
  }

  /**
   * Wayne's hidden Diamond Door wakes up when a built Repair Station in an owned
   * room reaches level 3. Before that the door is a normal door and nothing tells
   * the player about the Diamond Door. The unlock is a permanent latch for the
   * rest of the run: upgrading, disabling, destroying or salvaging the Repair
   * Station never takes the Diamond Door away.
   */
  checkWayneDiamond(room = this.playerRoom) {
    if ((this.mode && this.mode !== 'solo') || this.survivorDef?.id !== 'wayne') return false;
    const owned = this.world?.rooms?.length
      ? this.world.rooms.filter((r) => r.owner === 'player')
      : (room ? [room] : []);
    if (!owned.length) return false;
    // Once lit, the latch never depends on the Repair Station again. Put the
    // Diamond Door back on any owned room or connecting door that lacks it.
    if (this.wayneDiamondUnlocked) return this.applyWayneDiamond() > 0;
    const ready = owned.find((r) => (r.structures || []).some((s) => (
      s && s.kind === 'repairStation' && s.built && !s.dead && s.level >= 3
    )));
    if (!ready) return false;
    this.wayneDiamondUnlocked = true;
    this.applyWayneDiamond();
    return true;
  }

  /** Wayne's Diamond Door: put a diamond door on every owned room entrance and connecting door. */
  applyWayneDiamond(room = null) {
    if (!this.wayneDiamondUnlocked) return 0;
    let changed = 0;
    const rooms = room
      ? [room]
      : (this.world?.rooms?.length
        ? this.world.rooms.filter((r) => r.owner === 'player')
        : (this.playerRoom ? [this.playerRoom] : []));
    for (const r of rooms) {
      if (!r || r.owner !== 'player' || !r.door || r.door.diamond) continue;
      r.door.diamond = true;
      r.door.visualLevel = 0;
      r.door.broken = false;
      this.world?.refreshDoor?.(r);
      changed++;
    }
    for (const d of this.world?.adjoiningDoors || []) {
      if (!d || d.diamond) continue;
      if (d.a?.owner !== 'player' && d.b?.owner !== 'player') continue;
      if (room && d.a !== room && d.b !== room) continue;
      d.diamond = true;
      d.broken = false;
      d.level = 1;
      if (this.world._doorVisual) this.world._doorVisual({ door: d });
      changed++;
    }
    return changed;
  }

  /** Expansion Gear: open one more outer bay behind the room, adding floor and build spots. */
  expandRoom(room, silent = false) {
    if (!room || room.noExpand) return 0;
    const current = Number(room.expandLevel) || (room.expanded ? 1 : 0);
    if (current >= MAX_EXPANSIONS) return 0;
    const base = room.slots.length;
    if (!this.world?.expandRoomGeometry || !this.world.expandRoomGeometry(room)) return 0;
    const slots = expansionSlotPositions(room).map((p) => ({ x: p.x, z: p.z, structure: null, extra: true }));
    // Re-bind built structures to the closest new slot; they stay in the room.
    for (const s of room.structures) {
      if (!s.slot || s.dead) { if (s.slot && s.slot.structure === s) s.slot.structure = null; continue; }
      let best = null, bd = Infinity;
      for (const slot of slots) {
        if (slot.structure) continue;
        const dd = dist(slot.x, slot.z, s.slot.x, s.slot.z);
        if (dd < bd) { bd = dd; best = slot; }
      }
      if (s.slot.structure === s) s.slot.structure = null;
      if (best) {
        best.structure = s;
        s.slot = best;
        s.group?.position.set(best.x, 0, best.z);
      }
    }
    room.slots = slots;
    room.baseSpots = base;
    room.expanded = true;
    room.expandLevel = current + 1;
    // The minimap grid and room outline changed; rebuild its cached base.
    this.ui.initMinimap?.(this.world);
    if (!silent) {
      this.effects.spawnBurst(room.center.x, 1.2, room.center.z, '#8fd6ff', 26, 4);
      this.audio.play('build');
      this.ui.toast(`Room expanded (${room.expandLevel}/${MAX_EXPANSIONS}): ${slots.length} build spots.`, 'good');
      if (this.pendingBuild) this.showBuildMarkers();
    }
    return slots.length - base;
  }

  /* ============================ GLADIATOR MODE ============================ */
  /** Restore the saved Gladiator quarter structures into the freshly built arena world. */
  _restoreGladiatorRoom(gs) {
    const room = this.playerRoom;
    if (!gs || !room) return;
    for (const rec of Array.isArray(gs.structures) ? gs.structures : []) {
      if (!rec || !GLADIATOR_STRUCTURES.includes(rec.kind)) continue;
      const slot = room.slots[rec.slot];
      if (!slot || slot.structure) continue;
      const s = new Structure(this, room, rec.kind, slot, Math.max(1, Math.floor(Number(rec.level) || 1)));
      s.group.userData.structure = s;
      s.group.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
      this.tempObjects.push(s.group);
      if (rec.built === false) {
        s.built = false;
        s.buildProgress = 0;
      } else {
        s.built = true;
        s.buildProgress = s.def.buildTime;
        s.group.scale.setScalar(1);
        s.group.position.y = 0;
        if (s.kind === 'healthStation') s.charge = s.healthCapAt();
      }
    }
    room.owner = 'player';
    room.ownerIsPlayer = true;
  }

  /** Save the Gladiator quarter, ore, generator capacity and records into the save data. */
  _saveGladiatorProgress() {
    if (!this.gladiator || !this.save?.data) return;
    const g = this.gladiator, s = this.save;
    const gs = s.data.gladiator || (s.data.gladiator = {});
    const room = this.playerRoom;
    if (room) {
      gs.roomLevel = Math.max(0, Math.floor(Number(room.roomLevel ?? this.world?.playerRoom?.roomLevel) || 0));
      gs.structures = (room.structures || []).filter((x) => x && !x.dead && x.kind !== 'computerStation').map((x) => ({
        kind: x.kind, slot: room.slots.indexOf(x.slot), level: x.level, built: Boolean(x.built)
      })).filter((x) => x.slot >= 0);
      let cap = Big.zero;
      for (const x of room.structures || []) {
        if (x && !x.dead && x.built && x.kind === 'generator' && x.generatorPowerAt) cap = cap.add(toBig(x.generatorPowerAt(x.level)));
      }
      gs.generatorCapacity = bigToPlain(cap.round());
    }
    gs.ore = Math.max(0, Math.floor(Number(this.resources?.ore) || 0));
    gs.pendingResearch = bigToPlain((typeof this._runResearchBig === 'function' ? this._runResearchBig() : toBig(this.resources?.research ?? 0)).floor());
    gs.enemyRoomTier = Math.max(1, Math.min(4, Math.max(Number(gs.enemyRoomTier) || 1, gladiatorEnemyRoomTier(this.night || 1))));
    gs.records = gs.records || { standard: { bestWave: 0, kills: 0, cashEarned: 0, runs: 0, wins: 0 }, endless: { bestWave: 0, kills: 0, cashEarned: 0, runs: 0, wins: 0 } };
    const cleared = Math.max(0, Math.floor(Number(this.matchStats?.nights) || 0));
    const rec = gs.records[g.variant] || (gs.records[g.variant] = { bestWave: 0, kills: 0, cashEarned: 0, runs: 0, wins: 0 });
    rec.bestWave = Math.max(rec.bestWave || 0, cleared);
    gs.standardBest = Math.max(Number(gs.standardBest) || 0, gs.records.standard?.bestWave || 0);
    gs.endlessBest = Math.max(Number(gs.endlessBest) || 0, gs.records.endless?.bestWave || 0);
    gs.highestWave = Math.max(Number(gs.highestWave) || 0, gs.standardBest, gs.endlessBest);
    g.reachedWave = Math.max(Number(g.reachedWave) || 1, cleared);
    g.roomLevel = gs.roomLevel;
    g.enemyRoomTier = gs.enemyRoomTier;
    s.markDirty?.();
    s.save?.();
  }

  /** Close out a Gladiator run: records, lifetime totals and profile stats. */
  _finalizeGladiatorRun(win) {
    if (!this.gladiator || !this.save?.data || this.gladiator.finalized) return;
    this.gladiator.finalized = true;
    this._saveGladiatorProgress();
    const g = this.gladiator, s = this.save, gs = s.data.gladiator;
    const rec = gs.records[g.variant] || (gs.records[g.variant] = { bestWave: 0, kills: 0, cashEarned: 0, runs: 0, wins: 0 });
    const kills = Math.max(0, Math.floor(g.kills || 0));
    const cash = Math.max(0, Math.round(g.cashEarned || 0));
    const research = Math.max(0, Math.round(g.researchEarned || 0));
    const ore = Math.max(0, Math.round(g.oreEarned || 0));
    const wave = Math.max(0, Math.floor(this.matchStats?.nights || 0));
    rec.runs = Math.max(rec.runs || 0, 0) + 1;
    rec.kills = (rec.kills || 0) + kills;
    rec.cashEarned = (rec.cashEarned || 0) + cash;
    if (win) rec.wins = (rec.wins || 0) + 1;
    rec.bestWave = Math.max(rec.bestWave || 0, wave);
    gs.totalKills = (gs.totalKills || 0) + kills;
    if (win) gs.wins = (gs.wins || 0) + 1;
    gs.cashEarned = (gs.cashEarned || 0) + cash;
    gs.researchEarned = (gs.researchEarned || 0) + research;
    gs.oreEarned = (gs.oreEarned || 0) + ore;
    gs.standardBest = Math.max(gs.standardBest || 0, gs.records.standard?.bestWave || 0);
    gs.endlessBest = Math.max(gs.endlessBest || 0, gs.records.endless?.bestWave || 0);
    gs.highestWave = Math.max(gs.highestWave || 0, gs.standardBest, gs.endlessBest);
    gs.lastVariant = g.variant;
    s.stats.gladiatorKills = (s.stats.gladiatorKills || 0) + kills;
    s.stats.bestGladiator = Math.max(s.stats.bestGladiator || 0, gs.highestWave);
    if (win) s.stats.gladiatorWins = (s.stats.gladiatorWins || 0) + 1;
    this.save.save();
  }

  /** Spend cash and ore to physically expand the Gladiator quarter. */
  expandGladiatorRoom() {
    if (!this.gladiator || !this.playerRoom) return false;
    const room = this.playerRoom;
    const level = Number(room.roomLevel) || 0;
    const cost = gladiatorRoomCost(level);
    if (!cost) {
      this.ui.toast('Your quarter is already at the Grand Ludus size.', '');
      return false;
    }
    if (!this.spend(cost)) return false;
    const nextLevel = level + 1;
    this.world.expandPlayerRoom(nextLevel);
    this.cancelBuild();
    this.pendingBuild = null;
    this.clearBuildMarkers();
    const def = gladiatorRoomDef(room.roomLevel);
    this.gladiator.roomLevel = room.roomLevel;
    this.effects.spawnBurst(room.center.x, 1.3, room.center.z, '#d8a13a', 30, 4);
    this.effects.spawnBurst(room.center.x, 0.5, room.center.z, '#8a2630', 18, 3);
    this.audio.play('build');
    this.shake?.(0.3);
    this._saveGladiatorProgress();
    this.ui.closeBuild?.();
    this.ui.openBuild?.(room, null);
    this.ui.toast(`Room expanded to ${def.name}: ${room.slots.length} build spots, ${room.storage} ore storage, +${Math.round((room.efficiency - 1) * 100)}% production.`, 'good');
    this.caption(`The quarter grows: ${def.name}`);
    return true;
  }

  _gladiatorAlive() {
    return this.monsters.filter((m) => m && m.alive && m.isGladiator);
  }

  /** Gladiator wave loop. Waves start only after the player physically enters the arena. */
  _updateGladiator(dt) {
    const g = this.gladiator, p = this.player, w = this.world;
    if (!g || !p || !w) return;
    this.phase = g.phase === 'fight' ? 'night' : 'prep';
    if (g.phase === 'prep') {
      if (this.timer <= 0 && p.alive && w.isInArena(p.x, p.z)) this._startGladiatorWave();
      return;
    }
    if (g.phase === 'fight' && this._gladiatorAlive().length === 0) this._endGladiatorWave();
    void dt;
  }

  _startGladiatorWave() {
    const g = this.gladiator, p = this.player, w = this.world;
    if (!g || !p || g.phase === 'fight') return;
    const wave = Math.max(1, this.night);
    const count = gladiatorWaveCount(wave, g.variant);
    const defs = pickGladiatorDefs(wave, count, g.variant);
    const spots = [[78, 48], [76, 46], [76, 50], [80, 46], [80, 50], [74, 47.5], [74, 48.5]];
    for (let i = 0; i < defs.length; i++) {
      const [sx, sz] = spots[i % spots.length];
      const pos = w.nearestOpen(sx + (Math.random() - 0.5) * 0.8, sz + (Math.random() - 0.5) * 0.8);
      const champion = (wave % 5 === 0 && i === 0) || (g.variant === 'endless' && wave >= 10 && i === 0);
      const f = new GladiatorFighter(this, defs[i], pos, { wave, variant: g.variant, index: i, champion });
      f.mesh.traverse?.((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
      this.monsters.push(f);
      this.tempObjects.push(f.mesh);
      this.effects.spawnBurst(pos.x, 1.0, pos.z, defs[i].colors?.glow || '#ff7a45', 10, 2);
    }
    g.phase = 'fight';
    g.waveTotal = defs.length;
    g.waveKills = 0;
    g.waveStartedAt = this.time;
    this.night = wave;
    this.phase = 'night';
    this.timer = 0;
    this.phaseLen = 1;
    this.world.openGate('east');
    this.world.setEnemyRoomTier(gladiatorEnemyRoomTier(wave));
    this.audio.play('roar', { volume: 0.65 });
    this.audio.playMusic(wave >= 10 ? 'boss' : 'night', { fade: 1.0 });
    const names = defs.map((d) => d.name).join(', ');
    this.ui.toast(`Wave ${wave}: ${names}.`, 'bad');
    this.caption(`Wave ${wave} — ${defs.length} gladiator${defs.length > 1 ? 's' : ''} enter the arena`);
    this._saveGladiatorProgress();
  }

  _endGladiatorWave() {
    const g = this.gladiator, p = this.player;
    if (!g || g.phase !== 'fight') return;
    const wave = Math.max(1, this.night);
    const reward = gladiatorWaveReward(wave, g.variant);
    const cashAdded = Math.max(0, this.addResource('cash', reward.cash));
    const oreAdded = Math.max(0, this.addResource('ore', reward.ore));
    const researchAdded = Math.max(0, this.addResource('research', reward.research));
    g.cashEarned += cashAdded;
    g.oreEarned += oreAdded;
    g.researchEarned += researchAdded;
    this.matchStats.nights = wave;
    g.reachedWave = Math.max(g.reachedWave || 1, wave);
    g.waveTotal = 0;
    g.waveKills = 0;
    g.phase = 'prep';
    this.world.closeGate('east');
    this.world.setEnemyRoomTier(gladiatorEnemyRoomTier(wave + 1));
    if (p?.alive) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.2);
    this.audio.play('win', { volume: 0.45 });
    this.caption(`Wave ${wave} cleared`);
    this._saveGladiatorProgress();
    expansionEvent(this.save, 'gladiatorWin', { wave, win: true }, this, { skipSave: true });
    const standardWin = g.variant === 'standard' && wave >= STANDARD_MAX_WAVES;
    if (standardWin) {
      g.phase = 'done';
      this.phase = 'prep';
      this.timer = 0;
      this.audio.playMusic('prep', { fade: 1.2 });
      this._finalizeGladiatorRun(true);
      const totalCash = Math.round(g.cashEarned), totalResearch = Math.round(g.researchEarned), totalOre = Math.round(g.oreEarned);
      this.endMatch(true, `You cleared all ${STANDARD_MAX_WAVES} waves of Standard Gladiator. Cash earned: ${totalCash}. Research earned: ${totalResearch}. Ore earned: ${totalOre}. Best wave: ${this.save.data.gladiator.standardBest}.`);
      return;
    }
    this.night = wave + 1;
    this.phase = 'prep';
    this.timer = GLADIATOR_PREP_SECONDS;
    this.phaseLen = GLADIATOR_PREP_SECONDS;
    this.hordePrep = false;
    if (p) p.damageTakenThisNight = 0;
    this.audio.playMusic('prep', { fade: 1.0 });
    this.ui.toast(`Wave ${wave} cleared! +${cashAdded} cash, +${researchAdded} research, +${oreAdded} ore${reward.milestone ? ' · MILESTONE BONUS' : ''}. Next wave starts in ${GLADIATOR_PREP_SECONDS}s when you stand in the arena.`, 'good');
    this._saveGladiatorProgress();
  }

  /** Academy state: run levels reset each run, permanent base applies at Prestige 3+, research comes from this run. */
  academyState() {
    return {
      academyLevels: this.academyLevels,
      academyBase: this.academyBase,
      research: bigToPlain(this._runResearchBig().floor())
    };
  }

  academyInfo(id) {
    return academyUpgradeInfo(this.academyState(), id);
  }

  /** Buy one run-only Academy level with run research. */
  buyAcademyUpgrade(id) {
    const state = this.academyState();
    if (!buyAcademyUpgrade(state, id)) return false;
    this.academyLevels = state.academyLevels;
    if (this.resources) this.resources.set('research', state.research);
    this.applyAcademyToPlayer();
    this.save?.addStat?.('academyUpgrades', 1);
    this.save?.addStat?.('skillsBought', 1);
    return true;
  }

  /** Re-apply run-only Academy bonuses to the live player after a purchase. */
  applyAcademyToPlayer() {
    const p = this.player;
    if (!p) return;
    const prev = p.academy || { maxHpBonus: 0, armorBonus: 0, damageMult: 1, fireRateMult: 1, rangeMult: 1 };
    const next = academyBonuses({ academyLevels: this.academyLevels, academyBase: this.academyBase });
    p.academy = next;
    const baseArmor = Math.max(0, (p.armor || 0) - (prev.armorBonus || 0));
    p.armor = Math.min(MAX_ARMOR_REDUCTION, baseArmor + (next.armorBonus || 0));
    if (!p._isWayne) {
      const delta = (next.maxHpBonus || 0) - (prev.maxHpBonus || 0);
      if (delta) {
        p.maxHp = Math.max(1, Math.round(p.maxHp + delta));
        if (delta > 0) p.hp = Math.min(p.maxHp, p.hp + delta);
        else p.hp = Math.min(p.hp, p.maxHp);
      }
    }
  }

  /** At Prestige 3 and above, add this run's Academy levels onto the permanent base. Returns levels added. */
  keepAcademyBase() {
    if (!this.save || this.mode === 'monster' || this.coopGuest) return 0;
    if (this._academyKept) return 0;
    this._academyKept = true;
    if (prestigeLevel(this.save) < ACADEMY_KEEP_PRESTIGE) return 0;
    const merged = mergeAcademyBase(this.save.data.academyBase, this.academyLevels);
    if (merged.added <= 0) return 0;
    this.save.data.academyBase = merged.base;
    this.academyBase = { ...merged.base };
    this.save.markDirty?.();
    this.save.save?.();
    return merged.added;
  }

  /** Open the Academy screen only from a built, powered Academy structure in the current run. */
  openAcademy(sourceStruct = null) {
    if (!sourceStruct) return false;
    if (!sourceStruct.built || sourceStruct.dead) { this.ui.toast('Finish building the Academy first.', 'bad'); return false; }
    if (!sourceStruct.powered) { this.ui.toast('Academy needs electric. Build a Generator and keep it powered.', 'bad'); return false; }
    if (this.state === 'playing') {
      this._academyWasPaused = this.paused;
      this.paused = true;
    }
    this.ui.openAcademy();
    return true;
  }

  /** Called by the UI when the Academy screen closes during a match. */
  closeAcademyFromGame() {
    if (this.state !== 'playing') return;
    if (!this._academyWasPaused) this.paused = false;
    this._academyWasPaused = false;
  }

  _nearestStation(p = this.player, range = 2.6) {
    const room = this.playerRoom;
    if (!p || !room) return null;
    let best = null, bd = range;
    for (const s of room.structures || []) {
      if (!s || s.dead || !s.built) continue;
      if (!['academy', 'healthStation', 'researchStation', 'computerStation'].includes(s.kind)) continue;
      if (s.kind === 'researchStation' && !this.gladiator) continue;
      const d = dist(p.x, p.z, s.slot.x, s.slot.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  _stationPrompt(s) {
    if (!s) return null;
    const p = this.player;
    if (s.kind === 'academy') {
      return { label: s.powered ? 'Open Academy' : 'Academy needs electric', hint: s.powered ? 'Academy: spend run research on upgrades for this run only.' : 'Academy needs electric. Build a Generator in your room.' };
    }
    if (s.kind === 'computerStation') {
      return { label: 'Use Computer Station', hint: 'Secret terminal: USE permanently unlocks all endgame and collections.' };
    }
    if (s.kind === 'healthStation') {
      const missing = Math.max(0, p.maxHp - p.hp);
      if (missing < 1) return { label: 'Health is full', hint: 'Health Station restores health when you are hurt.' };
      if ((s.charge || 0) < 1) return { label: 'Health Station recharging', hint: s.powered ? 'Health Station is charging.' : 'Health Station needs electric to recharge.' };
      return { label: `Heal ${Math.floor(Math.min(missing, s.charge))} HP`, hint: `Health Station charge: ${Math.floor(s.charge)} / ${Math.floor(s.healthCapAt())}.` };
    }
    if (s.kind === 'researchStation' && this.gladiator) {
      const amt = toBig(s.researchStore).floor();
      if (amt.cmp(1) >= 0) return { label: `Collect ${formatBig(amt)} research`, hint: `Research store: ${formatBig(amt)}. No storage cap.` };
      return { label: s.powered ? 'Research in progress…' : 'Research Station needs electric', hint: `Research store: ${formatBig(amt)}. No storage cap. ${s.powered ? '' : 'Needs electric.'}` };
    }
    return null;
  }

  /** Use a nearby station in the player's room. Returns true when it handled the interaction. */
  useNearbyStation(p = this.player) {
    const s = this._nearestStation(p);
    if (!s) return false;
    if (s.kind === 'academy') { this.openAcademy(s); return true; }
    if (s.kind === 'computerStation') { this.useSecretComputer(s); return true; }
    if (s.kind === 'healthStation') { this.useHealthStation(s); return true; }
    if (s.kind === 'researchStation' && this.gladiator) {
      const store = toBig(s.researchStore);
      const amt = store.floor();
      if (amt.cmp(1) < 0) { this.ui.toast(s.powered ? 'The Research Station has no research stored yet.' : 'Research Station needs electric to work.', 'bad'); return true; }
      s.researchStore = store.sub(amt);
      const added = Math.max(0, this.addResource('research', amt));
      this.gladiator.researchEarned += added;
      this.audio.play('cash', { volume: 0.6 });
      this.effects.spawnBurst(p.x, 1.0, p.z, '#b8a0ff', 10, 1.6);
      this.ui.toast(`+${formatBig(amt)} research collected. Run total: ${formatBig(this._runResearchBig())}.`, 'good');
      this._saveGladiatorProgress();
      return true;
    }
    return false;
  }

  useHealthStation(s) {
    const p = this.player;
    if (!s || !p || !s.built || s.dead) return false;
    const missing = Math.max(0, p.maxHp - p.hp);
    if (missing < 1) { this.ui.toast('Health is already full.', ''); return false; }
    if ((s.charge || 0) < 1) {
      this.ui.toast(s.powered ? 'Health Station is still recharging.' : 'Health Station needs electric to recharge.', 'bad');
      return false;
    }
    const heal = Math.min(missing, Math.floor(s.charge));
    s.charge = Math.max(0, (s.charge || 0) - heal);
    p.hp = Math.min(p.maxHp, p.hp + heal);
    this.effects.spawnBurst(p.x, 1.1, p.z, '#7fffc8', 12, 1.8);
    this.audio.play('repair', { volume: 0.6 });
    this.ui.toast(`Healed ${heal} HP. Charge left: ${Math.floor(s.charge)} / ${Math.floor(s.healthCapAt())}.`, 'good');
    this.caption(`Health Station healed ${heal}`);
    return true;
  }

  /** Bram's secret: a level-1 Health Station in a room or bay corner plus a level-1 Solar Crown in the same room. */
  bramSecretRoom() {
    if (this.survivorDef?.id !== 'bram' || this.coopGuest || this.mode === 'monster') return null;
    const rooms = (this.world?.rooms || []).filter((r) => r && r.owner === 'player');
    if (this.playerRoom && !rooms.includes(this.playerRoom) && this.playerRoom.owner === 'player') rooms.unshift(this.playerRoom);
    for (const room of rooms) if (hasBramComputerSetup(room)) return room;
    return null;
  }

  _removeSecretComputer(station) {
    if (!station || station.dead) return;
    station.dead = true;
    station.built = false;
    try { station.group?.removeFromParent?.(); } catch { /* visual only */ }
    if (station.slot) station.slot.structure = null;
    const i = (station.room?.structures || []).indexOf(station);
    if (i >= 0) station.room.structures.splice(i, 1);
    const j = (this.structures || []).indexOf(station);
    if (j >= 0) this.structures.splice(j, 1);
    const k = (this.tempObjects || []).indexOf(station.group);
    if (k >= 0) this.tempObjects.splice(k, 1);
    if (this.selectedStructure === station) { this.selectedStructure = null; this.ui?.refreshStructure?.(); }
  }

  /** Keep the secret Computer Station in sync: it appears for Bram and vanishes after any level-up. */
  syncSecretComputer() {
    if (this.survivorDef?.id !== 'bram') return null;
    const room = this.bramSecretRoom();
    for (const s of [...(this.structures || [])]) {
      if (s?.kind !== 'computerStation') continue;
      if (!room || s.room !== room) this._removeSecretComputer(s);
    }
    if (!room) return null;
    const existing = (room.structures || []).find((s) => s && s.kind === 'computerStation' && !s.dead && s.built);
    if (existing) return existing;
    const corners = roomCornerSlots(room).filter((sl) => sl && !sl.structure);
    // A full room still gets the terminal: it stands near the room center and
    // does not take a build spot.
    const slot = corners[0]
      || (room.slots || []).find((sl) => sl && !sl.structure)
      || { x: room.center?.x ?? 0, z: room.center?.z ?? 0, structure: null };
    const s = new Structure(this, room, 'computerStation', slot);
    s.secretComputer = true;
    s.built = true;
    s.buildProgress = s.def.buildTime;
    s.buildT = 1;
    s.group.scale.setScalar(1);
    s.group.position.y = 0;
    s.group.userData.structure = s;
    s.group.traverse?.((o) => { if (o.isMesh) o.castShadow = this.quality?.shadows; });
    this.tempObjects.push(s.group);
    return s;
  }

  /** USE on the secret Computer Station: permanently unlock everything in Endgame & Collection. */
  useSecretComputer(s) {
    if (!s || s.dead || !s.built) return false;
    const p = this.player;
    const res = unlockEndgameAndCollections(this.save, this);
    // Bram's Computer Station grants every Hell difficulty benefit at once.
    const hellMsgs = this.save?.syncStoryDifficultyRewards?.() || [];
    const x = s.slot?.x ?? p?.x ?? 0, z = s.slot?.z ?? p?.z ?? 0;
    this.effects?.spawnBurst?.(x, 1.1, z, '#8fe8ff', 26, 3);
    if (p) this.effects?.tracer?.(x, 1.1, z, p.x, 1.2, p.z, '#8fe8ff');
    this.audio?.play?.('collect', { volume: 0.8 });
    this.caption?.('Computer Station: all endgame and collections unlocked');
    if (res.firstTime || res.entries > 0 || res.sets.length > 0 || res.claimed > 0) {
      this.ui?.toast?.(`COMPUTER STATION: all ${res.total} lore entries, all lore sets, every endgame mode and every collection unlocked. This is permanent.`, 'good');
    } else {
      this.ui?.toast?.('COMPUTER STATION: all endgame and collection unlocks are already active.', '');
    }
    for (const msg of hellMsgs) this.ui?.toast?.(msg, 'good');
    this._checkAchievements?.();
    this.save?.save?.();
    return true;
  }

  /** Sum of built structure levels in the player room; grows the hunter, capped. */
  hunterPower() {
    const room = this.playerRoom;
    if (!room) return 0;
    let power = 0;
    for (const s of room.structures || []) {
      if (s.dead || !s.built) continue;
      power += Math.max(1, s.level || 1);
    }
    return Math.min(30, power);
  }

  /* --------------------------- night director --------------------------- */
  applyMutator() {
    this.clearMutator();
    const forced = this.scenario?.mutator;
    let def = null;
    if (forced) {
      def = MUTATORS.find((m) => m.id === forced) || null;
    } else if (this.endless && this.night >= 5 && this.night % 5 === 0) {
      def = MUTATORS[(this.night * 7 + this.mapDef.roomsPerSide) % MUTATORS.length];
    }
    if (!def) return;
    this.mutator = def;
    if (def.id === 'blackout' && this.world) {
      this.world.lightScale = 0.25;
      if (this.world.hemi) this.world.hemi.intensity = 0.18;
      if (this.world.ambientLight) this.world.ambientLight.intensity = 0.1;
    }
    if (def.id === 'fog' && this.scene.fog) this.scene.fog.density = this.quality.fog * 2.4;
    this.ui.toast(`Night modifier: ${def.name}. ${def.desc}`, 'bad');
    this.caption(`Night modifier: ${def.name}`);
    this.audio.play('roar', { volume: 0.4 });
  }

  clearMutator() {
    if (!this.mutator) return;
    this.mutator = null;
    if (this.world) {
      this.world.lightScale = 1;
      if (this.world.hemi) this.world.hemi.intensity = 1.35;
      if (this.world.ambientLight) this.world.ambientLight.intensity = 0.55;
    }
    if (this.scene?.fog) this.scene.fog.density = this.quality.fog;
  }

  /* ------------------------- monster mutations ------------------------- */
  /** How many repeat upgrades of a chain are already bought. */
  chainExtra(chain) {
    const tier2 = MUTATIONS.find((m) => m.chain === chain && m.tier === 2);
    if (!tier2) return 0;
    return Math.max(0, (this.mutations || []).filter((id) => id === tier2.id).length - 1);
  }

  /** Everything the EVOLVE screen can sell right now, with blood costs. */
  mutationOffers() {
    const owned = new Set(this.mutations || []);
    const offers = [];
    for (const m of MUTATIONS) {
      if (owned.has(m.id)) continue;
      if (m.requires && !owned.has(m.requires)) continue;
      offers.push({ id: m.id, name: m.name, desc: m.desc, cost: m.cost || 0, tier: m.tier, chain: m.chain });
    }
    // Owned chains can be upgraded again and again while blood lasts.
    for (const chain of Object.keys(MUTATION_CHAINS)) {
      const tier2 = MUTATIONS.find((m) => m.chain === chain && m.tier === 2);
      const up = CHAIN_UPGRADES[chain];
      if (!tier2 || !up || !owned.has(tier2.id)) continue;
      const extra = this.chainExtra(chain);
      offers.push({
        id: `chain:${chain}`, name: up.name, desc: up.desc,
        cost: chainUpgradeCost(chain, extra), tier: 2, chain, repeat: true, level: extra + 2
      });
    }
    return offers;
  }

  mutationPool() { return this.mutationOffers(); }

  openMutation() {
    const wayneStory = Boolean(this.story?.isWayne) && Boolean(this.player?.alive);
    if (this.mode !== 'monster' && !wayneStory) return;
    if (this.mode === 'monster' && !this.monsterPlayer?.alive) return;
    const offers = wayneStory ? this.wayneBloodOffers() : this.mutationOffers();
    if (!offers.length) { this.ui.toast('You own every mutation.', ''); return; }
    this.pendingMutation = true;
    this.paused = true;
    this.ui.showMutation(offers, (id) => this.chooseMutation(id), { blood: Math.floor(this.blood || 0) });
  }

  /** Wayne's campaign shop: mutations for his nodes and weapon, plus repeatable ability upgrades. */
  wayneBloodOffers() {
    return wayneBloodOffers(this.mutations || [], this.story?.wayneUpgrades || {});
  }

  /** Apply one bought Wayne blood upgrade to the player, his nodes and the story state. */
  _applyWayneBloodPurchase(def) {
    const p = this.player;
    const st = this.story;
    if (!p || !st) return;
    const upg = st.wayneUpgrades || (st.wayneUpgrades = { nodeHp: 0, guardianCharges: 0, convertCd: 0 });
    const speedUp = (mult) => { p.moveSpeed *= mult; p.sprintSpeed *= mult; };
    const boostNodes = (mult) => {
      for (const n of st.nodes || []) {
        if (!n.alive) continue;
        n.maxHp = Math.max(1, Math.round(n.maxHp * mult));
        n.hp = Math.min(n.maxHp, Math.round(n.hp * mult));
      }
    };
    switch (def.id) {
      case 'claws': p.damageMult = (p.damageMult || 1) * 1.2; break;
      case 'hide': upg.nodeHp = (upg.nodeHp || 0) + 0.2; boostNodes(1.2); break;
      case 'swift': speedUp(1.12); break;
      case 'softstep': speedUp(1.1); p.noiseMod = (p.noiseMod || 1) * 0.75; break;
      case 'whet': p.damageMult = (p.damageMult || 1) * 1.15; speedUp(1.08); break;
      case 'frenzy': p.attackCdMult = (p.attackCdMult || 1) * 0.75; break;
      case 'tank': upg.nodeHp = (upg.nodeHp || 0) + 0.25; boostNodes(1.25); p.damageMult = (p.damageMult || 1) * 1.3; break;
      case 'reaver': p.damageMult = (p.damageMult || 1) * 1.25; p.attackCdMult = (p.attackCdMult || 1) * 0.85; break;
      case 'feast': p.feast = true; break;
      case 'ability:guardian': upg.guardianCharges = (upg.guardianCharges || 0) + 1; st.guardianCharges = (st.guardianCharges || 0) + 1; break;
      case 'ability:convert': upg.convertCd = (upg.convertCd || 0) + 1; break;
      default: break;
    }
    this.effects?.spawnBurst?.(p.x, 1.3, p.z, '#c98bff', 14, 2.4);
  }

  closeMutation() {
    if (!this.pendingMutation) return;
    this.pendingMutation = false;
    this.paused = false;
    this.ui.hideMutation();
    this.ui.setAbilities(this.mode === 'monster' ? this.monsterAbilities() : this.survivorAbilities());
    this.audio.play('click');
  }

  chooseMutation(id) {
    const wayneStory = Boolean(this.story?.isWayne);
    if (wayneStory) {
      const p = this.player;
      if (!p?.alive) return false;
      const offer = this.wayneBloodOffers().find((o) => o.id === id);
      if (!offer) return false;
      const blood = Math.floor(this.blood || 0);
      if (blood < offer.cost) { this.ui.toast(`Need ${offer.cost - blood} more blood.`, 'bad'); return false; }
      this.blood -= offer.cost;
      if (!offer.repeat) this.mutations.push(id);
      this._applyWayneBloodPurchase(WAYNE_BLOOD_SHOP.find((x) => x.id === id) || { id, name: offer.name });
      this.tutorial?.event('evolve');
      this.ui.toast(`${offer.name}${offer.repeat ? ` LV ${offer.level + 1}` : ''} (-${offer.cost} blood).`, 'good');
      this.ui.setAbilities(this.survivorAbilities());
      const next = this.wayneBloodOffers();
      if (!next.length) this.closeMutation();
      else this.ui.showMutation(next, (oid) => this.chooseMutation(oid), { blood: Math.floor(this.blood || 0) });
      return true;
    }
    const m = this.monsterPlayer;
    if (!m?.alive) return false;
    const blood = Math.floor(this.blood || 0);
    if (String(id).startsWith('chain:')) {
      // Repeatable chain upgrade: limited only by blood.
      const chain = String(id).slice(6);
      const up = CHAIN_UPGRADES[chain];
      const tier2 = MUTATIONS.find((x) => x.chain === chain && x.tier === 2);
      if (!up || !tier2 || !this.mutations.includes(tier2.id)) return false;
      const cost = chainUpgradeCost(chain, this.chainExtra(chain));
      if (blood < cost) { this.ui.toast(`Need ${cost - blood} more blood.`, 'bad'); return false; }
      this.blood -= cost;
      up.apply(m);
      this.mutations.push(tier2.id);
      this.tutorial?.event('evolve');
      this.ui.toast(`${up.name} chain upgraded to LV ${this.chainExtra(chain) + 2} (-${cost} blood).`, 'good');
    } else {
      const def = MUTATIONS.find((x) => x.id === id);
      if (!def || this.mutations.includes(id)) return false;
      if (def.requires && !this.mutations.includes(def.requires)) return false;
      const cost = def.cost || 0;
      if (blood < cost) { this.ui.toast(`Need ${cost - blood} more blood.`, 'bad'); return false; }
      this.blood -= cost;
      def.apply(m);
      this.mutations.push(id);
      this.tutorial?.event('evolve');
      const chain = def.chain ? MUTATION_CHAINS[def.chain]?.name : null;
      this.ui.toast(`Mutation: ${def.name}${chain ? ` · ${chain}` : ''} (-${cost} blood)`, 'good');
      if (def.id === 'mimic' || def.id === 'infiltrator') {
        const ability = def.id === 'mimic' ? 'disguise' : 'clones';
        const key = this.monsterAbilities().indexOf(ability) + 1;
        this.ui.toast(`${def.name} unlocks ${ABILITIES[ability].name.toUpperCase()}: press its button or key ${key > 0 ? key : '4'}.`, 'good');
      }
    }
    this.ui.setAbilities(this.monsterAbilities());
    const offers = this.mutationOffers();
    if (!offers.length) { this.closeMutation(); }
    else this.ui.showMutation(offers, (oid) => this.chooseMutation(oid), { blood: Math.floor(this.blood || 0) });
    return true;
  }

  /** Re-apply every bought mutation and chain upgrade to a freshly spawned player monster. */
  applyMutationTo(monster) {
    const seen = new Set();
    for (const id of this.mutations || []) {
      const def = MUTATIONS.find((x) => x.id === id);
      if (!def) continue;
      if (!seen.has(id)) { def.apply(monster); seen.add(id); continue; }
      if (def.chain && def.tier === 2) CHAIN_UPGRADES[def.chain]?.apply(monster);
      else def.apply(monster);
    }
  }

  caption(text) {
    if (!this.save.settings.captions) return;
    this.ui.caption(text);
  }

  updateHud(dt) {
    if (this.chapter6) { this.chapter6._refreshHud?.(); return; }
    const actor = this.actor();
    if (!actor) return;
    const isMonsterMode = this.mode === 'monster';
    const monstersShown = this.monsters.filter((m) => {
      if (!m.alive) return false;
      if (isMonsterMode) return false;
      if (m.revealedUntil > this.time) return true;
      const d = dist(m.x, m.z, actor.x, actor.z);
      return d < 16 && this.world.lineOfSight(actor.x, actor.z, m.x, m.z);
    }).map((m) => ({
      x: m.x, z: m.z, alive: m.alive, show: true,
      outline: (m.secOutlinedUntil || 0) > this.time,
      marked: (m.markedUntil || 0) > this.time && (m.markBonus || 0) > 0
    }));

    const securityZones = [];
    if (!isMonsterMode) {
      for (const s of this.structures || []) {
        if (!s.built || s.dead || s.disabled || s.room?.owner !== 'player') continue;
        if (buildCategory(s.kind) !== 'security') continue;
        const P = s.tierPerks ? s.tierPerks() : tierMods('security', s.def?.tier || 'common');
        const baseRange = (s.def?.range || 0) + Math.max(0, (s.level || 1) - 1) * (s.def?.rangePerLevel || 1.5);
        const range = baseRange * (s.securityRangeMult ? s.securityRangeMult() : 1) * (P.range || 1);
        securityZones.push({
          x: s.slot.x, z: s.slot.z, range,
          angle: s.scanAngle || 0,
          rank: tierRank(s.def?.tier || 'common'),
          outline: Boolean(P.outline), global: Boolean(P.global)
        });
      }
    }

    const botsShown = this.aiSurvivors.map((b) => {
      if (isMonsterMode) return { x: b.x, z: b.z, alive: b.alive, show: b.alive, isPlayer: false };
      const d = dist(b.x, b.z, actor.x, actor.z);
      return { x: b.x, z: b.z, alive: b.alive, show: b.alive && d < 22, isPlayer: false };
    });
    if (this.mode === 'solo') {
      for (const cp of this.coopPlayers || []) {
        const d = dist(cp.x, cp.z, actor.x, actor.z);
        botsShown.push({ x: cp.x, z: cp.z, alive: cp.alive, show: d < 30, isPlayer: false });
      }
    }

    const boss = this.monsters.find((m) => m.alive && !m.isClone && (this.horde ? m.isBoss : m.def.id === 'nightmare'));
    let threat = 'All quiet';
    let danger = false;
    if (isMonsterMode) {
      const alive = this.aiSurvivors.filter((s) => s.alive).length;
      const mins = Math.floor(this.timer / 60);
      const secs = Math.ceil(this.timer % 60);
      threat = `${alive} survivors left · ${mins}:${String(secs).padStart(2, '0')}`;
      danger = this.monsterPlayer?.hp < this.monsterPlayer?.maxHp * 0.35;
    } else if (this.gladiator) {
      const g = this.gladiator;
      const alive = this._gladiatorAlive().length;
      if (g.phase === 'prep') {
        const nextCount = gladiatorWaveCount(this.night, g.variant);
        threat = `Wave ${this.night} ready · ${nextCount} opponent${nextCount > 1 ? 's' : ''}`;
      } else {
        let near = 1e9;
        for (const m of this.monsters) if (m.alive && m.isGladiator) near = Math.min(near, dist(m.x, m.z, actor.x, actor.z));
        threat = `Wave ${this.night}: ${alive} enem${alive === 1 ? 'y' : 'ies'} left`;
        danger = near < 5 || (actor.hp < actor.maxHp * 0.3);
      }
    } else if (this.phase === 'prep') {
      threat = this.night > 1 ? `${this.night - 1} night${this.night - 1 > 1 ? 's' : ''} survived` : 'All quiet';
    } else {
      let near = 1e9;
      for (const m of this.monsters) if (m.alive) near = Math.min(near, dist(m.x, m.z, actor.x, actor.z));
      if (this.horde && this.phase === 'night') {
        const hs = hordeWaveStatus(this.monsters, this.night);
        threat = `Wave ${this.night}: ${hs.zombies} zombies · ${hs.originals + hs.bosses} monsters`;
        danger = near < 12 || Boolean(actor.room && actor.room.door.hp < actor.room.door.maxHp * 0.5);
      } else if (actor.room && actor.room.door.hp < actor.room.door.maxHp * 0.5) { threat = 'Door under attack'; danger = true; }
      else if (near < 9) { threat = 'Something is close'; danger = true; }
      else if (near < 22) { threat = 'Hunting the halls'; }
      else threat = 'Distant movement';
    }

    const room = this.playerRoom;
    const phaseLabel = isMonsterMode ? 'HUNT' : this.gladiator ? (this.gladiator.phase === 'prep' ? 'PREPARE' : 'ARENA FIGHT') : this.horde ? (this.phase === 'prep' ? (this.hordePrep ? 'WAVE CLEARED' : 'PREPARATION') : 'HORDE ASSAULT') : this.phase === 'prep' ? 'PREPARATION' : 'NIGHTFALL';
    const gladiatorInfo = this.gladiator ? (() => {
      const g = this.gladiator;
      const gv = GLADIATOR_VARIANTS[g.variant];
      const gs = this.save.data.gladiator || {};
      const rd = gladiatorRoomDef(this.playerRoom?.roomLevel || 0);
      return {
        variant: g.variant, variantName: gv.name, wave: this.night,
        maxWaves: g.variant === 'standard' ? STANDARD_MAX_WAVES : null,
        phase: g.phase, prep: g.phase === 'prep', countdown: Math.max(0, Math.ceil(this.timer)),
        enemies: this._gladiatorAlive().length, total: g.waveTotal || 0,
        kills: g.kills || 0, waveKills: g.waveKills || 0,
        best: g.variant === 'standard' ? (gs.standardBest || 0) : (gs.endlessBest || 0),
        highest: gs.highestWave || 0, roomLevel: rd.level, roomName: rd.name,
        ore: this._resText('ore'), storage: this.playerRoom?.storage || 80,
        research: this._resText('research'), cashEarned: g.cashEarned || 0,
        researchEarned: g.researchEarned || 0, oreEarned: g.oreEarned || 0,
        bonus: g.bonus || null, inArena: Boolean(actor && this.world.isInArena(actor.x, actor.z)),
        enemyTier: this.world?._enemyTier !== undefined ? this.world._enemyTier + 1 : 1
      };
    })() : null;
    const hordeInfo = this.horde ? (() => {
      const hs = hordeWaveStatus(this.monsters, this.night);
      const cleared = this.phase === 'prep' && Boolean(this.hordePrep);
      const displayWave = cleared ? Math.max(1, this.night - 1) : this.night;
      return {
        wave: this.night,
        displayWave,
        prep: this.phase === 'prep',
        cleared,
        countdown: Math.max(0, Math.ceil(this.timer)),
        nextWave: cleared ? this.night : null,
        zombies: hs.zombies,
        monsters: hs.originals,
        bosses: hs.bosses,
        bossName: boss?.name || null,
        converted: this.monsters.filter((m) => m.alive && m.isConverted).length,
        mult: hordeScale(this.night),
        displayMult: hordeScale(displayWave),
        kills: this.matchStats.kills || 0,
        time: this.time,
        active: this.phase === 'night'
      };
    })() : null;

    const storyInfo = this.story ? (() => {
      const st = this.story;
      const isW = st.isWayne;
      const waveNo = isW ? this.night : st.wave;
      const g = isW ? this.night : storyGlobalWave(st.chapter, waveNo);
      const nodes = (st.nodes || []).filter((n) => n.alive).map((n, i) => ({
        index: n.index, label: n.label, x: n.x, z: n.z,
        dist: Math.round(actor ? dist(actor.x, actor.z, n.x, n.z) : 0),
        ang: actor ? Math.atan2(n.x - actor.x, n.z - actor.z) : 0,
        hp: Math.round((n.hp / Math.max(1, n.maxHp)) * 100)
      }));
      const raiders = (this.aiSurvivors || []).filter((b) => b.alive && !b.wayneConverted).length;
      const named = this.monsters.find((m) => m.alive && m.isStoryBoss);
      const enemyWayne = this.monsters.find((m) => m.alive && m.isStoryWayne);
      const gCd = Math.max(0, (this.survivorAbilityCd?.guardian || 0) - (this.time || 0));
      const cCd = Math.max(0, (this.survivorAbilityCd?.convert || 0) - (this.time || 0));
      const storyDiff = storyDifficultyId(st.difficulty || 'hell');
      return {
        campaignId: st.id, name: st.def.name, role: st.def.role, perk: st.def.perk, isWayne: isW,
        difficulty: storyDiff, difficultyName: STORY_DIFFICULTIES[storyDiff].name,
        chapter: isW ? 1 : st.chapter, wave: waveNo, night: this.night, globalWave: g,
        phases: isW ? STORY_WAYNE_NIGHTS : STORY_CHAPTERS * 10,
        prep: this.phase === 'prep', countdown: Math.max(0, Math.ceil(this.timer)),
        nodes, nodeTotal: st.nodeTotal || nodes.length, raiders,
        alert: isW ? (st.alert || 0) : 0,
        guardianActive: (st.guardianUntil || 0) > (this.time || 0),
        guardianLeft: Math.max(0, Math.ceil((st.guardianUntil || 0) - (this.time || 0))),
        guardianCharges: st.guardianCharges ?? 0,
        guardianCd: Math.ceil(gCd), convertCd: Math.ceil(cCd), conversions: st.converted || 0,
        bossName: named?.name || enemyWayne?.name || null,
        bossHp: named ? Math.round((named.hp / Math.max(1, named.maxHp)) * 100) : (enemyWayne ? Math.round((enemyWayne.hp / Math.max(1, enemyWayne.maxHp)) * 100) : 0),
        bossIsWayne: Boolean(enemyWayne && !named),
        isCorruption: Boolean(st.isCorruption),
        tiff: isW, shawn: isW, jess: isW
      };
    })() : null;

    this.ui.updateHud({
      mode: this.mode,
      hp: actor.hp,
      maxHp: actor.maxHp,
      stamina: clamp(actor.stamina / (actor.maxStamina || 100), 0, 1),
      cash: this._resText('cash'),
      scrap: this._resText('scrap'),
      power: this._resText('power'),
      research: this.gladiator ? this._resText('research') : this._runResearchBig().add(this.save?.researchBig || Big.from(this.save?.research || 0)).toStorage(),
      researchRun: this._resText('research'),
      ore: this._resText('ore'),
      gold: this._resText('gold'),
      blood: Math.floor(this.blood || 0),
      night: this.night,
      maxNights: this.maxNights,
      endless: this.endless,
      horde: this.horde,
      gladiator: Boolean(this.gladiator),
      gladiatorInfo,
      hordeInfo,
      story: this.story ? true : false,
      storyInfo,
      expInfo: this.expansionHudInfo ? this.expansionHudInfo() : null,
      mutator: this.mutator?.name || '',
      phaseLabel,
      phasePct: this.gladiator ? (this.gladiator.phase === 'prep' ? 1 - clamp(this.timer / (this.phaseLen || GLADIATOR_PREP_SECONDS), 0, 1) : 1) : this.horde ? (this.phase === 'prep' ? 1 - clamp(this.timer / (this.phaseLen || HORDE_PREP_SECONDS), 0, 1) : 1) : 1 - clamp(this.timer / (this.phaseLen || 1), 0, 1),
      threat,
      threatDanger: danger,
      room,
      door: room ? room.door : null,
      boss: boss ? { name: boss.name, hp: (boss.hp / boss.maxHp) * 100 } : null,
      bots: botsShown,
      monsters: monstersShown,
      securityZones,
      actorX: actor.x,
      actorZ: actor.z,
      time: this.time,
      dt,
      fps: Math.round(this.fps),
      hint: this.ui.lastHud.hint
    });

    if (this.mode === 'solo' && !this.gladiator && this.phase === 'night' && room) {
      const dangerNear = this.monsters.some((m) => m.alive && dist(m.x, m.z, room.door.x, room.door.z) < 8);
      this.ui.warning(dangerNear || room.door.hp < room.door.maxHp * 0.35,
        room.door.hp < room.door.maxHp * 0.35 ? 'YOUR DOOR IS FAILING' : 'SOMETHING IS AT YOUR DOOR');
    } else {
      this.ui.warning(false);
    }
    this.audio.duckMusic(Boolean(this.mode === 'solo' && !this.gladiator && this.phase === 'night' && room && this.monsters.some((m) => m.alive && dist(m.x, m.z, room.door.x, room.door.z) < 8)));
  }

  /** On-screen guide marker: points at the next first-night goal, or sits on the screen edge. */
  _updateGoalMarker() {
    const ui = this.ui;
    if (!ui?.updateGoalMarker) return;
    const tut = this.tutorial;
    if (!tut?.active || this.paused || this.menuScene?.active || this.state !== 'playing') { ui.hideGoalMarker?.(); return; }
    const step = tut.nextStep?.();
    if (!step) { ui.hideGoalMarker?.(); return; }
    const actor = this.actor?.();
    const rooms = this.world?.rooms || [];
    const nearestDoor = (list, x, z) => {
      let best = null, bd = Infinity;
      for (const r of list) {
        if (!r.door) continue;
        const dx = r.door.x - x, dz = r.door.z - z, d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = r; }
      }
      return best;
    };
    let tx = null, tz = null, label = '';
    if (tut.kind === 'survivor') {
      const room = this.playerRoom;
      if (step === 'claim') {
        label = 'CLAIM A ROOM';
        const open = rooms.filter((r) => r.door && r.owner !== 'player');
        const r = actor ? nearestDoor(open, actor.x, actor.z) : nearestDoor(open, 0, 0);
        if (r) { tx = r.door.approachX ?? r.door.x; tz = r.door.approachZ ?? r.door.z; }
      } else if (room) {
        if (step === 'sleep') {
          label = 'SLEEP AT THE BED';
          const bed = (room.structures || []).find((s) => s.kind === 'bed' && s.built && !s.dead);
          if (bed?.group) { tx = bed.group.position.x; tz = bed.group.position.z; }
          else { tx = room.center.x; tz = room.center.z; }
        } else {
          label = step === 'build' ? 'BUILD IN YOUR ROOM' : step === 'defend' ? 'BUILD A DEFENCE' : 'HOLD YOUR DOOR';
          tx = room.center.x; tz = room.center.z;
        }
      }
    } else {
      const open = rooms.filter((r) => r.door && !r.door.diamond);
      if (step === 'evolve') {
        label = 'BREAK DOORS FOR BLOOD · EVOLVE';
      } else if (step === 'kill') {
        label = 'ATTACK A SURVIVOR';
        const prey = actor ? this.allSurvivors?.().filter((s) => s && s.alive && s !== actor) : [];
        if (prey && prey.length && actor) {
          const p = prey.reduce((a, b) => (dist(actor.x, actor.z, a.x, a.z) <= dist(actor.x, actor.z, b.x, b.z) ? a : b));
          tx = p.x; tz = p.z;
        }
      } else {
        label = step === 'ability' ? 'USE AN ABILITY' : 'BREAK A ROOM DOOR';
      }
      if (tx == null && actor) {
        const r = nearestDoor(open, actor.x, actor.z);
        if (r) { tx = r.door.approachX ?? r.door.x; tz = r.door.approachZ ?? r.door.z; }
      }
    }
    if (tx == null || tz == null) { ui.hideGoalMarker?.(); return; }
    const w = window.innerWidth, h = window.innerHeight;
    const v = new THREE.Vector3(tx, 1.15, tz).project(this.camera);
    const behind = v.z > 1;
    let sx = (v.x * 0.5 + 0.5) * w;
    let sy = (-v.y * 0.5 + 0.5) * h;
    const onScreen = !behind && sx > 64 && sx < w - 64 && sy > 100 && sy < h - 96;
    if (onScreen) {
      ui.updateGoalMarker({ x: sx, y: sy, label, angle: 90, offscreen: false });
      return;
    }
    // Off screen: pin the arrow to a ring near the edge, pointing toward the goal.
    let nx = behind ? -v.x : v.x;
    let ny = behind ? -v.y : v.y;
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || (Math.abs(nx) < 1e-4 && Math.abs(ny) < 1e-4)) { nx = 0; ny = -1; }
    const len = Math.hypot(nx, ny) || 1;
    const ux = nx / len, uy = ny / len;
    const scale = Math.min(0.84 / Math.max(Math.abs(ux), 1e-4), 0.72 / Math.max(Math.abs(uy), 1e-4));
    sx = w / 2 + ux * scale * (w / 2);
    sy = h / 2 - uy * scale * (h / 2);
    const angle = Math.atan2(-uy, ux) * 180 / Math.PI;
    ui.updateGoalMarker({ x: sx, y: sy, label, angle, offscreen: true });
  }

  updateCamera(dt) {
    const actor = this.actor();
    const reduce = Boolean(this.save.settings.reduceMotion);
    // Night intro: a short camera sweep and FOV settle when the wave starts.
    if (this.nightIntro > 0) {
      this.nightIntro = Math.max(0, this.nightIntro - dt * 0.55);
      if (this.nightIntro < 0.01) this.nightIntro = 0;
    }
    const intro = reduce ? 0 : this.nightIntro;
    // Free camera while the player lies in bed: the stick / WASD pans across
    // the dorm, drag turns the view and pinch / wheel zooms.
    const canFree = this.mode === 'solo' && Boolean(this.player?.sleeping) && Boolean(this.player?.alive) && this.state === 'playing';
    if (canFree && !this.freeCam.active) {
      this.freeCam.active = true;
      this.freeCam.x = this.cam.target.x;
      this.freeCam.z = this.cam.target.z;
    } else if (!canFree) {
      this.freeCam.active = false;
    }
    if (this.freeCam.active) {
      const move = this.input.readMove();
      if (Math.abs(move.x) > 0.05 || Math.abs(move.z) > 0.05) {
        const cy = Math.cos(this.cam.yaw), sy = Math.sin(this.cam.yaw);
        const speed = 12;
        this.freeCam.x += (cy * move.x + sy * move.z) * speed * dt;
        this.freeCam.z += (-sy * move.x + cy * move.z) * speed * dt;
      }
      const maxX = this.world ? Math.max(4, (this.world.W - 2) * 2 - 2) : 60;
      const maxZ = this.world ? Math.max(4, (this.world.H - 2) * 2 - 2) : 60;
      this.freeCam.x = clamp(this.freeCam.x, 2, maxX);
      this.freeCam.z = clamp(this.freeCam.z, 2, maxZ);
      this.cam.target.x = this.freeCam.x;
      this.cam.target.z = this.freeCam.z;
    } else if (actor) {
      this.cam.target.x = lerp(this.cam.target.x, actor.x, damp(7, dt));
      this.cam.target.z = lerp(this.cam.target.z, actor.z, damp(7, dt));
    }
    // Camera life: a soft bob while the actor moves, a slow idle sway, a FOV
    // kick on hits and a gentle sweep into each night. Reduce motion turns it off.
    let yaw = this.cam.yaw;
    let pitch = this.cam.pitch;
    if (intro > 0) {
      const ease = intro * intro * (3 - 2 * intro);
      yaw += ease * 0.42;
      pitch = clamp(pitch + ease * 0.2, 0.7, 1.35);
    }
    const fx = this.camFx;
    const ax = actor ? actor.x : this.cam.target.x;
    const az = actor ? actor.z : this.cam.target.z;
    const moved = (fx.prevX == null) ? 0 : Math.hypot(ax - fx.prevX, az - fx.prevZ);
    fx.prevX = ax; fx.prevZ = az;
    const moving = (this.state === 'playing' && !this.freeCam.active && actor && !actor.sleeping && actor.alive !== false)
      ? clamp(moved / Math.max(dt, 0.001) / 4.5, 0, 1) : 0;
    fx.bob = lerp(fx.bob || 0, reduce ? 0 : moving, damp(6, dt));
    if (fx.bob > 0.001) fx.bobT = (fx.bobT || 0) + dt * (0.75 + fx.bob * 0.5);
    const bobY = Math.sin(fx.bobT * 9.2) * 0.075 * fx.bob;
    const bobX = Math.cos(fx.bobT * 4.6) * 0.05 * fx.bob;
    const sway = reduce ? 0 : Math.sin(this.time * 0.33) * 0.012 * this.cam.dist;
    const cp = Math.cos(pitch);
    const x = this.cam.target.x + Math.sin(yaw) * this.cam.dist * cp;
    const z = this.cam.target.z + Math.cos(yaw) * this.cam.dist * cp;
    const y = this.cam.target.y + Math.sin(pitch) * this.cam.dist;
    const shake = reduce ? 0 : this.shakeAmt;
    this.camera.position.set(
      x + (Math.random() - 0.5) * shake * 0.9 + bobX + sway,
      y + (Math.random() - 0.5) * shake * 0.5 + bobY,
      z + (Math.random() - 0.5) * shake * 0.9
    );
    this.camera.lookAt(this.cam.target.x, 1.2 + bobY * 0.4, this.cam.target.z);
    const targetFov = 46 + (fx.kick || 0) * 4.5 + intro * 6;
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    this.sun.position.set(this.cam.target.x + 14, 24, this.cam.target.z + 10);
    this.sun.target.position.set(this.cam.target.x, 0, this.cam.target.z);
    this.sun.target.updateMatrixWorld();
    // Keep the shadow box tight around the view so shadows stay crisp.
    if (this.sun.castShadow) {
      const r = clamp(this.cam.dist * 0.95, 16, 34);
      const sc = this.sun.shadow.camera;
      if (Math.abs(sc.right - r) > 0.05) {
        sc.left = -r;
        sc.right = r;
        sc.top = r;
        sc.bottom = -r;
        sc.updateProjectionMatrix();
      }
    }
  }

  /* ============================== phases ============================== */
  /** True when every real monster of the night is dead. Clones do not count. */
  nightCleared() {
    const real = this.monsters.filter((m) => !m.isClone);
    return real.length > 0 && !real.some((m) => m.alive);
  }

  /** Keep a dead monster's body on the floor until the match ends. */
  addCorpse(monster) {
    if (!monster || monster.isClone) return;
    if (!this.corpses) this.corpses = [];
    if (this.corpses.includes(monster)) return;
    // Horde waves and Endless runs drop many bodies: keep a small pile so old bodies do not slow the scene.
    // Endless fights are smaller (1-6 monsters), so 12 bodies are enough and cost fewer triangles.
    if (this.horde || this.endless) {
      const cap = this.endless && !this.horde ? 12 : 24;
      while (this.corpses.length >= cap) {
        const old = this.corpses.shift();
        old?.mesh?.removeFromParent?.();
        if (old?.disguiseRig?.group?.parent) old.disguiseRig.group.parent.remove(old.disguiseRig.group);
      }
    }
    this.corpses.push(monster);
  }

  startNight() {
    this.nightIntro = this.save.settings.reduceMotion ? 0 : 1;
    if (this.horde) {
      // Zombie Horde: no wave timer. The wave ends only when every wave enemy is dead.
      this.phase = 'night';
      this.timer = 0;
      this.phaseLen = 1;
      this.hordePrep = false;
      if (this.story) {
        const st = this.story;
        st.guardianCharges = 2 + (st.isWayne ? Math.max(0, Math.round(modsForGame(this).guardianCharges || 0)) + Math.max(0, st.wayneUpgrades?.guardianCharges || 0) : 0);
        if (st.isWayne) {
          const alert = st.isCorruption ? Math.min(5, 1 + Math.floor((st.wave || 1) / 2)) : (this.save?.data?.story?.wayne?.alert || 0);
          st.alert = alert;
          this.ui.toast(st.isCorruption ? `Corruption night ${st.wave}: defend your cursed nodes and grow your army.` : `Night ${st.wave}: protect Wayne and his cursed nodes.`, 'bad');
          this.caption(st.isCorruption ? `Corruption night ${st.wave}` : `Night ${st.wave} — the survivors hunt Wayne`);
        } else {
          const nm = storyWaveMonsters(st.chapter, st.wave, st.id);
          const label = st.wave === 9 ? 'mini-monster' : st.wave === 10 ? 'chapter boss' : 'zombies';
          this.ui.toast(`${st.def.name} — Chapter ${st.chapter}, Wave ${st.wave}: ${nm[0]?.def?.name || label}.`, 'bad');
          this.caption(`Chapter ${st.chapter} · Wave ${st.wave}`);
        }
      } else if (this.bossRush) {
        this.audio.play('roar', { volume: 0.7 });
        this.caption('A boss enters the hall');
      } else if (this.expedition) {
        this.audio.play('roar', { volume: 0.65 });
      } else {
        this.audio.play('roar', { volume: 0.7 });
        this.ui.toast(`Wave ${this.night}. The horde comes.`, 'bad');
      }
      if (!this.story && !this.bossRush && !this.expedition) this.caption(`Zombie horde wave ${this.night}`);
      this.applyMutator();
      this.spawnWave();
      const bossHere = this.monsters.some((m) => m.alive && m.isBoss);
      const track = bossHere ? 'boss' : this.night >= 7 ? 'escalation' : 'night';
      this.audio.playMusic(track, { fade: 2.2 });
      this.audio.setTension(0.7);
      return;
    }
    this.phase = 'night';
    this.timer = this.endless ? Math.min(126, NIGHT_LEN + this.night * 6) : NIGHT_LEN + this.night * 6;
    this.phaseLen = this.timer;
    this.audio.play('roar', { volume: 0.7 });
    this.ui.toast(`Night ${this.night}. The hall goes quiet.`, 'bad');
    this.caption('A monster roars in the hall');
    this.applyMutator();
    this.spawnWave();
    const boss = this.monsters.some((m) => m.alive && m.def.id === 'nightmare');
    const track = boss ? 'boss' : this.endless && this.night >= 7 ? 'escalation' : 'night';
    this.audio.playMusic(track, { fade: 2.2 });
    this.audio.setTension(0.7);
  }

  spawnWave() {
    if (this.expedition) { this._spawnExpeditionWave(); return; }
    if (this.bossRush) { this._spawnBossRushWave(); return; }
    if (this.story) { this._spawnStoryWave(); return; }
    const pool = this.mapDef.monsterPool;
    // Director: read how the player is doing and adjust the next wave.
    const doorRatio = this.playerRoom ? this.playerRoom.door.hp / this.playerRoom.door.maxHp : 1;
    const hpRatio = this.player ? this.player.hp / this.player.maxHp : 1;
    const botsAlive = this.aiSurvivors.filter((s) => s.alive).length;
    this.pressure = clamp(0.45 + (1 - doorRatio) * 0.35 + (1 - hpRatio) * 0.2 - Math.max(0, botsAlive - 2) * 0.04, 0, 1.1);
    const hpMult = (0.88 + this.pressure * 0.24) * (this.mutator?.id === 'horde' ? 0.75 : 1) * this.difficulty.hp;
    const speedMult = (this.mutator?.id === 'rush' ? 1.25 : 1) * (this.difficulty.speed || 1);
    const damageMult = this.difficulty.damage;
    const doorMult = this.difficulty.door || 1;
    const bossNight = this.endless && !this.horde ? this.night >= 5 && this.night % 5 === 0 : false;
    const nonBoss = [...new Set(pool.filter((id) => id !== 'nightmare'))];
    const mix = nonBoss.length ? nonBoss : pool;
    let count = Math.min(this.endless ? 4 : 3, 1 + Math.floor((this.night - 1) / 2));
    count += this.difficulty.count || 0;
    if (this.mutator?.id === 'rush') count += 1;
    if (this.mutator?.id === 'horde') count += 2;
    count = Math.min(this.endless ? 6 : 5, Math.max(1, count));
    const ids = [];
    for (let i = 0; i < count; i++) {
      let defId;
      if (i === 0) {
        defId = bossNight ? 'nightmare' : this.endless ? mix[this.night % mix.length] : pool[Math.min(this.night - 1, pool.length - 1)];
      } else {
        defId = this.endless ? mix[(this.night + i) % mix.length] : pool[(this.night + i) % pool.length];
        if (defId === 'nightmare') defId = mix[(this.night + i) % mix.length];
      }
      ids.push(defId);
    }
    for (let i = 0; i < ids.length; i++) {
      const def = MONSTERS.find((m) => m.id === ids[i]) || MONSTERS[0];
      const spawnBase = this.world.monsterSpawns[(i + this.night) % this.world.monsterSpawns.length] || this.world.monsterSpawns[0];
      const spawn = this.world.nearestOpen(spawnBase.x, spawnBase.z);
      const killed = this.monsterKillBuffs?.[def.id] || 0;
      const buff = this.difficulty?.id === 'nightmare'
        ? killBuff(killed, NIGHTMARE_KILL_BUFF)
        : killBuff(killed);
      const m = new Monster(this, def, spawn, {
        night: this.night,
        hpMult: hpMult * buff.hp,
        speedMult: speedMult * buff.speed,
        damageMult: damageMult * buff.damage,
        doorMult,
        power: this.hunterPower()
      });
      m.waveTag = this.horde ? this.night : 0;
      this._applyExpMutations(m, false);
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      this.effects.spawnBurst(spawn.x, 1, spawn.z, def.colors.glow, 16, 3);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
    }
    if (this.horde) { this._spawnHordeWave(); return; }
    const names = this.monsters.filter((m) => m.alive).map((m) => m.name);
    this.ui.toast(`${names.join(', ')} ${names.length > 1 ? 'are' : 'is'} awake.`, 'bad');
  }

  /* =========================== story mode =========================== */
  _storyNodeHp() {
    const st = this.story;
    if (!st) return 200;
    if (st.isCorruption) return Math.round(220 * (1 + (st.wave - 1) * 0.25) * (1 + (st.alert || 0) * 0.1) * (1 + (modsForGame(this).nodeHp || 0)));
    if (st.isWayne) return Math.round(190 * (1 + (st.wave - 1) * 0.22) * (1 + (st.alert || 0) * 0.12) * (1 + Math.max(0, st.wayneUpgrades?.nodeHp || 0)));
    return Math.round(230 + st.chapter * 80);
  }

  /** Spread node spots 9-26 m from the player, away from each other and out of Wayne's own rooms. */
  _storyNodeSpots(count) {
    const p = this.player || this.world.start;
    const anchors = (this._hordeAnchorsFor(this.night) || []).filter((a) => {
      const r = this.world.roomAt(a.x, a.z);
      if (r && r.wayneOwned) return false;
      if (this.playerRoom && r === this.playerRoom) return false;
      const d = dist(a.x, a.z, p.x, p.z);
      return d >= 8 && d <= 34;
    });
    const pool = anchors.length ? [...anchors] : this.world.monsterSpawns.map((s) => this.world.nearestOpen(s.x, s.z));
    const chosen = [];
    const left = [...pool].sort((a, b) => Math.abs(dist(a.x, a.z, p.x, p.z) - 17) - Math.abs(dist(b.x, b.z, p.x, p.z) - 17));
    while (chosen.length < count && left.length) {
      let pickIdx = 0;
      for (let i = 0; i < left.length; i++) {
        const a = left[i];
        if (chosen.every((c) => Math.hypot(c.x - a.x, c.z - a.z) >= 9)) { pickIdx = i; break; }
      }
      const a = left.splice(pickIdx, 1)[0];
      if (!a) break;
      chosen.push({ x: a.x, z: a.z });
    }
    let guard = 0;
    while (chosen.length < count && guard++ < 24) {
      const ang = (chosen.length / Math.max(1, count)) * Math.PI * 2 + guard * 0.7;
      const rad = 12 + (guard % 4) * 4;
      const o = this.world.nearestOpen(p.x + Math.sin(ang) * rad, p.z + Math.cos(ang) * rad);
      const r = this.world.roomAt(o.x, o.z);
      if (r && (r === this.playerRoom || r.wayneOwned)) continue;
      if (chosen.every((c) => Math.hypot(c.x - o.x, c.z - o.z) >= 6)) chosen.push({ x: o.x, z: o.z });
    }
    return chosen;
  }

  _spawnStoryNode(x, z, index, label) {
    const node = new StoryNode(this, {
      x, z, index, team: 'wayne', hp: this._storyNodeHp(), waveTag: this.night,
      label: label || `Cursed Node ${index + 1}`
    });
    this.monsters.push(node);
    this.tempObjects.push(node.mesh);
    node.mesh.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    this.effects?.spawnBurst?.(x, 1.1, z, '#c98bff', 18, 2.6);
    this.story.nodes.push(node);
    return node;
  }

  _spawnStoryNodes(count) {
    const spots = this._storyNodeSpots(count);
    for (let i = 0; i < count; i++) {
      const s = spots[i] || { x: this.world.start.x + 10 + i * 5, z: this.world.start.z + 8 };
      this._spawnStoryNode(s.x, s.z, i);
    }
    this.story.nodeTotal = this.story.nodes.filter((n) => n.alive).length;
  }

  _spawnStoryRaiders(count, wave) {
    const pool = STORY_SURVIVORS.filter((id) => id !== 'wayne');
    let made = 0;
    for (let i = 0; i < count; i++) {
      const def = SURVIVORS.find((s) => s.id === pool[(i + wave) % pool.length]) || SURVIVORS[0];
      const spawn = this._hordeSpawnPos(wave, i + 2, count + 4);
      const bot = new SurvivorAI(this, def, spawn, i % 3 === 0 ? 'Fighter' : i % 3 === 1 ? 'Builder' : 'Leader');
      bot.raider = true;
      bot.isRaider = true;
      bot.waveTag = wave;
      bot.name = def.name;
      bot.maxHp = Math.round(130 + (this.night - 1) * 22);
      bot.hp = bot.maxHp;
      bot.char.setAnim('idle');
      this.aiSurvivors.push(bot);
      this.tempObjects.push(bot.mesh);
      made++;
    }
    return made;
  }

  /** Enemy Wayne claims an NPC room in a survivor campaign: Diamond Door and cursed turrets. */
  _storyWayneClaimRoom() {
    const p = this.player;
    let target = null, best = -1;
    for (const r of this.world.rooms || []) {
      if (!r || r.wayneOwned || r === this.playerRoom || (p && r.contains?.(p.x, p.z))) continue;
      if (!r.door || !r.slots || !r.slots.length) continue;
      const d = p ? dist(r.center.x, r.center.z, p.x, p.z) : 0;
      if (!r.owner || r.owner === 'bot') { if (d > best) { best = d; target = r; } }
    }
    if (!target) target = (this.world.rooms || []).find((r) => r && !r.wayneOwned && r !== this.playerRoom && r.slots?.length) || null;
    if (!target) return null;
    target.wayneOwned = true;
    target.owner = 'wayne';
    target.ownerIsPlayer = false;
    target.ai = null;
    target.door.diamond = true;
    target.door.visualLevel = 0;
    target.door.broken = false;
    target.door.locked = false;
    target.door.hp = target.door.maxHp;
    this.world.refreshDoor(target);
    const sw = this.save?.data?.story?.wayne;
    if (sw) {
      const idx = (this.world.rooms || []).indexOf(target);
      if (idx >= 0 && !sw.claimedRooms.includes(idx)) sw.claimedRooms.push(idx);
    }
    const kinds = Object.keys(STRUCTURES).filter((id) => isTurretKind(id) && !STRUCTURES[id].shopItem && !STRUCTURES[id].onlyFor && !STRUCTURES[id].prestigeReq && !STRUCTURES[id].storyReward);
    const basic = kinds.find((id) => id === 'turret') || kinds[0];
    const second = kinds.find((id) => id !== basic && id === 'frostTurret') || kinds.find((id) => id !== basic);
    let built = 0;
    for (const kind of [basic, second]) {
      if (!kind || built >= 2) continue;
      const slot = target.slots.find((s) => !s.structure);
      if (!slot) break;
      const s = this.createStructure(target, kind, slot, { spend: () => true, name: 'Wayne' });
      if (!s) continue;
      s.built = true;
      s.buildT = 1;
      s.buildProgress = 1;
      s.progress = 1;
      s.cooldown = 0;
      s.powered = true;
      built++;
    }
    this.story.claimedRoom = target;
    this.caption(`Wayne has claimed ${target.name}`);
    this.ui?.toast?.(`Wayne claimed ${target.name}. Its Diamond Door and cursed turrets guard the room.`, 'bad');
    return target;
  }

  _spawnStoryWayneEnemy() {
    const st = this.story;
    const room = this._storyWayneClaimRoom();
    const pos = room ? { x: room.center.x, z: room.center.z } : this.world.nearestOpen(this.player.x + 8, this.player.z + 8);
    const nodeCount = storyNodeCountForChapter(st.chapter);
    const wayne = new StoryWayne(this, { x: pos.x, z: pos.z, nodesTotal: nodeCount, waveTag: this.night, damage: 10 + st.chapter * 4 + st.wave });
    this.monsters.push(wayne);
    this.tempObjects.push(wayne.mesh);
    st.wayneEntity = wayne;
    this._spawnStoryNodes(nodeCount);
    this._initStoryWayneAi(wayne, room);
    this.audio?.play?.('bossRoar', { volume: 0.9 });
    this.shake?.(0.4);
    this.ui?.toast?.(`WAYNE HAS ENTERED THE HALL. He hides in ${room?.name || 'a claimed room'} with cursed stations and hall traps. Destroy his ${nodeCount} cursed node${nodeCount === 1 ? '' : 's'} to banish him. Direct attacks cannot hurt him.`, 'bad');
    this.caption('Wayne is immune. Find his cursed nodes');
  }

  /* ---------------- enemy Wayne AI (survivor campaigns) ---------------- */
  /** Enemy Wayne's command post: blood stations, mutations, hall traps and cursed hunters. */
  _initStoryWayneAi(wayne, room) {
    const st = this.story;
    const ai = {
      entity: wayne, room: room || null, blood: 0, mutations: [], traps: [], stations: 0,
      thinkCd: 0.6, trapCd: 5, summonCd: 6,
      stats: { maxHp: 100, hp: 100, damageMult: 1, speedBase: 3, attackCdMult: 1, feast: false }
    };
    st.ai = ai;
    wayne.baseDamage = wayne.damage;
    if (room) {
      this._storyWayneAiBuildStation(ai);
      this._storyWayneAiBuildStation(ai);
    }
    return ai;
  }

  /** Build one Cursed Station in enemy Wayne's claimed room. Cap: three. */
  _storyWayneAiBuildStation(ai) {
    const room = ai?.room;
    if (!room) return null;
    if ((ai.stations || 0) >= 3) return null;
    const slot = (room.slots || []).find((s) => s && !s.structure);
    if (!slot) return null;
    const s = this.createStructure(room, 'cursedStation', slot, { spend: () => true, name: 'Wayne', isEnemyWayne: true });
    if (!s) return null;
    s.built = true;
    s.buildProgress = 1;
    s.progress = 1;
    s.buildT = 1;
    s.powered = true;
    s.group.scale.setScalar(1);
    s.group.position.y = 0;
    ai.stations = (ai.stations || 0) + 1;
    return s;
  }

  /** Buy the next mutation Wayne can afford: higher pulse damage, tougher and stronger hunters. */
  _storyWayneAiBuyMutation(ai) {
    const w = ai?.entity;
    if (!ai || !w?.alive) return null;
    for (const def of WAYNE_AI_MUTATIONS) {
      if (ai.mutations.includes(def.id)) continue;
      if (def.requires && !ai.mutations.includes(def.requires)) continue;
      if (ai.blood < def.cost) continue;
      ai.blood -= def.cost;
      ai.mutations.push(def.id);
      const s = ai.stats;
      if (def.id === 'claws') s.damageMult *= 1.2;
      else if (def.id === 'hide') { s.maxHp = Math.round(s.maxHp * 1.3); s.hp = s.maxHp; }
      else if (def.id === 'whet') { s.damageMult *= 1.15; s.attackCdMult *= 0.92; }
      else if (def.id === 'tank') { s.damageMult *= 1.4; s.maxHp = Math.round(s.maxHp * 1.4); s.hp = s.maxHp; }
      else if (def.id === 'reaver') { s.damageMult *= 1.25; s.attackCdMult *= 0.85; }
      else if (def.id === 'feast') s.feast = true;
      w.damage = Math.max(6, Math.round((w.baseDamage || w.damage) * s.damageMult));
      this.effects?.spawnBurst?.(w.x, 1.4, w.z, '#c98bff', 18, 2.8);
      this.ui?.toast?.(`Wayne mutated: ${def.name}.`, 'bad');
      this.caption(`Wayne mutates: ${def.name}`);
      return def;
    }
    return null;
  }

  /** Enemy Wayne calls cursed hunters that run straight at the player. Cap: six alive. */
  _storyWayneAiSummon(ai) {
    const alive = (this.monsters || []).filter((m) => m.alive && m.huntPlayer).length;
    if (alive >= 6) return 0;
    const st = this.story;
    const count = Math.min(3, 1 + Math.floor((ai.mutations.length || 0) / 3) + (this.night >= 30 ? 1 : 0));
    const defs = pickZombieDefs(this.night + 2, count);
    const s = ai.stats || {};
    const hpMult = 1 + Math.max(0, (s.maxHp || 100) - 100) / 100 + (st.chapter || 1) * 0.12;
    const dmgMult = 1 + Math.max(0, (s.damageMult || 1) - 1) * 0.6 + (st.chapter || 1) * 0.08;
    let made = 0;
    for (let i = 0; i < defs.length && alive + made < 6; i++) {
      const spawn = this._hordeSpawnPos(this.night, 40 + i, 48);
      const m = new Monster(this, defs[i], spawn, {
        zombie: true, huntPlayer: true, waveTag: this.night, night: this.night,
        hpMult, damageMult: dmgMult, doorMult: 1
      });
      m.huntPlayer = true;
      m.isWayneHunter = true;
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      this.effects?.spawnBurst?.(spawn.x, 1, spawn.z, '#c98bff', 10, 2.2);
      made++;
    }
    if (made) {
      this.ui?.toast?.(`Wayne calls ${made} cursed hunter${made === 1 ? '' : 's'}. They hunt you.`, 'bad');
      this.caption('Cursed hunters stalk you');
    }
    return made;
  }

  /** Enemy Wayne sets a trap in a hall point. The trap hurts the player when stepped on. */
  _storyWayneAiPlaceTrap(ai) {
    if ((ai.traps || []).filter((t) => t.alive).length >= 5) return null;
    const anchors = this._hordeAnchorsFor(this.night) || [];
    const p = this.player;
    const room = ai.room || this.story?.claimedRoom;
    const pRoom = p ? this.world.roomAt(p.x, p.z) : null;
    let spot = null, best = Infinity;
    for (const a of anchors) {
      if (this.world.roomAt(a.x, a.z) === room) continue;
      if (pRoom && this.world.roomAt(a.x, a.z) === pRoom) continue;
      if ((ai.traps || []).some((t) => t.alive && Math.hypot(t.x - a.x, t.z - a.z) < 3)) continue;
      const d = p ? Math.hypot(a.x - p.x, a.z - p.z) : 0;
      if (d < 3) continue;
      // Prefer a hall spot between the player and Wayne's room.
      const score = room ? Math.hypot(a.x - room.center.x, a.z - room.center.z) - d * 0.2 : d;
      if (score < best) { best = score; spot = a; }
    }
    if (!spot) spot = this.world.nearestOpen((p?.x || 0) + 4, (p?.z || 0) + 4);
    const trap = { x: spot.x, z: spot.z, alive: true, readyAt: 0, kind: 'spike', mesh: null };
    if (this.scene) {
      const g = new THREE.Group();
      g.position.set(spot.x, 0, spot.z);
      const ringMat = new THREE.MeshStandardMaterial({ color: '#3a1c2c', emissive: '#ff4a3a', emissiveIntensity: 1.2, roughness: 0.5 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.75, 18), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      g.add(ring);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 5), new THREE.MeshStandardMaterial({ color: '#8a8792', emissive: '#c8382f', emissiveIntensity: 0.8 }));
        spike.position.set(Math.cos(a) * 0.3, 0.21, Math.sin(a) * 0.3);
        g.add(spike);
      }
      trap.mesh = g;
      this.scene.add(g);
      this.tempObjects.push(g);
    }
    ai.traps.push(trap);
    this.ui?.toast?.('Wayne set a trap in the hall.', 'bad');
    return trap;
  }

  _storyWayneAiClear() {
    const ai = this.story?.ai;
    if (!ai) return;
    for (const t of ai.traps || []) {
      t.alive = false;
      if (t.mesh) { t.mesh.visible = false; t.mesh.removeFromParent?.(); }
    }
    ai.traps = [];
    this.story.ai = null;
  }

  _updateStoryWayneAi(dt) {
    const st = this.story;
    const ai = st?.ai;
    if (!ai || !ai.entity?.alive) return;
    const stations = (ai.room?.structures || []).filter((s) => s && s.kind === 'cursedStation' && s.built && !s.dead).length;
    if (this.phase === 'night') ai.blood += (0.4 + stations * 1.6) * dt;
    ai.thinkCd -= dt;
    if (ai.thinkCd <= 0) {
      ai.thinkCd = 0.5;
      // Spend blood on the next mutation. More mutations open a second and third Cursed Station.
      this._storyWayneAiBuyMutation(ai);
      const want = Math.min(3, 2 + Math.floor((ai.mutations.length || 0) / 2));
      if ((ai.stations || 0) < want) this._storyWayneAiBuildStation(ai);
    }
    if (this.phase !== 'night') return;
    ai.summonCd -= dt;
    if (ai.summonCd <= 0) {
      ai.summonCd = Math.max(8, 15 - (ai.mutations.length || 0) * 1.2 - (st.chapter || 1));
      this._storyWayneAiSummon(ai);
    }
    ai.trapCd -= dt;
    if (ai.trapCd <= 0) {
      ai.trapCd = Math.max(6, 11 - (st.chapter || 1));
      this._storyWayneAiPlaceTrap(ai);
    }
    // Spring traps the player steps on.
    const p = this.player;
    if (p?.alive) {
      for (const t of ai.traps || []) {
        if (!t.alive || this.time < (t.readyAt || 0)) continue;
        if (Math.hypot(p.x - t.x, p.z - t.z) > 1.5) continue;
        t.readyAt = this.time + 4;
        const dmg = Math.round((12 + (this.night || 1) * 1.5 + (st.chapter || 1) * 4) * (ai.stats?.damageMult || 1));
        this.effects?.spawnBurst?.(t.x, 0.6, t.z, '#ff4a3a', 14, 2.4);
        this.damagePlayer?.(dmg, 'wayne trap');
        this.ui?.toast?.('Wayne\'s hall trap strikes you.', 'bad');
        this.caption('A cursed trap springs');
      }
    }
  }

  _spawnStoryWave() {
    const st = this.story;
    if (!st) return;
    const isW = st.isWayne;
    const wave = this.night;
    const g = isW ? wave : storyGlobalWave(st.chapter, wave);
    const scale = storyDifficultyScale(st.difficulty || 'hell', st.chapter, wave, g, isW);
    let zombieCount = storyZombieCount(st.chapter, wave, isW, wave);
    const mons = isW ? storyWayneMonsters(wave) : storyWaveMonsters(st.chapter, wave, st.id);
    const alert = isW ? (st.alert || 0) : 0;
    let guardCount = 0;
    const defs = pickZombieDefs(g, zombieCount);
    const anchors = this._hordeAnchorsFor(wave);
    const spawnZombie = (def, idx, total, at = null) => {
      const spawn = at || this._hordeSpawnPos(wave, idx, total);
      const m = new Monster(this, def, spawn, {
        zombie: true, waveTag: wave, night: wave,
        scale: { hp: 1, speed: 1, damage: 1, doorDamage: 1 },
        hpMult: scale.hp, damageMult: scale.damage, doorMult: 1
      });
      m._zid = idx;
      m.repathTimer = Math.random() * 0.9;
      m.scentTimer = Math.random() * 0.5;
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      if (idx % 3 === 0) this.effects.spawnBurst(spawn.x, 0.9, spawn.z, def.colors?.glow || '#8fbf4a', 8, 2);
      return m;
    };
    for (let i = 0; i < defs.length; i++) spawnZombie(defs[i], i, defs.length);
    // Mini-monsters and bosses spawn alongside the zombies (never instead of them).
    for (let i = 0; i < mons.length; i++) {
      const { def, kind } = mons[i];
      const spawn = this._hordeSpawnPos(wave, i + 4, mons.length + 7);
      const m = new Monster(this, def, spawn, {
        zombie: false, boss: kind === 'boss', waveTag: wave, night: wave,
        scale: { hp: 1, speed: 1, damage: 1, doorDamage: 1 },
        hpMult: scale.hp, damageMult: scale.damage, doorMult: 1.1
      });
      m.isMini = kind === 'mini';
      m.isStoryBoss = true;
      this._applyExpMutations(m, kind === 'boss');
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
      this.effects.spawnBurst(spawn.x, 1.3, spawn.z, def.colors?.glow || '#ff5a2a', kind === 'boss' ? 30 : 20, kind === 'boss' ? 4.6 : 3.2);
      if (kind === 'boss') { this.audio?.play?.('bossRoar', { volume: 1.1 }); this.shake?.(0.45); }
      this.ui?.toast?.(`${kind === 'boss' ? 'BOSS' : 'MINI-MONSTER'}: ${def.name} joins the wave!`, 'bad');
      this.caption(`${def.name} ${kind === 'boss' ? 'awakens' : 'joins the hunt'}`);
    }
    if (isW) {
      st.nodes = [];
      this._spawnStoryNodes(storyNodeCountForWayneNight(wave));
      // Alert guards: each night Wayne survives adds extra zombies around his remaining nodes.
      guardCount = st.isCorruption ? Math.min(6, alert) : alert * 2;
      for (let i = 0; i < guardCount; i++) {
        const n = st.nodes[i % Math.max(1, st.nodes.length)];
        if (!n) break;
        const gr = 1.8 + (i % 3) * 0.7;
        const ang = Math.random() * Math.PI * 2;
        const at = this.world.nearestOpen(n.x + Math.cos(ang) * gr, n.z + Math.sin(ang) * gr);
        const gd = pickZombieDefs(g, 1)[0];
        const gm = spawnZombie(gd, 100 + i, 100 + guardCount, at);
        gm.nodeGuard = true;
      }
      if (guardCount) this.caption(`${guardCount} alert guards protect the cursed nodes`);
      const raiderCount = st.isCorruption
        ? Math.max(1, storyRaiderCount(wave, 0) + Math.round(modsForGame(this).raiderDelta || 0) + Math.floor(wave / 3))
        : storyRaiderCount(wave, alert);
      st.raiders = this._spawnStoryRaiders(raiderCount, wave);
      if (st.isCorruption) this._spawnCorruptionAllies();
      st.nodeShare = storyNodeShare(st.nodeTotal || 1);
      st.storyPaused = false;
      st.pendingNext = null;
    } else {
      if (wave >= 10) this._spawnStoryWayneEnemy();
    }
    const nodeTxt = st.nodes.length ? ` · ${st.nodes.length} cursed node${st.nodes.length === 1 ? '' : 's'}` : '';
    this.ui?.toast?.(`${isW ? `Night ${wave}` : `Chapter ${st.chapter} · Wave ${wave}`}: ${zombieCount + guardCount} zombies, ${mons.length} named monster${mons.length === 1 ? '' : 's'}${nodeTxt}.`, 'bad');
  }

  _banishStoryWayne() {
    const st = this.story;
    if (!st) return;
    const w = st.wayneEntity;
    if (w) {
      w.alive = false;
      w.hp = 0;
      if (w.mesh) { w.mesh.visible = false; w.mesh.removeFromParent?.(); }
      st.wayneEntity = null;
    }
    const room = st.claimedRoom;
    if (room) {
      for (const s of room.structures || []) {
        if (s && !s.dead) { s.dead = true; s.hp = 0; if (s.group) s.group.visible = false; }
      }
      room.wayneOwned = false;
      room.owner = null;
      room.ownerIsPlayer = false;
      room.door.diamond = false;
      room.door.broken = true;
      room.door.hp = 0;
      this.world.refreshDoor(room);
      st.claimedRoom = null;
    }
    this._storyWayneAiClear();
    this.effects?.spawnBurst?.(this.player?.x || 0, 1.2, this.player?.z || 0, '#8fe8ff', 30, 5);
    this.ui?.toast?.('All cursed nodes are destroyed. Wayne is banished. Finish the wave!', 'good');
    this.caption('Wayne is banished');
    if (this.save) expansionEvent(this.save, 'wayneBanish', {}, this, { skipSave: true });
  }

  onStoryNodeDestroyed(node) {
    const st = this.story;
    if (!st || !node || node._storyHandled) return;
    node._storyHandled = true;
    st.nodes = (st.nodes || []).filter((n) => n !== node);
    const alive = st.nodes.filter((n) => n.alive).length;
    if (this.save) expansionEvent(this.save, 'nodeDestroyed', { own: Boolean(st.isWayne) }, this, { skipSave: true });
    if (st.isWayne) {
      if (alive <= 0) {
        st.storyPaused = true;
        this.ui?.toast?.('All cursed nodes are destroyed. Wayne falls.', 'bad');
        this.caption('Wayne is destroyed');
        const token = st;
        setTimeout(() => { if (this.story === token && this.state === 'playing') this.endMatch(false, `Night ${token.wave}: the survivors destroyed every cursed node. Wayne falls.`); }, 900);
      } else {
        const pct = Math.round(100 * storyNodeShare(st.nodeTotal || (alive + 1)));
        this.ui?.toast?.(`Cursed node destroyed! ${alive} node${alive === 1 ? '' : 's'} left. Wayne loses ${pct}% of his life.`, 'good');
        this.caption(`Cursed node destroyed · ${alive} left`);
        const sw = this.save?.data?.story?.wayne;
        if (sw) sw.nodesBest = Math.max(sw.nodesBest || 0, st.nodeTotal - alive);
      }
    } else {
      const w = st.wayneEntity;
      if (w) { w.nodesAlive = alive; w.hp = w.maxHp * (alive / Math.max(1, w.nodesTotal)); }
      if (alive <= 0) this._banishStoryWayne();
      else {
        this.ui?.toast?.(`Cursed node destroyed! ${alive} node${alive === 1 ? '' : 's'} keep Wayne alive.`, 'good');
        this.caption(`Cursed node destroyed · ${alive} left`);
      }
    }
  }

  /** Cursed rooms owned by Wayne (player or enemy) shoot survivors, never nodes or Wayne. */
  storyDefenseTarget(x, z, range, room) {
    const st = this.story;
    if (!st) return null;
    if (st.isWayne) {
      let best = null, bd = range;
      for (const b of this.aiSurvivors || []) {
        if (!b || !b.alive) continue;
        const d = dist(x, z, b.x, b.z);
        if (d > bd) continue;
        if (d > 2 && !this.world.lineOfSight(x, z, b.x, b.z)) continue;
        bd = d; best = b;
      }
      return best;
    }
    const p = this.player;
    if (p?.alive && dist(x, z, p.x, p.z) <= range && (room?.contains?.(p.x, p.z) || this.world.lineOfSight(x, z, p.x, p.z))) return p;
    return null;
  }

  storyDefenseTargets(x, z, reach, room) {
    const st = this.story;
    if (!st) return [];
    if (st.isWayne) return (this.aiSurvivors || []).filter((b) => b && b.alive && dist(x, z, b.x, b.z) < reach);
    const p = this.player;
    return p?.alive && dist(x, z, p.x, p.z) < reach ? [p] : [];
  }

  /** Tiff fights beside Wayne: twice per few seconds she strikes the nearest threat. */
  _storyTiffStrike() {
    const p = this.player;
    if (!p?.alive || this.phase !== 'night') return;
    let target = null, bd = 9;
    for (const m of this.monsters || []) {
      if (!m.alive || m.isNode || m.isStoryWayne || m.team === 'wayne' || m.isWayneAlly) continue;
      const d = dist(p.x, p.z, m.x, m.z);
      if (d < bd) { bd = d; target = m; }
    }
    for (const b of this.aiSurvivors || []) {
      if (!b || !b.alive) continue;
      const d = dist(p.x, p.z, b.x, b.z);
      if (d < bd) { bd = d; target = b; }
    }
    if (!target) return;
    const dmg = Math.round((34 + (this.night || 1) * 16) * TIFF.damageMult);
    this.effects?.tracer?.(p.x, 1.2, p.z, target.x, 1.2, target.z, '#ff8a5c');
    this.effects?.spawnBurst?.(target.x, 1.1, target.z, '#ff8a5c', 10, 1.8);
    if (target.isRaider) target.takeDamage(dmg, 'monster', p);
    else target.takeDamage(dmg, 'survivor', { x: p.x, z: p.z });
    this.audio?.play?.('hit', { volume: 0.4 });
    this._storyTiffHits = (this._storyTiffHits || 0) + 1;
    if (this._storyTiffHits === 1 || this._storyTiffHits % 6 === 0) this.caption('Tiff strikes beside Wayne');
  }

  _updateStory(dt) {
    const st = this.story;
    if (!st) return;
    const p = this.player;
    if (!p) return;
    if (st.isWayne) {
      const guarding = (st.guardianUntil || 0) > this.time;
      this._storyGuardianFx = (this._storyGuardianFx || 0) - dt;
      if (guarding && this._storyGuardianFx <= 0) {
        this._storyGuardianFx = 0.4;
        this.effects?.spawnBurst?.(p.x, 1.4, p.z, '#ffd76a', 6, 2.2);
        for (const n of st.nodes || []) if (n.alive) this.effects?.spawnBurst?.(n.x, 1.2, n.z, '#ffd76a', 4, 1.6);
      }
      if (st._guardianWasOn && !guarding) {
        st._guardianWasOn = false;
        this.ui?.toast?.('Jess\'s Guardian shield fades.', '');
        this.caption('Guardian shield fades');
        this.audio?.play?.('click', { volume: 0.4 });
      }
      if (guarding) st._guardianWasOn = true;
      this._storySupportTimer = (this._storySupportTimer || 0) - dt;
      if (this._storySupportTimer <= 0) {
        this._storySupportTimer = 1.35;
        this._storyTiffStrike();
      }
    } else {
      this._updateStoryWayneAi(dt);
    }
  }

  _endStoryWave() {
    const st = this.story;
    if (!st || st.storyPaused) return;
    if (st.isCorruption) { this._endCorruptionWave(); return; }
    const isW = st.isWayne;
    this.clearMutator?.();
    this._cleanupHordeWave();
    if (!isW) this._storyWayneAiClear();
    const wave = this.night;
    this.nightSurvived = true;
    this.matchStats.nights++;
    this.audio?.play?.('win', { volume: 0.5 });
    this.world.resetScrap();
    if (this.player?.alive) this.player.heal(30 + (modsForGame(this).waveHeal || 0));
    const g = isW ? wave : storyGlobalWave(st.chapter, wave);
    const reward = 140 * Math.min(g, 30);
    this.addResource('cash', reward);
    this.addResource('scrap', Math.round(25 * Math.min(5, 1 + Math.floor(g / 10))));
    const save = this.save.data.story;
    let note;
    let result;
    if (isW) {
      const survivingNodes = (st.nodes || []).filter((n) => n.alive).length;
      note = storyWaveNote('wayne', 1, wave);
      if (save?.wayne) {
        save.wayne.alert = nextWayneAlert(save.wayne.alert || 0);
        save.wayne.nodesBest = Math.max(save.wayne.nodesBest || 0, st.nodeTotal || 0);
      }
      result = storyRecordWave(save, 'wayne', 1, wave, note, st.difficulty);
      st.alert = save?.wayne?.alert || 0;
      st.guardianCharges = 0;
    } else {
      note = storyWaveNote(st.id, st.chapter, wave);
      result = storyRecordWave(save, st.id, st.chapter, wave, note, st.difficulty);
    }
    if (save) this.save.save?.();
    const rewardMsgs = this.save?.syncStoryDifficultyRewards?.() || [];
    for (const msg of rewardMsgs) this.ui?.toast?.(msg, 'good');
    // Expansion: Story chapters, campaigns and wave counts feed lore, quests, contracts and mastery.
    if (this.save) {
      if (isW) {
        expansionEvent(this.save, 'storyWave', { campaign: 'wayne', chapter: 1, wave, mode: 'story' }, this, { skipSave: true });
        if (result?.campaignCompleted) expansionEvent(this.save, 'storyCampaign', { campaign: 'wayne', mode: 'story', win: true }, this, { skipSave: true });
      } else {
        expansionEvent(this.save, 'storyWave', { campaign: st.id, chapter: st.chapter, wave, mode: 'story' }, this, { skipSave: true });
        if (result?.chapterCompleted) expansionEvent(this.save, 'storyChapter', { campaign: st.id, chapter: st.chapter, mode: 'story' }, this, { skipSave: true });
        if (result?.campaignCompleted) expansionEvent(this.save, 'storyCampaign', { campaign: st.id, mode: 'story', win: true }, this, { skipSave: true });
      }
      this.save.save?.();
    }
    // Wayne survived: his old nodes are spent and new ones form on the next night.
    if (isW) {
      for (const n of st.nodes || []) {
        n.alive = false;
        if (n.mesh) { n.mesh.visible = false; n.mesh.removeFromParent?.(); }
      }
      this.monsters = (this.monsters || []).filter((m) => !m.isNode);
      st.nodes = [];
    }
    this.phase = 'prep';
    this.timer = STORY_PREP_SECONDS;
    this.phaseLen = STORY_PREP_SECONDS;
    this.hordePrep = true;
    st.pendingNext = result;
    // Keep the saved Story base for the next wave (or clear it when the campaign is complete).
    if (result?.next && this._storyRunEligible()) {
      this._saveStoryRun(true, { campaignId: result.next.campaignId, chapter: result.next.chapter, wave: result.next.wave, difficulty: result.next.difficulty });
    } else if (this.save?.data) {
      this.save.data.storyRun = null;
      this.save.save?.();
    }
    st.storyPaused = true;
    this.paused = false;
    // Pause the game and show the story note. The player presses Continue when ready.
    this.ui?.showStoryNote?.(note, {
      campaignName: st.def.name,
      isWayne: isW,
      difficulty: st.difficulty || 'hell',
      chapter: isW ? 1 : st.chapter,
      wave,
      result
    });
    if (!this.ui?.showStoryNote) this.resumeStoryNote();
  }

  /** Called by the note panel: keep going to the next wave, chapter, campaign or results. */
  resumeStoryNote() {
    const st = this.story;
    if (!st || !st.storyPaused) return;
    this.ui?.hideStoryNote?.();
    this.ui?.showPause?.(false);
    st.storyPaused = false;
    this.paused = false;
    const pend = st.pendingNext || {};
    st.pendingNext = null;
    if (pend.campaignCompleted) {
      const msg = st.isWayne
        ? `Wayne\'s cursed campaign is complete. Shawn, Tiff and Jess are unlocked. ${CHAPTER6_UNLOCK_NOTICE}`
        : `${st.def.name}\'s campaign is complete.${pend.unlockedCampaign ? ` ${STORY_CAMPAIGNS[pend.unlockedCampaign]?.name || 'The next survivor'} is unlocked.` : ''}`;
      this.endMatch(true, msg);
      return;
    }
    const next = pend.next;
    if (next) {
      st.chapter = next.chapter;
      st.wave = next.wave;
      this.night = next.wave;
      st.difficulty = storyDifficultyId(next.difficulty || st.difficulty || 'hell');
      if (this.save?.data?.story?.current) this.save.data.story.current = { campaignId: next.campaignId, chapter: next.chapter, wave: next.wave, difficulty: st.difficulty };
    }
    this.phase = 'prep';
    this.timer = STORY_PREP_SECONDS;
    this.phaseLen = STORY_PREP_SECONDS;
    this.hordePrep = true;
    if (this.player) this.player.damageTakenThisNight = 0;
    this.audio?.playMusic?.('prep', { fade: 2.2 });
    this.ui?.toast?.(st.isWayne ? `Night ${st.wave} comes. Build your defenses in your claimed room.` : `Chapter ${st.chapter}, Wave ${st.wave} comes. Prepare.`, 'good');
    this.save?.save?.();
  }

  /* =========================== expansion endgame =========================== */
  _expModeName() {
    if (this.expedition) return 'expedition';
    if (this.bossRush) return 'bossrush';
    if (this.story?.isCorruption) return 'corruption';
    return this.horde ? 'horde' : this.endless ? 'endless' : (this.mode || 'solo');
  }

  /** Pick secret rooms for this match from the variants this character can actually discover. */
  _assignHiddenRooms(isExpedition) {
    this._expSecretRooms = [];
    if (isExpedition || !this.world?.rooms?.length || !this.save || !this.survivorDef) return;
    const start = this.world.start;
    const eligible = eligibleHiddenRooms(this.save, this.survivorDef.id, false, this.expMods || combinedMods(this.save))
      .filter((v) => v.mode !== 'expedition');
    const free = this.world.rooms.filter((r) => r !== this.playerRoom && r.slots?.length && !(start && r.contains?.(start.x, start.z)));
    if (!eligible.length || !free.length) return;
    const tierBonus = this.difficulty?.cursed ? 1 : 0;
    const vision = (this.expMods?.secretScanner || this.expMods?.secretRadar) ? 1 : 0;
    const count = Math.min(free.length, 1 + tierBonus + vision);
    for (let i = 0; i < count; i++) {
      const variant = eligible[Math.floor(Math.random() * eligible.length)];
      const room = free.splice(Math.floor(Math.random() * free.length), 1)[0];
      if (!variant || !room) break;
      room._hiddenVariant = variant.id;
      this._expSecretRooms.push({ room, variant: variant.id });
    }
  }

  /** Claiming a marked room (or choosing a hidden lab) discovers the secret room and its rewards. */
  _discoverHiddenRoom(variantId, room = null) {
    const save = this.save;
    const variant = HIDDEN_ROOM_BY_ID[variantId];
    if (!save || !variant) return false;
    this._expHiddenFound = this._expHiddenFound || new Set();
    if (this._expHiddenFound.has(variantId)) return false;
    this._expHiddenFound.add(variantId);
    const reward = variant.reward || {};
    const messages = [];
    if (reward.cash) this.addResource('cash', reward.cash);
    if (reward.scrap) this.addResource('scrap', reward.scrap);
    if (reward.research) this.addResource('research', reward.research);
    if (reward.materials) grantMaterials(save, reward.materials, this, messages);
    if (reward.equipmentChance && Math.random() < 0.75) {
      const drop = equipmentDrop(save, 'hidden', this, { cursed: variantId === 'curse_altar' });
      if (drop) messages.push(drop);
    }
    if (variant.lore) unlockLore(save, variant.lore, this, { skipEvent: true });
    messages.push(...expansionEvent(save, 'hiddenRoom', { variant: variantId, mode: this._expModeName() }, this));
    const cx = room?.center?.x ?? this.player?.x ?? this.world?.start?.x ?? 0;
    const cz = room?.center?.z ?? this.player?.z ?? this.world?.start?.z ?? 0;
    this.effects?.spawnBurst?.(cx, 1.2, cz, '#ffd76a', 24, 3.2);
    this.audio?.play?.('win', { volume: 0.4 });
    if (variant.boss) this._spawnSecretBoss(variant.boss, cx, cz, variantId === 'monster_nest');
    this.ui?.toast?.(`Hidden room found: ${variant.name}! ${variant.desc}`, 'good');
    this.caption(`Hidden room: ${variant.name}`);
    for (const m of messages) if (m && !/^Hidden room/.test(m)) this.ui?.toast?.(m, 'good');
    save.save?.();
    return true;
  }

  secretBossDef(id) {
    const sb = SECRET_BOSSES[id];
    if (!sb) return null;
    const base = MONSTERS.find((m) => m.id === sb.base) || MONSTERS[0];
    return {
      ...base, id: `secret_${id}`, secretId: id, name: sb.name, title: sb.title, desc: sb.desc,
      isBoss: true, isSecretBoss: true, abilities: base.abilities || [],
      stats: { ...base.stats, hp: Math.round(base.stats.hp * sb.hpMult), damage: Math.round(base.stats.damage * sb.damageMult) }
    };
  }

  _spawnSecretBoss(id, x, z, isMini = false) {
    const def = this.secretBossDef(id);
    if (!def) return null;
    const pos = this.world?.nearestOpen ? this.world.nearestOpen(x + 2.2, z + 2.2) : { x: x + 2, z: z + 2 };
    const m = new Monster(this, def, pos, {
      zombie: false, boss: !isMini, mini: isMini, waveTag: this.horde ? this.night : 0, night: this.night,
      hpMult: 1, damageMult: 1, doorMult: 1
    });
    m.isSecretBoss = true; m.secretBossId = id; m.isQuestBoss = id === 'curse_origin'; m.isMini = isMini;
    this.monsters.push(m);
    this.tempObjects.push(m.mesh);
    m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
    this.effects?.spawnBurst?.(pos.x, 1.3, pos.z, '#ff5a2a', 34, 4.6);
    this.audio?.play?.('bossRoar', { volume: 1.05 });
    this.shake?.(0.5);
    this.ui?.toast?.(`${def.title || 'SECRET BOSS'}: ${def.name} awakens!`, 'bad');
    this.caption(`${def.name} awakens`);
    return m;
  }

  /** Roll mutation(s) for a freshly spawned enemy and apply their stats and visuals. */
  _applyExpMutations(m, isBoss = false) {
    if (!m || m.isNode || m.isStoryWayne || m.isWayneAlly || m.isPlayer || m.mutations?.length) return m;
    const types = rollMutations(this, isBoss);
    if (types.length) applyMonsterMutations(m, types, this);
    return m;
  }

  _startCorruptionTerritory() {
    const st = this.story;
    if (!st?.isCorruption) return;
    const rooms = this.world?.rooms || [];
    const start = this.world?.start || { x: 0, z: 0 };
    let room = rooms.find((r) => r.slots?.length && !r.owner && r.contains?.(start.x, start.z))
      || rooms.find((r) => r.slots?.length && !r.owner)
      || rooms.find((r) => r.slots?.length);
    if (!room) return;
    if (room.owner) room.owner = null;
    this.claimRoom(room, 'player', false);
    st.claimedRoom = room;
    this.playerRoom = room;
    if (this.player) this.player.room = room;
    st.alert = 1;
    this.ui?.toast?.(`Corrupted territory: ${room.name} is yours. Claim more rooms to spread the curse.`, 'good');
  }

  /** Extra converted allies that fight for the player in Corruption Mode. They do not block wave clear. */
  _spawnCorruptionAllies() {
    const st = this.story;
    if (!st?.isCorruption) return 0;
    const mods = modsForGame(this);
    const count = 1 + Math.floor((st.wave || 1) / 2) + Math.max(0, Math.round(mods.convertTier || 0));
    const px = this.player?.x ?? this.world.start.x;
    const pz = this.player?.z ?? this.world.start.z;
    for (let i = 0; i < count; i++) {
      const def = pickZombieDefs(Math.max(1, st.wave), 1)[0];
      const spawn = this.world.nearestOpen(px + 1.5 + (i % 3), pz + 1.5 + Math.floor(i / 3));
      const m = new Monster(this, def, spawn, {
        zombie: true, night: st.wave, waveTag: 0, scale: { hp: 1, speed: 1, damage: 1, doorDamage: 1 },
        hpMult: 1 + Math.max(0, mods.allyHp || 0), damageMult: 1 + Math.max(0, mods.allyDamage || 0), doorMult: 1
      });
      m.team = 'wayne'; m.isWayneAlly = true;
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    }
    return count;
  }

  _updateExpansion(dt) {
    for (const m of this.monsters || []) {
      if (m.alive && m.mutations?.length) updateMonsterMutations(m, dt, this);
    }
    const regen = modsForGame(this).regen || 0;
    const p = this.player;
    if (regen > 0 && p?.alive && p.hp < p.maxHp) {
      let near = false;
      for (const m of this.monsters || []) {
        if (m.alive && !m.isNode && !m.isWayneAlly && dist(m.x, m.z, p.x, p.z) < 7) { near = true; break; }
      }
      if (!near) p.hp = Math.min(p.maxHp, p.hp + regen * dt);
    }
    // Research Lab projects finish in real time, even during a match.
    this._expResearchT = (this._expResearchT || 0) + dt;
    if (this._expResearchT >= 1) {
      this._expResearchT = 0;
      const done = tickResearch(this.save, Date.now(), this);
      if (done.length) this.expMods = combinedMods(this.save, { corruption: Boolean(this.story?.isCorruption) });
    }
  }

  expansionHudInfo() {
    if (this.expedition) {
      const e = this.expedition;
      const hz = EXPEDITION_HAZARDS.find((h) => h.id === e.hazard);
      return {
        kind: 'expedition', title: e.tier.name.toUpperCase(),
        line: `DEPTH ${e.depth} · x${(e.rewardMult || 1).toFixed(1)} REWARDS`,
        detail: e.paused ? 'CHOOSE A PATH OR EXTRACT' : `${hz ? hz.name.toUpperCase() : 'NO HAZARD'} · ${this.phase === 'prep' ? 'PREPARE' : 'EXPLORE'}`
      };
    }
    if (this.bossRush) {
      const b = this.bossRush;
      const total = Number.isFinite(b.total) ? b.total : '∞';
      return {
        kind: 'bossrush', title: b.tier.name.toUpperCase(),
        line: `NEXT BOSS ${Math.min(b.total, b.defeated + 1)} / ${total} · DEFEATED ${b.defeated}`,
        detail: b.questBoss ? 'THE CURSE ORIGIN' : `${this.phase === 'prep' ? 'PREPARE' : 'BOSS FIGHT'}`
      };
    }
    if (this.story?.isCorruption) {
      const e = getExp(this.save);
      const alive = (this.story.nodes || []).filter((n) => n.alive).length;
      return {
        kind: 'corruption', title: 'CORRUPTION MODE',
        line: `NIGHT ${this.story.wave} · ESSENCE ${e?.corruption?.essence || 0} · CONVERTED ${this.story.converted || 0}`,
        detail: `${alive} CURSED NODE${alive === 1 ? '' : 'S'} · ALERT ${this.story.alert || 1}`
      };
    }
    return null;
  }

  /* ------------------------- Roguelike Expedition ------------------------- */
  _spawnExpeditionWave() {
    const ex = this.expedition;
    if (!ex) return;
    const depth = (ex.depth || 0) + 1;
    ex.depth = depth;
    this.night = depth;
    const tier = ex.tier;
    const hazard = (Math.random() < 0.3 || depth >= 2) ? EXPEDITION_HAZARDS[Math.floor(Math.random() * EXPEDITION_HAZARDS.length)] : null;
    ex.hazard = hazard?.id || null;
    const hpBase = (tier.hpMult || 1) * (1 + (depth - 1) * 0.22) * (this.difficulty?.hp || 1);
    const damageMult = (1 + (depth - 1) * 0.08) * (this.difficulty?.damage || 1);
    const speedMult = (hazard?.id === 'rush' ? 1.15 : 1) * (this.difficulty?.speed || 1);
    const wave = depth;
    this._cleanupHordeWave();
    const zombieCount = Math.min(14, 3 + depth + (ex.enemyDelta || 0) + (hazard?.id === 'rush' ? 1 : 0));
    const defs = pickZombieDefs(depth, zombieCount);
    for (let i = 0; i < defs.length; i++) {
      const def = defs[i];
      const spawn = this._hordeSpawnPos(wave, i, defs.length + 6);
      const m = new Monster(this, def, spawn, {
        zombie: true, waveTag: wave, night: wave, scale: { hp: 1, speed: 1, damage: 1, doorDamage: 1 },
        hpMult: hpBase, speedMult, damageMult, doorMult: 1
      });
      m._zid = i;
      m.repathTimer = Math.random() * 0.9;
      m.scentTimer = Math.random() * 0.5;
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      this._applyExpMutations(m, false);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      if (i % 3 === 0) this.effects.spawnBurst(spawn.x, 0.9, spawn.z, def.colors?.glow || '#8fbf4a', 8, 2);
    }
    const nonBoss = MONSTERS.filter((m) => m.id !== 'nightmare');
    const monCount = 1 + (depth >= 4 ? 1 : 0);
    for (let i = 0; i < monCount; i++) {
      const def = nonBoss[(depth + i) % nonBoss.length];
      const spawn = this._hordeSpawnPos(wave, i + 2, defs.length + 8);
      const m = new Monster(this, def, spawn, { zombie: false, waveTag: wave, night: wave, hpMult: hpBase, speedMult, damageMult, doorMult: 1 });
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      this._applyExpMutations(m, false);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
      this.effects.spawnBurst(spawn.x, 1.2, spawn.z, def.colors?.glow || '#ff8a3d', 18, 3);
    }
    const elite = Boolean(ex.nextElite);
    const miniWave = !elite && depth >= 2 && depth % 2 === 0 && depth % 3 !== 0;
    const bossWave = elite || (depth >= 3 && (depth % 3 === 0 || depth >= 7));
    if (miniWave || bossWave) {
      const ch = ((depth - 1) % STORY_CHAPTERS) + 1;
      const pair = storyBossPair(ch);
      const kind = bossWave ? 'boss' : 'mini';
      const def = kind === 'boss' ? pair.boss : pair.mini;
      const spawn = this._hordeSpawnPos(wave, 1, defs.length + 8);
      const extra = kind === 'boss' ? (ex.rewardMult || 1) : 1;
      const m = new Monster(this, def, spawn, {
        zombie: false, boss: kind === 'boss', waveTag: wave, night: wave,
        scale: { hp: 1, speed: 1, damage: 1, doorDamage: 1 },
        hpMult: hpBase * (kind === 'boss' ? 1.25 * extra : 1.1), damageMult: damageMult * (kind === 'boss' ? 1.15 : 1), doorMult: 1.15
      });
      m.isMini = kind === 'mini';
      m.isStoryBoss = true;
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      this._applyExpMutations(m, true);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
      this.effects.spawnBurst(spawn.x, 1.3, spawn.z, def.colors?.glow || '#ff5a2a', 28, 4.2);
      if (kind === 'boss') { this.audio?.play?.('bossRoar', { volume: 1.0 }); this.shake?.(0.4); }
      this.ui?.toast?.(`${kind === 'boss' ? 'BOSS' : 'MINI-BOSS'}: ${def.name} guards this room!`, 'bad');
    }
    ex.nextElite = false;
    ex.enemyDelta = 0;
    const hz = hazard ? ` · ${hazard.name}: ${hazard.desc}` : '';
    this.ui?.toast?.(`Expedition depth ${depth}: ${zombieCount} zombies, ${monCount} monsters${hz}.`, 'bad');
    this.caption(`Expedition depth ${depth}`);
  }

  _expeditionChoices(depth = 1) {
    const out = [];
    const pool = depth >= 2 ? EXPEDITION_PATHS : EXPEDITION_PATHS.filter((p) => p.id !== 'laboratory');
    const left = [...pool];
    while (out.length < 2 && left.length) out.push(...left.splice(Math.floor(Math.random() * left.length), 1));
    return out;
  }

  _endExpeditionWave() {
    const ex = this.expedition;
    if (!ex || this.state !== 'playing') return;
    this.clearMutator?.();
    ex.hazard = null;
    this._cleanupHordeWave();
    const depth = this.night;
    ex.depth = Math.max(ex.depth, depth);
    ex.lastDepth = depth;
    this.matchStats.nights++;
    this.save.addStat('nights');
    this.nightSurvived = true;
    this.world.resetScrap();
    const mods = modsForGame(this);
    const gain = 1 + (mods.waveGain || 0);
    const cash = Math.round((70 + depth * 45) * gain * (ex.tier.rewardMult || 1));
    const scrap = Math.round((18 + depth * 9) * gain);
    this.addResource('cash', cash);
    this.addResource('scrap', scrap);
    if (this.player?.alive) this.player.hp = Math.min(this.player.maxHp, this.player.hp + 18 + (mods.waveHeal || 0));
    this.audio.play('win', { volume: 0.45 });
    expansionEvent(this.save, 'wave', { wave: depth, allies: 0 }, this, { skipSave: true });
    this.save.save();
    ex.paused = true;
    ex.pending = depth;
    this.phase = 'prep';
    this.timer = 0;
    this.phaseLen = 1;
    this.hordePrep = true;
    const paths = this._expeditionChoices(depth);
    ex.paths = paths.map((p) => p.id);
    const opts = [
      ...paths.map((p) => ({ id: `path:${p.id}`, label: p.name, desc: p.desc })),
      { id: 'deeper', label: 'GO DEEPER', desc: 'Skip the room bonus and descend to the next depth.' },
      { id: 'extract', label: 'EXTRACT', desc: `End the expedition now and keep permanent progress from depth ${depth}.` }
    ];
    const text = `Cash +${cash}, scrap +${scrap}. Choose the next room, go deeper, or extract. Deeper rooms give greater rewards.`;
    this.ui?.showExpansionChoice?.(`DEPTH ${depth} CLEARED`, text, opts, (pick) => this.chooseExpeditionPath(pick));
    if (!this.ui?.showExpansionChoice) this.chooseExpeditionPath('extract');
  }

  chooseExpeditionPath(pick) {
    const ex = this.expedition;
    if (!ex || !ex.paused) return;
    const id = String(pick || '').replace(/^path:/, '');
    ex.paused = false;
    this.ui?.hideExpansionModal?.();
    if (id === 'extract') {
      ex.extracted = true;
      this.endMatch(true, `Expedition extracted from depth ${ex.depth}. Permanent rewards are saved.`);
      return;
    }
    if (id !== 'deeper') this._applyExpeditionPath(id, ex.pending || ex.depth);
    this._resumeExpedition();
  }

  _applyExpeditionPath(id, depth) {
    const ex = this.expedition;
    const path = EXPEDITION_PATHS.find((p) => p.id === id);
    if (!path) return;
    const save = this.save;
    const fx = path.effect || {};
    ex.pathTaken = id;
    this.ui?.toast?.(`Path chosen: ${path.name}. ${path.desc}`, 'good');
    this.caption(`Expedition path: ${path.name}`);
    if (fx.cash) this.addResource('cash', fx.cash);
    if (fx.scrap) this.addResource('scrap', fx.scrap);
    if (fx.research) this.addResource('research', fx.research);
    if (fx.enemyDelta) ex.enemyDelta = (ex.enemyDelta || 0) + fx.enemyDelta;
    if (fx.rewardMult) ex.rewardMult = Math.min(4, (ex.rewardMult || 1) * fx.rewardMult);
    if (fx.elite) ex.nextElite = true;
    if (fx.heal && this.player?.alive) this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.maxHp * fx.heal);
    if (fx.upgrade) {
      const pool = EXPEDITION_UPGRADES.filter((u) => !ex.upgrades.includes(u.id));
      const up = pool[Math.floor(Math.random() * pool.length)];
      if (up) {
        ex.upgrades.push(up.id);
        try { up.apply(this); } catch { /* keep the run alive */ }
        this.ui?.toast?.(`Expedition upgrade: ${up.name}. ${up.desc}`, 'good');
      }
    }
    if (fx.material) grantMaterials(save, { [fx.material]: 1 + Math.floor(depth / 2) }, this);
    if (fx.bedUpgrade) {
      let upgraded = 0;
      for (const s of this.playerRoom?.structures || []) {
        if (s.dead || !s.built || s.kind !== 'bed') continue;
        for (let i = 0; i < fx.bedUpgrade; i++) if (s.upgrade(true)) upgraded++;
        if (upgraded) s.rebuild?.();
      }
      if (upgraded) this.ui?.toast?.(`Rest Site: ${upgraded} Bed${upgraded === 1 ? '' : 's'} gained +${fx.bedUpgrade} free level${fx.bedUpgrade === 1 ? '' : 's'}.`, 'good');
    }
    if (fx.hiddenRoom) {
      if (depth >= 2) {
        ex.lootLab = true;
        this._discoverHiddenRoom(fx.hiddenRoom, this.playerRoom);
      } else {
        this.ui?.toast?.('The hidden laboratory is too deep to reach yet. Choose it at depth 2 or deeper.', 'bad');
      }
    }
    if (Math.random() < 0.35) {
      const ev = EXPEDITION_EVENTS[Math.floor(Math.random() * EXPEDITION_EVENTS.length)];
      if (ev) {
        this.ui?.toast?.(`${ev.title}: ${ev.text}`, '');
        const o = ev.outcome || {};
        if (o.cash) this.addResource('cash', o.cash);
        if (o.scrap) this.addResource('scrap', o.scrap);
        if (o.research) this.addResource('research', o.research);
        if (o.material) grantMaterials(save, { [o.material]: 1 }, this);
        if (o.heal && this.player?.alive) this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.maxHp * o.heal);
        if (o.damage && this.player?.alive) this.player.takeDamage(o.damage, 'trap');
      }
    }
    save.save?.();
  }

  _resumeExpedition() {
    const ex = this.expedition;
    if (!ex) return;
    ex.paused = false;
    ex.pending = null;
    this.phase = 'prep';
    this.timer = 3;
    this.phaseLen = 3;
    this.hordePrep = true;
    if (this.player) { this.player.damageTakenThisNight = 0; this.player.sleeping = false; }
    this.audio?.playMusic?.('prep', { fade: 1.2 });
    this.ui?.toast?.(`Depth ${this.night + 1} waits. Prepare.`, 'good');
  }

  /* ----------------------------- Boss Rush ----------------------------- */
  _spawnBossRushWave() {
    const b = this.bossRush;
    if (!b) return;
    this._cleanupHordeWave();
    const wave = this.night;
    const tier = b.tier;
    const diff = this.difficulty || DIFFICULTIES.standard;
    const maxCount = Math.max(1, Math.min(3, Math.floor(tier.bossesPerWave || 1)));
    const remaining = Number.isFinite(b.total) ? Math.max(1, b.total - b.defeated) : maxCount;
    const count = b.questBoss ? 1 : Math.min(maxCount, remaining);
    b.packSize = count;
    b.packStartedAt = this.time;
    for (let i = 0; i < count; i++) {
      const idx = b.defeated + i;
      const phase = 1 + (idx % 10) * 0.12;
      const spawn = this._hordeSpawnPos(wave, i + 1, count + 3);
      let m;
      if (b.questBoss) {
        const def = this.secretBossDef('curse_origin');
        m = new Monster(this, def, spawn, { zombie: false, boss: true, waveTag: wave, night: wave, hpMult: (diff.hp || 1) * 1.15, damageMult: diff.damage || 1, doorMult: 1 });
        m.isSecretBoss = true; m.secretBossId = 'curse_origin'; m.isQuestBoss = true;
      } else {
        const pair = storyHunterBoss(BOSS_RUSH_BOSS_ORDER[idx % BOSS_RUSH_BOSS_ORDER.length] || 'ellis');
        const def = pair.boss;
        m = new Monster(this, def, spawn, {
          zombie: false, boss: true, waveTag: wave, night: wave,
          scale: { hp: 1, speed: 1, damage: 1, doorDamage: 1 },
          hpMult: (tier.hpMult || 1) * phase * (diff.hp || 1) / 1.1,
          speedMult: 1 + Math.min(0.35, idx * 0.025) * (diff.speed || 1),
          damageMult: (1 + Math.min(0.8, idx * 0.05)) * (diff.damage || 1),
          doorMult: 1.15
        });
        m._bossRushIndex = idx;
      }
      m.isStoryBoss = true;
      this._applyExpMutations(m, true);
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
      this.effects.spawnBurst(spawn.x, 1.3, spawn.z, '#ff5a2a', 30, 4.4);
      if (i === 0) { this.audio?.play?.('bossRoar', { volume: 1.05 }); this.shake?.(0.45); }
      this.ui?.toast?.(`BOSS ${b.defeated + i + 1}${Number.isFinite(b.total) ? ` / ${b.total}` : ''}: ${m.name} enters the hall!`, 'bad');
      this.caption(`${m.name} awakens`);
    }
  }

  _endBossRushWave() {
    const b = this.bossRush;
    if (!b || this.state !== 'playing') return;
    const wave = this.night;
    const pack = b.packSize || 1;
    this.clearMutator?.();
    this._cleanupHordeWave();
    this.matchStats.nights++;
    b.defeated += pack;
    b.packsCleared++;
    this.save.addStat('nights');
    if (this.player?.alive) this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25 + (modsForGame(this).waveHeal || 0));
    this.audio.play('win', { volume: 0.45 });
    this.save.save();
    const win = Number.isFinite(b.total) && b.defeated >= b.total;
    if (win) {
      b.elapsed = Math.max(0, Math.round((Date.now() - (b.timeStart || Date.now())) / 1000));
      this.endMatch(true, `${b.tier.name} cleared: ${b.defeated} bosses defeated in ${b.elapsed}s.`);
      return;
    }
    b.packSize = 1;
    this.night = wave + 1;
    this.phase = 'prep';
    this.timer = EXPANSION_PREP.bossRush;
    this.phaseLen = EXPANSION_PREP.bossRush;
    this.hordePrep = true;
    if (this.player) this.player.damageTakenThisNight = 0;
    this.audio.playMusic('prep', { fade: 1.4 });
    this.ui?.toast?.(`Boss pack defeated! ${b.defeated}${Number.isFinite(b.total) ? ` / ${b.total}` : ''} bosses down. Next boss in ${EXPANSION_PREP.bossRush}s.`, 'good');
    this.caption(`${b.defeated} bosses defeated`);
  }

  /* --------------------------- Corruption Mode --------------------------- */
  _endCorruptionWave() {
    const st = this.story;
    if (!st?.isCorruption || this.state !== 'playing') return;
    const wave = this.night;
    this.clearMutator?.();
    this._cleanupHordeWave();
    this.nightSurvived = true;
    this.matchStats.nights++;
    this.save.addStat('nights');
    this.world.resetScrap();
    const mods = modsForGame(this);
    const gain = 1 + (mods.waveGain || 0);
    const cash = Math.round((110 + wave * 40) * gain);
    const scrap = Math.round((20 + wave * 8) * gain);
    this.addResource('cash', cash);
    this.addResource('scrap', scrap);
    if (this.player?.alive) this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25 + (mods.waveHeal || 0));
    const essence = Math.max(1, Math.round((2 + wave * 0.6) * (1 + (mods.essenceGain || 0))));
    const e = getExp(this.save);
    if (e) e.corruption.essence = (e.corruption.essence || 0) + essence;
    const converted = Math.max(0, (st.converted || 0) - (st._waveConvertBase || 0));
    st._waveConvertBase = st.converted || 0;
    const messages = expansionEvent(this.save, 'corruptionNight', { night: wave, converted, essence }, this, { skipSave: true });
    this.save.save();
    for (const n of st.nodes || []) { n.alive = false; if (n.mesh) { n.mesh.visible = false; n.mesh.removeFromParent?.(); } }
    this.monsters = (this.monsters || []).filter((m) => !(m.isNode || (m.isWayneAlly && m.waveTag === 0)));
    st.nodes = [];
    st.alert = Math.min(5, 1 + Math.floor(wave / 2));
    st.storyPaused = false;
    this.night = wave + 1;
    st.wave = this.night;
    this.phase = 'prep';
    this.timer = EXPANSION_PREP.corruption;
    this.phaseLen = EXPANSION_PREP.corruption;
    this.hordePrep = true;
    if (this.player) this.player.damageTakenThisNight = 0;
    st.guardianCharges = 2 + Math.max(0, Math.round(mods.guardianCharges || 0));
    this.audio?.playMusic?.('prep', { fade: 1.6 });
    this.ui?.toast?.(`Night ${wave} held. +${cash} cash, +${scrap} scrap, +${essence} curse essence. Night ${st.wave} comes in ${EXPANSION_PREP.corruption}s.`, 'good');
    this.caption(`Corruption night ${wave} held`);
    for (const m of messages.slice(0, 3)) this.ui?.toast?.(m, 'good');
    this.save.save();
  }

  /* =========================== zombie horde =========================== */
  /** Swarm anchors: doorways, halls, corridor ends and monster entry points around the player. */
  _hordeAnchorsFor(wave) {
    const p = this.player?.alive ? this.player : this.world.start;
    if (this._hordeAnchors && this._hordeAnchorsWave === wave) return this._hordeAnchors;
    const list = [];
    const push = (x, z) => {
      const o = this.world.nearestOpen(x, z);
      if (this.world.solidAt(o.x, o.z)) return;
      if (this.playerRoom && this.world.roomAt(o.x, o.z) === this.playerRoom) return;
      if (dist(o.x, o.z, p.x, p.z) < 6) return;
      if (list.some((q) => Math.hypot(q.x - o.x, q.z - o.z) < 2.5)) return;
      list.push(o);
    };
    for (const s of this.world.monsterSpawns) push(s.x, s.z);
    for (const r of this.world.rooms) if (r.door) push(r.door.approachX, r.door.approachZ);
    push(2.5 * TILE, (this.world.corridorZ + 1) * TILE);
    push((this.world.W - 2.5) * TILE, (this.world.corridorZ + 1) * TILE);
    for (const b of this.world.survivorSpawns || []) push(b.x, b.z);
    if (!list.length) { push(p.x + 10, p.z + 10); push(p.x - 10, p.z + 10); push(p.x, p.z + 10); }
    // Sort by angle around the player so sequential spawns close in from every direction.
    list.sort((a, b) => Math.atan2(a.x - p.x, a.z - p.z) - Math.atan2(b.x - p.x, b.z - p.z));
    this._hordeAnchors = list;
    this._hordeAnchorsWave = wave;
    return list;
  }

  /** Spread zombie spawns around the player in every direction (multiple approach angles). */
  _hordeSpawnPos(wave, i, total) {
    const anchors = this._hordeAnchorsFor(wave);
    const p = this.player?.alive ? this.player : this.world.start;
    const totalN = Math.max(1, total);
    const targetAng = wave * 0.73 + (i / totalN) * Math.PI * 2;
    const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    let best = null, bestScore = -Infinity;
    // Prefer open doorways/hall anchors in the wanted direction, close enough to arrive quickly.
    for (const a of anchors) {
      const dx = a.x - p.x, dz = a.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 6 || d > 30) continue;
      const ang = Math.atan2(dx, dz);
      const score = -angDiff(ang, targetAng) * 10 - Math.abs(d - 13) * 0.12;
      if (score > bestScore) { bestScore = score; best = a; }
    }
    // Also sample a small ring in that direction so every sector gets enemies even in tight halls.
    for (let k = 0; k < 5; k++) {
      const ang = targetAng + (k - 2) * 0.32;
      const r = 9 + ((i * 7 + wave + k * 3) % 8);
      const cand = this.world.nearestOpen(p.x + Math.sin(ang) * r, p.z + Math.cos(ang) * r);
      if (!cand || this.world.solidAt(cand.x, cand.z)) continue;
      const d = Math.hypot(cand.x - p.x, cand.z - p.z);
      if (d < 5) continue;
      const room = this.world.roomAt(cand.x, cand.z);
      if (this.playerRoom && room === this.playerRoom) continue;
      const a2 = Math.atan2(cand.x - p.x, cand.z - p.z);
      const score = -angDiff(a2, targetAng) * 10 - (room ? 2.2 : -0.5) - Math.abs(d - 12) * 0.12;
      if (score > bestScore) { bestScore = score; best = cand; }
    }
    if (!best) best = anchors[i % anchors.length] || this.world.nearestOpen(p.x + 8, p.z + 6);
    const ja = ((i * 2.399 + wave) % 1) * Math.PI * 2;
    const jr = 0.35 + ((i * 7 + wave) % 3) * 0.45;
    const jittered = this.world.nearestOpen(best.x + Math.cos(ja) * jr, best.z + Math.sin(ja) * jr);
    if (jittered && !this.world.solidAt(jittered.x, jittered.z)) return jittered;
    return best;
  }

  /** Add the wave's zombies and its boss (if any) alongside the original monsters. */
  _spawnHordeWave() {
    const wave = this.night;
    const count = hordeZombieCount(wave);
    const defs = pickZombieDefs(wave, count);
    const scale = hordeScale(wave);
    const idScale = { hp: 1, speed: 1, damage: 1, doorDamage: 1 };
    for (let i = 0; i < defs.length; i++) {
      const def = defs[i];
      const spawn = this._hordeSpawnPos(wave, i, defs.length);
      const m = new Monster(this, def, spawn, {
        zombie: true, waveTag: wave, night: wave,
        scale: idScale, hpMult: scale, damageMult: scale, doorMult: 1
      });
      m._zid = i;
      m.repathTimer = Math.random() * 0.9;
      m.scentTimer = Math.random() * 0.5;
      this._applyExpMutations(m, false);
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      if (i % 3 === 0) this.effects.spawnBurst(spawn.x, 0.9, spawn.z, def.colors.glow, 8, 2);
      // Keep shadow work low with many zombies on screen; bosses still cast shadows.
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    }
    let boss = null;
    const bossDef = hordeBossForWave(wave);
    if (bossDef) { boss = this.spawnHordeBoss(bossDef, wave, scale); this._applyExpMutations(boss, true); }
    const origCount = this.monsters.filter((m) => m.alive && m.waveTag === wave && !m.isZombie).length;
    this.ui.toast(`Wave ${wave}: ${count} zombies${boss ? ` and ${boss.name}` : ''} + ${origCount} original monster${origCount === 1 ? '' : 's'} awake.`, 'bad');
    this.caption(`Wave ${wave} — ${count} zombies${boss ? ', zombie boss' : ''}`);
  }

  spawnHordeBoss(def, wave, scale = hordeScale(wave)) {
    const spawn = this._hordeSpawnPos(wave, 3, 7);
    const m = new Monster(this, def, spawn, {
      zombie: true, boss: true, waveTag: wave, night: wave,
      scale: { hp: 1, speed: 1, damage: 1, doorDamage: 1 }, hpMult: scale, damageMult: scale, doorMult: 1
    });
    m.repathTimer = 0;
    this.monsters.push(m);
    this.tempObjects.push(m.mesh);
    m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
    this._applyExpMutations(m, true);
    this.effects.spawnBurst(spawn.x, 1.3, spawn.z, def.colors.glow, 34, 5);
    this.effects.spawnBurst(spawn.x, 0.5, spawn.z, '#c8382f', 24, 4);
    this.shake(0.6);
    this.audio.play('bossRoar', { volume: 1.2 });
    this.ui.toast(`${def.title} — ${def.name} has entered the hall!`, 'bad');
    this.caption(`${def.name} awakens`);
    return m;
  }

  /** The Commander calls a small group of reinforcements. They do not block wave completion. */
  spawnBossReinforcements(commander) {
    const wave = this.night;
    let extras = 0;
    for (const m of this.monsters) if (m.alive && m.isZombie && m.waveTag === 0 && !m.isConverted) extras++;
    if (extras >= 10) return 0;
    const count = Math.max(1, Math.min(3, 10 - extras, 2 + Math.floor(wave / 10) - 1));
    const defs = pickZombieDefs(wave + 2, count);
    const scale = hordeScale(wave) * 0.9;
    let made = 0;
    for (let i = 0; i < defs.length; i++) {
      const a = (i / Math.max(1, count)) * Math.PI * 2 + Math.random();
      const near = this.world.nearestOpen(commander.x + Math.cos(a) * 2.4, commander.z + Math.sin(a) * 2.4);
      const m = new Monster(this, defs[i], near, {
        zombie: true, waveTag: 0, night: wave,
        scale: { hp: 1, speed: 1, damage: 1, doorDamage: 1 }, hpMult: scale, damageMult: scale, doorMult: 1
      });
      m.auraUntil = this.time + 6;
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      this.effects.spawnBurst(near.x, 1, near.z, '#ffb02e', 12, 2.4);
      made++;
    }
    if (made) {
      this.ui.toast('The Commander calls more undead!', 'bad');
      this.caption('Reinforcements arrive');
    }
    return made;
  }

  /** Remove dead wave enemies and old bodies so each horde wave starts clean and light. */
  _cleanupHordeWave() {
    const remove = (m) => {
      m?.mesh?.removeFromParent?.();
      if (m?.disguiseRig?.group?.parent) m.disguiseRig.group.parent.remove(m.disguiseRig.group);
    };
    for (const m of this.monsters || []) if (!m.alive) remove(m);
    this.monsters = (this.monsters || []).filter((m) => m.alive);
    for (const c of this.corpses || []) if (!c.alive) remove(c);
    this.corpses = [];
    this._hordeStuck = new Map();
  }

  /** Clear a horde wave: WAVE CLEARED, reward, then a 10-second preparation countdown. */
  endHordeWave() {
    if (this.state !== 'playing' || this.phase !== 'night') return;
    if (this.expedition) { this._endExpeditionWave(); return; }
    if (this.bossRush) { this._endBossRushWave(); return; }
    if (this.story) { this._endStoryWave(); return; }
    this.clearMutator();
    this._cleanupHordeWave();
    const waveNo = this.night;
    this.nightSurvived = true;
    this.tutorial?.event('survive');
    this.matchStats.nights++;
    this.save.addStat('nights');
    expansionEvent(this.save, 'wave', { wave: waveNo, allies: (this.aiSurvivors || []).filter((b) => b.alive).length }, this, { skipSave: true });
    this.recordTurretFreeNight();
    this.save.data.stats.bestNight = Math.max(this.save.data.stats.bestNight || 0, waveNo);
    this.save.data.stats.bestEndless = Math.max(this.save.data.stats.bestEndless || 0, waveNo);
    this.audio.play('win', { volume: 0.5 });
    this.world.resetScrap();
    const reward = 120 * Math.min(waveNo, 12);
    this.addResource('cash', reward);
    if (this.player?.alive) this.player.heal(30 + (modsForGame(this).waveHeal || 0));
    for (const [need, id] of [[1, 'first_night'], [3, 'night_three'], [5, 'endless_5'], [10, 'endless_10'], [20, 'endless_20'], [30, 'endless_30'], [50, 'endless_50'], [75, 'endless_75'], [100, 'endless_100']]) {
      if (waveNo < need) continue;
      const a = this.save.achievement(id);
      if (a) this.ui.toast(`Achievement: ${a.name}`, 'good');
    }
    this._checkAchievements();
    this.save.save();
    this.night = waveNo + 1;
    this.phase = 'prep';
    this.timer = HORDE_PREP_SECONDS;
    this.phaseLen = HORDE_PREP_SECONDS;
    this.hordePrep = true;
    this._hordeStuck = new Map();
    if (this.player) this.player.damageTakenThisNight = 0;
    this.audio.playMusic('prep', { fade: 2.2 });
    this.ui.toast(`WAVE ${waveNo} CLEARED. +${Math.round(reward * this.resourceGainMult('cash'))} cash. Wave ${this.night} starts in ${HORDE_PREP_SECONDS}s.`, 'good');
    this.caption(`Wave cleared. Prepare for wave ${this.night}`);
  }

  /** Wave completion and anti-stall checks. No timer ends a wave. */
  _updateHorde(dt) {
    const wave = this.night;
    const enemies = this.monsters.filter((m) => m.alive && m.waveTag === wave
      && !(this.story?.isWayne && (m.isNode || m.isStoryWayne)));
    const raidersLeft = this.story?.isWayne
      ? (this.aiSurvivors || []).filter((b) => b.alive && !b.wayneConverted && b.waveTag === wave).length
      : 0;
    if (!enemies.length && !raidersLeft) { this.endHordeWave(); return; }
    const p = this.player;
    if (!this._hordeStuck) this._hordeStuck = new Map();
    for (const m of enemies) {
      if (m.isNode || m.untargetable || m.isStoryWayne) continue;
      let rec = this._hordeStuck.get(m);
      if (!rec) { rec = { x: m.x, z: m.z, t: this.time, moved: 0, strikes: 0 }; this._hordeStuck.set(m, rec); continue; }
      rec.moved += dist(m.x, m.z, rec.x, rec.z);
      rec.x = m.x; rec.z = m.z;
      if (m.state === 'attack' || m.state === 'door') { rec.t = this.time; rec.moved = 0; rec.strikes = 0; continue; }
      if (this.time - rec.t < 5) continue;
      if (rec.moved < 0.45 && p?.alive) {
        rec.strikes++;
        m.memory = { x: p.x, z: p.z, t: this.time, lost: false };
        m.path = null; m.repathTimer = 0;
        if (m.state === 'patrol' || m.state === 'investigate') { m.state = 'hunt'; }
        if (rec.strikes >= 3) {
          const t = m.target?.alive ? m.target : p;
          const tRoom = this.world.roomAt(t.x, t.z);
          let dest;
          if (tRoom && tRoom.door && !tRoom.door.broken && tRoom !== this.world.roomAt(m.x, m.z)) {
            dest = { x: tRoom.door.approachX, z: tRoom.door.approachZ };
          } else {
            const a = Math.random() * Math.PI * 2;
            dest = this.world.nearestOpen(t.x + Math.cos(a) * 6, t.z + Math.sin(a) * 6);
          }
          m.x = dest.x; m.z = dest.z; m.mesh.position.set(dest.x, 0, dest.z);
          m.path = null; m.repathTimer = 0; m.doorRoom = null; rec.strikes = 0;
        }
      } else rec.strikes = 0;
      rec.t = this.time; rec.moved = 0;
    }
  }

  /** Count one night survived without a player turret. Traps do not block it. */
  recordTurretFreeNight() {
    if (this.mode === 'monster' || this.coopGuest) return 0;
    if (this.matchStats?.turretBuilt) return 0;
    this.matchStats.noTurretNights = (this.matchStats.noTurretNights || 0) + 1;
    this.save.addStat('noTurretNights');
    if (!this.endless && this.maxNights >= 10 && this.night >= this.maxNights) this.save.addStat('noTurretRuns');
    return 1;
  }

  /** Use one free Genie Bottle charge. It drops a random weapon, trap, ore or structure. */
  useGenieBottle() {
    if (this.mode === 'monster' || !this.player?.alive || this.state !== 'playing') return false;
    if (this.gladiator) { this.ui.toast('The Genie Bottle does not work in the arena.', 'bad'); return false; }
    if (!this.save?.specialUnlocked?.('genieBottle')) {
      this.ui.toast('The Genie Bottle is locked. Complete ten 10-night runs without a turret to unlock it.', 'bad');
      return false;
    }
    if ((this.genieUses || 0) <= 0) {
      this.ui.toast('The Genie Bottle is empty for this run.', 'bad');
      return false;
    }
    const room = this.playerRoom;
    if (!room) {
      this.ui.toast('Claim a bedroom first. The Genie needs a room.', 'bad');
      return false;
    }
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const roll = Math.random();
    this.genieUses--;
    this.audio.play('cash');
    const burst = (x, z) => this.effects.spawnBurst(x, 1.0, z, '#ffd27a', 14, 2.2);
    const cx = room.center?.x ?? this.player.x, cz = room.center?.z ?? this.player.z;
    // Weapon: the player carries it for the rest of this run.
    if (roll < 0.25) {
      const w = pick(MELEE_WEAPONS);
      this.player.weaponDef = w;
      this.player.attackHitAt = (w.swing || 0.42) * 0.52;
      this.player._buildWeaponMesh?.();
      this.player._loadImportedWeapon?.();
      burst(this.player.x, this.player.z);
      this.ui.toast(`Genie drop: ${w.name}! Carried for this run. (${this.genieUses} uses left)`, 'good');
      return true;
    }
    // Trap, ore or structure: placed free in a free slot of your room.
    let pool;
    let label;
    if (roll < 0.5) {
      pool = Object.keys(STRUCTURES).filter((id) => isTrapKind(id) && !this.bannedBuilds?.has(id));
      label = 'Trap';
    } else if (roll < 0.75) {
      pool = ORE_KINDS.filter((id) => !this.bannedBuilds?.has(id));
      label = 'Ore';
    } else {
      pool = ['generator', 'barricade', 'bed', 'repairStation', 'medStation', 'researchStation', ...SECURITY_KINDS, ...GUARD_KINDS]
        .filter((id) => (this.canBuildKind ? this.canBuildKind(id) : true));
      label = 'Structure';
    }
    if (!pool.length) pool = ORE_KINDS.slice();
    const kind = pick(pool);
    const def = STRUCTURES[kind];
    const slot = room.slots.find((s) => !s.structure);
    if (!slot) {
      const cash = Math.max(100, Math.round((def.cost?.cash || 200) * 0.5));
      this.addResource('cash', cash);
      burst(cx, cz);
      this.ui.toast(`Genie drop: no free slot, so it becomes ${cash} cash. (${this.genieUses} uses left)`, 'good');
      return true;
    }
    const built = this.createStructure(room, kind, slot, { spend: () => true });
    if (!built) {
      const cash = 150;
      this.addResource('cash', cash);
      this.ui.toast(`Genie drop: ${def.name} could not be placed, so it becomes ${cash} cash. (${this.genieUses} uses left)`, 'good');
      return true;
    }
    burst(slot.x, slot.z);
    this.ui.toast(`Genie drop: ${label} — ${def.name}! (${this.genieUses} uses left)`, 'good');
    return true;
  }

  endNight() {
    this.nightSurvived = true;
    this.clearMutator();
    this.tutorial?.event('survive');
    this.matchStats.nights++;
    this.save.addStat('nights');
    expansionEvent(this.save, 'wave', { wave: this.night, allies: (this.aiSurvivors || []).filter((b) => b.alive).length }, this, { skipSave: true });
    this.recordTurretFreeNight();
    this.save.data.stats.bestNight = Math.max(this.save.data.stats.bestNight || 0, this.night);
    if (this.endless) this.save.data.stats.bestEndless = Math.max(this.save.data.stats.bestEndless || 0, this.night);
    this.audio.play('win', { volume: 0.5 });
    // Endless runs go on for many nights: clear old bodies at dawn so they do not pile up.
    const removedMeshes = new Set();
    const detach = (m) => {
      if (!m) return;
      m.mesh?.removeFromParent?.();
      if (m.mesh) removedMeshes.add(m.mesh);
      if (m.disguiseRig?.group?.parent) m.disguiseRig.group.parent.remove(m.disguiseRig.group);
    };
    for (const m of this.monsters) {
      if (m.alive) {
        this.effects.spawnBurst(m.x, 1, m.z, m.def.colors.glow, 10, 2);
        m.alive = false;
      }
      detach(m);
    }
    for (const c of this.corpses || []) detach(c);
    this.corpses = [];
    if (removedMeshes.size && this.tempObjects?.length) {
      this.tempObjects = this.tempObjects.filter((o) => !removedMeshes.has(o));
    }
    this.monsters = [];
    this.world.resetScrap();
    const reward = 120 * Math.min(this.night, 12);
    this.addResource('cash', reward);
    if (this.player?.alive) this.player.heal(30 + (modsForGame(this).waveHeal || 0));
    const ach = this.save.achievement('first_night');
    if (ach) this.ui.toast(`Achievement: ${ach.name}`, 'good');
    if (this.night >= 3 && !this.save.data.achievements.night_three) {
      const a = this.save.achievement('night_three');
      if (a) this.ui.toast(`Achievement: ${a.name}`, 'good');
    }
    if (this.player && this.player.damageTakenThisNight === 0) {
      this.save.addStat('flawlessNights');
      const a = this.save.achievement('untouched');
      if (a) this.ui.toast(`Achievement: ${a.name}`, 'good');
    }
    if (this.endless) {
      for (const [need, id] of [[5, 'endless_5'], [10, 'endless_10'], [20, 'endless_20']]) {
        if (this.night >= need) {
          const a = this.save.achievement(id);
          if (a) this.ui.toast(`Achievement: ${a.name}`, 'good');
        }
      }
    }
    this._checkAchievements();
    this.save.save();

    if (!this.endless && this.night >= this.maxNights) {
      this.endMatch(true, `You survived all ${this.maxNights} nights in ${this.mapDef.name}.`);
      return;
    }
    this.night++;
    this.phase = 'prep';
    this.timer = prepTimeForNight(this.night, this.difficulty.prep);
    this.phaseLen = this.timer;
    this.audio.playMusic('prep', { fade: 2.4 });
    if (this.player) this.player.damageTakenThisNight = 0;
    this.ui.toast(`Dawn. +${Math.round(reward * this.resourceGainMult('cash'))} cash. Prep ${this.timer} s. Night ${this.night} comes.`, 'good');
  }

  respawnPlayerMonster() {
    if (this.mode !== 'monster') return;
    const spawn = this.world.monsterSpawns[0];
    const def = this.monsterDef;
    const old = this.monsterPlayer;
    if (old && !old.alive) this.addCorpse(old);
    this.monsters = this.monsters.filter((x) => x !== old && x.alive);
    const m = new Monster(this, def, spawn, { playerControlled: true, night: this.night, damageMult: this.difficulty?.damage || 1 });
    this.applyMutationTo(m);
    this.monsters.push(m);
    this.monsterPlayer = m;
    this.tempObjects.push(m.mesh);
    m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
    this.ui.toast('You reform in the dark.', 'bad');
  }

  /* ============================== results ============================== */
  endMatch(win, sub) {
    if (this.state !== 'playing') return;
    this.state = 'ending';
    this.tutorial?.stop();
    this.hideRangeCircle();
    this.pendingMutation = false;
    this.ui.hideMutation();
    this.clearMutator();
    this.pendingMutation = false;
    this.audio.play(win ? 'win' : 'lose');
    // Keep the shared soundtrack playlist running; death and victory are
    // part of the list and play in their turn.
    this.audio.setTension(0);
    this.pendingBuild = null;
    this.clearBuildMarkers();
    this.ui.warning(false);
    this.ui.prompt(null);

    const s = this.save;
    s.data.continueRun = null;
    s.data.storyRun = null;
    const isMonster = this.mode === 'monster';
    const isGladiator = Boolean(this.gladiator);
    const isCorruption = Boolean(this.story?.isCorruption);
    const isStory = Boolean(this.story) && !isCorruption;
    const isExpedition = Boolean(this.expedition);
    const isBossRush = Boolean(this.bossRush);
    const isChapter6 = Boolean(this.chapter6);
    const isHorde = Boolean(this.horde) && !isMonster && !isStory && !isExpedition && !isBossRush && !isCorruption && !isChapter6;
    const isEndless = Boolean(this.endless || isHorde) && !isMonster && !isGladiator && !isStory && !isExpedition && !isBossRush && !isCorruption && !isChapter6;
    const isClassicSurvivor = !isMonster && !isChapter6 && !isGladiator && !isExpedition && !isBossRush && !isCorruption && !isStory;
    if (isBossRush) this.bossRush.elapsed = Math.max(0, Math.round((Date.now() - (this.bossRush.timeStart || Date.now())) / 1000));
    if (isGladiator) this._finalizeGladiatorRun(Boolean(win));
    let bankedResearch = 0;
    let keptAcademy = 0;
    if (!isMonster) {
      // Kept run research (10%, or 100% at Prestige 6+) goes to the home-screen skill tree. Dying or quitting banks it too.
      bankedResearch = this.bankRunResearch();
      this._recordRunForLeaderboards(Boolean(win), bankedResearch, this._bankedResearchBig || null);
      // At Prestige 3+ run Academy levels become permanent base stats, and the next run can buy again.
      keptAcademy = this.keepAcademyBase();
      if (!isGladiator) {
        s.setLastRun({
          cash: this._resBig('cash').round(),
          scrap: this._resBig('scrap').round(),
          power: this._resBig('power').round(),
          gold: this._resBig('gold').round()
        });
      }
    }
    const base = isMonster
      ? 120 + this.matchStats.survivorKills * 90 + (win ? 320 : 0) + Math.round((420 - this.timer) * 0.3)
      : 100 + this.matchStats.nights * (isEndless ? 200 : 160) + this.matchStats.kills * 70 + (win ? 300 : 0);
    const xp = Math.max(20, Math.round(base * (this.difficulty?.xp || 1)));
    this.lastCoopReward = { xp, echoes: Math.round(xp * ECHO_XP_SHARE) };
    const levelBefore = s.level;
    const res = s.addXp(xp);
    s.addEchoes(Math.round(xp * ECHO_XP_SHARE));
    s.stats.matches = s.stats.matches || 0;
    if (isMonster) {
      if (win) s.stats.monsterWins = (s.stats.monsterWins || 0) + 1;
      else s.stats.losses = (s.stats.losses || 0) + 1;
    } else if (isGladiator) {
      if (!win) s.stats.losses = (s.stats.losses || 0) + 1;
    } else {
      if (win) {
        s.stats.wins = (s.stats.wins || 0) + 1;
        // Expansion modes and Chapter 6 have their own records; only classic survivor wins count toward survivorWins.
        if (!isExpedition && !isBossRush && !isCorruption && !isChapter6) s.stats.survivorWins = (s.stats.survivorWins || 0) + 1;
      } else s.stats.losses = (s.stats.losses || 0) + 1;
    }
    s.stats.playSeconds = (s.stats.playSeconds || 0) + Math.round(this.time);
    if (isClassicSurvivor) s.stats.bestNight = Math.max(s.stats.bestNight || 0, this.matchStats.nights);
    if (isEndless) s.stats.bestEndless = Math.max(s.stats.bestEndless || 0, this.matchStats.nights);
    const bestEndless = s.stats.bestEndless || this.matchStats.nights;
    let dailyBest = 0;
    if (this.daily) {
      const d = s.data.daily && s.data.daily.date === this.daily.date ? s.data.daily : { date: this.daily.date, best: 0 };
      d.best = Math.max(d.best, this.matchStats.nights);
      s.data.daily = d;
      dailyBest = d.best;
    }
    let weeklyBest = 0;
    if (this.weekly) {
      const w = s.data.weekly && s.data.weekly.week === this.weekly.week
        ? s.data.weekly
        : { week: this.weekly.week, best: 0, scenarioId: this.weekly.scenarioId };
      w.best = Math.max(w.best || 0, this.matchStats.nights);
      w.scenarioId = this.weekly.scenarioId;
      s.data.weekly = w;
      weeklyBest = w.best;
    }

    const newAch = [];
    for (const a of (s.checkAchievements?.() || [])) newAch.push(a.name);
    const award = (id, cond) => {
      if (!cond) return;
      const a = s.achievement(id);
      if (a) newAch.push(a.name);
    };
    award('chapel_win', win && isClassicSurvivor && this.mapDef?.id === 'chapel');
    award('hard_win', win && isClassicSurvivor && this.difficulty?.id === 'hard');
    award('challenge_win', Boolean(this.scenario) && !this.weekly && win);
    award('daily_run', Boolean(this.daily) && this.matchStats.nights >= 1);
    award('weekly_run', Boolean(this.weekly) && this.matchStats.nights >= 1);
    if (isClassicSurvivor) award('full_match', win);
    if (isMonster) award('monster_win', win);
    award('builder', (s.stats.built || 0) >= 15);
    award('scrapper', (s.stats.scraps || 0) >= 25);
    award('killer', (s.stats.kills || 0) >= 1);
    award('repair', (s.stats.repairs || 0) >= 10);
    if (this.scenario && !this.weekly) {
      const ch = s.data.challenges || (s.data.challenges = {});
      const prev = ch[this.scenario.id] || { done: false, best: 0 };
      ch[this.scenario.id] = { done: Boolean(prev.done || win), best: Math.max(prev.best || 0, this.matchStats.nights) };
    }
    // Expansion: permanent records, lore, quest, difficulty unlocks, layout, cosmic and material rewards.
    const expRewards = [];
    try {
      if (isExpedition) {
        const ex = this.expedition;
        const extracted = Boolean(win || ex.extracted);
        for (const m of recordExpedition(s, { tierId: ex.tierId, depth: ex.depth, extracted, rewardMult: ex.rewardMult || 1, difficulty: this.difficulty?.id || 'standard' }, this)) expRewards.push(m);
        for (const m of expansionEvent(s, 'modeEnd', { mode: 'expedition', win: extracted, wave: ex.depth }, this, { skipSave: true })) expRewards.push(m);
      } else if (isBossRush) {
        const br = this.bossRush;
        if (!br.questBoss) {
          for (const m of recordBossRush(s, { tierId: br.tierId, win: Boolean(win), time: br.elapsed || 0, defeated: br.defeated, difficulty: this.difficulty?.id || 'standard', damage: Math.round((this.matchStats.kills || 0) * 100) }, this)) expRewards.push(m);
        }
        for (const m of expansionEvent(s, 'modeEnd', { mode: 'bossrush', win: Boolean(win), wave: br.defeated, tier: br.tierId }, this, { skipSave: true })) expRewards.push(m);
      } else if (isCorruption) {
        for (const m of expansionEvent(s, 'modeEnd', { mode: 'corruption', win: Boolean(win), wave: this.matchStats.nights }, this, { skipSave: true })) expRewards.push(m);
      } else if (!isMonster) {
        const mode = isGladiator ? 'gladiator' : isStory ? 'story' : this.horde ? 'horde' : isEndless ? 'endless' : 'solo';
        for (const m of expansionEvent(s, 'modeEnd', { mode, win: Boolean(win), wave: this.matchStats.nights }, this, { skipSave: true })) expRewards.push(m);
        if (mode === 'horde' && this.matchStats.nights >= 3) {
          for (const m of expansionEvent(s, 'modeEnd', { mode: 'endless', win: Boolean(win), wave: this.matchStats.nights }, this, { skipSave: true, skipLore: true })) expRewards.push(m);
        }
        if (!isStory) {
          const diffId = this.difficulty?.id || 'standard';
          const standardCampaign = Boolean(win) && !this.endless && !this.gladiator && !this.horde && !isStory && this.night >= 10 && this.maxNights >= 10;
          for (const m of recordDifficultyWin(s, diffId, { win: Boolean(win), standardCampaign }, this)) expRewards.push(m);
          if (win) {
            for (const m of expansionEvent(s, 'curseWin', { difficulty: diffId, win: true }, this, { skipSave: true })) expRewards.push(m);
            const mult = this.difficulty?.materialMult || 0;
            if (mult > 0) {
              grantMaterials(s, { zombieSamples: Math.round(4 * mult), monsterOrgans: Math.round(2 * mult), bossCores: Math.round(1 * mult) }, this, expRewards, { quiet: true });
              if (this.difficulty?.cursed) {
                const drop = equipmentDrop(s, 'boss', this, { cursed: diffId === 'abyssal' || diffId === 'legendary' });
                if (drop) expRewards.push(drop);
              }
            }
          }
        }
      }
      if (!isMonster) syncMasteryRewards(s, this);
      checkProgression(s, this);
    } catch (err) { console.warn('Expansion results step failed', err); }
    s.save();

    const stats = isChapter6 ? [
      ['Chapter', '6 — The Ones Who Made Him'],
      ['Hunter', this.chapter6?.hero?.name || 'Wayne'],
      ['Targets secured', `${this.chapter6?.securedCount?.() || 0} / ${this.chapter6?.targetOrder?.length || 5}`],
      ['Curse stacks', `${this.chapter6?.stacks || 0}`],
      ['Time', `${Math.floor(this.time / 60)}m ${Math.floor(this.time % 60)}s`],
      ['Run result', win ? 'SECRET ENDING UNLOCKED' : 'HUNT INCOMPLETE']
    ] : isMonster ? [
      ['Survivors killed', `${this.matchStats.survivorKills}`],
      ['Blood earned', `${Math.round(this.matchStats.blood || 0)}`],
      ['Damage dealt', `${Math.round(this.monsterPlayer?.damageDealt || this.matchStats.survivorKills * 100)}`],
      ['Time hunted', `${Math.floor(this.time / 60)}m ${Math.floor(this.time % 60)}s`],
      ['Match result', win ? 'VICTORY' : 'DEFEAT']
    ] : isGladiator ? [
      ['Mode', this.gladiator.variant === 'standard' ? 'Standard Gladiator' : 'Endless Gladiator'],
      ['Waves cleared', `${this.matchStats.nights}${this.gladiator.variant === 'standard' ? ` / ${STANDARD_MAX_WAVES}` : ''}`],
      ['Best standard', `${s.data.gladiator.standardBest || 0} waves`],
      ['Best endless', `${s.data.gladiator.endlessBest || 0} waves`],
      ['Enemies defeated', `${this.gladiator.kills || 0}`],
      ['Cash earned', `${Math.round(this.gladiator.cashEarned || 0)}`],
      ['Research earned', `${Math.round(this.gladiator.researchEarned || 0)}`],
      ['Ore earned', `${Math.round(this.gladiator.oreEarned || 0)}`],
      ['Room', `${gladiatorRoomDef(this.playerRoom?.roomLevel || 0).name} (LV ${this.playerRoom?.roomLevel || 0})`],
      ['Run result', win ? 'CHAMPION' : 'FALLEN']
    ] : isExpedition ? [
      ['Expedition', `${this.expedition?.tier?.name || 'Expedition'}`],
      ['Depth reached', `${this.expedition?.depth || 0}`],
      ['Enemies defeated', `${this.matchStats.kills}`],
      ['Upgrades found', `${(this.expedition?.upgrades || []).length}`],
      ['Run result', win ? 'EXTRACTED' : 'LOST IN THE DARK']
    ] : isBossRush ? [
      ['Boss Rush', `${this.bossRush?.tier?.name || 'Boss Rush'}`],
      ['Bosses defeated', `${this.bossRush?.defeated || 0}`],
      ['Time', `${this.bossRush?.elapsed || 0}s`],
      ['Difficulty', `${this.difficulty?.name || 'Normal'}`],
      ['Run result', win ? 'BOSS RUSH CLEARED' : 'FALLEN']
    ] : isCorruption ? [
      ['Mode', 'Corruption Mode'],
      ['Nights survived', `${this.matchStats.nights}`],
      ['Best corruption night', `${getExp(s)?.corruption?.nightBest || 0}`],
      ['Curse essence', `${getExp(s)?.corruption?.essence || 0}`],
      ['Run result', win ? 'NIGHT HELD' : 'WAYNE FALLS']
    ] : isStory ? [
      ['Campaign', `${this.story?.def?.name || 'Story'}${this.story?.isWayne ? ' — The Cursed' : ''}`],
      ['Progress', this.story?.isWayne ? `Night ${this.story?.wave || 1} / ${STORY_WAYNE_NIGHTS}` : `Chapter ${this.story?.chapter || 1}, Wave ${this.story?.wave || 1} / 10`],
      ['Story notes found', `${this.story?.def ? (s.data.story?.campaigns?.[this.story.id]?.notesSeen || 0) : 0}`],
      ['Cursed nodes destroyed', `${this.story?.isWayne ? (this.story?.nodeTotal || 0) - (this.story?.nodes || []).filter((n) => n.alive).length : (this.story?.nodeTotal || 0)}`],
      ['Enemies defeated', `${this.matchStats.kills}`],
      ['Run result', win ? 'STORY COMPLETE' : 'TRY AGAIN']
    ] : isHorde ? [
      ['Waves survived', `${this.matchStats.nights}`],
      ['Best horde run', `${bestEndless} waves`],
      ['Zombies destroyed', `${this.hordeKills || 0}`],
      ['Bosses destroyed', `${this.hordeBossKills || 0}`],
      ['Monsters killed', `${this.matchStats.kills}`],
      ['Survival time', `${Math.floor(this.time / 60)}m ${Math.floor(this.time % 60)}s`],
      ['Run result', 'RUN ENDED']
    ] : isEndless ? [
      ['Nights survived', `${this.matchStats.nights}`],
      ['Best endless run', `${bestEndless}`],
      ['Monsters killed', `${this.matchStats.kills}`],
      ['Structures built', `${this.matchStats.built}`],
      ['Repairs made', `${this.matchStats.repairs}`],
      ['Scrap collected', `${this.matchStats.scraps}`],
      ['Run result', 'RUN ENDED']
    ] : [
      ['Nights survived', `${this.matchStats.nights} / ${this.maxNights}`],
      ['Monsters killed', `${this.matchStats.kills}`],
      ['Structures built', `${this.matchStats.built}`],
      ['Repairs made', `${this.matchStats.repairs}`],
      ['Scrap collected', `${this.matchStats.scraps}`],
      ['Match result', win ? 'SURVIVED' : 'DIED']
    ];
    if (res.leveled) stats.push(['LEVEL UP', `${levelBefore} → ${res.level}`]);

    const rewards = [`+${xp} XP`, `+${Math.round(xp * ECHO_XP_SHARE)} echoes`];
    for (const r of expRewards) if (r) rewards.push(r);
    const researchKeepPct = Math.round(runResearchKeep(prestigeLevel(s)) * 100);
    if (bankedResearch > 0) rewards.push(`+${bankedResearch} research banked (${researchKeepPct}% of run research)`);
    if (keptAcademy > 0) rewards.push(`+${keptAcademy} Academy levels kept as permanent base`);
    const bankPct = Math.round((s.skillLevel?.('banking') || 0) * 5);
    if (!isMonster && bankPct > 0) rewards.push(`Bank keeps ${bankPct}% for next run`);
    if (this.difficulty && this.difficulty.id !== 'standard') rewards.push(`Difficulty: ${this.difficulty.name}`);
    if (this.scenario) rewards.push(`Challenge: ${this.scenario.name}`);
    if (isGladiator) {
      const best = this.gladiator.variant === 'standard' ? s.data.gladiator.standardBest : s.data.gladiator.endlessBest;
      rewards.push(`${this.gladiator.variant === 'standard' ? 'Standard' : 'Endless'} best: ${best || 0} waves`);
      rewards.push(`Gladiator room saved: ${gladiatorRoomDef(this.playerRoom?.roomLevel || 0).name}`);
      if (this.gladiator.kills) rewards.push(`${this.gladiator.kills} enemies defeated`);
      rewards.push(prestigeLevel(s) >= ACADEMY_KEEP_PRESTIGE
        ? `${researchKeepPct}% of unspent research is banked. Academy levels are kept as permanent base.`
        : `${researchKeepPct}% of unspent research is banked. Academy upgrades last for this run only.`);
    }
    if (isExpedition) rewards.push(win ? `Expedition extracted at depth ${this.expedition?.depth || 0}` : 'Expedition lost · permanent research, lore and mastery kept');
    else if (isBossRush) rewards.push(win ? `${this.bossRush?.tier?.name || 'Boss Rush'} cleared in ${this.bossRush?.elapsed || 0}s` : `${this.bossRush?.defeated || 0} bosses defeated`);
    else if (isCorruption) rewards.push(`Corruption night best: ${getExp(s)?.corruption?.nightBest || 0}`);
    else if (isChapter6) rewards.push(win ? 'CHAPTER 6 COMPLETE · The Ones Who Made Him · SECRET ENDING UNLOCKED' : 'Curse stacks carry over to the next hunt');
    else if (isStory) rewards.push(win ? (this.story?.isWayne ? 'Cursed campaign complete · Shawn, Tiff and Jess unlocked' : 'Campaign complete') : 'Progress saved to your Story campaign');
    else if (isHorde) rewards.push(`Horde best: ${bestEndless} waves`);
    else if (isEndless) rewards.push(`Endless best: ${bestEndless} nights`);
    if (this.daily) rewards.push(`Daily best: ${dailyBest} nights`);
    if (this.weekly) rewards.push(`Weekly best: ${weeklyBest} nights`);
    if (win) rewards.push(isMonster ? 'Monster victory' : isGladiator ? 'Arena champion' : isStory ? 'Story completed' : isChapter6 ? 'Secret ending unlocked' : isExpedition ? 'Expedition extracted' : isBossRush ? 'Boss Rush cleared' : isCorruption ? 'Corruption night held' : 'Dawn survived');
    for (const a of newAch) rewards.push(`Achievement: ${a}`);
    if (this.monsterDef && isMonster && win) rewards.push('Monster XP: hunt mastery');
    const unlocks = [...new Set([
      ...SURVIVORS.filter((x) => x.unlock > levelBefore && x.unlock <= s.level).map((x) => x.name),
      ...MONSTERS.filter((x) => x.unlock > levelBefore && x.unlock <= s.level).map((x) => x.name)
    ])];
    for (const u of unlocks) rewards.push(`Unlocked: ${u}`);
    if (!isGladiator) rewards.push('Online: cloud save and boards in PLAY ONLINE');

    const title = isChapter6
      ? (win ? 'CHAPTER 6 COMPLETE' : 'THE BAY KEEPS YOU')
      : isMonster
      ? (win ? 'NOTHING SURVIVED' : 'SURVIVORS LIVED')
      : isGladiator
        ? (win ? 'GLADIATOR CHAMPION' : 'GLADIATOR FALLEN')
        : isExpedition
          ? (win ? 'EXPEDITION EXTRACTED' : 'EXPEDITION LOST')
          : isBossRush
            ? (win ? 'BOSS RUSH CLEARED' : 'BOSS RUSH ENDED')
            : isCorruption
              ? (win ? 'CORRUPTION HELD' : 'WAYNE FALLS')
              : isStory
                ? (win ? (this.story?.isWayne ? 'THE CURSE COMPLETE' : 'STORY CAMPAIGN COMPLETE') : 'STORY WAVE FAILED')
                : isHorde
                  ? 'ZOMBIE HORDE ENDED'
                  : isEndless
                    ? 'ENDLESS RUN ENDED'
                    : (win ? 'DAWN BREAKS' : 'THE DORM KEEPS YOU');
    const subText = isChapter6
      ? (sub || 'The Ones Who Made Him')
      : isGladiator
      ? (sub || `${this.gladiator.variant === 'standard' ? 'Standard' : 'Endless'} Gladiator: ${this.matchStats.nights} waves cleared.`)
      : isExpedition
        ? (sub || `Expedition ended at depth ${this.expedition?.depth || 0}.`)
        : isBossRush
          ? (sub || `${this.bossRush?.tier?.name || 'Boss Rush'}: ${this.bossRush?.defeated || 0} bosses defeated.`)
          : isCorruption
            ? (sub || `Corruption Mode ended on night ${this.night}.`)
        : isStory
        ? (sub || `${this.story?.def?.name || 'Story'} progress saved.`)
        : isHorde
          ? `You survived ${this.matchStats.nights} wave${this.matchStats.nights === 1 ? '' : 's'} in ${this.mapDef.name}. Best horde run: ${bestEndless} waves.`
          : isEndless
            ? `You survived ${this.matchStats.nights} night${this.matchStats.nights === 1 ? '' : 's'} in ${this.mapDef.name}. Best run: ${bestEndless}.`
            : (sub || '');
    if (!isMonster && !isGladiator && !isStory && !isChapter6 && this.world) {
      const rooms = this.world.rooms
        .filter((r) => r.owner || r.structures.length)
        .map((r) => ({
          name: r.name,
          owner: r.owner || null,
          trait: r.trait || 'normal',
          door: { level: r.door.level },
          expanded: Boolean(r.expanded),
          expandLevel: Number(r.expandLevel) || (r.expanded ? 1 : 0),
          structures: r.structures.filter((x) => !x.dead && x.kind !== 'computerStation').map((x) => ({ kind: x.kind, level: x.level, slot: r.slots.indexOf(x.slot), built: x.built }))
        }));
      if (rooms.length) this.save.data.raidLayout = { mapId: this.mapDef.id, savedAt: Date.now(), rooms };
    }
    const share = this.weekly
      ? `HAUNTE HALL Weekly ${this.weekly.week}: ${this.matchStats.nights} nights in ${this.mapDef.name} (${this.scenario?.name || this.weekly.name}).`
      : this.daily
        ? `HAUNTE HALL Daily ${this.daily.date}: ${this.matchStats.nights} nights in ${this.mapDef.name}.`
        : null;
    const recap = this.buildRecap({ win, isMonster });
    this.ui.showResults({ win, title, sub: subText, stats, rewards, share, recap: recap?.text || '' });
    s.addReport({
      mode: isChapter6 ? 'chapter6' : isGladiator ? 'gladiator' : isExpedition ? 'expedition' : isBossRush ? 'bossrush' : isCorruption ? 'corruption' : this.mode, monster: isMonster, map: this.mapDef?.name || '', nights: this.matchStats.nights,
      kills: this.matchStats.kills, built: this.matchStats.built, cash: Math.round(this.resources?.cash || 0),
      door: this.playerRoom ? Math.round(this.playerRoom.door.hp) : 0, seconds: Math.round(this.time), win: Boolean(win),
      cause: recap?.cause || null
    });
    this.save.save();
    try { this.syncAccountProgress?.(); } catch { /* offline: score sync is optional */ }
    // Online room host: mark the session ended. Guests keep playing their own games.
    if (this.online?.inRoom && this.online.isHost && this.online.room?.status === 'playing') {
      this.online.setStatus('ended', { v: 4, ownGame: true, ended: true, win: Boolean(win), at: Date.now() }).catch(() => {});
    }
    if (!isMonster) {
      const board = this.daily ? 'daily' : (isEndless && !isStory) ? 'endless' : null;
      if (board) {
        const runName = s.data.profile?.name || 'Survivor';
        const nights = this.matchStats.nights;
        const runToken = this.runToken;
        this.runToken = null;
        this.online?.submitRun({
          name: runName, board, mode: isHorde ? 'endless' : this.mode, mapId: this.mapDef?.id || 'blackwood',
          survivorId: this.survivorDef?.id || null, monsterId: this.monsterDef?.id || null,
          nights, score: nights, runToken,
          meta: { kills: this.matchStats.kills || 0, win: Boolean(win), daily: this.daily?.date || null }
        }).catch(() => { /* offline: the run stays local */ });
      }
    }
    this.telemetry?.track('run_end', {
      mode: isGladiator ? 'gladiator' : isMonster ? 'monster' : this.daily ? 'daily' : isHorde ? 'horde' : isEndless ? 'endless' : 'solo',
      mapId: this.mapDef?.id || '', survivorId: this.survivorDef?.id || '', nights: this.matchStats.nights, win: Boolean(win)
    });
    this.audio.stopAmbient();
  }

  /** Short reason for a loss, plus one tip. Uses the last five run reports for repeats. */
  buildRecap({ win, isMonster }) {
    const ms = this.matchStats || {};
    let cause = null;
    let title = '';
    let tip = '';
    if (!win && this.gladiator) {
      const wave = Math.max(1, Math.floor(Number(this.night) || 1));
      title = `The arena claimed you on Wave ${wave}.`;
      tip = 'Use cash and ore to expand your quarter, keep the Generator powered for the Health Station, and spend run research in the Academy for run-only stats.';
      return { cause: 'arena', title, tip, text: `${title} ${tip}` };
    }
    if (!win) {
      if (isMonster) {
        cause = 'dawn';
        title = 'Dawn came before the last survivor fell.';
        tip = 'Break doors early, and use your abilities to catch runners.';
      } else if ((ms.doorBreaks || 0) > 0) {
        cause = 'door';
        title = 'Monsters broke your door.';
        tip = 'Add a barricade, upgrade the door, and repair it before it breaks.';
      } else {
        const room = this.playerRoom;
        const alive = room ? room.structures.filter((s) => !s.dead) : [];
        const hasDefense = room && (room.door.level > 1 || alive.some((s) => s.def.kind === 'defense' || s.def.doorArmor));
        if (!hasDefense) {
          cause = 'undefended';
          title = 'You had no defenses.';
          tip = 'Claim a room, build a bed, then add a turret or barricade before night 1.';
        } else {
          const hasTrap = alive.some((s) => s.kind === 'turret' || s.kind === 'electricTrap');
          if (hasTrap && !ms.playerGenerator) {
            cause = 'no_power';
            title = 'Your turrets and traps had no power.';
            tip = 'Build a generator in your room. Turrets and electric traps need it.';
          } else {
            cause = 'overwhelmed';
            title = 'The monsters got through.';
            tip = 'Keep cash for door repairs, and attack with ATK when one gets close.';
          }
        }
      }
    }
    if (!cause) return null;
    const recent = (this.save.data.reports || []).slice(-5);
    const same = recent.filter((r) => r.cause === cause).length;
    let text = `${title} ${tip}`;
    if (same >= 1) text += ` Same cause in ${same + 1} of your last ${recent.length + 1} runs.`;
    return { cause, title, tip, text };
  }

  showFatal(message) {
    this.state = 'menu';
    this.ui.showInfo('ERROR', `<p>${message}</p>`);
  }

  /* --------------------------- deep-link helpers --------------------------- */
  get selectedMap() { return this.mapDef; }
}
