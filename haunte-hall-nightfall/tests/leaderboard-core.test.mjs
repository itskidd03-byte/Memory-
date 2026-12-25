import test from 'node:test';
import assert from 'node:assert/strict';
import { Big, formatBig, formatBigExactWords, SHORT_UNITS, isNonNegativeDecimalString } from '../src/core/BigNum.js';
import { Wallet, WALLET_KEYS } from '../src/core/Wallet.js';
import {
  CHARACTER_MULTIPLIERS, CURRENCY_RESOURCE_KEYS, MAX_PRODUCTION_DOUBLERS, DOUBLER_BASE_COST, DOUBLER_COST_GROWTH,
  characterCurrencyMult, productionDoublers, doublerMult, doublerCost, currencyMultiplier, multiplierBreakdown,
  multiplierLabel, currentMultiplierLabel, multiplierSummaryText, normalizeCurrencyKey
} from '../src/core/Multipliers.js';
import {
  emptyStats, sanitizeStats, addStats, categoryScore, compareCategory, recordLocalRun, localBoardTop,
  loadLocalBoard, removeLocalPlayer, BOARD_CATEGORIES, LOCAL_BOARD_SLOT
} from '../src/core/LocalLeaderboard.js';

function memStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map
  };
}

test('Big stores exact values above 2^53 and does basic maths', () => {
  const a = Big.from('9007199254740993');
  assert.equal(a.toString(), '9007199254740993');
  assert.equal(a.add(1).toString(), '9007199254740994');
  assert.notEqual(String(9007199254740993 + 1), a.add(1).toString());
  assert.equal(Big.from(10).sub(25).toString(), '-15');
  assert.equal(Big.from('1.5').mulNum(2).toString(), '3');
  assert.equal(Big.from('0.1').add('0.2').toString(), '0.3');
  assert.equal(Big.from('7').divNum(2, 2).toString(), '3.5');
  assert.equal(Big.from('460').divNum(3, 2).toString(), '153.33');
  assert.equal(Big.from('2.5').mul('2.5').toString(), '6.25');
  assert.equal(Big.from('1e100').toString().length, 101);
  assert.equal(Big.from('1.25e1000').toStorage(), '1.25e1000');
  assert.equal(Big.from(Big.from('1.25e1000').toStorage()).toStorage(), '1.25e1000');
  assert.equal(Big.from(1e21).toString(), '1000000000000000000000');
  assert.equal(Big.from('-3.7').floor().toString(), '-4');
  assert.equal(Big.from('-3.7').trunc().toString(), '-3');
  assert.equal(Big.from('2.5').round().toString(), '3');
  assert.equal(Big.from('1e100').toNumber(), 1e100);
  assert.equal(Big.from('123').cmp('124'), -1);
  assert.equal(Big.from('1e100').cmp('1e99'), 1);
  assert.equal(Big.from('1e100').cmp('5'), 1);
  assert.equal(Big.from('5').cmp('1e100'), -1);
  assert.equal(Big.from('-5').cmp('-1e100'), 1);
  assert.equal(Big.pow2(10).toString(), '1024');
  assert.equal(Big.sum([1, '2.5', Big.from('3')]).toString(), '6.5');
  assert.equal(Big.from('abc').toString(), '0');
  assert.equal(Big.from(Infinity).toString(), '0');
});

