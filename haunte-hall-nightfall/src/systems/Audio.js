/**
 * Audio.js — original procedural audio with the Web Audio API.
 * No external sound files, so there are no licences to track.
 * Footsteps, door hits, turret fire, roars, alarms and a dynamic
 * ambient score that reacts to the night phase.
 */
import { appUrl } from '../core/paths.js';

/** Track order and display names, shared with the song controls in the UI. */
export const SOUNDTRACK = [
  { key: 'menu', title: 'Under These Streetlights' },
  { key: 'prep', title: 'Closed My Eyes' },
  { key: 'night', title: 'Shadows Among You' },
  { key: 'boss', title: 'The Devil She Knows' },
  { key: 'monster', title: 'Coffin' },
  { key: 'escalation', title: 'Raised by the Pain' },
  { key: 'death', title: 'The Antidote Is The Same' },
  { key: 'victory', title: 'Through The War' },
  { key: 'i-aint-tripping', title: "I Ain't Tripping" },
  { key: 'id-kill-for-her', title: "I'd Kill For Her" },
  { key: 'put-the-page-between', title: 'Put the Page Between' },
  { key: 'leave-me-something', title: "Leave Me Something That's Mine" },
  { key: 'men-dont-cry', title: "Men Don't Cry" },
  { key: 'painting-scenes', title: 'Painting Scenes' },
  { key: 'glass-in-my-eyes', title: 'Glass in My Eyes' },
  { key: 'necks-tucked', title: 'Necks Tucked' },
  { key: 'glass-on-my-knuckles', title: 'Glass on My Knuckles' },
  { key: 'with-the-business', title: 'With The Business' },
  { key: 'you-still-had-more-songs', title: 'You Still Had More Songs' },
  { key: 'laughing-dying-inside', title: 'Laughing Dying Inside' },
  { key: 'kingdom-of-pain', title: 'Kingdom of Pain' },
  { key: 'peace', title: 'Peace' },
  { key: 'damage-was-done', title: 'Damage Was Done' },
  { key: 'borrowed-frame', title: 'Borrowed Frame' },
  { key: 'smiling-through-the-cracks', title: 'Smiling Through the Cracks' },
  { key: 'tears-in-parentheses', title: 'Tears in Parentheses' },
  { key: 'learning-the-way', title: 'Learning the Way' },
  { key: 'stone-cold-sober', title: 'Stone Cold Sober' },
  { key: 'trouble-looks-divine', title: 'Trouble Looks Divine' }
];

const TRACKS = Object.fromEntries(SOUNDTRACK.map((t) => [t.key, appUrl(`audio/${t.key}.mp3`)]));

/** All tracks play in one loop, one after another. State changes never cut or restart a track. */
const PLAYLIST = SOUNDTRACK.map((t) => t.key);

export class Audio {
  constructor(settings = {}) {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.sfxVolume = settings.sfx ?? 0.8;
    this.musicVolume = settings.music ?? 0.55;
    this.musicMuted = Boolean(settings.musicMuted);
    this.enabled = true;
    this.ambient = null;
    this.tension = 0;
    this._lastFoot = 0;
    // Streamed soundtrack (user-provided tracks, transcoded to 96 kbps mono).
    this.musicEl = null;
    this.currentTrack = null;
    this.trackVolume = 1;
    this._fadeToken = 0;
    this._preloads = [];
    this._musicBlocked = false;
    this._wasPlaying = false;
    this._paused = false;
    this.onTrackChange = null;
  }

  get currentTrackTitle() {
    return SOUNDTRACK.find((t) => t.key === this.currentTrack)?.title || '';
  }

  /* ----------------------------- soundtrack ----------------------------- */
  _ensureMusicEl() {
    if (this.musicEl) return this.musicEl;
    const el = document.createElement('audio');
    el.loop = false;
    el.preload = 'auto';
    el.addEventListener('ended', () => {
      if (!this.currentTrack) return;
      // Ignore the end of a track that is already fading out for a new one.
      if (el.getAttribute('src') !== TRACKS[this.currentTrack]) return;
      const i = PLAYLIST.indexOf(this.currentTrack);
      const next = PLAYLIST[(i + 1) % PLAYLIST.length];
      this._startTrack(next, 1.0, this.trackVolume);
    });
    this.musicEl = el;
    return el;
  }

