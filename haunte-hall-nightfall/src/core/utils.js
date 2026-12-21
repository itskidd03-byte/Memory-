/** Small math and helper utilities used across the game. */

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Most any resource can reach: one googol (1 followed by 100 zeros). This is a practical no-cap limit. */
export const CURRENCY_CAP = 1e100;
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

const FMT_UNITS = [[1e100, ' googol'], [1e12, 't'], [1e9, 'b'], [1e6, 'm'], [1e3, 'k']];
export const fmt = (n, digits = 0) => {
  const v = Number(n) || 0;
  const abs = Math.abs(v);
  if (abs >= 1000) {
    for (const [unit, suffix] of FMT_UNITS) {
      if (abs >= unit) return `${(v / unit).toFixed(1)}${suffix}`;
    }
  }
  return v.toFixed(digits);
};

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
