/** Small math and helper utilities used across the game. */
import { Big, formatBig } from './BigNum.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const smooth = (t) => t * t * (3 - 2 * t);
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
export const dist = (ax, az, bx, bz) => Math.sqrt(dist2(ax, az, bx, bz));
export const angleTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);

/** Lossless non-negative Big value for a number, string or Big. */
export function toBig(v) {
  try { const b = Big.from(v ?? 0); return b.sign < 0 ? Big.zero : b; } catch { return Big.zero; }
}

/** Number while the Big value fits a safe integer, else lossless storage text. */
export function bigToPlain(b) {
  const n = b.toNumber();
  return Number.isSafeInteger(n) ? n : b.toStorage();
}

/** Multiply a value by number factors in exact Big arithmetic. */
export function scaleBig(v, ...factors) {
  let b = Big.from(v ?? 0);
  for (const f of factors) {
    const n = Number(f);
    if (!Number.isFinite(n)) return Big.zero;
    b = b.mulNum(n);
  }
  return b;
}

/**
 * Value that doubles each level. Stays a JS number while it is small and exact;
 * returns a Big value past the safe-integer or 2^40 range so high levels never
 * overflow to Infinity.
 */
export function pow2Amount(base, level) {
  const lv = Math.max(0, Math.floor(Number(level) || 1) - 1);
  if (lv <= 40) {
    const n = (Number(base) || 0) * 2 ** lv;
    if (Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER) return n;
  }
  return Big.from(base ?? 0).mul(Big.pow2(lv));
}

/** Cost for the next upgrade at a given level. Each level costs twice as much as the last. */
export function doublingCost(base, level) {
  const lv = Math.max(0, Math.floor(Number(level) || 1) - 1);
  const mult = Big.pow2(lv);
  const out = {};
  for (const key of ['cash', 'scrap', 'gold', 'power']) {
    if (base[key] === undefined) continue;
    const cost = Big.from(base[key] ?? 0).mul(mult).round();
    out[key] = bigToPlain(cost);
  }
  return out;
}

/** Add two cost objects with Big precision. */
export function addCosts(a = {}, b = {}) {
  const out = { ...a };
  for (const key of ['cash', 'scrap', 'gold', 'power']) {
    if (b[key] === undefined) continue;
    out[key] = bigToPlain(toBig(out[key]).add(toBig(b[key])));
  }
  return out;
}

/** Rate text with fixed decimals for small values, compact Big text for huge values. */
export function rateText(v, digits = 2) {
  if (typeof v === 'number' && Number.isFinite(v)) return v.toFixed(digits);
  try { return formatBig(v); } catch { return '0'; }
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
