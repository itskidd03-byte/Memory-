/**
 * BigNum.js — arbitrary-precision decimal numbers for currency.
 *
 * A Big value is stored as (n, e): value = n × 10^e, where n is a BigInt and
 * e is an integer. It never uses IEEE-754 floats for storage, so values above
 * 2^53 (and up to Googol and far beyond) keep every digit.
 *
 * Display uses short-scale words: thousand, million, billion ... duotrigintillion
 * (10^99). From one googol (10^100) up the value repeats "googol" to match
 * the number: "one googol", "one googol googol", "one googol googol googol".
 */

const SMALL_POW10 = Array.from({ length: 31 }, (_, i) => 10n ** BigInt(i));
function tenpow(k) {
  return k <= 30 ? SMALL_POW10[k] : 10n ** BigInt(k);
}

/** Keep at most this many significant digits in a coefficient. */
const MAX_SIG_DIGITS = 512;

/** Short-scale unit names. Index i is 10^(3i). Index 33 is 10^99 (DTg). */
export const SHORT_UNITS = [
  '', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc',
  'UDc', 'DDc', 'TDc', 'QaDc', 'QiDc', 'SxDc', 'SpDc', 'OcDc', 'NoDc',
  'Vg', 'UVg', 'DVg', 'TVg', 'QaVg', 'QiVg', 'SxVg', 'SpVg', 'OcVg', 'NoVg',
  'Tg', 'UTg', 'DTg'
];
export const GOOGOL_ORDER = 100;

/** Full short-scale words. Index i is 10^(3i). Index 33 is 10^99. */
export const SHORT_UNIT_WORDS = [
  '', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion',
  'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion',
  'undecillion', 'duodecillion', 'tredecillion', 'quattuordecillion',
  'quindecillion', 'sexdecillion', 'septendecillion', 'octodecillion',
  'novemdecillion', 'vigintillion', 'unvigintillion', 'duovigintillion',
  'tresvigintillion', 'quattuorvigintillion', 'quinvigintillion',
  'sesvigintillion', 'septemvigintillion', 'octovigintillion',
  'novemvigintillion', 'trigintillion', 'untrigintillion', 'duotrigintillion'
];