test('formatBig uses the full short-number scale through Vigintillion and Googol', () => {
  assert.equal(formatBig(0), '0');
  assert.equal(formatBig(999), '999');
  assert.equal(formatBig(1000), '1,000');
  assert.equal(formatBig(12345), '12,345');
  assert.equal(formatBig(100000), '100,000');
  assert.equal(formatBig(999999), '999,999');
  assert.equal(formatBig(233.66), '233.66');
  assert.equal(formatBig(12345.678), '12,345.67');
  assert.equal(formatBig(1e6), 'one million');
  assert.equal(formatBig(1.5e6), '1.5 million');
  assert.equal(formatBig(233.66e6), '233.66 million');
  assert.equal(formatBig(1.25e9), '1.25 billion');
  assert.equal(formatBig(1e12), 'one trillion');
  assert.equal(formatBig(1e15), 'one quadrillion');
  assert.equal(formatBig(1e18), 'one quintillion');
  assert.equal(formatBig(1e21), 'one sextillion');
  assert.equal(formatBig(1e24), 'one septillion');
  assert.equal(formatBig(1e27), 'one octillion');
  assert.equal(formatBig(1e30), 'one nonillion');
  assert.equal(formatBig(1e33), 'one decillion');
  assert.equal(formatBig('1e36'), 'one undecillion');
  assert.equal(formatBig('1e63'), 'one vigintillion');
  assert.equal(formatBig('1e99'), 'one duotrigintillion');
  assert.equal(formatBig('1e100'), 'one googol');
  assert.equal(formatBig('1000e100'), 'one thousand googol');
  assert.equal(formatBig('1e106'), 'one million googol');
  assert.equal(formatBig('1e200'), 'one googol googol');
  assert.equal(formatBig('1e300'), 'one googol googol googol');
  assert.equal(formatBig('1e400'), 'one googol googol googol googol');
  assert.equal(formatBig('1e1000'), `one${' googol'.repeat(10)}`);
  assert.equal(formatBig(Big.from('1.23e100')), '1.23 googol');
  assert.equal(formatBig(Big.from('233.66e100')), '233.66 googol');
  assert.equal(formatBigExactWords('9000000000000000'), 'nine quadrillion');
  assert.equal(formatBigExactWords('9007199254740991'), 'nine quadrillion seven trillion one hundred ninety nine billion two hundred fifty four million seven hundred forty thousand nine hundred ninety one');
  assert.equal(formatBigExactWords('1234567'), 'one million two hundred thirty four thousand five hundred sixty seven');
  assert.equal(formatBigExactWords('1' + '0'.repeat(200)), 'one googol googol');
  assert.equal(formatBigExactWords('9' + '0'.repeat(200)), 'nine googol googol');
  assert.equal(formatBigExactWords('1' + '0'.repeat(300)), 'one googol googol googol');
  assert.equal(formatBigExactWords('1' + '0'.repeat(199) + '1'), 'one googol googol and one');
  assert.equal(formatBigExactWords('1' + '0'.repeat(200) + '1'), 'ten googol googol and one');
  assert.equal(formatBigExactWords('460'), 'four hundred sixty');
  assert.equal(SHORT_UNITS[20], 'NoDc');
  assert.equal(SHORT_UNITS[21], 'Vg');
  // Every listed progression step formats cleanly.
  for (const v of ['1000', '100000', '1e6', '1e9', '1e12', '1e15', '1e18', '1e21', '1e24', '1e27', '1e30', '1e33', '1e36', '1e39', '1e42', '1e45', '1e48', '1e51', '1e54', '1e57', '1e60', '1e63', '1e100']) {
    const out = formatBig(v);
    assert.ok(out.length > 0 && !/e\+/.test(out), `bad format for ${v}: ${out}`);
  }
  // Huge values never lose precision or show scientific notation unexpectedly.
  const huge = Big.from('123456789012345678901234567890');
  assert.equal(huge.add(1).toString(), '123456789012345678901234567891');
  assert.equal(formatBig(huge), '123.45 octillion');
  assert.equal(formatBig('-1500000'), '-1.5 million');
  assert.equal(isNonNegativeDecimalString('123456'), true);
  assert.equal(isNonNegativeDecimalString('-1'), false);
  assert.equal(isNonNegativeDecimalString('1.5'), false);
  assert.equal(isNonNegativeDecimalString(5), false);
});

test('huge balances stay compact and never build giant digit strings', () => {
  const huge = Big.from('1e100000');
  const withGain = huge.add(12345);
  assert.equal(withGain.toStorage(), '1e100000');
  assert.ok(formatBig(withGain).length < 80, 'HUD text stays short');
  assert.ok(formatBigExactWords(huge).length < 80, 'skill tree text stays short');
  assert.ok(formatBigExactWords('9'.repeat(500)).length < 80, 'long plain integer stays short in the skill tree');
  assert.ok(formatBigExactWords('1.2345678901234567890123456789e100000').length < 80, 'long mantissa stays short in the skill tree');
  const legacy = Big.from('1' + '0'.repeat(99990) + '123');
  assert.ok(legacy.toStorage().length < 80, 'old giant save strings load compact');
  assert.equal(Big.from('1.25e1000').div(100, 2).toStorage(), '1.25e998');
});

