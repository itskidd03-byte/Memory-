/**
 * BigNum.js — arbitrary-precision decimal numbers for currency.
 *
 * A Big value is stored as (n, e): value = n × 10^e, where n is a BigInt and
 * e is an integer. It never uses IEEE-754 floats for storage, so values above
 * 2^53 (and up to Googol and far beyond) keep every digit.
 *
 * Display uses short-scale names: K, M, B, T, Qa, Qi, Sx, Sp, Oc, No, Dc,
 * UDc … Vg … DTg (10^99). From 1 Googol (10^100) up the value is shown in
 * Googols: "1 Googol", "1,000 Googol", "1M Googol", "1 Googol Googol".
 */

const SMALL_POW10 = Array.from({ length: 31 }, (_, i) => 10n ** BigInt(i));
function tenpow(k) {
  return k <= 30 ? SMALL_POW10[k] : 10n ** BigInt(k);
}

/** Short-scale unit names. Index i is 10^(3i). Index 33 is 10^99 (DTg). */
export const SHORT_UNITS = [
  '', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc',
  'UDc', 'DDc', 'TDc', 'QaDc', 'QiDc', 'SxDc', 'SpDc', 'OcDc', 'NoDc',
  'Vg', 'UVg', 'DVg', 'TVg', 'QaVg', 'QiVg', 'SxVg', 'SpVg', 'OcVg', 'NoVg',
  'Tg', 'UTg', 'DTg'
];
export const GOOGOL_ORDER = 100;

export class Big {
  /**
   * @param {bigint|number} n coefficient
   * @param {number} e base-10 exponent
   */
  constructor(n = 0n, e = 0) {
    let bn = typeof n === 'bigint' ? n : BigInt(Math.trunc(Number(n) || 0));
    let be = Math.trunc(Number(e) || 0);
    if (!Number.isFinite(be)) be = 0;
    if (bn === 0n) {
      this.n = 0n;
      this.e = 0;
      return;
    }
    // Canonical form: move trailing zeros of n into e while e is non-zero.
    if (be !== 0) {
      while (bn % 10n === 0n) {
        bn /= 10n;
        be += 1;
      }
    }
    this.n = bn;
    this.e = be;
  }

  static get zero() { return new Big(0n, 0); }