const ONES_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS_WORDS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const DIGIT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const MAX_GOOGOL_WORDS = 32;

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
    // Canonical form: move trailing zeros of n into e.
    while (bn % 10n === 0n) {
      bn /= 10n;
      be += 1;
    }
    // Extremely large values keep their leading digits and exponent only.
    // This prevents giant digit strings from freezing the HUD and skill tree.
    const neg = bn < 0n;
    const digits = (neg ? -bn : bn).toString();
    if (digits.length > MAX_SIG_DIGITS) {
      const drop = digits.length - MAX_SIG_DIGITS;
      const kept = BigInt(digits.slice(0, MAX_SIG_DIGITS));
      bn = neg ? -kept : kept;
      be += drop;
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
    let digits = (intPart + frac).replace(/^0+/, '') || '0';
    let e = exp - frac.length;
    if (digits.length > MAX_SIG_DIGITS) {
      e += digits.length - MAX_SIG_DIGITS;
      digits = digits.slice(0, MAX_SIG_DIGITS);
    }
    return new Big(sign * BigInt(digits), e);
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
      if (diff > MAX_SIG_DIGITS) return this;
      return new Big(this.n * tenpow(diff) + b.n, b.e);
    }
    const diff = b.e - this.e;
    if (diff > MAX_SIG_DIGITS) return b;
    return new Big(b.n * tenpow(diff) + this.n, this.e);
  }

  sub(other) {
    const b = Big.from(other);
    if (b.n === 0n) return this;
    if (this.n === 0n) return b.neg();
    if (this.e === b.e) return new Big(this.n - b.n, this.e);
    if (this.e > b.e) {
      const diff = this.e - b.e;
      if (diff > MAX_SIG_DIGITS) return this;
      return new Big(this.n * tenpow(diff) - b.n, b.e);
    }
    const diff = b.e - this.e;
    if (diff > MAX_SIG_DIGITS) return b.neg();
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
    const diff = this.e - b.e + p;
    let n;
    if (diff > MAX_SIG_DIGITS) {
      const shift = MAX_SIG_DIGITS;
      n = (this.n * tenpow(shift)) / b.n;
      return new Big(n, diff - shift - p);
    }
    if (diff < -MAX_SIG_DIGITS) return Big.zero;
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
    if (k > MAX_SIG_DIGITS) return this.n < 0n ? new Big(-1n, 0) : Big.zero;
    const d = tenpow(k);
    let q = this.n / d;
    if (this.n < 0n && this.n % d !== 0n) q -= 1n;
    return new Big(q, 0);
  }

  /** Truncate toward zero. */
  trunc() {
    if (this.e >= 0 || this.n === 0n) return this;
    const k = -this.e;
    if (k > MAX_SIG_DIGITS) return Big.zero;
    return new Big(this.n / tenpow(k), 0);
  }

  /** Round half away from zero. */
  round() {
    if (this.e >= 0 || this.n === 0n) return this;
    const k = -this.e;
    if (k > MAX_SIG_DIGITS) return Big.zero;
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

/** Words for 0..999. */
function underThousandWords(n) {
  n = Math.floor(Number(n) || 0);
  if (n <= 0) return '';
  if (n < 20) return ONES_WORDS[n];
  if (n < 100) {
    const t = Math.floor(n / 10), o = n % 10;
    return o ? `${TENS_WORDS[t]} ${ONES_WORDS[o]}` : TENS_WORDS[t];
  }
  const h = Math.floor(n / 100), r = n % 100;
  return r ? `${ONES_WORDS[h]} hundred ${underThousandWords(r)}` : `${ONES_WORDS[h]} hundred`;
}

/** Decimal digits 00..99 said one by one, with trailing zeros dropped (50 -> "five"). */
function decimalWords(frac2) {
  if (!frac2) return '';
  const s = String(frac2).padStart(2, '0').replace(/0+$/, '');
  return s.split('').map((d) => DIGIT_WORDS[Number(d)]).join(' ');
}

/** Exact words for a non-negative integer Big below one googol. */
function integerWordsBig(b) {
  const s = b.floor().toString();
  if (s === '0') return 'zero';
  const groups = [];
  for (let i = s.length; i > 0; i -= 3) groups.push(Number(s.slice(Math.max(0, i - 3), i)));
  const parts = [];
  for (let g = groups.length - 1; g >= 0; g--) {
    const v = groups[g];
    if (!v) continue;
    const name = SHORT_UNIT_WORDS[g] || '';
    parts.push(`${underThousandWords(v)}${name ? ` ${name}` : ''}`);
  }
  return parts.join(' ');
}

function scaleToHundredths(a) {
  const scaled = a.mulNum(100).floor();
  let q = scaled.e >= 0 ? scaled.n * tenpow(scaled.e) : scaled.n;
  if (q < 0n) q = -q;
  return { whole: q / 100n, frac2: Number(q % 100n) };
}

/** Digits for a decimal value with up to 2 decimal places, trailing zeros trimmed. */
function decimalDigits(whole, frac2, group = false) {
  const wholeText = group ? groupThousands(whole.toString()) : whole.toString();
  if (!frac2) return wholeText;
  const fracText = String(frac2).padStart(2, '0').replace(/0+$/, '');
  return `${wholeText}.${fracText}`;
}

/** Digits for a fractional value, or null when the value has no hundredths. */
function fractionDigits(a) {
  const { whole, frac2 } = scaleToHundredths(a);
  return frac2 ? decimalDigits(whole, frac2) : null;
}

/** Words for a small positive number under 1,000, keeping 2 decimals as point digits. */
function smallDecimalWords(a) {
  const { whole, frac2 } = scaleToHundredths(a);
  const frac = decimalWords(frac2);
  return `${underThousandWords(Number(whole)) || 'zero'}${frac ? ` point ${frac}` : ''}`;
}

function formatBigPositiveWords(a) {
  const order = a.order();
  if (order >= GOOGOL_ORDER) {
    const k = Math.floor(order / GOOGOL_ORDER);
    const part = new Big(a.n, a.e - GOOGOL_ORDER * k);
    const partOrder = part.order();
    let partText = fractionDigits(part);
    if (partText === null) {
      if (partOrder < 3) partText = smallDecimalWords(part);
      else if (partOrder < 6) partText = integerWordsBig(part.floor());
      else partText = formatBigPositiveWords(part);
    }
    if (k <= MAX_GOOGOL_WORDS) return `${partText}${' googol'.repeat(k)}`;
    return `${partText} googol × ${k}`;
  }
  if (order < 6) {
    const { whole, frac2 } = scaleToHundredths(a);
    return decimalDigits(whole, frac2, true);
  }
  const unit = Math.floor(order / 3);
  const scaled = new Big(a.n, a.e - (3 * unit - 2)).floor();
  // floor() keeps an exact integer as n x 10^e, so expand it to a plain BigInt.
  let q = scaled.e >= 0 ? scaled.n * tenpow(scaled.e) : scaled.n;
  if (q < 0n) q = -q;
  const whole = q / 100n;
  const frac2 = Number(q % 100n);
  const name = SHORT_UNIT_WORDS[unit] || '';
  if (frac2) return `${decimalDigits(whole, frac2)}${name ? ` ${name}` : ''}`;
  return `${underThousandWords(Number(whole))}${name ? ` ${name}` : ''}`;
}

/**
 * Format a value for the UI. Never throws; invalid input shows "0".
 * - under 1,000,000: digits with up to 2 decimals (233.66, 12,345)
 * - 1,000,000 and above: short-scale words; fractional values use digits
 *   (one million, 1.5 million, 233.66 billion)
 * - 1 googol and above: repeat "googol" to match the number
 *   (one googol, 1.5 googol, one googol googol, one googol googol googol)
 */
export function formatBig(value) {
  let b;
  try { b = Big.from(value); } catch { return '0'; }
  if (b.isZero()) return '0';
  const sign = b.sign < 0 ? '-' : '';
  return sign + formatBigPositiveWords(b.abs());
}

/**
 * Exact words for a non-negative whole number. Values below one googol spell
 * every digit group. Googol-scale values repeat "googol" and keep any remainder
 * exact after "and" (for example "one googol googol and one").
 */
function exactIntegerWords(a) {
  if (a.isZero()) return 'zero';
  const order = a.order();
  if (order < GOOGOL_ORDER) return integerWordsBig(a);
  const k = Math.floor(order / GOOGOL_ORDER);
  const factor = new Big(1n, GOOGOL_ORDER * k);
  const q = new Big(a.n, a.e - GOOGOL_ORDER * k).floor();
  const r = a.sub(q.mul(factor));
  const partText = exactIntegerWords(q);
  const googols = k <= MAX_GOOGOL_WORDS ? ' googol'.repeat(k) : ` googol × ${k}`;
  return `${partText}${googols}${r.sign > 0 ? ` and ${exactIntegerWords(r)}` : ''}`;
}

/** Long exact-word strings are replaced by a short scientific value for the UI. */
const MAX_EXACT_WORDS_LENGTH = 180;
function compactBigText(a) {
  const d = (a.n < 0n ? -a.n : a.n).toString();
  const mant = d.length > 1 ? `${d[0]}.${d.slice(1, 4).replace(/0+$/, '')}`.replace(/\.$/, '') : d[0];
  return `${a.sign < 0 ? '-' : ''}${mant}e${a.order()}`;
}

export function formatBigExactWords(value) {
  let b;
  try { b = Big.from(value); } catch { return '0'; }
  if (b.sign <= 0) return '0';
  const a = b.abs().floor();
  if (a.isZero()) return '0';
  const words = exactIntegerWords(a);
  if (words.length <= MAX_EXACT_WORDS_LENGTH) return words;
  return compactBigText(a);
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
