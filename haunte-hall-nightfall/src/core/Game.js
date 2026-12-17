/**
 * Game.js — match orchestration.
 * Night cycle, spawning, economy, combat resolution, construction,
 * progression rewards, camera and the render loop.
 */
import * as THREE from 'three';
import { SaveManager } from '../save/SaveManager.js';
import { Audio } from '../systems/Audio.js';
import { Effects } from '../systems/Effects.js';
import { Input } from '../core/Input.js';
import { UI } from '../ui/UI.js';
import { World } from '../world/MapBuilder.js';
import { Player } from '../entities/Player.js';
import { SurvivorAI, PERSONALITY_LIST } from '../entities/SurvivorAI.js';
import { Monster } from '../entities/Monster.js';
import { Structure } from '../systems/Construction.js';
import { SURVIVORS, MONSTERS, MAPS, STRUCTURES, QUALITY, ABILITIES, ROOM_TRAITS, MUTATORS, MUTATIONS, MUTATION_CHAINS, CHAIN_UPGRADES, chainUpgradeCost, BLOOD_REWARD, DIFFICULTIES, SCENARIOS, doorUpgradeCost, doorTierName, survivorAllowedInMode, aiSurvivorTeam, SHAWN, TIFF, JESS } from '../data/content.js';
import { Tutorial } from '../systems/Tutorial.js';
import { logError, getErrors, clearErrors } from '../core/ErrorLog.js';
import { expansionSlotPositions } from '../core/RoomLayout.js';
import { clamp, damp, dist, lerp, CURRENCY_CAP } from '../core/utils.js';
import { OnlineClient, buildCoopSnapshot } from '../net/Online.js';
import { CoopGuest } from '../net/CoopGuest.js';
import { Telemetry } from '../core/Telemetry.js';