  /** Build a Big from a number, string (plain or "1.5e100"), bigint or Big. */
  static from(v) {
    if (v instanceof Big) return v;
    if (v === null || v === undefined) return new Big(0n, 0);
    if (typeof v === 'bigint') return new Big(v, 0);
    if (typeof v === 'number') {
      if (!Number.isFinite(v) || v === 0) return new Big(0n, 0);
      return Big.from(String(v));
    }
    if (typeof v === 'object' && typeof v.n === 'string') {
      return Big.from(`${v.n}e${Number(v.e) || 0}`);
    }
    const s = String(v).trim().replace(/,/g, '');
    let m = /^([+-]?)(\d+)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s);
    let intPart = '';
    let frac = '';
    let exp = 0;
    let sign = 1n;
    if (m) {
      sign = m[1] === '-' ? -1n : 1n;
      intPart = m[2];
      frac = m[3] || '';
      exp = Number(m[4] || 0);
    } else {
      m = /^([+-]?)\.(\d+)(?:[eE]([+-]?\d+))?$/.exec(s);
      if (!m) return new Big(0n, 0);
      sign = m[1] === '-' ? -1n : 1n;
      frac = m[2];
      exp = Number(m[3] || 0);
    }
    if (!Number.isFinite(exp) || Math.abs(exp) > 1e7) return new Big(0n, 0);
    const digits = (intPart + frac).replace(/^0+/, '') || '0';
    return new Big(sign * BigInt(digits), exp - frac.length);
  }

  static cmp(a, b) { return Big.from(a).cmp(b); }
  static compare(a, b) { return Big.from(a).cmp(b); }
  static max(a, b) { const x = Big.from(a), y = Big.from(b); return x.cmp(y) >= 0 ? x : y; }
  static min(a, b) { const x = Big.from(a), y = Big.from(b); return x.cmp(y) <= 0 ? x : y; }
  static sum(list = []) { return list.reduce((acc, v) => acc.add(v), Big.zero); }
  /** 2^k as an exact Big. */
  static pow2(k) { return new Big(1n << BigInt(Math.max(0, Math.floor(k))), 0); }

  get sign() { return this.n > 0n ? 1 : this.n < 0n ? -1 : 0; }
  isZero() { return this.n === 0n; }
  abs() { return this.n < 0n ? new Big(-this.n, this.e) : this; }
  neg() { return this.n === 0n ? this : new Big(-this.n, this.e); }

  /** Floor of log10(|value|) for a non-zero value. Zero returns 0. */
  order() {
    if (this.n === 0n) return 0;
    const digits = (this.n < 0n ? -this.n : this.n).toString().length;
    return digits + this.e - 1;
  }

  add(other) {
    const b = Big.from(other);
    if (b.n === 0n) return this;
    if (this.n === 0n) return b;
    if (this.e === b.e) return new Big(this.n + b.n, this.e);
    if (this.e > b.e) {
      const diff = this.e - b.e;
      if (diff > 200000) return this;
      return new Big(this.n * tenpow(diff) + b.n, b.e);
    }
    const diff = b.e - this.e;
    if (diff > 200000) return b;
    return new Big(b.n * tenpow(diff) + this.n, this.e);
  }

  sub(other) {
    const b = Big.from(other);
    if (b.n === 0n) return this;
    if (this.n === 0n) return b.neg();
    if (this.e === b.e) return new Big(this.n - b.n, this.e);
    if (this.e > b.e) {
      const diff = this.e - b.e;
      if (diff > 200000) return this;
      return new Big(this.n * tenpow(diff) - b.n, b.e);
    }
    const diff = b.e - this.e;
    if (diff > 200000) return b.neg();
    return new Big(this.n - b.n * tenpow(diff), this.e);
  }

  mul(other) {
    const b = Big.from(other);
    if (this.n === 0n || b.n === 0n) return Big.zero;
    return new Big(this.n * b.n, this.e + b.e);
  }

  mulNum(num) { return this.mul(Big.from(num)); }

  /** Divide by a number (or Big). Truncates to the given decimal places. */
  divNum(num, precision = 6) {
    const b = Big.from(num);
    if (b.n === 0n) return Big.zero;
    const p = Math.max(0, Math.floor(precision));
    const diff = b.e - this.e + p;
    let n;
    if (diff >= 0) n = (this.n * tenpow(diff)) / b.n;
    else n = this.n / (b.n * tenpow(-diff));
    return new Big(n, -p);
  }

  /** Same as divNum but accepts a Big divisor. */
  div(other, precision = 6) { return this.divNum(Big.from(other), precision); }

  /** Compare absolute values of two non-negative Bigs. */
  cmpAbs(other) {
    const b = Big.from(other).abs();
    if (this.n === 0n) return b.n === 0n ? 0 : -1;
    if (b.n === 0n) return 1;
    const oa = this.order(), ob = b.order();
    if (oa !== ob) return oa < ob ? -1 : 1;
    const em = Math.min(this.e, b.e);
    const da = this.n * tenpow(this.e - em);
    const db = b.n * tenpow(b.e - em);
    return da < db ? -1 : da > db ? 1 : 0;
  }

  cmp(other) {
    const b = Big.from(other);
    const sa = this.sign, sb = b.sign;
    if (sa !== sb) return sa < sb ? -1 : 1;
    if (sa === 0) return 0;
    const m = this.abs().cmpAbs(b.abs());
    return sa > 0 ? m : -m;
  }

  eq(o) { return this.cmp(o) === 0; }
  gt(o) { return this.cmp(o) > 0; }
  gte(o) { return this.cmp(o) >= 0; }
  lt(o) { return this.cmp(o) < 0; }
  lte(o) { return this.cmp(o) <= 0; }
  max(o) { return this.cmp(o) >= 0 ? this : Big.from(o); }
  min(o) { return this.cmp(o) <= 0 ? this : Big.from(o); }

  /** Floor toward negative infinity. */
  floor() {
    if (this.e >= 0 || this.n === 0n) return this;
    const k = -this.e;
    if (k > 200000) return this.n < 0n ? new Big(-1n, 0) : Big.zero;
    const d = tenpow(k);
    let q = this.n / d;
    if (this.n < 0n && this.n % d !== 0n) q -= 1n;
    return new Big(q, 0);
  }

  /** Truncate toward zero. */
  trunc() {
    if (this.e >= 0 || this.n === 0n) return this;
    const k = -this.e;
    if (k > 200000) return Big.zero;
    return new Big(this.n / tenpow(k), 0);
  }

  /** Round half away from zero. */
  round() {
    if (this.e >= 0 || this.n === 0n) return this;
    const k = -this.e;
    if (k > 200000) return Big.zero;
    const d = tenpow(k);
    const neg = this.n < 0n;
    const a = neg ? -this.n : this.n;
    let q = a / d;
    if ((a % d) * 2n >= d) q += 1n;
    return new Big(neg ? -q : q, 0);
  }

  /** Floor converted to a safe BigInt when the value is small enough. */
  toBigIntSafe(max = 9_000_000_000_000_000n) {
    const f = this.floor();
    if (f.e > 6) return max;
    const v = f.e >= 0 ? f.n * tenpow(f.e) : f.n;
    if (v > max) return max;
    if (v < -max) return -max;
    return v;
  }

  /** Approximate JS number (may be ±Infinity for enormous values). */
  toNumber() {
    if (this.n === 0n) return 0;
    const digits = this.n.toString();
    if (digits.length + this.e > 308) return this.n > 0n ? Infinity : -Infinity;
    if (digits.length + this.e < -323) return 0;
    return Number(`${digits}e${this.e}`);
  }

  /** Plain decimal string without exponent when practical. */
  toString() {
    if (this.n === 0n) return '0';
    const neg = this.n < 0n;
    const sign = neg ? '-' : '';
    const d = (neg ? -this.n : this.n).toString();
    if (this.e >= 0) {
      if (this.e > 20000) return `${sign}${d[0]}${d.length > 1 ? `.${d.slice(1, 7)}` : ''}e${this.e + d.length - 1}`;
      return sign + d + '0'.repeat(this.e);
    }
    const k = -this.e;
    let digits = d;
    if (digits.length <= k) digits = '0'.repeat(k - digits.length + 1) + digits;
    const cut = digits.length - k;
    const out = `${digits.slice(0, cut)}.${digits.slice(cut)}`.replace(/0+$/, '').replace(/\.$/, '');
    return sign + out;
  }

  /** Compact, lossless storage string for saves and JSON: plain or "d.dddeN". */
  toStorage() {
    if (this.n === 0n) return '0';
    const neg = this.n < 0n;
    const d = (neg ? -this.n : this.n).toString();
    const total = d.length + this.e;
    if (total <= 40 && this.e >= -12) return this.toString();
    // Keep every significant digit so storage round-trips without precision loss.
    const rest = d.slice(1).replace(/0+$/, '');
    const mant = rest ? `${d[0]}.${rest}` : d[0];
    return `${neg ? '-' : ''}${mant}e${this.e + d.length - 1}`;
  }

  toJSON() { return this.toStorage(); }
}

