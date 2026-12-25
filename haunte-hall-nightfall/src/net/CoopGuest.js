/**
 * CoopGuest.js — guest-side view of the host's co-op match.
 * The host owns the simulation (movement collision, monsters, doors, cash,
 * building). The guest predicts its own survivor locally, sends move input and
 * commands to the host, and draws every snapshot from the host.
 */
import * as THREE from 'three';
import { World } from '../world/MapBuilder.js';
import { Player } from '../entities/Player.js';
import { Monster } from '../entities/Monster.js';
import { Structure } from '../systems/Construction.js';
import { buildSurvivor } from '../core/Assets.js';
import { SURVIVORS, MONSTERS, STRUCTURES, MAPS, aiSurvivorTeam, survivorAllowedInMode } from '../data/content.js';
import { clamp, damp, dist } from '../core/utils.js';

const SURVIVOR_IDS = SURVIVORS.map((s) => s.id);
const MONSTER_IDS = MONSTERS.map((m) => m.id);
const STRUCT_IDS = Object.keys(STRUCTURES);

export class CoopGuest {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.finished = false;
    this.world = null;
    this.mapDef = null;
    this.avatar = null;
    this.hostView = null;
    this.monsters = [];
    this.bots = [];
    this.structs = new Map();
    this.state = null;
    this.host = null;
    this.guestId = '';
    this.otherGuestViews = new Map();
    this._hostName = '';
    this._hostDef = null;
    this._guestDef = null;
    this._me = null;
    this._inputIn = 0;
    this._inputKey = '';
  }

  /** All guest rows in a v3 snapshot (or the one legacy row in a v2 snapshot). */
  _guestRows(state) {
    if (Array.isArray(state?.guests)) return state.guests;
    if (state?.guests && typeof state.guests === 'object') return Object.values(state.guests);
    return state?.guest ? [state.guest] : [];
  }

  /** Find this guest in the snapshot by public player id. Old snapshots fall back to the first row. */
  _pickMe(state) {
    const rows = this._guestRows(state);
    const myId = this.guestId || this.game?.online?.you?.id || '';
    return rows.find((g) => myId && g.id === myId) || rows[0] || null;
  }

  _makeRemoteGuest(def, x, z) {
    const view = new Player(this.game, def, { x, z });
    if (view.torch) view.torch.intensity = 0;
    view.isCoopRemote = true;
    this.game.tempObjects.push(view.mesh);
    return view;
  }

  _syncRemoteGuest(entry, dt, instant = false) {
    const v = entry.view;
    const t = entry.target;
    if (!v || !t) return;
    if (instant) {
      v.x = t.x; v.z = t.z; v.facing = t.facing;
      v.mesh.position.set(t.x, 0, t.z);
      v.mesh.rotation.y = t.facing;
    } else {
      const k = damp(12, dt);
      const px = v.mesh.position.x, pz = v.mesh.position.z;
      v.mesh.position.x += (t.x - px) * k;
      v.mesh.position.z += (t.z - pz) * k;
      let diff = ((t.facing - v.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      v.mesh.rotation.y += diff * damp(12, dt);
      const speed = Math.hypot(t.x - px, t.z - pz) / Math.max(0.001, dt);
      if (t.alive && !t.sleeping) {
        v.char.speed = speed > 0.2 ? (speed > 4 ? 5.6 : 3.4) : 0;
        v.char.setAnim(speed > 4 ? 'run' : speed > 0.2 ? 'walk' : 'idle');
      }
    }
    v.alive = t.alive;
    if (!t.alive) { v.char.setAnim('dead'); v.char.speed = 0; }
    else if (t.sleeping) { v.char.setAnim('sleep'); v.char.speed = 0; }
    else if (t.hidden) { v.char.setAnim('hide'); v.char.speed = 0; }
    v.char.update(dt);
    // Keep the remote weapon in the hand while the arm moves.
    v.mesh.updateMatrixWorld(true);
    v._placeWeapon();
  }

  start(state) {
    const game = this.game;
    this.guestId = this.game?.online?.you?.id || '';
    this._me = this._pickMe(state);
    if (this._me?.id) this.guestId = this._me.id;
    const mapDef = MAPS.find((m) => m.id === state.mapId) || MAPS[0];
    this.mapDef = mapDef;
    const themeId = game.themeId || game.save?.settings?.mapTheme || 'classic';
    this.world = new World(mapDef, game.quality, themeId);
    game.world = this.world;
    game.scene.add(this.world.group);
    game.tempObjects.push(this.world.group);
    game.scene.fog = new THREE.FogExp2(this.world.theme?.fog || mapDef.palette.fog, game.quality.fog);
    this.world.group.traverse((o) => {
      if (o.isMesh) {
        o.receiveShadow = game.quality.shadows;
        o.castShadow = Boolean(game.quality.shadows && game.quality.lampShadows);
      }
    });
    game.postfx?.setThemeGrade(this.world.theme?.id || 'classic');
    game.resources = { cash: 0, scrap: 0, power: 0, research: 0, gold: 0 };
    game.monsters = [];
    game.structures = [];
    game.aiSurvivors = [];
    game.playerRoom = null;
    game.selectedStructure = null;
    game.pendingBuild = null;
    game.bannedBuilds = new Set();
    game.mode = 'solo';
    game.endless = Boolean(state.endless);
    game.night = state.night || 1;
    game.maxNights = state.maxNights || 1;
    game.phase = state.phase || 'prep';
    game.timer = Number.isFinite(state.timerExact) ? state.timerExact : (state.timer || 0);
    game.phaseLen = state.phaseLen || Math.max(1, game.timer);
    game.difficulty = null;
    game.time = 0;
    game.blood = 0;
    game.mutator = null;
    game.revealUntil = 0;
    game.darkUntil = 0;
    game.respawnTimer = 0;
    game.matchStats = { nights: 0, kills: 0, built: 0, repairs: 0, scraps: 0, survivorKills: 0, doorBreaks: 0, blood: 0, playerGenerator: false };
    // Wayne is solo/endless only, so never build him as a co-op survivor.
    const coopPick = (id) => {
      if (!survivorAllowedInMode(id, 'solo', { coop: true })) return null;
      return SURVIVORS.find((s) => s.id === id) || null;
    };
    const team = aiSurvivorTeam();
    this._hostDef = coopPick(state.host?.survivorId) || team[0] || SURVIVORS[0];
    this._guestDef = coopPick(this._me?.survivorId) || team.find((s) => s.id !== this._hostDef.id) || team[0] || SURVIVORS[0];
    this._hostName = state.host?.name || 'Host';

    const hx = state.host?.x ?? this.world.start.x;
    const hz = state.host?.z ?? this.world.start.z;
    const gx = this._me?.x ?? this.world.start.x + 1.4;
    const gz = this._me?.z ?? this.world.start.z;
    this._guestName = this._me?.name || this.game?.online?.you?.name || 'Guest';
    game.player = new Player(game, this._guestDef, { x: gx, z: gz });
    game.tempObjects.push(game.player.mesh);
    this.avatar = game.player;
    this.avatar.isCoopGuest = true;
    this.hostView = new Player(game, this._hostDef, { x: hx, z: hz });
    game.tempObjects.push(this.hostView.mesh);
    if (this.hostView.torch) this.hostView.torch.intensity = 1.6;
    game.cam.target.set(gx, 1, gz);
    game.tutorial?.stop();
    game.ui.showScreen(null);
    game.ui.showHud(true);
    game.ui.clearHudState();
    game.ui.hideAllOverlays();
    game.ui.setMode('solo');
    game.ui.setAbilities(null);
    game.ui.initMinimap(this.world);
    game.state = 'playing';
    game.paused = false;
    this.active = true;
    this.apply(state);
    game.audio.init?.();
    game.audio.resume?.();
    game.ui.toast(`Co-op: you joined ${this._hostName}'s dorm as ${this._guestDef.name}. You have your own survivor. Cash, room, doors, monsters and building are shared.`, 'good');
  }

  apply(state) {
    if (!state || !this.active) return;
    this.state = state;
    const game = this.game;
    const world = this.world;
    if (!world) return;
    if (state.mapId && this.mapDef && state.mapId !== this.mapDef.id) return;
    this._hostName = state.host?.name || this._hostName;
    game.night = state.night || game.night;
    game.maxNights = state.maxNights || game.maxNights;
    game.phase = state.phase || game.phase;
    game.endless = Boolean(state.endless);
    if (Number.isFinite(state.timerExact)) game.timer = Math.max(0, state.timerExact);
    else if (Number.isFinite(state.timer)) game.timer = Math.max(0, state.timer);
    if (state.phaseLen) game.phaseLen = state.phaseLen;
    const res = state.res || [];
    game.resources = {
      cash: Number(res[0]) || 0, scrap: Number(res[1]) || 0, power: Number(res[2]) || 0,
      gold: Number(res[3]) || 0, research: Number(res[4]) || 0
    };
    game.blood = 0;
    if (game.matchStats) game.matchStats.kills = state.kills || 0;

    // 1. Rooms: owners, expansion, door level.
    for (const row of state.rooms || []) {
      const room = world.rooms[row[0]];
      if (!room) continue;
      const owner = row[1] === 2 ? 'player' : row[1] === 1 ? 'bot' : null;
      room.owner = owner;
      room.ownerIsPlayer = owner === 'player';
      room.ownerDead = Boolean(owner) && row[8] === 1;
      const level = Math.max(1, Number(row[4]) || 1);
      if (room.door.level !== level) { room.door.level = level; room.door.visualLevel = 0; }
      const diamond = row[9] === 1;
      if (diamond !== Boolean(room.door.diamond)) {
        room.door.diamond = diamond;
        if (diamond) room.door.broken = false;
        room.door.visualLevel = 0;
        world.refreshDoor(room);
      }
      const wantExp = Math.min(3, Math.max(Number(row[7]) || 0, row[6] ? 1 : 0));
      let guard = 0;
      while ((Number(room.expandLevel) || (room.expanded ? 1 : 0)) < wantExp && guard++ < 3) {
        if (!game.expandRoom(room, true)) break;
      }
    }
    // Connecting doors between owned rooms.
    for (const pair of state.adjoining || []) {
      const a = world.rooms[pair[0]], b = world.rooms[pair[1]];
      if (!a || !b || a.owner !== 'player' || b.owner !== 'player') continue;
      const d = world.addAdjoiningDoor?.(a, b);
      if (!d) continue;
      const wantsDiamond = Boolean(a.door?.diamond || b.door?.diamond);
      if (Boolean(d.diamond) !== wantsDiamond) {
        d.diamond = wantsDiamond;
        if (wantsDiamond) d.broken = false;
        world._doorVisual?.({ door: d });
      }
    }

    // 2. Shared structures.
    const seen = new Set();
    for (const row of state.structs || []) {
      const [ri, si, ki, lvl, built, hpPct, disabled, on] = row;
      const kind = STRUCT_IDS[ki];
      const room = world.rooms[ri];
      const slot = room?.slots?.[si];
      if (!kind || !STRUCTURES[kind] || !room || !slot) continue;
      const key = `${ri}:${si}`;
      seen.add(key);
      let s = this.structs.get(key);
      if (s && (s.kind !== kind || s.dead)) { this._removeStruct(key, s); s = null; }
      if (!s) {
        // Free the slot if an old view holds it.
        if (slot.structure && slot.structure !== s && !this.structs.has(key)) {
          for (const [k, old] of [...this.structs]) if (old === slot.structure) this._removeStruct(k, old);
        }
        s = new Structure(game, room, kind, slot, lvl || 1);
        s.view = true;
        this.structs.set(key, s);
        if (!game.tempObjects.includes(s.group)) game.tempObjects.push(s.group);
      }
      if (s.level !== (lvl || 1)) {
        s.level = lvl || 1;
        s.maxHp = s.def.hp * (1 + 0.5 * (s.level - 1));
        s.rebuild();
        s.view = true;
        if (!game.tempObjects.includes(s.group)) game.tempObjects.push(s.group);
      }
      const wantBuilt = Boolean(built);
      s.built = wantBuilt;
      s.dead = false;
      s.group.userData.structure = s;
      s.group.scale.setScalar(wantBuilt ? 1 : 0.55);
      s.group.position.y = wantBuilt ? 0 : 0.1;
      s.group.visible = true;
      s.hp = Math.max(1, (s.maxHp || 1) * (Number(hpPct) || 0) / 100);
      s.disabledUntil = disabled ? game.time + 1 : 0;
      s.on = Boolean(on);
    }
    for (const [key, s] of [...this.structs]) {
      if (!seen.has(key)) this._removeStruct(key, s);
    }

    // 3. Doors and shared room.
    for (const row of state.rooms || []) {
      const room = world.rooms[row[0]];
      if (!room) continue;
      const d = room.door;
      const wasBroken = d.broken;
      d.hp = Math.max(0, Number(row[2]) || 0);
      d.maxHp = Math.max(1, Number(row[3]) || 1);
      d.broken = Boolean(row[5]);
      if (d.broken !== wasBroken || d.visualLevel === 0) this._syncDoorVisual(room, d);
      if (d.broken) d.hp = 0;
    }
    const sharedIdx = Number.isInteger(state.sharedRoom) ? state.sharedRoom : -1;
    const shared = sharedIdx >= 0 ? world.rooms[sharedIdx] : null;
    game.playerRoom = shared;
    if (this.avatar) this.avatar.room = shared;

    // 4. Scrap piles taken.
    const taken = new Set(state.scrapTaken || []);
    world.scrap.forEach((s, i) => {
      const isTaken = taken.has(i);
      if (s.taken !== isTaken) { s.taken = isTaken; s.mesh.visible = !isTaken; }
    });

    // 5. Monsters.
    const mList = state.monsters || [];
    for (let i = 0; i < mList.length; i++) {
      const [di, x, z, facing, hpPct] = mList[i];
      const def = MONSTERS[di];
      if (!def) continue;
      let v = this.monsters[i];
      if (v && v.defId !== def.id) { this._removeMonster(i); v = null; }
      if (!v) {
        const view = new Monster(game, def, { x, z }, { night: game.night });
        game.tempObjects.push(view.mesh);
        game.monsters.push(view);
        view.mesh.visible = true;
        view.alive = true;
        v = { view, defId: def.id, x, z, facing, hpPct, active: true };
        this.monsters[i] = v;
      }
      if (!v.active || v.view.mesh.visible === false) {
        v.view.mesh.visible = true;
        v.view.alive = true;
        if (!game.monsters.includes(v.view)) game.monsters.push(v.view);
      }
      v.active = true;
      v.x = x; v.z = z;
      v.facing = facing;
      v.hpPct = hpPct;
      v.view.hp = Math.max(1, (v.view.maxHp || 100) * (Number(hpPct) || 0) / 100);
    }
    for (let i = mList.length; i < this.monsters.length; i++) {
      const v = this.monsters[i];
      if (v?.active) {
        v.active = false;
        v.view.alive = false;
        v.view.mesh.visible = false;
        const idx = game.monsters.indexOf(v.view);
        if (idx >= 0) game.monsters.splice(idx, 1);
      }
    }

    // 6. AI survivors (view only).
    const bList = state.bots || [];
    for (let i = 0; i < bList.length; i++) {
      const [di, x, z, facing, alive] = bList[i];
      const def = SURVIVORS[di] || SURVIVORS[0];
      let b = this.bots[i];
      if (b && b.defId !== def.id) { b.rig.group.removeFromParent(); b = null; }
      if (!b) {
        const rig = buildSurvivor(def, {});
        game.scene.add(rig.group);
        game.tempObjects.push(rig.group);
        b = { rig, defId: def.id, x, z, facing, alive: true };
        this.bots[i] = b;
      }
      b.x = x; b.z = z; b.facing = facing;
      b.alive = Boolean(alive);
      b.rig.group.visible = b.alive;
    }
    for (let i = bList.length; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (b) { b.alive = false; b.rig.group.visible = false; }
    }

    // 7. Survivors. Each guest finds their own row by public player id.
    const rows = this._guestRows(state);
    const g = this._pickMe(state) || {};
    this._me = g;
    const av = this.avatar;
    if (av) {
      av.maxHp = Number(g.maxHp) || av.maxHp || 100;
      if (g.alive === false) {
        av.hp = 0;
        if (av.alive) {
          av.alive = false; av.sleeping = false; av.hidden = false;
          av.char.setAnim('dead');
          if (this.hostView) this._hostName = this._hostName;
          game.ui.toast('You have died. Dead survivors do not respawn this match.', 'bad');
        }
      } else {
        if (!av.alive) {
          av.alive = true;
          av.char.setAnim('idle');
          av.x = Number(g.x) || av.x; av.z = Number(g.z) || av.z;
          av.mesh.position.set(av.x, 0, av.z);
          game.ui.toast('You are back on your feet.', 'good');
        }
        av.hp = clamp(Number(g.hp) || 0, 0, av.maxHp);
        if (g.sleeping && !av.sleeping) {
          av.sleeping = true; av.hidden = false;
          av.x = Number(g.x) || av.x; av.z = Number(g.z) || av.z;
          av.facing = Number(g.facing) || av.facing;
          av.mesh.position.set(av.x, 0, av.z);
          av.char.setAnim('sleep');
        } else if (!g.sleeping && av.sleeping) {
          av.sleeping = false;
          av.char.setAnim('idle');
        }
        if (g.hidden && !av.hidden) { av.hidden = true; av.char.setAnim('hide'); }
        else if (!g.hidden && av.hidden) { av.hidden = false; av.char.setAnim('idle'); }
        if (!av.sleeping && !av.hidden) {
          const gx = Number(g.x), gz = Number(g.z);
          if (Number.isFinite(gx) && Number.isFinite(gz)) {
            const d = dist(av.x, av.z, gx, gz);
            // The host is the source of truth. Small gaps are normal network lag
            // while moving, so only hard-snap when the host is far away and only
            // soft-pull when the guest is standing still.
            if (d > 4.5) { av.x = gx; av.z = gz; }
            else if (d > 0.45 && !this.moving) { av.x += (gx - av.x) * 0.25; av.z += (gz - av.z) * 0.25; }
          }
        }
      }
      av.room = shared;
    }
    const h = state.host || {};
    this.host = {
      x: Number(h.x) || 0, z: Number(h.z) || 0, facing: Number(h.facing) || 0,
      alive: h.alive !== false, sleeping: Boolean(h.sleeping), hidden: Boolean(h.hidden)
    };
    if (this.hostView) this._syncHostView(0, true);

    // Draw the other guests too, each with their own survivor.
    const seenGuests = new Set();
    for (const row of rows) {
      if (!row || row === g || (g.id && row.id === g.id)) continue;
      const key = row.id || `${row.name || 'guest'}:${row.survivorId || ''}`;
      if (seenGuests.has(key)) continue;
      seenGuests.add(key);
      const def = (survivorAllowedInMode(row.survivorId, 'solo', { coop: true }) && SURVIVORS.find((s) => s.id === row.survivorId)) || aiSurvivorTeam()[0] || SURVIVORS[0];
      let entry = this.otherGuestViews.get(key);
      const x = Number(row.x) || this.world.start.x;
      const z = Number(row.z) || this.world.start.z;
      if (entry && entry.defId !== def.id) {
        entry.view.mesh.removeFromParent();
        const idx = this.game.tempObjects.indexOf(entry.view.mesh);
        if (idx >= 0) this.game.tempObjects.splice(idx, 1);
        entry = null;
      }
      if (!entry) {
        entry = { defId: def.id, view: this._makeRemoteGuest(def, x, z), target: null };
        this.otherGuestViews.set(key, entry);
        this._syncRemoteGuest(entry, 0, true);
      }
      entry.target = {
        x, z, facing: Number(row.facing) || 0,
        alive: row.alive !== false, sleeping: Boolean(row.sleeping), hidden: Boolean(row.hidden)
      };
      entry.view.mesh.visible = entry.target.alive;
      this._syncRemoteGuest(entry, 0, true);
    }
    for (const [key, entry] of [...this.otherGuestViews]) {
      if (seenGuests.has(key)) continue;
      entry.view.mesh.removeFromParent();
      const idx = this.game.tempObjects.indexOf(entry.view.mesh);
      if (idx >= 0) this.game.tempObjects.splice(idx, 1);
      this.otherGuestViews.delete(key);
    }
  }

  _syncDoorVisual(room, d) {
    if (!d.leaf) return;
    if (d.broken) {
      d.leaf.rotation.y = -1.9;
      d.leaf.position.y = -0.35;
      d.leaf.rotation.z = 0.5;
    } else {
      d.leaf.position.y = 0;
      d.leaf.rotation.z = 0;
      d.leaf.rotation.y = 0;
      d.visualLevel = 0;
      this.world._doorVisual(room);
    }
  }

  _removeStruct(key, s) {
    this.structs.delete(key);
    s.dead = true;
    s.group?.removeFromParent();
    if (s.slot && s.slot.structure === s) s.slot.structure = null;
    const r = s.room?.structures?.indexOf(s) ?? -1;
    if (r >= 0) s.room.structures.splice(r, 1);
    const g = this.game.structures.indexOf(s);
    if (g >= 0) this.game.structures.splice(g, 1);
    const t = this.game.tempObjects.indexOf(s.group);
    if (t >= 0) this.game.tempObjects.splice(t, 1);
  }

  _removeMonster(i) {
    const v = this.monsters[i];
    if (!v) return;
    v.active = false;
    v.view.mesh.removeFromParent();
    const idx = this.game.monsters.indexOf(v.view);
    if (idx >= 0) this.game.monsters.splice(idx, 1);
    this.monsters[i] = null;
  }

  _syncHostView(dt, instant = false) {
    const hv = this.hostView;
    const h = this.host;
    if (!hv || !h) return;
    hv.x = h.x; hv.z = h.z; hv.facing = h.facing;
    if (instant) {
      hv.mesh.position.set(h.x, 0, h.z);
      hv.mesh.rotation.y = h.facing;
    }
    hv.hp = 1;
    hv.alive = h.alive;
    if (!h.alive) { hv.char.setAnim('dead'); hv.char.speed = 0; }
    else if (h.sleeping) { hv.char.setAnim('sleep'); hv.char.speed = 0; }
    else hv.char.setAnim(h.hidden ? 'hide' : 'idle');
    hv.mesh.updateMatrixWorld(true);
    hv._placeWeapon();
  }

  _prompt() {
    const game = this.game;
    const p = this.avatar;
    if (!p?.alive) { game.ui.prompt(null); game.ui.setHint('You are dead. You do not respawn this match. Watch your team until the night ends.'); return; }
    game.ui.setHint(`Co-op with ${this._hostName}: shared cash, room, doors and monsters. You are ${this._guestDef?.name || 'a survivor'}. BUILD places shared structures.`);
    if (p.sleeping) { game.ui.prompt('Wake up', 'E'); return; }
    if (p.hidden) { game.ui.prompt('Come out', 'E'); return; }
    const scrap = this.world.scrap.find((s) => !s.taken && dist(s.x, s.z, p.x, p.z) < 2.1);
    if (scrap) { game.ui.prompt('Collect scrap', 'E'); return; }
    const room = this.world.roomAt(p.x, p.z);
    if (room && !room.owner) { game.ui.prompt(`Claim ${room.name}`, 'E'); return; }
    if (room && room.owner === 'player') {
      const bed = room.structures.find((s) => s.kind === 'bed' && s.built && !s.dead);
      if (bed && dist(bed.slot.x, bed.slot.z, p.x, p.z) < 2.4) { game.ui.prompt('Sleep — earn cash', 'E'); return; }
      if (dist(room.door.x, room.door.z, p.x, p.z) < 2.6 && room.door.hp < room.door.maxHp) { game.ui.prompt('Repair door', 'E'); return; }
      const touch = game.touchingClaimTarget?.(room, p.x, p.z);
      if (touch) { game.ui.prompt(`Claim adjoining ${touch.name}`, 'E'); return; }
      if (!room.structures.some((s) => s.kind === 'bed')) { game.ui.prompt('Press B to build a bed', 'B'); return; }
    }
    if (room && room.owner && room.owner !== 'player' && room.ownerDead && game.securityUnlocked?.()) {
      game.ui.prompt(`Take over ${room.name}`, 'E');
      return;
    }
    game.ui.prompt(null);
  }

  tick(dt) {
    if (!this.active) return;
    const game = this.game;
    game.time += dt;
    if (this.finished) {
      this.world?.update(dt, game.cam.target);
      for (const v of this.monsters) if (v?.active) v.view.rig.update(dt);
      return;
    }
    game.timer = Math.max(0, (game.timer || 0) - dt);

    // Own survivor: local prediction, host is the source of truth.
    const av = this.avatar;
    const move = game.input.readMove();
    const cy = Math.cos(game.cam.yaw), sy = Math.sin(game.cam.yaw);
    const worldMove = {
      x: cy * move.x + sy * move.z,
      z: -sy * move.x + cy * move.z,
      sprint: Boolean(move.sprint)
    };
    if (av) {
      this.moving = Math.hypot(worldMove.x, worldMove.z) > 0.08;
      if (av.alive) av.update(dt, worldMove);
      else av.char.update(dt);
      // Send move input to the host.
      const mx = Math.round(worldMove.x * 100) / 100;
      const mz = Math.round(worldMove.z * 100) / 100;
      const moving = Math.abs(mx) + Math.abs(mz) > 0.04;
      const key = `${mx},${mz},${worldMove.sprint ? 1 : 0}`;
      this._inputIn -= dt;
      if ((moving && this._inputIn <= 0) || (key !== this._inputKey && (moving || this._inputKey !== ''))) {
        this._inputIn = 0.18;
        this._inputKey = key;
        game.online?.sendInput({ mx, mz, sprint: worldMove.sprint });
      }
    }

    // Other guests' survivors.
    for (const entry of this.otherGuestViews.values()) this._syncRemoteGuest(entry, dt);

    // Host survivor view.
    const hv = this.hostView;
    if (hv && this.host) {
      const k = damp(12, dt);
      const px = hv.mesh.position.x, pz = hv.mesh.position.z;
      hv.mesh.position.x += (this.host.x - px) * k;
      hv.mesh.position.z += (this.host.z - pz) * k;
      let diff = ((this.host.facing - hv.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      hv.mesh.rotation.y += diff * damp(12, dt);
      const speed = Math.hypot(this.host.x - px, this.host.z - pz) / Math.max(0.001, dt);
      if (this.host.alive && !this.host.sleeping) {
        hv.char.speed = speed > 0.2 ? 4 : 0;
        hv.char.setAnim(speed > 4 ? 'run' : speed > 0.2 ? 'walk' : 'idle');
      }
      hv.char.update(dt);
      hv.mesh.updateMatrixWorld(true);
      hv._placeWeapon();
    }

    // Monsters.
    for (const v of this.monsters) {
      if (!v) continue;
      const view = v.view;
      if (!v.active) { view.rig.update(dt); continue; }
      const k = damp(12, dt);
      const px = view.mesh.position.x, pz = view.mesh.position.z;
      view.mesh.position.x += (v.x - px) * k;
      view.mesh.position.z += (v.z - pz) * k;
      let diff = ((v.facing - view.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      view.mesh.rotation.y += diff * damp(10, dt);
      const speed = Math.hypot(v.x - px, v.z - pz) / Math.max(0.001, dt);
      view.rig.speed = speed;
      view.rig.setAnim(speed > 2.3 ? 'run' : speed > 0.2 ? 'walk' : 'idle');
      view.rig.update(dt);
    }

    // AI survivors.
    for (const b of this.bots) {
      if (!b || !b.alive) continue;
      const k = damp(10, dt);
      const g = b.rig.group;
      const px = g.position.x, pz = g.position.z;
      g.position.x += (b.x - px) * k;
      g.position.z += (b.z - pz) * k;
      let diff = ((b.facing - g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      g.rotation.y += diff * damp(10, dt);
      const speed = Math.hypot(b.x - px, b.z - pz) / Math.max(0.001, dt);
      b.rig.speed = speed > 0.2 ? 3 : 0;
      b.rig.setAnim(speed > 2.6 ? 'run' : speed > 0.2 ? 'walk' : 'idle');
      b.rig.update(dt);
    }

    game.effects.update(dt);
    this.world.update(dt, av || game.cam.target);
    this._prompt();
    game.updateHud(dt);
  }

  finish() {
    this.finished = true;
    this.game.ui.prompt(null);
    this.game.ui.warning(false);
    this.game.closeBuild?.();
    this.game.closeStructure?.();
  }

  stop() {
    this.active = false;
    this.finished = false;
    for (const v of this.monsters) v?.view?.mesh?.removeFromParent();
    for (const b of this.bots) b?.rig?.group?.removeFromParent();
    for (const entry of this.otherGuestViews.values()) entry.view?.mesh?.removeFromParent();
    this.otherGuestViews.clear();
    this.monsters = [];
    this.bots = [];
    this.structs.clear();
    this.hostView = null;
    this.avatar = null;
    this.host = null;
    this._me = null;
    this.world = null;
    this.state = null;
  }
}