const MATCH_PREP = [70, 45, 45, 40, 40];
const NIGHT_LEN = 78;
// Max survivor roster: 9 survivors in a match (humans + AI), plus a hunter.
const MAX_SURVIVORS = 9;
// When a player takes the hunter in Monster Mode, 8 AI survivors fill the dorm.
const HUNTER_MODE_AI_SURVIVORS = 8;
const newMatchStats = () => ({ nights: 0, kills: 0, built: 0, repairs: 0, scraps: 0, survivorKills: 0, doorBreaks: 0, blood: 0, playerGenerator: false });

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
    this.monsterIntel = null;
    this.blood = 0;
    this.rangeCircle = null;
    this.rangeCircleStruct = null;
    this.rangePreviewSlot = null;
    this.time = 0;
    this.tempObjects = [];
    this.buildMarkers = [];
    this.pendingBuild = null;
    this.selectedStructure = null;
    this.playerRoom = null;
    this.monsterPlayer = null;
    this.bannedBuilds = new Set();
    this.matchStats = newMatchStats();
    this.darkUntil = 0;
    this.shakeAmt = 0;
    this.fps = 60;
    this.errorCount = getErrors().length;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor('#060608');
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 260);
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();

    this.cam = { yaw: Math.PI * 0.26, pitch: 1.02, dist: 30, target: new THREE.Vector3(0, 0, 0), shake: 0 };
    this.effects = new Effects(this.scene, QUALITY[this.save.settings.quality] || QUALITY.medium);

    this.sun = new THREE.DirectionalLight('#ffe9c8', 0.85);
    this.sun.position.set(12, 25, 10);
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
    this.input.attach();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing' && !this.paused) this.setPaused(true);
    });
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
      this.cam.yaw -= dx * 0.006;
      this.cam.pitch = clamp(this.cam.pitch + dy * 0.004, 0.7, 1.35);
    };
    this.input.onZoom = (d) => { this.cam.dist = clamp(this.cam.dist + d, 12, 40); };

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
  }

  applySettings() {
    const q = this.quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    this.renderer.shadowMap.enabled = q.shadows;
    this.audio.setSfxVolume(this.save.settings.sfx);
    this.audio.setMusicVolume(this.save.settings.music);
    this.input.keys = this.save.settings.keys;
    this.input.allowGamepad = this.save.settings.controller !== false;
    this.sun.castShadow = q.shadows;
    if (q.shadows) {
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.camera.left = -26;
      this.sun.shadow.camera.right = 26;
      this.sun.shadow.camera.top = 26;
      this.sun.shadow.camera.bottom = -26;
      this.sun.shadow.camera.far = 80;
      this.sun.shadow.bias = -0.0015;
    }
    if (this.world) {
      this.scene.fog = new THREE.FogExp2(this.world.def.palette.fog, q.fog);
      if (this.world.hemi) this.world.hemi.intensity = 1.5;
      if (this.world.ambient) this.world.ambient.intensity = 0.75;
    }
    document.body.classList.toggle('left-handed', Boolean(this.save.settings.leftHanded));
    document.body.classList.toggle('big-hud', Boolean(this.save.settings.bigHud));
    document.body.classList.toggle('reduce-motion', Boolean(this.save.settings.reduceMotion));
    this.resize();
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
  }

  pickMode(mode) {
    this.ui.selection.mode = mode;
    this.ui.showCharacters();
  }

  showOnlineInfo() { this.ui.openOnline(); }

  /** After boot, return to a saved guest room or open an invite link. */
  async resumeOnlineSession() {
    if (!this.online) return;
    const saved = this.online._savedRoom?.();
    if (saved) {
      const res = await this.online.resumeRoom().catch(() => null);
      if (this.state !== 'menu') return;
      if (res?.ok) {
        if (res.status === 'lobby') {
          this.ui.openOnline();
          this.ui.toast(`Back in room ${res.room.code}. Waiting for the host.`, 'good');
        }
        return;
      }
    }
    if (this.online.inviteCode && this.state === 'menu') this.ui.openOnline();
  }

  dailyInfo() {
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
    return { date, mapId: MAPS[day % MAPS.length].id, survivorId: 'mara' };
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
    const diff = this.difficulty && this.difficulty.id !== 'standard' ? ` · ${this.difficulty.name}` : '';
    if (this.mode === 'monster') return `${this.scenario ? this.scenario.name : 'Hunt'} · ${this.aiSurvivors.filter((s) => s.alive).length} survivors left · ${Math.ceil(this.timer)}s`;
    if (this.endless) return `Endless · Night ${this.night} · ${this.phase === 'prep' ? 'Preparation' : 'Night'} · ${Math.ceil(this.timer)}s${diff}`;
    const extra = this.scenario ? ` · ${this.scenario.name}` : diff;
    return `Night ${this.night} of ${this.maxNights} · ${this.phase === 'prep' ? 'Preparation' : 'Night'} · ${Math.ceil(this.timer)}s${extra}`;
  }

  startMatch(opts) {
    this.input.reset();
    this.cleanup();
    this.mutator = null;
    this.mutations = [];
    this.pendingMutation = false;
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
    this.audio.preloadTrack('night');
    this.audio.preloadTrack('boss');
    this.ui.showScreen(null);
    this.ui.showHud(true);
    this.ui.clearHudState();
    this.ui.hideAllOverlays();

    // Endless Run uses all solo survivor rules, but has no final night.
    this.endless = opts.mode === 'endless';
    this.mode = this.endless ? 'solo' : (opts.mode || 'solo');
    this.raid = Boolean(opts.raid) && Boolean(this.save.data.raidLayout);
    if (this.raid) { this.mode = 'monster'; this.endless = false; }
    this.daily = opts.daily && !this.raid ? this.dailyInfo() : null;
    this.weekly = opts.weekly && !this.raid ? this.weeklyInfo() : null;
    if (this.weekly && !this.scenario) this.scenario = SCENARIOS.find((sc) => sc.id === this.weekly.scenarioId) || null;
    const diffId = opts.difficulty || this.save.settings.difficulty || 'standard';
    this.difficulty = DIFFICULTIES[diffId] || DIFFICULTIES.standard;
    // Daily runs, Weekly Haunt, Haunt List scenarios and monster hunts keep fixed balance.
    if (this.mode === 'monster' || this.daily || this.weekly || this.scenario) this.difficulty = DIFFICULTIES.standard;
    const mapId = this.raid ? this.save.data.raidLayout.mapId : this.daily ? this.daily.mapId : (this.scenario?.mapId || opts.mapId);
    // Wayne is solo/endless only. Other modes and co-op fall back to Mara.
    const requestedMode = this.raid ? 'monster' : (opts.mode === 'endless' ? 'endless' : (opts.mode || 'solo'));
    const requestedSurvivor = this.daily ? this.daily.survivorId : (this.scenario?.survivorId || opts.survivorId || 'mara');
    const coopRequest = Boolean(opts.coop) || Boolean(this.coopGuest);
    const survivorId = survivorAllowedInMode(requestedSurvivor, requestedMode, { coop: coopRequest }) ? requestedSurvivor : 'mara';
    this.mapDef = MAPS.find((m) => m.id === mapId) || MAPS[0];
    this.survivorDef = SURVIVORS.find((s) => s.id === survivorId) || SURVIVORS[0];
    this.monsterDef = MONSTERS.find((m) => m.id === (this.scenario?.monsterId || opts.monsterId)) || MONSTERS[0];
    this.save.select('map', this.mapDef.id);
    if (this.mode === 'monster') this.save.select('monster', this.monsterDef.id);
    else this.save.select('survivor', this.survivorDef.id);

    this.world = new World(this.mapDef, this.quality);
    this.scene.add(this.world.group);
    this.tempObjects.push(this.world.group);
    this.scene.fog = new THREE.FogExp2(this.mapDef.palette.fog, this.quality.fog);
    this.world.group.traverse((o) => {
      if (o.isMesh) o.receiveShadow = this.quality.shadows;
    });

    this.resources = { cash: 500, scrap: 100, power: 0, research: 0, gold: 0 };
    this.blood = 0;
    if (this.survivorDef.id === 'mara') this.addResource('cash', 50);
    if (this.scenario?.startResources) this.resources = { ...this.resources, ...this.scenario.startResources };
    for (const k of Object.keys(this.resources)) this.resources[k] = clamp(Number(this.resources[k]) || 0, 0, CURRENCY_CAP);
    this.monsters = [];
    this.aiSurvivors = [];
    this.structures = [];
    this.player = null;
    this.monsterPlayer = null;
    this.playerRoom = null;
    this.selectedStructure = null;
    this.pendingBuild = null;
    if (this.raid) this.restoreRaidLayout();
    this.night = 1;
    this.maxNights = this.scenario?.nights || this.mapDef.nights;
    this.phase = this.mode === 'monster' ? 'hunt' : 'prep';
    this.timer = this.mode === 'monster' ? (this.scenario?.timer || 420) : Math.round(MATCH_PREP[0] * this.difficulty.prep);
    this.phaseLen = this.timer;
    this.bannedBuilds = new Set(this.scenario?.banned || []);
    this.time = 0;
    this.darkUntil = 0;
    this.matchStats = newMatchStats();
    this.revealUntil = 0;
    this.respawnTimer = 0;
    this.cam.target.set(this.world.start.x, 1, this.world.start.z);

    this.coop = Boolean(opts.coop) && this.online.isHost && this.online.room?.status === 'playing' && this.mode === 'solo';
    this.lastCoopReward = null;
    if (this.mode === 'solo') {
      this.player = new Player(this, this.survivorDef, this.world.start);
      this.tempObjects.push(this.player.mesh);
      if (this.coop) {
        // Co-op fills to 9 survivors: with 2 real players, 7 AI survivors join.
        this.setupCoopPartners();
        const humans = 1 + (this.coopPlayers?.length || 0);
        this.spawnBots(Math.max(0, MAX_SURVIVORS - humans));
      } else {
        this.spawnBots(MAX_SURVIVORS - 1);
      }
    } else {
      const spawn = this.world.monsterSpawns[0] || this.world.start;
      this.monsterPlayer = new Monster(this, this.monsterDef, spawn, { playerControlled: true, night: 1 });
      // The player monster lives in the same list as AI monsters so turrets,
      // traps and survivor AI treat it with the same rules.
      this.monsters.push(this.monsterPlayer);
      this.tempObjects.push(this.monsterPlayer.mesh);
      this.spawnBots(HUNTER_MODE_AI_SURVIVORS);
    }

    if (this.mode === 'solo' && !this.save.data.tutorialDone) this.tutorial.start('survivor');
    else if (this.mode === 'monster' && !this.save.data.monsterGuideDone) this.tutorial.start('monster');
    if (this.weekly) this.ui.toast(`Weekly Haunt ${this.weekly.week}: ${this.scenario.name}. New challenge every Monday (UTC).`, 'good');
    else if (this.daily) this.ui.toast(`Daily Run ${this.daily.date}. Same map for everyone today.`, 'good');
    this.ui.setMode(this.mode);
    this.ui.setAbilities(this.mode === 'monster' ? this.monsterAbilities() : null);
    this.ui.initMinimap(this.world);
    this.ui.showHud(true);
    this.audio.play('click');
    this.state = 'playing';
    this.paused = false;
    this.ui.toast(this.scenario
      ? `${this.scenario.name}. ${this.scenario.desc}`
      : this.mode === 'monster'
        ? 'Hunt them all. Break the doors. They are afraid of you.'
        : this.endless
          ? 'Endless Run. Build, sleep and survive. There is no final dawn.'
          : 'Find an empty bedroom and press USE to claim it.', this.mode === 'monster' ? 'bad' : 'good');
    this.audio.setTension(this.mode === 'monster' ? 0.8 : 0.1);
    this.matchOpts = opts;
    const matchGen = this._matchGen;
    const board = this.daily ? 'daily' : (this.mode === 'solo' && this.endless ? 'endless' : null);
    if (board && !this.coopGuest) {
      this._startRunToken({
        board, mode: this.mode, mapId: this.mapDef.id,
        survivorId: this.survivorDef.id, monsterId: this.monsterDef?.id || null
      }, matchGen);
    }
    this.telemetry?.track('run_start', {
      mode: this.daily ? 'daily' : this.endless ? 'endless' : this.mode,
      mapId: this.mapDef.id, survivorId: this.survivorDef.id
    });
    if (this.coop) this.online.publishState(buildCoopSnapshot(this)).catch(() => {});
    else if (opts.coop && this.online.isHost) this.ui.toast(`Live link on · room ${this.online.room.code}. Guests can watch and send pings.`, 'good');
    this.save.addStat('matches');
    this.save.save();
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

  /** Host applies a discrete guest action to the shared dorm, for that guest's survivor. */
  applyCoopCommand(payload, ev) {
    if (!this.coopPlayers?.length || this.mode !== 'solo' || this.state !== 'playing') return;
    const cmd = payload && typeof payload === 'object' ? payload : {};
    const act = String(cmd.act || '');
    const p = this._coopPartnerFor(ev);
    if (!p) return;
    if (act === 'interact') { this.coopInteract(p); return; }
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
      this.buildAt(slot, kind);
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

  /** A guest survivor uses doors, scrap, beds and rooms just like the host player. */
  coopInteract(p = this.coopPlayers?.[0]) {
    if (!p?.alive) return;
    if (p.sleeping) { p.wake(); this.ui.toast(`${p.name} gets up.`); return; }
    if (p.hidden) { p.toggleHide(); return; }
    const scrap = this.world.scrap.find((s) => !s.taken && dist(s.x, s.z, p.x, p.z) < 2.1);
    if (scrap) {
      const bonus = p.def.role === 'Scavenger' ? 1.25 : 1;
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
      this.ui.toast(`${p.name}: nothing to use here.`, '');
      return;
    }
    if (room && room.owner) {
      this.ui.toast(`${p.name}: this room belongs to another survivor.`, '');
      return;
    }
    this.ui.toast(`${p.name}: find a bedroom and press USE inside it.`, '');
  }

  updateCoopPartners(dt) {
    for (const p of this.coopPlayers || []) {
      const inp = p.coopInput;
      if (inp && this.time - inp.at > 1.5) { inp.x = 0; inp.z = 0; }
      if (p.alive) p.update(dt, { x: inp?.x || 0, z: inp?.z || 0, sprint: Boolean(inp?.sprint) });
      else p.char.update(dt);
      if (p.downIn > 0) {
        p.downIn -= dt;
        if (p.downIn <= 0) this.respawnCoopGuest(p);
      }
    }
  }

  onCoopGuestDown(who) {
    if (!who || who._downHandled) return;
    who._downHandled = true;
    who.downIn = 4;
    this.caption(`${who.name} is down`);
    this.ui.toast(`${who.name} is down. Back on their feet in 4 s.`, 'bad');
  }

  respawnCoopGuest(p = this.coopPlayers?.[0]) {
    if (!p) return;
    const base = this.player?.alive ? this.player : { x: this.world.start.x, z: this.world.start.z };
    const spawn = this.world.nearestOpen(base.x + 1.2, base.z + 0.6);
    p.alive = true;
    p.hp = p.maxHp;
    p.sleeping = false;
    p.hidden = false;
    p.invuln = 1.2;
    p.x = spawn.x;
    p.z = spawn.z;
    p.mesh.position.set(spawn.x, 0, spawn.z);
    p.char.setAnim('idle');
    p._downHandled = false;
    p._deathHandled = false;
    this.ui.toast(`${p.name} is back up.`, 'good');
  }

  /** Guest side: the host started the match; enter the shared dorm. */
  startCoopGuest(state) {
    if (this.coopGuest || this.online?.isHost) return;
    this.cleanup();
    this.coopGuest = true;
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
    if (this.coopGuest) {
      if (status === 'closed') {
        const notice = this.online.notice || 'The host closed the room.';
        this.quitMatch(true);
        this.online.notice = notice;
        this.ui.openOnline();
        return;
      }
      if (this.guestView && state && state.v >= 2) {
        if (state.ended) this.endCoopGuest(state);
        else if (this.state === 'playing') this.guestView.apply(state);
      } else if (status === 'ended' || status === 'lobby') {
        this.endCoopGuest(state || {});
      }
      return;
    }
    if (status === 'live' && state && state.v >= 2 && this.state === 'menu') {
      // Wait for a drop-in guest's own row in a v3 snapshot so they pick the right survivor.
      const guests = Array.isArray(state.guests) ? state.guests : state.guest ? [state.guest] : [];
      const myId = this.online.you?.id || '';
      if (state.v >= 3 && myId && !guests.some((g) => g.id === myId)) return;
      this.startCoopGuest(state);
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
      const echoGain = echoes || Math.round(xp * 0.25);
      s.addEchoes(echoGain);
      s.addStat('matches');
      s.addStat(win ? 'wins' : 'losses');
      s.addStat('nights', nights);
      if (Number.isFinite(Number(state.elapsed))) s.addStat('playSeconds', Math.max(0, Math.round(Number(state.elapsed))));
      s.stats.bestNight = Math.max(s.stats.bestNight || 0, nights);
      if (isEndless) s.stats.bestEndless = Math.max(s.stats.bestEndless || 0, nights);
      const newAch = [];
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
      rewards.push(`+${xp} XP`, `+${echoGain} echoes`, 'Co-op rewards saved on your device');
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
      if (saved.expanded) this.expandRoom(room, true);
      for (const st of saved.structures || []) {
        const slot = room.slots[st.slot];
        if (!slot || slot.structure) continue;
        const s = new Structure(this, room, st.kind, slot, st.level || 1);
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
    this.aiSurvivors = [];
    this.player = null;
    this.monsterPlayer = null;
    this.playerRoom = null;
    this.selectedStructure = null;
    this.endless = false;
    this.raid = false;
    this.daily = null;
    this.weekly = null;
    this.runToken = null;
    this._matchGen = (this._matchGen || 0) + 1;
    this.scenario = null;
    this.bannedBuilds = new Set();
    this.pendingMutation = false;
    this.mutator = null;
    if (this.guestView) { this.guestView.stop(); this.guestView = null; }
    this.coopGuest = false;
    this.coop = false;
    this.coopPlayers = [];
    this.lastCoopReward = null;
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
    if (paused) { this.audio.suspend(); this.audio.pauseMusic(); }
    else { this.audio.resumeCtx(); this.audio.resumeMusic(); }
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
    if (action === 'fullscreen') { this.toggleFullscreen(); return; }
    if (this.state !== 'playing') return;
    if (action === 'pause') {
      if (this.pendingMutation) { this.closeMutation(); return; }
      if (this.arrangeMode) { this.stopArrange(); return; }
      this.setPaused(!this.paused);
      return;
    }
    if (action === 'doneArrange') { this.stopArrange(); return; }
    if (this.paused) return;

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
      default:
        if (action.startsWith('ability:')) {
          const idx = Number(action.split(':')[1]);
          const name = this.monsterAbilities()[idx];
          if (name) this.useMonsterAbility(name);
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
  /** Blood for the player monster. Doors and equipment give some; survivors give a lot. */
  addBlood(amount, loud = true) {
    if (this.mode !== 'monster' || !amount) return 0;
    const gain = Math.max(0, Math.round(amount));
    if (!gain) return 0;
    this.blood = (this.blood || 0) + gain;
    this.matchStats.blood = (this.matchStats.blood || 0) + gain;
    if (loud) this.ui.toast(`+${gain} blood`, 'good');
    return gain;
  }

  /** Called when a structure is destroyed. Smashing it as the player monster gives blood. */
  onStructureDestroyed(struct, attacker = null) {
    if (this.mode !== 'monster' || !attacker) return;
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
    const p = this.player;
    if (!p || !p.alive) return;
    if (p.sleeping) { p.wake(); this.ui.toast('You get up.'); return; }
    if (p.hidden) { p.toggleHide(); return; }

    // scrap first
    const scrap = this.world.scrap.find((s) => !s.taken && dist(s.x, s.z, p.x, p.z) < 2.1);
    if (scrap) {
      const bonus = p.def.role === 'Scavenger' ? 1.25 : 1;
      const amount = Math.round(scrap.amount * bonus);
      this.addResource('scrap', amount);
      scrap.taken = true;
      scrap.mesh.visible = false;
      this.matchStats.scraps++;
      this.save.addStat('scraps');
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
        this.repairDoor();
        return;
      }
      this.ui.toast('Nothing to use here. Build something with B.');
      return;
    }
    if (room && room.owner && room.owner !== 'player') {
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
    if (this.survivorDef?.id === id || this.player?.def?.id === id) return true;
    return Boolean((this.coopPlayers || []).some((p) => p.def?.id === id));
  }

  /** Shawn doubles every resource gain. */
  resourceGainMult(key) {
    if (!this.hasPlayerSurvivor('shawn')) return 1;
    return ['cash', 'scrap', 'power', 'gold', 'research'].includes(key) ? SHAWN.resourceMult : 1;
  }

  /** Tiff doubles all damage from the player's side in the shared room. */
  playerDamageMult(room = null) {
    if (!this.hasPlayerSurvivor('tiff')) return 1;
    if (room && this.playerRoom && room !== this.playerRoom) return 1;
    return TIFF.damageMult;
  }

  /** Add to a shared resource and keep it between 0 and 999t. */
  addResource(key, amount) {
    if (!this.resources) return;
    let gain = Number(amount) || 0;
    if (gain > 0) gain *= (this.resourceGainMult?.(key) ?? 1);
    const cur = Number(this.resources[key]) || 0;
    this.resources[key] = clamp(cur + gain, 0, CURRENCY_CAP);
  }

  canAfford(cost) {
    return this.resources.cash >= (cost.cash || 0)
      && this.resources.scrap >= (cost.scrap || 0)
      && this.resources.power >= (cost.power || 0)
      && (this.resources.gold || 0) >= (cost.gold || 0);
  }

  spend(cost) {
    if (!this.canAfford(cost)) {
      const need = [];
      if ((cost.cash || 0) > this.resources.cash) need.push(`${Math.ceil((cost.cash || 0) - this.resources.cash)} more cash`);
      if ((cost.scrap || 0) > this.resources.scrap) need.push(`${Math.ceil((cost.scrap || 0) - this.resources.scrap)} more scrap`);
      if ((cost.power || 0) > this.resources.power) need.push(`${Math.ceil((cost.power || 0) - this.resources.power)} more electric`);
      if ((cost.gold || 0) > (this.resources.gold || 0)) need.push(`${Math.ceil((cost.gold || 0) - (this.resources.gold || 0))} more gold`);
      this.ui.toast(`Need ${need.join(' and ')}.`, 'bad');
      return false;
    }
    this.resources.cash -= cost.cash || 0;
    this.resources.scrap -= cost.scrap || 0;
    this.resources.power -= cost.power || 0;
    if (this.resources.gold !== undefined) this.resources.gold -= cost.gold || 0;
    return true;
  }

  usePower(amount) {
    if (this.resources.power < amount) return false;
    this.resources.power -= amount;
    return true;
  }

  clearErrors() {
    clearErrors();
    this.errorCount = 0;
    this.ui.toast('Error log cleared.');
  }

  /** Structures the current survivor can build (banned and Wayne-only rules). */
  canBuildKind(kind) {
    const def = STRUCTURES[kind];
    if (!def) return false;
    if (this.bannedBuilds?.has(kind)) return false;
    if (def.onlyFor && def.onlyFor !== this.survivorDef?.id) return false;
    return true;
  }

  chooseBuild(kind) {
    if (!this.playerRoom) return;
    if (this.bannedBuilds.has(kind)) {
      this.ui.toast(`${STRUCTURES[kind].name} is banned in this challenge.`, 'bad');
      return;
    }
    if (!this.canBuildKind(kind)) {
      this.ui.toast(`${STRUCTURES[kind].name} is not available to this survivor.`, 'bad');
      return;
    }
    this.pendingBuild = kind;
    this.ui.markBuildSelected(kind);
    this.ui.buildPanel.classList.add('hidden');
    this.showBuildMarkers();
    this.rangePreviewSlot = null;
    if (kind === 'turret' || kind === 'missile' || kind === 'impaler') {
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
    if (kind !== 'turret' && kind !== 'missile' && kind !== 'impaler') return;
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
          if (struct.kind === 'turret' || struct.kind === 'missile' || struct.kind === 'impaler') {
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
      this.coopCommand('build', { kind, slot: idx });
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
    if (def.onlyFor && def.onlyFor !== this.survivorDef?.id) return null;
    if (payer === 'player' && room.owner !== 'player') return null;
    if (kind === 'expand' && room.expanded) {
      if (payer === 'player') this.ui.toast('This room is already expanded.', 'bad');
      return null;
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
    if (room === this.playerRoom && kind === 'generator') this.matchStats.playerGenerator = true;
    this.save.addStat('built');
    this.emitNoise(slot.x, slot.z, 12, 'building');
    if (payer !== 'player') this.effects.spawnBurst(slot.x, 0.4, slot.z, '#c9a86a', 5, 1.2);
    return s;
  }

  buildForBot(bot, room, kind) {
    const slot = room.slots.find((s) => !s.structure);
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
    if (!room || room.owner) return false;
    const isPlayer = actor === 'player';
    room.owner = isPlayer ? 'player' : 'bot';
    room.ownerIsPlayer = isPlayer;
    room.ai = isPlayer ? null : actor;
    if (isPlayer) this.tutorial?.event('claim');
    if (isPlayer && this.survivorDef?.id === 'ellis') room.door.bonus = 1.1;
    if (isPlayer && this.survivorDef?.id === 'wayne') {
      room.door.diamond = true;
      room.door.visualLevel = 0;
    }
    if (isPlayer && this.hasPlayerSurvivor('jess')) {
      room.door.shieldMax = JESS.shieldHp;
      room.door.shieldHp = JESS.shieldHp;
    }
    this.world.refreshDoor(room);
    room.door.hp = room.door.maxHp;
    this.audio.play('cash');
    this.effects.spawnBurst(room.center.x, 1.2, room.center.z, '#e8a743', 12, 2);
    if (isPlayer) {
      this.playerRoom = room;
      if (this.player) this.player.room = room;
      for (const cp of this.coopPlayers || []) cp.room = room;
      this.ui.toast(`${room.name} is yours. Build a bed, then sleep for cash.`, 'good');
      if (openPanel) this.ui.openBuild(room, null);
    } else {
      this.ui.toast(`${actor.name} claimed ${room.name}.`, '');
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

  repairDoor() {
    if (this.coopGuest) { this.coopCommand('repairDoor'); return; }
    const room = this.playerRoom;
    if (!room) return;
    if (room.door.diamond) { this.ui.toast('The Diamond Door cannot break.'); return; }
    const missing = room.door.broken ? room.door.maxHp : room.door.maxHp - room.door.hp;
    if (missing < 1) { this.ui.toast('The door is unharmed.'); return; }
    const cost = { scrap: Math.max(4, Math.ceil(missing * 0.06)) };
    if (!this.spend(cost)) return;
    this.world.repairDoor(room, missing);
    this.audio.play('repair');
    this.matchStats.repairs++;
    this.save.addStat('repairs');
    this.checkRepairAchievement();
    this.ui.toast(room.door.broken ? 'Door rebuilt.' : 'Door repaired.', 'good');
  }

  repairDoorForBot(bot, room) {
    const missing = room.door.maxHp - room.door.hp;
    if (missing < 1) return;
    const cost = { scrap: Math.max(3, Math.ceil(missing * 0.05)) };
    if (!bot.spend(cost)) return;
    this.world.repairDoor(room, missing);
    this.effects.spawnBurst(room.door.x, 1.2, room.door.z, '#c9a86a', 5, 1.4);
  }

  upgradeSelected() {
    if (this.coopGuest) {
      const s = this.selectedStructure;
      const idx = s && this.playerRoom ? this.playerRoom.slots.indexOf(s.slot) : -1;
      if (idx >= 0) this.coopCommand('upgrade', { slot: idx });
      return;
    }
    const s = this.selectedStructure;
    if (!s || s.dead) return;
    const cost = s.upgradeCost;
    if (!cost) return;
    if (!s.built) { this.ui.toast('Wait until it is built.', 'bad'); return; }
    if (!this.spend(cost)) return;
    if (!s.upgrade()) return;
    this.audio.play('build');
    if (s.level >= 5 && !this.save.data.achievements.upgrader) {
      const a = this.save.achievement('upgrader');
      if (a) this.ui.toast(`Achievement: ${a.name}`, 'good');
    }
    this.ui.refreshStructure();
    if (s === this.selectedStructure && (s.kind === 'turret' || s.kind === 'missile' || s.kind === 'impaler')) {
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
    const parts = [];
    const paid = {
      cash: (refund.cash || 0) * this.resourceGainMult('cash'),
      scrap: (refund.scrap || 0) * this.resourceGainMult('scrap'),
      power: (refund.power || 0) * this.resourceGainMult('power')
    };
    if (paid.cash) parts.push(`+${paid.cash} cash`);
    if (paid.scrap) parts.push(`+${paid.scrap} scrap`);
    if (paid.power) parts.push(`+${paid.power} electric`);
    this.ui.toast(`Salvaged ${parts.join(', ')}.`, 'good');
    this.closeStructure();
  }

  closeStructure() { this.hideRangeCircle(); this.ui.closeStructure(); }

  checkRepairAchievement() {
    if ((this.save.stats.repairs || 0) >= 10 && !this.save.data.achievements.repair) {
      const a = this.save.achievement('repair');
      if (a) this.ui.toast(`Achievement: ${a.name}`, 'good');
    }
  }

  /* ============================== systems ============================== */
  allSurvivors() {
    const list = [];
    if (this.player?.alive) list.push(this.player);
    for (const cp of this.coopPlayers || []) if (cp.alive) list.push(cp);
    for (const b of this.aiSurvivors) if (b.alive) list.push(b);
    return list;
  }

  emitNoise(x, z, radius, type = 'noise') {
    if (this.coopGuest) return;
    this.lastNoise = { x, z, radius, type };
    for (const m of this.monsters) {
      if (m.alive && !m.isPlayer) m.hear(x, z, radius);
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

  resolvePlayerAttack(p = this.player) {
    if (this.coopGuest || !p) return;
    this.audio.play('hit', { volume: 0.7 });
    this.emitNoise(p.x, p.z, 12, 'combat');
    let hit = false;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const d = dist(p.x, p.z, m.x, m.z);
      if (d > 2.4) continue;
      const ang = Math.atan2(m.x - p.x, m.z - p.z);
      let diff = Math.abs(((ang - p.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > 1.3) continue;
      const dmg = (14 + (p.def.role === 'Fighter' ? 8 : 0)) * (p.damageMult || 1);
      m.takeDamage(dmg, p === this.player ? 'player' : 'coop', { x: p.x, z: p.z });
      hit = true;
      this.effects.tracer(p.x, 1.2, p.z, m.x, 1.3, m.z, '#f2ede3');
    }
    if (!hit) this.effects.spawnBurst(p.x + Math.sin(p.facing) * 1.2, 1.1, p.z + Math.cos(p.facing) * 1.2, '#9a948a', 3, 0.9);
  }

  damagePlayer(amount, source) {
    if (!this.player?.alive) return;
    this.player.takeDamage(amount, source);
    if (this.save.settings.haptics) navigator.vibrate?.(35);
    this.caption('You take damage');
  }

  shake(amount) {
    if (this.save.settings.reduceMotion) return;
    this.shakeAmt = Math.min(1, this.shakeAmt + amount);
  }

  onDoorBroken(room, monster) {
    this.caption(`Door broken: ${room?.name || 'a room'}`);
    if (this.mode === 'monster' && monster && (monster.isPlayer || monster.cloneOwner?.isPlayer)) {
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

  onSurvivorDied(who) {
    if (who._deathHandled) return;
    who._deathHandled = true;
    if (who.isPlayer) {
      if (who.coopPartner || (this.coopPlayers || []).includes(who)) this.onCoopGuestDown(who);
      else this.onPlayerDied(who);
      return;
    }
    this.ui.toast(`${who.name} has been killed.`, 'bad');
    this.caption(`${who.name} is dead`);
    if (this.mode === 'monster' && this.monsterPlayer) {
      this.tutorial?.event('kill');
      const gain = this.addBlood(BLOOD_REWARD.survivor, false);
      if (gain) this.ui.toast(`+${gain} blood! A survivor is dead.`, 'good');
    }
    this.audio.play('scream', { volume: 0.6 });
    if (this.mode === 'monster') {
      this.matchStats.survivorKills++;
      if (this.aiSurvivors.every((s) => !s.alive)) {
        this.endMatch(true, 'Every survivor in the dorm is dead.');
      }
    }
  }

  onPlayerDied(who = this.player) {
    if (this.state !== 'playing') return;
    if (who && who !== this.player && (who.coopPartner || (this.coopPlayers || []).includes(who))) { this.onCoopGuestDown(who); return; }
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
    this.caption(`${monster?.name || 'A monster'} is destroyed`);
    this.matchStats.kills++;
    this.save.addStat('kills');
    if (this.mode === 'solo') {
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
    const dt = Math.min(dtRaw, 0.05);
    this.fps = lerp(this.fps, dtRaw > 0 ? 1 / dtRaw : 60, 0.05);
    // Adaptive resolution: lower the pixel ratio when the device struggles.
    this._perfTimer = (this._perfTimer || 0) + dtRaw;
    if (this.state === 'playing' && this._perfTimer > 3) {
      this._perfTimer = 0;
      const cap = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio);
      const cur = this.renderer.getPixelRatio();
      if (this.fps < 27 && cur > 1.01) this.renderer.setPixelRatio(Math.max(1, cur - 0.15));
      else if (this.fps > 55 && cur < cap - 0.01) this.renderer.setPixelRatio(Math.min(cap, cur + 0.1));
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
    this.renderer.render(this.scene, this.camera);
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
    this.time += dt;
    if (this.coop && this.mode === 'solo' && this.state === 'playing') this.syncCoopDropIns();
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.6);
    // First-run grace: the prep timer waits while a new survivor reads the guide.
    if (!this.tutorial?.holdPrep?.()) this.timer = Math.max(0, this.timer - dt);

    // ---- phase timers ----
    if (this.mode === 'solo') {
      if (this.phase === 'prep' && this.timer <= 0) this.startNight();
      else if (this.phase === 'night' && this.timer <= 0) this.endNight();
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
      this.collectSleepIncome(dt);
      if (this.coopPlayers?.length) this.updateCoopPartners(dt);
    }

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
    for (const m of this.monsters) {
      if (!m.alive) continue;
      if (m.isPlayer) { m.update(dt); continue; }
      const far = actor && dist(m.x, m.z, actor.x, actor.z) > 28;
      if (far && this._aiFrame) continue;
      m.update(dt);
    }

    // ---- structures ----
    for (const s of [...this.structures]) s.update(dt);

    // ---- world & effects ----
    this.world.update(dt, actor || this.cam.target);
    this.effects.update(dt);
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
    const tension = this.mode === 'monster' ? 0.8 : this.nightTension();
    this.audio.setTension(tension);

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
      if (this._cashTick > 2) { this._cashTick = 0; this.audio.play('cash', { volume: 0.5 }); }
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
    const base = this.quality.fog;
    if (this.scene.fog) this.scene.fog.density = base * (dark ? 2.7 : mut === 'fog' ? 2.4 : 1);
    const hemiBase = mut === 'blackout' ? 0.18 : 1.5;
    const ambientBase = mut === 'blackout' ? 0.1 : 0.75;
    if (this.world?.hemi) this.world.hemi.intensity = dark ? 0.4 : hemiBase;
    if (this.world?.ambient) this.world.ambient.intensity = dark ? 0.15 : ambientBase;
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
    if (this.mode !== 'solo') {
      this.ui.prompt(null);
      const tip = this.mode === 'monster' ? this.tutorial?.hint?.() : null;
      this.ui.setHint(tip || '');
      return;
    }
    if (!p?.alive || this.paused) { this.ui.prompt(null); return; }
    // The hint line always says what to do next, even while a USE prompt is shown.
    if (p.sleeping) {
      this.ui.setHint('Cash is still ticking. Stand up with USE if danger comes.');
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
    const scrap = this.world.scrap.find((s) => !s.taken && dist(s.x, s.z, p.x, p.z) < 2.1);
    if (scrap) { this.ui.prompt('Collect scrap', 'E'); return; }
    const room = this.world.roomAt(p.x, p.z);
    if (room && !room.owner) {
      const trait = room.trait && room.trait !== 'normal' ? ` · ${ROOM_TRAITS[room.trait].name}` : '';
      this.ui.prompt(`Claim ${room.name}${trait}`, 'E');
      return;
    }
    if (room && room.owner === 'player') {
      const bed = room.structures.find((s) => s.kind === 'bed' && s.built && !s.dead);
      if (bed && dist(bed.slot.x, bed.slot.z, p.x, p.z) < 2.4) { this.ui.prompt('Sleep — earn cash', 'E'); return; }
      if (dist(room.door.x, room.door.z, p.x, p.z) < 2.6 && room.door.hp < room.door.maxHp) {
        this.ui.prompt('Repair door', 'E');
        return;
      }
      if (!room.structures.some((s) => s.kind === 'bed')) { this.ui.prompt('Press B to build a bed', 'B'); return; }
    }
    if (room && room.owner && room.owner !== 'player') {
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
    const powerRate = generators.reduce((a, s) => a + s.generatorPowerAt(), 0) * theo;
    const usesPower = built.some((s) => ['turret', 'missile', 'electricTrap', 'camera', 'repairStation', 'medStation'].includes(s.kind));
    const hasDefense = built.some((s) => ['turret', 'missile', 'barricade', 'electricTrap', 'slowTrap', 'alarm'].includes(s.kind));
    const ores = ['copperOre', 'silverOre', 'goldOre', 'crystalOre'];
    if (this.phase === 'prep') {
      if (usesPower && powerRate <= 0) {
        const gc = STRUCTURES.generator.cost;
        return this.resources.cash >= gc.cash
          ? 'Your defenses need electric. Open BUILD (B) and build a Generator.'
          : `Save ${gc.cash} cash for a Generator (B). Turrets need electric.`;
      }
      if (!hasDefense) return 'Open BUILD (B) and add a gun turret or barricade before nightfall';
      const owned = ores.some(has);
      const affordableOre = ores.find((k) => !this.bannedBuilds.has(k) && this.resources.power >= STRUCTURES[k].cost.power);
      if (!owned && affordableOre) {
        return `You have ${Math.floor(this.resources.power)} electric. Build ${STRUCTURES[affordableOre].name} (B) to turn electric into cash.`;
      }
      const nextOre = ores.find((k) => !this.bannedBuilds.has(k) && !has(k));
      if (powerRate > 0 && nextOre && this.timer > 12) {
        return `Ores cost electric: ${STRUCTURES[nextOre].name} needs ${STRUCTURES[nextOre].cost.power}. You have ${Math.floor(this.resources.power)}.`;
      }
      if (!powerRate && !usesPower && this.timer > 20) return 'Generators make +8 electric/s and +0.5 scrap/s. Build one (B) for turrets and ores';
      if (this.timer > 25) return 'Stand at your bed and press USE to sleep for cash';
      return `Night falls in ${Math.ceil(this.timer)} s. Hold your door.`;
    }
    if (usesPower && powerRate <= 0) return 'Your defenses have no electric. Build a Generator (B).';
    if (room.door.hp < room.door.maxHp) return 'Your door is damaged. Press REPAIR or USE at the door';
    return `Survive until dawn: ${Math.ceil(this.timer)} s`;
  }

  onStructureBuilt(struct) {
    this.tutorial?.event('build');
    if (struct.def.kind === 'defense' || struct.def.doorArmor) this.tutorial?.event('defend');
    if (struct.kind === 'expand') this.expandRoom(struct.room);
  }

  /** Expansion Gear: open the room's outer bay (twice the floor) and add 2× clean build spots. */
  expandRoom(room, silent = false) {
    if (!room || room.expanded) return 0;
    const base = room.slots.length;
    if (!this.world?.expandRoomGeometry(room)) return 0;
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
    // The minimap grid and room outline changed; rebuild its cached base.
    this.ui.initMinimap?.(this.world);
    if (!silent) {
      this.effects.spawnBurst(room.center.x, 1.2, room.center.z, '#8fd6ff', 26, 4);
      this.audio.play('build');
      this.ui.toast(`Room expanded: twice the floor and ${slots.length} build spots (was ${base}).`, 'good');
      if (this.pendingBuild) this.showBuildMarkers();
    }
    return slots.length - base;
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
      if (this.world.ambient) this.world.ambient.intensity = 0.1;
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
      if (this.world.hemi) this.world.hemi.intensity = 1.5;
      if (this.world.ambient) this.world.ambient.intensity = 0.75;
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
    if (this.mode !== 'monster' || !this.monsterPlayer?.alive) return;
    const offers = this.mutationOffers();
    if (!offers.length) { this.ui.toast('You own every mutation.', ''); return; }
    this.pendingMutation = true;
    this.paused = true;
    this.ui.showMutation(offers, (id) => this.chooseMutation(id), { blood: Math.floor(this.blood || 0) });
  }

  closeMutation() {
    if (!this.pendingMutation) return;
    this.pendingMutation = false;
    this.paused = false;
    this.ui.hideMutation();
    this.ui.setAbilities(this.monsterAbilities());
    this.audio.play('click');
  }

  chooseMutation(id) {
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
    const actor = this.actor();
    if (!actor) return;
    const isMonsterMode = this.mode === 'monster';
    const monstersShown = this.monsters.filter((m) => {
      if (!m.alive) return false;
      if (isMonsterMode) return false;
      if (m.revealedUntil > this.time) return true;
      const d = dist(m.x, m.z, actor.x, actor.z);
      return d < 16 && this.world.lineOfSight(actor.x, actor.z, m.x, m.z);
    }).map((m) => ({ x: m.x, z: m.z, alive: m.alive, show: true }));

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

    const boss = this.monsters.find((m) => m.alive && m.def.id === 'nightmare' && !m.isClone);
    let threat = 'All quiet';
    let danger = false;
    if (isMonsterMode) {
      const alive = this.aiSurvivors.filter((s) => s.alive).length;
      const mins = Math.floor(this.timer / 60);
      const secs = Math.ceil(this.timer % 60);
      threat = `${alive} survivors left · ${mins}:${String(secs).padStart(2, '0')}`;
      danger = this.monsterPlayer?.hp < this.monsterPlayer?.maxHp * 0.35;
    } else if (this.phase === 'prep') {
      threat = this.night > 1 ? `${this.night - 1} night${this.night - 1 > 1 ? 's' : ''} survived` : 'All quiet';
    } else {
      let near = 1e9;
      for (const m of this.monsters) if (m.alive) near = Math.min(near, dist(m.x, m.z, actor.x, actor.z));
      if (actor.room && actor.room.door.hp < actor.room.door.maxHp * 0.5) { threat = 'Door under attack'; danger = true; }
      else if (near < 9) { threat = 'Something is close'; danger = true; }
      else if (near < 22) { threat = 'Hunting the halls'; }
      else threat = 'Distant movement';
    }

    const room = this.playerRoom;
    const phaseLabel = isMonsterMode ? 'HUNT' : this.phase === 'prep' ? 'PREPARATION' : 'NIGHTFALL';

    this.ui.updateHud({
      mode: this.mode,
      hp: actor.hp,
      maxHp: actor.maxHp,
      stamina: clamp(actor.stamina / (actor.maxStamina || 100), 0, 1),
      cash: this.resources?.cash || 0,
      scrap: this.resources?.scrap || 0,
      power: this.resources?.power || 0,
      research: this.resources?.research || 0,
      gold: this.resources?.gold || 0,
      blood: Math.floor(this.blood || 0),
      night: this.night,
      maxNights: this.maxNights,
      endless: this.endless,
      mutator: this.mutator?.name || '',
      phaseLabel,
      phasePct: 1 - clamp(this.timer / (this.phaseLen || 1), 0, 1),
      threat,
      threatDanger: danger,
      room,
      door: room ? room.door : null,
      boss: boss ? { name: boss.name, hp: (boss.hp / boss.maxHp) * 100 } : null,
      bots: botsShown,
      monsters: monstersShown,
      actorX: actor.x,
      actorZ: actor.z,
      time: this.time,
      dt,
      fps: Math.round(this.fps),
      hint: this.ui.lastHud.hint
    });

    if (this.mode === 'solo' && this.phase === 'night' && room) {
      const dangerNear = this.monsters.some((m) => m.alive && dist(m.x, m.z, room.door.x, room.door.z) < 8);
      this.ui.warning(dangerNear || room.door.hp < room.door.maxHp * 0.35,
        room.door.hp < room.door.maxHp * 0.35 ? 'YOUR DOOR IS FAILING' : 'SOMETHING IS AT YOUR DOOR');
    } else {
      this.ui.warning(false);
    }
    this.audio.duckMusic(Boolean(this.mode === 'solo' && this.phase === 'night' && room && this.monsters.some((m) => m.alive && dist(m.x, m.z, room.door.x, room.door.z) < 8)));
  }

  updateCamera(dt) {
    const actor = this.actor();
    if (actor) {
      this.cam.target.x = lerp(this.cam.target.x, actor.x, damp(7, dt));
      this.cam.target.z = lerp(this.cam.target.z, actor.z, damp(7, dt));
    }
    const cp = Math.cos(this.cam.pitch);
    const x = this.cam.target.x + Math.sin(this.cam.yaw) * this.cam.dist * cp;
    const z = this.cam.target.z + Math.cos(this.cam.yaw) * this.cam.dist * cp;
    const y = this.cam.target.y + Math.sin(this.cam.pitch) * this.cam.dist;
    const shake = this.save.settings.reduceMotion ? 0 : this.shakeAmt;
    this.camera.position.set(
      x + (Math.random() - 0.5) * shake * 0.9,
      y + (Math.random() - 0.5) * shake * 0.5,
      z + (Math.random() - 0.5) * shake * 0.9
    );
    this.camera.lookAt(this.cam.target.x, 1.2, this.cam.target.z);
    this.sun.position.set(this.cam.target.x + 14, 24, this.cam.target.z + 10);
    this.sun.target.position.set(this.cam.target.x, 0, this.cam.target.z);
    this.sun.target.updateMatrixWorld();
  }

  /* ============================== phases ============================== */
  startNight() {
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
    const pool = this.mapDef.monsterPool;
    // Director: read how the player is doing and adjust the next wave.
    const doorRatio = this.playerRoom ? this.playerRoom.door.hp / this.playerRoom.door.maxHp : 1;
    const hpRatio = this.player ? this.player.hp / this.player.maxHp : 1;
    const botsAlive = this.aiSurvivors.filter((s) => s.alive).length;
    this.pressure = clamp(0.45 + (1 - doorRatio) * 0.35 + (1 - hpRatio) * 0.2 - Math.max(0, botsAlive - 2) * 0.04, 0, 1.1);
    const hpMult = (0.88 + this.pressure * 0.24) * (this.mutator?.id === 'horde' ? 0.75 : 1) * this.difficulty.hp;
    const speedMult = this.mutator?.id === 'rush' ? 1.25 : 1;
    const damageMult = this.difficulty.damage;
    const bossNight = this.endless ? this.night >= 5 && this.night % 5 === 0 : false;
    const nonBoss = [...new Set(pool.filter((id) => id !== 'nightmare'))];
    const mix = nonBoss.length ? nonBoss : pool;
    let count = Math.min(this.endless ? 4 : 3, 1 + Math.floor((this.night - 1) / 2));
    if (!this.endless && this.pressure < 0.4) count = Math.max(1, count - 1);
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
      const m = new Monster(this, def, spawn, { night: this.night, hpMult, speedMult, damageMult, power: this.hunterPower() });
      this.monsters.push(m);
      this.tempObjects.push(m.mesh);
      this.effects.spawnBurst(spawn.x, 1, spawn.z, def.colors.glow, 16, 3);
      m.mesh.traverse((o) => { if (o.isMesh) o.castShadow = this.quality.shadows; });
    }
    const names = this.monsters.filter((m) => m.alive).map((m) => m.name);
    this.ui.toast(`${names.join(', ')} ${names.length > 1 ? 'are' : 'is'} awake.`, 'bad');
  }

  endNight() {
    this.nightSurvived = true;
    this.clearMutator();
    this.tutorial?.event('survive');
    this.matchStats.nights++;
    this.save.addStat('nights');
    this.save.data.stats.bestNight = Math.max(this.save.data.stats.bestNight || 0, this.night);
    if (this.endless) this.save.data.stats.bestEndless = Math.max(this.save.data.stats.bestEndless || 0, this.night);
    this.audio.play('win', { volume: 0.5 });
    for (const m of this.monsters) {
      if (m.alive) {
        this.effects.spawnBurst(m.x, 1, m.z, m.def.colors.glow, 10, 2);
        m.mesh.removeFromParent();
        m.alive = false;
      }
    }
    this.monsters = [];
    this.world.resetScrap();
    const reward = 120 * Math.min(this.night, 12);
    this.addResource('cash', reward);
    if (this.player?.alive) this.player.heal(30);
    const ach = this.save.achievement('first_night');
    if (ach) this.ui.toast(`Achievement: ${ach.name}`, 'good');
    if (this.night >= 3 && !this.save.data.achievements.night_three) {
      const a = this.save.achievement('night_three');
      if (a) this.ui.toast(`Achievement: ${a.name}`, 'good');
    }
    if (this.player && this.player.damageTakenThisNight === 0) {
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
    this.save.save();

    if (!this.endless && this.night >= this.maxNights) {
      this.endMatch(true, `You survived all ${this.maxNights} nights in ${this.mapDef.name}.`);
      return;
    }
    this.night++;
    this.phase = 'prep';
    this.timer = Math.round((this.endless
      ? Math.max(25, 45 - this.night * 2)
      : MATCH_PREP[Math.min(this.night - 1, MATCH_PREP.length - 1)]) * this.difficulty.prep);
    this.phaseLen = this.timer;
    this.audio.playMusic('prep', { fade: 2.4 });
    if (this.player) this.player.damageTakenThisNight = 0;
    this.ui.toast(`Dawn. +${Math.round(reward * this.resourceGainMult('cash'))} cash. Night ${this.night} comes.`, 'good');
  }

  respawnPlayerMonster() {
    if (this.mode !== 'monster') return;
    const spawn = this.world.monsterSpawns[0];
    const def = this.monsterDef;
    const old = this.monsterPlayer;
    old?.mesh.removeFromParent();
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
    const isMonster = this.mode === 'monster';
    const isEndless = this.endless && !isMonster;
    const base = isMonster
      ? 120 + this.matchStats.survivorKills * 90 + (win ? 320 : 0) + Math.round((420 - this.timer) * 0.3)
      : 100 + this.matchStats.nights * (isEndless ? 200 : 160) + this.matchStats.kills * 70 + (win ? 300 : 0);
    const xp = Math.max(20, Math.round(base * (this.difficulty?.xp || 1)));
    this.lastCoopReward = { xp, echoes: Math.round(xp * 0.25) };
    const levelBefore = s.level;
    const res = s.addXp(xp);
    s.addEchoes(Math.round(xp * 0.25));
    s.stats.matches = s.stats.matches || 0;
    if (isMonster) {
      if (win) s.stats.monsterWins = (s.stats.monsterWins || 0) + 1;
      else s.stats.losses = (s.stats.losses || 0) + 1;
    } else {
      if (win) s.stats.wins = (s.stats.wins || 0) + 1;
      else s.stats.losses = (s.stats.losses || 0) + 1;
    }
    s.stats.playSeconds = (s.stats.playSeconds || 0) + Math.round(this.time);
    s.stats.bestNight = Math.max(s.stats.bestNight || 0, this.matchStats.nights);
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
    const award = (id, cond) => {
      if (!cond) return;
      const a = s.achievement(id);
      if (a) newAch.push(a.name);
    };
    if (!isMonster) award('full_match', win);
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
    s.save();

    const stats = isMonster ? [
      ['Survivors killed', `${this.matchStats.survivorKills}`],
      ['Blood earned', `${Math.round(this.matchStats.blood || 0)}`],
      ['Damage dealt', `${Math.round(this.monsterPlayer?.damageDealt || this.matchStats.survivorKills * 100)}`],
      ['Time hunted', `${Math.floor(this.time / 60)}m ${Math.floor(this.time % 60)}s`],
      ['Match result', win ? 'VICTORY' : 'DEFEAT']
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

    const rewards = [`+${xp} XP`, `+${Math.round(xp * 0.25)} echoes`];
    if (this.difficulty && this.difficulty.id !== 'standard') rewards.push(`Difficulty: ${this.difficulty.name}`);
    if (this.scenario) rewards.push(`Challenge: ${this.scenario.name}`);
    if (isEndless) rewards.push(`Endless best: ${bestEndless} nights`);
    if (this.daily) rewards.push(`Daily best: ${dailyBest} nights`);
    if (this.weekly) rewards.push(`Weekly best: ${weeklyBest} nights`);
    if (win) rewards.push(isMonster ? 'Monster victory' : 'Dawn survived');
    for (const a of newAch) rewards.push(`Achievement: ${a}`);
    if (this.monsterDef && isMonster && win) rewards.push('Monster XP: hunt mastery');
    const unlocks = [...new Set([
      ...SURVIVORS.filter((x) => x.unlock > levelBefore && x.unlock <= s.level).map((x) => x.name),
      ...MONSTERS.filter((x) => x.unlock > levelBefore && x.unlock <= s.level).map((x) => x.name)
    ])];
    for (const u of unlocks) rewards.push(`Unlocked: ${u}`);
    rewards.push('Online: cloud save and boards in PLAY ONLINE');

    const title = isMonster
      ? (win ? 'NOTHING SURVIVED' : 'SURVIVORS LIVED')
      : isEndless
        ? 'ENDLESS RUN ENDED'
        : (win ? 'DAWN BREAKS' : 'THE DORM KEEPS YOU');
    const subText = isEndless
      ? `You survived ${this.matchStats.nights} night${this.matchStats.nights === 1 ? '' : 's'} in ${this.mapDef.name}. Best run: ${bestEndless}.`
      : (sub || '');
    if (!isMonster && this.world) {
      const rooms = this.world.rooms
        .filter((r) => r.owner || r.structures.length)
        .map((r) => ({
          name: r.name,
          owner: r.owner || null,
          trait: r.trait || 'normal',
          door: { level: r.door.level },
          expanded: Boolean(r.expanded),
          structures: r.structures.filter((x) => !x.dead).map((x) => ({ kind: x.kind, level: x.level, slot: r.slots.indexOf(x.slot), built: x.built }))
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
      mode: this.mode, monster: isMonster, map: this.mapDef?.name || '', nights: this.matchStats.nights,
      kills: this.matchStats.kills, built: this.matchStats.built, cash: Math.round(this.resources?.cash || 0),
      door: this.playerRoom ? Math.round(this.playerRoom.door.hp) : 0, seconds: Math.round(this.time), win: Boolean(win),
      cause: recap?.cause || null
    });
    this.save.save();
    // Live co-op rooms: tell every guest the match ended and what they earned.
    if (this.online?.inRoom && this.online.isHost) {
      const snap = buildCoopSnapshot(this);
      snap.ended = true;
      snap.win = Boolean(win);
      snap.xp = xp;
      snap.echoes = Math.round(xp * 0.25);
      this.online.setStatus('ended', snap).catch(() => {});
    }
    if (!isMonster) {
      const board = this.daily ? 'daily' : isEndless ? 'endless' : null;
      if (board) {
        const runName = s.data.profile?.name || 'Survivor';
        const nights = this.matchStats.nights;
        const runToken = this.runToken;
        this.runToken = null;
        this.online?.submitRun({
          name: runName, board, mode: this.mode, mapId: this.mapDef?.id || 'blackwood',
          survivorId: this.survivorDef?.id || null, monsterId: this.monsterDef?.id || null,
          nights, score: nights, runToken,
          meta: { kills: this.matchStats.kills || 0, win: Boolean(win), daily: this.daily?.date || null }
        }).catch(() => { /* offline: the run stays local */ });
      }
    }
    this.telemetry?.track('run_end', {
      mode: isMonster ? 'monster' : this.daily ? 'daily' : isEndless ? 'endless' : 'solo',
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