  playMusic(key = 'menu', opts = {}) {
    // An explicit play request (menu, match start or phase change) replaces a pause.
    this._paused = false;
    // The soundtrack is one playlist. If a track is already loaded, let it
    // play to its end: menu and phase changes never cut or restart it.
    if (this.currentTrack && this.musicEl) {
      if (this.musicEl.paused && !this._paused) {
        const p = this.musicEl.play();
        if (p?.catch) p.catch(() => { this._musicBlocked = true; });
      }
      return;
    }
    const startKey = TRACKS[key] ? key : 'menu';
    this._startTrack(startKey, opts.fade ?? 1.6, opts.volume ?? 1);
  }

  /** Change the song by hand. step = 1 plays the next song, step = -1 the previous one. */
  changeTrack(step = 1) {
    if (!PLAYLIST.length) return null;
    const dir = Number(step) < 0 ? -1 : 1;
    const i = PLAYLIST.indexOf(this.currentTrack);
    const next = i < 0
      ? (dir < 0 ? PLAYLIST.length - 1 : 0)
      : (i + dir + PLAYLIST.length) % PLAYLIST.length;
    const key = PLAYLIST[next];
    this._startTrack(key, 0.6, this.trackVolume || 1);
    return key;
  }

  _startTrack(key, fade, volume) {
    const src = TRACKS[key];
    if (!src) return;
    this.currentTrack = key;
    this.trackVolume = volume;
    this._ducked = false;
    this.onTrackChange?.(key);
    const start = () => {
      const el = this._ensureMusicEl();
      el.loop = false;
      el.src = src;
      el.volume = 0;
      el.muted = this.musicMuted;
      const target = Math.max(0, Math.min(1, this.musicVolume * 0.55 * volume));
      if (this._paused) {
        // Keep the new song ready, but do not play it over the pause screen.
        el.pause();
        el.volume = target;
        this._wasPlaying = true;
      } else {
        const p = el.play();
        if (p?.catch) p.catch(() => { this._musicBlocked = true; });
        this._fadeMusicTo(target, fade);
      }
      if (this.ambient && this.ctx) this.ambient.drone.gain.setTargetAtTime(0.006, this.ctx.currentTime, 1);
    };
    if (this.musicEl && !this.musicEl.paused) this._fadeMusicTo(0, fade * 0.5, start);
    else start();
  }

  _fadeMusicTo(target, dur, done) {
    if (!this.musicEl) { done?.(); return; }
    const el = this.musicEl;
    const from = el.volume;
    const t0 = performance.now();
    const token = ++this._fadeToken;
    const step = () => {
      if (token !== this._fadeToken) return;
      const t = dur <= 0 ? 1 : Math.min(1, (performance.now() - t0) / (dur * 1000));
      el.volume = Math.max(0, Math.min(1, from + (target - from) * t));
      if (t < 1) requestAnimationFrame(step);
      else done?.();
    };
    step();
  }

  stopMusic(fade = 1.2) {
    this.currentTrack = null;
    this.onTrackChange?.(null);
    this.stopStinger();
    if (!this.musicEl) return;
    this._fadeMusicTo(0, fade, () => { this.musicEl?.pause(); });
  }

  /** One-shot music for results screens. */
  playStinger(key, volume = 0.4) {
    const src = TRACKS[key];
    if (!src) return;
    this.stopStinger();
    const el = document.createElement('audio');
    el.src = src;
    el.loop = false;
    el.muted = this.musicMuted;
    el.volume = Math.max(0, Math.min(1, volume * this.musicVolume * 2));
    el.preload = 'auto';
    this.stingerEl = el;
    el.addEventListener('ended', () => {
      el.remove();
      if (this.stingerEl === el) this.stingerEl = null;
    });
    el.play().catch(() => {});
  }

  stopStinger() {
    if (!this.stingerEl) return;
    this.stingerEl.pause();
    this.stingerEl = null;
  }

  /** Lower the track under danger warnings. Repeated calls are ignored. */
  duckMusic(on) {
    if (this._ducked === Boolean(on)) return;
    this._ducked = Boolean(on);
    if (!this.musicEl || !this.currentTrack || this.musicMuted) return;
    this._fadeMusicTo(this.musicVolume * 0.55 * this.trackVolume * (on ? 0.35 : 1), 0.45);
  }

