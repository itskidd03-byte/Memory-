/**
 * Wallet.js — the run resource wallet. Balances are Big values, so a balance
 * above 2^53 keeps every digit. Simple reads (wallet.cash) return a JS number
 * for old call sites and comparisons with small costs; exact code uses
 * getBig(), text() and the mutation helpers.
 */
import { Big } from './BigNum.js';

export const WALLET_KEYS = ['cash', 'scrap', 'power', 'gold', 'ore', 'research'];

export class Wallet {
  constructor(init = {}) {
    this._v = {};
    for (const k of WALLET_KEYS) this._v[k] = Big.from(init?.[k] ?? 0);
    if (init && !WALLET_KEYS.includes('ore') && init.ore !== undefined) this._v.ore = Big.from(init.ore);
  }

  static from(v) {
    if (v instanceof Wallet) return v;
    return new Wallet(v || {});
  }

  get cash() { return this._v.cash.toNumber(); }
  get scrap() { return this._v.scrap.toNumber(); }
  get power() { return this._v.power.toNumber(); }
  get gold() { return this._v.gold.toNumber(); }
  get ore() { return this._v.ore.toNumber(); }
  get research() { return this._v.research.toNumber(); }

  getBig(key) { return this._v[key] || Big.zero; }
  /** Lossless storage string for saves, API payloads and HUD state. */
  text(key) { return (this._v[key] || Big.zero).toStorage(); }
  has(key) { return Boolean(this._v[key]); }

  set(key, value) {
    this._v[key] = Big.from(value);
    if (this._v[key].sign < 0) this._v[key] = Big.zero;
    return this._v[key];
  }

  /**
   * Add a delta (Big-compatible) and clamp to [0, cap]. Returns the exact Big
   * delta that was actually credited.
   */
  add(key, amount, cap = null) {
    const cur = this._v[key] || Big.zero;
    let next = cur.add(amount);
    if (next.sign < 0) next = Big.zero;
    if (cap !== null && cap !== undefined) {
      const c = Big.from(cap);
      if (next.cmp(c) > 0) next = c;
    }
    this._v[key] = next;
    return next.sub(cur);
  }

  /** Subtract a cost, clamping at zero. Returns the exact Big amount removed. */
  sub(key, amount) {
    const cur = this._v[key] || Big.zero;
    let next = cur.sub(amount);
    if (next.sign < 0) next = Big.zero;
    this._v[key] = next;
    return cur.sub(next);
  }

  /** Subtract only when the full amount is available. */
  take(key, amount) {
    const cur = this._v[key] || Big.zero;
    const need = Big.from(amount);
    if (cur.cmp(need) < 0) return false;
    this._v[key] = cur.sub(need);
    return true;
  }

  hasAtLeast(key, amount) { return (this._v[key] || Big.zero).cmp(amount) >= 0; }

  mul(key, factor) { this._v[key] = (this._v[key] || Big.zero).mulNum(factor); return this._v[key]; }
  roundInt(key) { this._v[key] = (this._v[key] || Big.zero).round(); return this._v[key]; }
  clampAll(lo = 0, hi = null) {
    const low = Big.from(lo), high = hi === null || hi === undefined ? null : Big.from(hi);
    for (const k of WALLET_KEYS) {
      let v = this._v[k] || Big.zero;
      if (v.cmp(low) < 0) v = low;
      if (high && v.cmp(high) > 0) v = high;
      this._v[k] = v;
    }
    return this;
  }

  merge(obj = {}) {
    for (const k of Object.keys(obj || {})) {
      if (!WALLET_KEYS.includes(k)) continue;
      this._v[k] = Big.from(obj[k]);
    }
    return this;
  }

  toStorage() {
    const out = {};
    for (const k of WALLET_KEYS) out[k] = this.text(k);
    return out;
  }

  toNumbers() {
    const out = {};
    for (const k of WALLET_KEYS) out[k] = this._v[k].toNumber();
    return out;
  }
}