test('Wallet keeps exact balances and clamps at zero and the cap', () => {
  const w = new Wallet({ cash: 500, scrap: 100, power: 0, research: 0, gold: 0 });
  assert.equal(w.cash, 500);
  assert.deepEqual(w.text('ore'), '0');
  for (const k of WALLET_KEYS) assert.ok(w.text(k) !== undefined);
  const gained = w.add('cash', 250.75);
  assert.equal(gained.toString(), '250.75');
  assert.equal(w.text('cash'), '750.75');
  assert.equal(w.hasAtLeast('cash', 750), true);
  assert.equal(w.hasAtLeast('cash', 751), false);
  assert.equal(w.sub('cash', 1000).toString(), '750.75');
  assert.equal(w.cash, 0);
  assert.equal(w.take('scrap', 40), true);
  assert.equal(w.text('scrap'), '60');
  assert.equal(w.take('scrap', 61), false);
  // Exact big-number addition above 2^53.
  const big = new Wallet({ cash: '9007199254740993' });
  big.add('cash', 7);
  assert.equal(big.text('cash'), '9007199254741000');
  // Cap.
  const capped = new Wallet({ cash: 95 });
  const delta = capped.add('cash', 20, 100);
  assert.equal(delta.toString(), '5');
  assert.equal(capped.text('cash'), '100');
  // Storage round trip keeps Googol-scale values.
  const g = new Wallet({ cash: '1e100' });
  g.add('cash', '5e99');
  assert.equal(g.text('cash'), '1.5e100');
  assert.equal(formatBig(g.text('cash')), '1.5 googol');
  const back = Wallet.from(g.toStorage());
  assert.equal(back.text('cash'), '1.5e100');
  // Merge and mul.
  w.merge({ gold: 12, power: 3 });
  assert.equal(w.gold, 12);
  assert.equal(w.power, 3);
  w.mul('gold', 0.5);
  assert.equal(w.text('gold'), '6');
});

test('multipliers: Shawn has permanent x2 to every currency and doublers stack multiplicatively', () => {
  for (const k of CURRENCY_RESOURCE_KEYS) {
    assert.equal(characterCurrencyMult('shawn', k), 2);
    assert.equal(characterCurrencyMult('mara', k), 1);
    assert.equal(characterCurrencyMult('nobody', k), 1);
  }
  assert.equal(CHARACTER_MULTIPLIERS.shawn.all, 2);
  assert.equal(normalizeCurrencyKey('electric'), 'power');
  assert.equal(currencyMultiplier({}, 'shawn', 'cash'), 2);
  assert.equal(currencyMultiplier({}, 'shawn', 'electric'), 2);
  assert.equal(currencyMultiplier({}, 'mara', 'cash'), 1);
  const save = { data: { production: { doublers: 0 } } };
  assert.equal(doublerMult(save), 1);
  assert.equal(doublerCost(save), DOUBLER_BASE_COST);
  assert.equal(currencyMultiplier(save, 'shawn', 'cash'), 2);
  save.data.production.doublers = 1;
  assert.equal(doublerMult(save), 2);
  assert.equal(doublerCost(save), DOUBLER_BASE_COST * DOUBLER_COST_GROWTH);
  for (const k of CURRENCY_RESOURCE_KEYS) assert.equal(currencyMultiplier(save, 'shawn', k), 4);
  assert.equal(currencyMultiplier(save, 'mara', 'cash'), 2);
  save.data.production.doublers = 2;
  for (const k of CURRENCY_RESOURCE_KEYS) assert.equal(currencyMultiplier(save, 'shawn', k), 8);
  assert.equal(currencyMultiplier(save, 'mara', 'gold'), 4);
  save.data.production.doublers = 3;
  assert.equal(currencyMultiplier(save, 'shawn', 'cash'), 16);
  // Cap and repair.
  assert.equal(productionDoublers({ production: { doublers: 999 } }), MAX_PRODUCTION_DOUBLERS);
  assert.equal(productionDoublers({ production: { doublers: -5 } }), 0);
  assert.equal(doublerCost({ production: { doublers: MAX_PRODUCTION_DOUBLERS } }), null);
  // Stacking with prestige is applied once by the game layer; the multiplier module is pure.
  const b = multiplierBreakdown({ data: { production: { doublers: 2 } } }, 'shawn');
  assert.equal(b.character, 2);
  assert.equal(b.doublerLevel, 2);
  assert.equal(b.total, 8);
  assert.equal(multiplierLabel(8), 'x8');
  assert.equal(multiplierLabel(2), 'x2');
  assert.equal(currentMultiplierLabel({ data: { production: { doublers: 1 } } }, 'shawn'), 'x4');
  assert.match(multiplierSummaryText({ data: { production: { doublers: 3 } } }, 'shawn'), /^x16 \(Shawn x2 · x2 doublers x3 \(x8\)\)$/);
  assert.match(multiplierSummaryText({}, 'mara'), /^x1 \(no bonus yet\)$/);
  // Future characters only need a table entry; per-save overrides are supported.
  const custom = { data: { characterMultipliers: { tiff: { cash: 3, gold: 5 } } } };
  assert.equal(characterCurrencyMult('tiff', 'cash', custom), 3);
  assert.equal(characterCurrencyMult('tiff', 'gold', custom), 5);
  assert.equal(characterCurrencyMult('tiff', 'scrap', custom), 1);
  // Per-currency keys on a character entry.
  CHARACTER_MULTIPLIERS.temp = { cash: 4, scrap: 2 };
  assert.equal(characterCurrencyMult('temp', 'cash'), 4);
  assert.equal(characterCurrencyMult('temp', 'scrap'), 2);
  assert.equal(characterCurrencyMult('temp', 'gold'), 1);
  delete CHARACTER_MULTIPLIERS.temp;
});