  pauseMusic() {
    this._paused = true;
    if (!this.musicEl) return;
    this._wasPlaying = !this.musicEl.paused;
    this.musicEl.pause();
  }

  resumeMusic() {
    this._paused = false;
    if (!this.musicEl || !this._wasPlaying || !this.currentTrack) return;
    this._wasPlaying = false;
    this.musicEl.play().catch(() => {});
  }

  unlockMusic() {
    if (this.currentTrack && this.musicEl && this.musicEl.paused && !this._paused) {
      this.musicEl.play().catch(() => {});
    }
  }

  preloadTrack(key) {
    const src = TRACKS[key];
    if (!src) return;
    const el = document.createElement('audio');
    el.preload = 'auto';
    el.src = src;
    this._preloads.push(el);
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicVolume * 0.5;
    this.musicBus.connect(this.master);
    this._noiseBuffer = this._makeNoise();
  }

  resume() { this.ctx?.resume?.(); }

  setSfxVolume(v) { this.sfxVolume = v; if (this.sfxBus) this.sfxBus.gain.value = v; }
  setMusicVolume(v) {
    this.musicVolume = v;
    if (this.musicBus) this.musicBus.gain.value = this.musicMuted ? 0 : v * 0.5;
    if (this.musicEl && this.currentTrack) {
      this.musicEl.muted = this.musicMuted;
      this.musicEl.volume = v * 0.55 * this.trackVolume;
    }
  }
  /** Mute or unmute all music (playlist, stingers and the ambient score). Effects stay on. */
  setMusicMuted(on) {
    this.musicMuted = Boolean(on);
    if (this.musicBus) this.musicBus.gain.value = this.musicMuted ? 0 : this.musicVolume * 0.5;
    if (this.musicEl) this.musicEl.muted = this.musicMuted;
    if (this.stingerEl) this.stingerEl.muted = this.musicMuted;
  }

