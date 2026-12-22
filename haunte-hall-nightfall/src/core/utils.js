/** Small math and helper utilities used across the game. */
import { Big, formatBig } from './BigNum.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Most any resource can reach: 999,999,999,999 Googols + 1,000,000. */
export const CURRENCY_CAP_BIG = Big.from('999999999999e100').add(1000000);
/** Numeric view of the cap for simple comparisons. Exact code uses CURRENCY_CAP_BIG. */
export const CURRENCY_CAP = CURRENCY_CAP_BIG.toNumber();
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const smooth = (t) => t * t * (3 - 2 * t);
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
export const dist = (ax, az, bx, bz) => Math.sqrt(dist2(ax, az, bx, bz));
export const angleTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);

/** Cost for the next upgrade at a given level. Each level costs twice as much as the last. */
export function doublingCost(base, level) {
  const mult = Math.pow(2, Math.max(0, level - 1));
  const out = {};
  for (const key of ['cash', 'scrap', 'gold', 'power']) {
    if (base[key] !== undefined) out[key] = Math.round((base[key] || 0) * mult);
  }
  return out;
}

/** Frame-rate independent smoothing factor. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

/**
 * Compact currency text for the HUD and menus. Uses the exact BigNum formatter:
 * 1,000 / 100K / 1.5M / 1.25B / 1T / 1Qa ... 1Vg / 1 Googol / 1,000 Googol.
 */
export const fmt = (n, _digits = 0) => formatBig(n);

export const fmtTime = (sec) => {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}:${String(s % 60).padStart(2, '0')}` : `${s}s`;
};

/** Mulberry32 seeded RNG, so map layouts are stable per map id. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class EventBus {
  constructor() { this.map = new Map(); }
  on(name, fn) {
    if (!this.map.has(name)) this.map.set(name, new Set());
    this.map.get(name).add(fn);
    return () => this.off(name, fn);
  }
  off(name, fn) { this.map.get(name)?.delete(fn); }
  emit(name, payload) { this.map.get(name)?.forEach((fn) => fn(payload)); }
  clear() { this.map.clear(); }
}

/** Axis-aligned circle vs rectangle push-out used by the tile collision. */
export function circleRectOverlap(cx, cz, r, x0, z0, x1, z1) {
  const nx = clamp(cx, x0, x1);
  const nz = clamp(cz, z0, z1);
  const dx = cx - nx, dz = cz - nz;
  return dx * dx + dz * dz < r * r;
}

export function shade(hex, amount) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = clamp(((n >> 16) & 255) + amount, 0, 255);
  const g = clamp(((n >> 8) & 255) + amount, 0, 255);
  const b = clamp((n & 255) + amount, 0, 255);
  return `rgb(${r},${g},${b})`;
}