function groupThousands(digits) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Format a value for the UI. Never throws; invalid input shows "0".
 * - under 100,000: plain with commas (1,000 / 12,345)
 * - 100,000 to 999,999: K (100K / 999.99K)
 * - 1M to under 1 Googol: short names M, B, T, Qa … DTg, 2 decimals, truncated
 * - 1 Googol and above: "1 Googol", "1,000 Googol", "1M Googol", "1 Googol Googol"
 */
export function formatBig(value) {
  let b;
  try { b = Big.from(value); } catch { return '0'; }
  if (b.isZero()) return '0';
  const neg = b.sign < 0;
  const sign = neg ? '-' : '';
  const a = b.abs();
  const order = a.order();
  if (order < 0) return '0';
  if (order < 5) {
    return sign + groupThousands(a.trunc().toString());
  }
  if (order >= GOOGOL_ORDER) {
    const k = Math.floor(order / GOOGOL_ORDER);
    const mOrder = order - GOOGOL_ORDER * k;
    let part;
    if (mOrder < 5) {
      // Small Googol mantissa (1 to 99,999): keep up to 2 decimals, truncated.
      const mant = new Big(a.n, a.e - GOOGOL_ORDER * k);
      const scaled = mant.mulNum(100).floor();
      let q = scaled.e >= 0 ? scaled.n * tenpow(scaled.e) : scaled.n;
      if (q < 0n) q = -q;
      const whole = q / 100n;
      const frac2 = q % 100n;
      part = frac2 === 0n ? groupThousands(`${whole}`) : `${groupThousands(`${whole}`)}.${frac2.toString().padStart(2, '0').replace(/0+$/, '')}`;
    } else {
      part = formatBig(new Big(a.n, a.e - GOOGOL_ORDER * k));
    }
    if (k <= 3) return `${sign}${part}${' Googol'.repeat(k)}`;
    return `${sign}${part} Googol×${k}`;
  }
  const unit = Math.floor(order / 3);
  const scaled = new Big(a.n, a.e - (3 * unit - 2)).floor();
  // floor() keeps an exact integer as n x 10^e, so expand it to a plain BigInt.
  let q = scaled.e >= 0 ? scaled.n * tenpow(scaled.e) : scaled.n;
  if (q < 0n) q = -q;
  const whole = q / 100n;
  const frac2 = q % 100n;
  const frac = frac2 === 0n ? '' : `.${frac2.toString().padStart(2, '0').replace(/0+$/, '')}`;
  return `${sign}${whole}${frac}${SHORT_UNITS[unit] || ''}`;
}

/** Format with a fixed maximum of significant decimals for exact small numbers. */
export function formatBigExact(value) {
  const b = Big.from(value);
  if (b.abs().cmp(1000) < 0) return b.floor().toString();
  return formatBig(b);
}

export const MAX_LEADERBOARD_DIGITS = 5000;
/** True when the value is a non-negative integer we accept from the API. */
export function isNonNegativeDecimalString(v, maxDigits = MAX_LEADERBOARD_DIGITS) {
  if (typeof v !== 'string' || !/^\d+$/.test(v)) return false;
  const d = v.replace(/^0+/, '') || '0';
  return d.length <= maxDigits;
}