  _makeNoise(seconds = 2) {
    const rate = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, rate * seconds, rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _env(node, gain, attack, decay, peak = 1) {
    const t = this.ctx.currentTime;
    node.gain.cancelScheduledValues(t);
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  tone(freq, type = 'sine', dur = 0.2, vol = 0.3, slideTo = null, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur = 0.2, vol = 0.25, filterFreq = 1200, type = 'lowpass', when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, filterFreq * 0.35), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  play(name, opts = {}) {
    if (!this.enabled) return;
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    const vol = opts.volume ?? 1;
    switch (name) {
      case 'footstep':
        this.noise(0.09, 0.08 * vol, 700 + Math.random() * 400);
        break;
      case 'footstepMonster':
        this.noise(0.22, 0.16 * vol, 300);
        this.tone(58, 'sine', 0.25, 0.1 * vol, 40);
        break;
      case 'doorHit':
        this.noise(0.22, 0.28 * vol, 500, 'lowpass');
        this.tone(90, 'square', 0.16, 0.09 * vol, 50);
        break;
      case 'doorBreak':
        this.noise(0.6, 0.34 * vol, 1400);
        this.tone(120, 'sawtooth', 0.5, 0.12 * vol, 40);
        break;
      case 'turret':
        this.noise(0.08, 0.22 * vol, 2600, 'highpass');
        this.tone(220, 'square', 0.08, 0.09 * vol, 90);
        break;
      case 'impale':
        this.noise(0.18, 0.24 * vol, 1800, 'bandpass');
        this.tone(180, 'sawtooth', 0.3, 0.12 * vol, 60);
        this.tone(520, 'triangle', 0.12, 0.06 * vol, 220, 0.04);
        break;
      case 'zap':
        this.noise(0.25, 0.2 * vol, 3600, 'highpass');
        this.tone(1000, 'sawtooth', 0.15, 0.06 * vol, 320);
        break;
      case 'build':
        this.tone(180, 'square', 0.06, 0.12 * vol, 130);
        this.noise(0.12, 0.12 * vol, 1800, 'bandpass');
        break;
      case 'repair':
        this.tone(420, 'triangle', 0.07, 0.1 * vol, 300);
        this.noise(0.08, 0.08 * vol, 2200);
        break;
      case 'cash':
        this.tone(880, 'sine', 0.08, 0.1 * vol, 1180);
        this.tone(1320, 'sine', 0.1, 0.06 * vol, null, 0.05);
        break;
      case 'collect':
        this.tone(520, 'triangle', 0.07, 0.12 * vol, 760);
        break;
      case 'hit':
        this.noise(0.16, 0.3 * vol, 380);
        this.tone(110, 'square', 0.12, 0.1 * vol, 60);
        break;
      case 'gunshot':
        this.noise(0.07, 0.26 * vol, 2200, 'highpass');
        this.tone(160, 'square', 0.09, 0.12 * vol, 55);
        break;
      case 'swing':
        this.noise(0.12, 0.12 * vol, 900 + Math.random() * 500, 'bandpass');
        break;
      case 'meleeHit':
        this.noise(0.12, 0.26 * vol, 460);
        this.tone(92, 'square', 0.1, 0.12 * vol, 48);
        break;
      case 'reloadClick':
        this.tone(520, 'triangle', 0.05, 0.1 * vol, 360);
        this.noise(0.05, 0.1 * vol, 2400, 'bandpass');
        this.tone(300, 'square', 0.06, 0.08 * vol, 220, 0.08);
        break;
      case 'cursePulse':
        this.tone(58, 'sawtooth', 0.9, 0.18 * vol, 92);
        this.tone(116, 'sine', 0.8, 0.1 * vol, 150);
        this.noise(0.7, 0.06 * vol, 500);
        break;
      case 'ash':
        this.noise(1.3, 0.14 * vol, 3200, 'highpass');
        this.tone(220, 'sine', 1.1, 0.05 * vol, 90);
        break;
      case 'drag':
        this.noise(0.24, 0.1 * vol, 520);
        this.tone(70, 'sine', 0.2, 0.06 * vol, 55);
        break;
      case 'tableLock':
        this.tone(140, 'square', 0.18, 0.12 * vol, 70);
        this.noise(0.2, 0.16 * vol, 1500, 'bandpass');
        break;
      case 'hurt':
        this.tone(240, 'sawtooth', 0.25, 0.16 * vol, 90);
        this.noise(0.2, 0.15 * vol, 900);
        break;
      case 'roar':
        this.tone(70, 'sawtooth', 1.1, 0.2 * vol, 42);
        this.tone(104, 'square', 0.9, 0.08 * vol, 52);
        this.noise(1.0, 0.16 * vol, 700);
        break;
      case 'thunder':
        this.noise(1.8, 0.3 * vol, 220, 'lowpass');
        this.noise(0.38, 0.2 * vol, 1900, 'highpass');
        this.tone(46, 'sine', 1.6, 0.24 * vol, 28);
        this.tone(74, 'sawtooth', 0.9, 0.06 * vol, 36, 0.12);
        break;
      case 'alarm':
        this.tone(760, 'square', 0.18, 0.12 * vol, 620);
        this.tone(760, 'square', 0.18, 0.1 * vol, 620, 0.26);
        break;
      case 'scream':
        this.tone(620, 'sawtooth', 0.7, 0.12 * vol, 240);
        this.noise(0.6, 0.12 * vol, 2400);
        break;
      case 'death':
        this.tone(140, 'sawtooth', 0.9, 0.16 * vol, 40);
        this.noise(0.8, 0.18 * vol, 600);
        break;
      case 'ability':
        this.tone(320, 'sine', 0.4, 0.14 * vol, 900);
        break;
      case 'click':
        this.tone(640, 'square', 0.04, 0.05 * vol);
        break;
      case 'win':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 'triangle', 0.5, 0.12, null, i * 0.14));
        break;
      case 'lose':
        [220, 174, 146, 110].forEach((f, i) => this.tone(f, 'sine', 0.8, 0.14, null, i * 0.2));
        break;
      case 'zombieGroan': {
        const pt = Math.max(0.35, Math.min(1.8, opts.pitch || 1));
        this.tone(72 * pt, 'sawtooth', 0.9, 0.075 * vol, 46 * pt);
        this.tone(108 * pt, 'triangle', 0.7, 0.045 * vol, 62 * pt, 0.08);
        this.noise(0.8, 0.055 * vol, 480 * pt, 'bandpass');
        break;
      }
      case 'zombieBite': {
        const pt = Math.max(0.4, Math.min(1.8, opts.pitch || 1));
        this.noise(0.14, 0.24 * vol, 700 * pt);
        this.tone(130 * pt, 'square', 0.1, 0.08 * vol, 80 * pt);
        break;
      }
      case 'zombieDeath': {
        const pt = Math.max(0.4, Math.min(1.8, opts.pitch || 1));
        this.tone(120 * pt, 'sawtooth', 0.75, 0.13 * vol, 42 * pt);
        this.noise(0.55, 0.15 * vol, 520);
        break;
      }
      case 'zombieTurn':
        this.tone(90, 'sawtooth', 0.7, 0.14 * vol, 180);
        this.tone(240, 'triangle', 0.5, 0.07 * vol, 70, 0.18);
        this.noise(0.6, 0.12 * vol, 900, 'bandpass');
        break;
      case 'bossGroan':
        this.tone(52, 'sawtooth', 1.3, 0.16 * vol, 34);
        this.tone(84, 'square', 1.0, 0.06 * vol, 46, 0.1);
        this.noise(1.1, 0.1 * vol, 380, 'lowpass');
        break;
      case 'bossRoar':
        this.tone(46, 'sawtooth', 1.3, 0.24 * vol, 30);
        this.tone(78, 'square', 1.1, 0.1 * vol, 38);
        this.noise(1.2, 0.2 * vol, 520, 'lowpass');
        break;
      case 'bossSlam':
        this.noise(0.55, 0.4 * vol, 260, 'lowpass');
        this.tone(54, 'sine', 0.55, 0.22 * vol, 28);
        this.tone(160, 'square', 0.16, 0.1 * vol, 50);
        break;
      case 'bossSummon':
        this.tone(110, 'triangle', 0.55, 0.12 * vol, 220);
        this.tone(220, 'sawtooth', 0.65, 0.08 * vol, 110, 0.16);
        this.noise(0.7, 0.12 * vol, 800, 'bandpass');
        break;
      default:
        break;
    }
  }