test('local leaderboard records runs offline, ranks categories and tracks movement', () => {
  const storage = memStorage();
  assert.deepEqual(loadLocalBoard(storage).players, {});
  const s1 = recordLocalRun({ name: 'Shawn', character: 'shawn', cash: 460, scrap: 25, gold: 2, electric: 10, research: 12, nights: 2, kills: 3, bossKills: 1, playSeconds: 120, prestige: 0 }, storage);
  assert.equal(s1.stats.cash, '460');
  assert.equal(s1.stats.lifetime, '497');
  recordLocalRun({ name: 'Mara', character: 'mara', cash: 900, scrap: 0, gold: 0, electric: 0, research: 0, nights: 5, kills: 9, bossKills: 0, playSeconds: 300, prestige: 1 }, storage);
  // Second run for Shawn adds up and keeps the best night.
  const s2 = recordLocalRun({ name: 'shawn', character: 'shawn', cash: 1000, scrap: 5, gold: 0, electric: 0, research: 0, nights: 4, kills: 4, bossKills: 0, playSeconds: 60, prestige: 0 }, storage);
  assert.equal(s2.stats.cash, '1460');
  assert.equal(s2.stats.highestNight, 4);
  assert.equal(s2.stats.monstersKilled, 7);
  assert.equal(s2.stats.playSeconds, 180);
  const cashTop = localBoardTop('cash', 100, { storage, you: 'shawn' });
  assert.equal(cashTop.total, 2);
  assert.equal(cashTop.top[0].username, 'Shawn');
  assert.equal(cashTop.top[0].rank, 1);
  assert.equal(cashTop.top[0].score, '1460');
  assert.equal(cashTop.top[0].you, true);
  assert.equal(cashTop.top[1].username, 'Mara');
  assert.equal(cashTop.me.username, 'Shawn');
  const nightTop = localBoardTop('night', 100, { storage });
  assert.equal(nightTop.top[0].username, 'Mara');
  assert.equal(nightTop.top[0].score, 5);
  // Movement: Mara overtakes Shawn in cash on a new run.
  recordLocalRun({ name: 'Mara', character: 'mara', cash: 5000, scrap: 0, gold: 0, electric: 0, research: 0, nights: 0, kills: 0, bossKills: 0, playSeconds: 1, prestige: 1 }, storage);
  const after = localBoardTop('cash', 100, { storage });
  assert.equal(after.top[0].username, 'Mara');
  assert.equal(after.top[0].movement, 1);
  assert.equal(after.top[1].username, 'Shawn');
  assert.equal(after.top[1].movement, -1);
  // Local board works with no storage at all.
  const noStore = localBoardTop('cash', 100, { storage: null });
  assert.equal(noStore.total, 0);
  // Sanitizing bad data.
  const bad = sanitizeStats({ cash: '-50', scrap: 'abc', highestNight: -3, prestige: '2' });
  assert.equal(bad.cash, '0');
  assert.equal(bad.scrap, '0');
  assert.equal(bad.highestNight, 0);
  assert.equal(bad.prestige, 2);
  assert.deepEqual(Object.keys(emptyStats()).sort(), Object.keys(addStats({}, {})).sort());
  assert.deepEqual(BOARD_CATEGORIES.length, 12);
  assert.ok(BOARD_CATEGORIES.includes('research'), 'research is a board category');
  const researchTop = localBoardTop('research', 100, { storage });
  assert.equal(researchTop.top[0].username, 'Shawn');
  assert.equal(researchTop.top[0].score, '12');
  assert.equal(researchTop.top[1].score, '0');
  assert.equal(categoryScore({ cash: '1e100' }, 'cash'), '1e100');
  assert.equal(compareCategory('cash', { cash: '2e100' }, { cash: '1e100' }), 1);
  assert.equal(removeLocalPlayer('Mara', storage), true);
  assert.equal(loadLocalBoard(storage).players.mara, undefined);
  assert.ok(storage.getItem(LOCAL_BOARD_SLOT).includes('Shawn'));
});