  /* ------------------------- ambient score ------------------------- */
  startAmbient() {
    if (!this.ctx) this.init();
    if (!this.ctx || this.ambient) return;
    const drone = this.ctx.createGain();
    drone.gain.value = 0.028;
    drone.connect(this.musicBus);
    const oscA = this.ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 55;
    const oscB = this.ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 82.5;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    oscA.connect(filter); oscB.connect(filter); filter.connect(drone);
    oscA.start(); oscB.start();

    // slow airy noise bed
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;
    const nf = this.ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 420;
    nf.Q.value = 0.6;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.012;
    src.connect(nf).connect(ng).connect(this.musicBus);
    src.start();

    this.ambient = { drone, oscA, oscB, filter, src, ng, nf };
  }

  stopAmbient() {
    if (!this.ambient) return;
    try {
      this.ambient.oscA.stop();
      this.ambient.oscB.stop();
      this.ambient.src.stop();
      this.ambient.drone.disconnect();
    } catch { /* already stopped */ }
    this.ambient = null;
    this.tension = 0;
  }

  /** 0 = calm prep, 1 = monsters inside the dorm. */
  setTension(level) {
    this.tension = level;
    if (!this.ambient) return;
    const t = this.ctx.currentTime;
    // Keep the synth drone under the streamed track when music is playing.
    const base = this.currentTrack ? 0.004 : 0.02;
    const range = this.currentTrack ? 0.012 : 0.05;
    this.ambient.drone.gain.setTargetAtTime(base + level * range, t, 1.2);
    this.ambient.filter.frequency.setTargetAtTime(260 + level * 700, t, 1.6);
    this.ambient.oscA.frequency.setTargetAtTime(55 + level * 12, t, 2.4);
    this.ambient.ng.gain.setTargetAtTime(0.01 + level * 0.02, t, 2);
  }

  footstep(monster = false) {
    const now = performance.now();
    if (now - this._lastFoot < 260) return;
    this._lastFoot = now;
    this.play(monster ? 'footstepMonster' : 'footstep', { volume: monster ? 1.4 : 0.9 });
  }

  suspend() { this.ctx?.suspend?.(); }
  resumeCtx() { this.ctx?.resume?.(); }
}
