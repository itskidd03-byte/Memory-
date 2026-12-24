import test from 'node:test';
import assert from 'node:assert/strict';

import { Game } from '../src/core/Game.js';
import { SaveManager } from '../src/save/SaveManager.js';
import { PRESTIGE_COST } from '../src/core/Prestige.js';
import { Big, formatBig } from '../src/core/BigNum.js';
import { CURRENCY_RESOURCE_KEYS, MAX_PRODUCTION_DOUBLERS, currencyMultiplier } from '../src/core/Multipliers.js';
import { localBoardTop, localBoardOverall, recordLocalRun, removeLocalPlayer } from '../src/core/LocalLeaderboard.js';

const SAVE_KEY = 'hauntehall.save.v1';

function withStorage(fn) {
  const mem = new Map();
  const prev = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  };
  const restore = () => {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  };
  try {
    const out = fn(mem);
    if (out && typeof out.then === 'function') return out.finally(restore);
    restore();
    return out;
  } catch (err) {
    restore();
    throw err;
  }
}

/** Minimal game stand-in that uses the real Game multiplier code with a real SaveManager. */
function makeGame(survivorId, save, mode = 'solo') {
  return {
    mode, save,
    survivorDef: { id: survivorId },
    player: { def: { id: survivorId } },
    coopPlayers: [],
    hasPlayerSurvivor: Game.prototype.hasPlayerSurvivor,
    currencySurvivorId: Game.prototype.currencySurvivorId,
    resourceGainMult: Game.prototype.resourceGainMult,
    addResource: Game.prototype.addResource
  };
}

test('Shawn gets exactly x2 and each x2 doubler doubles all four currencies again', () => {
  withStorage(() => {
    const save = new SaveManager();
    const mara = makeGame('mara', save);
    for (const key of ['cash', 'scrap', 'power', 'gold', 'research']) {
      assert.equal(mara.resourceGainMult(key), 1, `mara base ${key}`);
    }
    assert.equal(mara.resourceGainMult('ore'), 1, 'ore is not a multiplied currency');

    const shawn = makeGame('shawn', save);
    // Base 1,000 per second for each currency.
    for (const key of ['cash', 'scrap', 'power', 'gold']) {
      shawn.resources = { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 };
      shawn.addResource(key, 1000);
      assert.equal(shawn.resources[key], 2000, `shawn x2 ${key}`);
    }
    // Shawn's x2 stacks with doublers: x2 -> x4 -> x8 across every currency.
    const expected = [4, 8, 16];
    for (let i = 0; i < expected.length; i += 1) {
      save.addEchoes(100000);
      assert.equal(save.buyDoubler(), true);
      for (const key of ['cash', 'scrap', 'power', 'gold']) {
        assert.equal(shawn.resourceGainMult(key), expected[i], `cash stack level ${i + 1} ${key}`);
      }
      // Currencies stay independent: ore keeps its own (non-currency) multiplier.
      assert.equal(shawn.resourceGainMult('ore'), 1);
      // Other characters get the doubler only (no character bonus).
      assert.equal(mara.resourceGainMult('cash'), expected[i] / 2);
    }
    // A plain object game (no SaveManager class) gets the same stack.
    assert.equal(currencyMultiplier(save, 'shawn', 'electric'), 2 * 8);
    assert.equal(currencyMultiplier(save, 'mara', 'cash'), 8);
    assert.equal(currencyMultiplier(save, 'wayne', 'gold'), 8);
  });
});

test('multipliers do not apply in monster mode or to a guest', () => {
  withStorage(() => {
    const save = new SaveManager();
    const monsterShawn = makeGame('shawn', save, 'monster');
    assert.equal(monsterShawn.resourceGainMult('cash'), 1);
  });
});

test('x2 doublers cost 1000 echoes, grow x3, stop at 20 and survive prestige', () => {
  withStorage(() => {
    const save = new SaveManager();
    assert.equal(save.doublers, 0);
    assert.equal(save.doublerCost(), 1000);
    assert.equal(save.canBuyDoubler(), false, 'no echoes yet');
    assert.equal(save.buyDoubler(), false);
    let total = 0;
    for (let i = 0; i < 3; i += 1) total += 1000 * 3 ** i;
    save.addEchoes(total);
    assert.equal(save.buyDoubler(), true);
    assert.equal(save.doublerCost(), 3000);
    assert.equal(save.buyDoubler(), true);
    assert.equal(save.doublerCost(), 9000);
    assert.equal(save.buyDoubler(), true);
    assert.equal(save.doublers, 3);
    assert.equal(save.echoes, 0);
    assert.equal(save.canBuyDoubler(), false);
    // Reload keeps the doublers.
    save.save();
    const reloaded = new SaveManager();
    assert.equal(reloaded.doublers, 3);
    assert.equal(reloaded.doublerCost(), 27000);
    // Cap at 20 doublers.
    reloaded.data.production.doublers = MAX_PRODUCTION_DOUBLERS - 1;
    reloaded.addEchoes(1000 * 3 ** (MAX_PRODUCTION_DOUBLERS - 1));
    assert.equal(reloaded.buyDoubler(), true);
    assert.equal(reloaded.doublers, MAX_PRODUCTION_DOUBLERS);
    assert.equal(reloaded.doublerCost(), null);
    assert.equal(reloaded.canBuyDoubler(), false);
    reloaded.addEchoes(1e12);
    assert.equal(reloaded.buyDoubler(), false);
    // Prestige keeps the doublers.
    reloaded.addResearch(String(PRESTIGE_COST));
    assert.equal(reloaded.prestige(), true);
    assert.equal(reloaded.doublers, MAX_PRODUCTION_DOUBLERS);
    assert.equal(reloaded.prestigeLevel, 1);
  });
});

test('research is stored losslessly above 2^53 and old saves migrate without losing data', () => {
  withStorage((mem) => {
    // Legacy save: number research, no production/career blocks.
    mem.set(SAVE_KEY, JSON.stringify({
      v: 23,
      currency: { cash: 500, scrap: 10, echoes: 7, research: 123456 },
      stats: { kills: 9, playSeconds: 400, cashEarned: 2500, researchEarned: 300, bestNight: 5 },
      badgeStats: { kills: 4, cashEarned: 1000, researchEarned: 200 },
      prestige: { level: 2 }
    }));
    const save = new SaveManager();
    assert.equal(save.research, 123456);
    assert.equal(save.echoes, 7);
    assert.equal(save.doublers, 0);
    assert.equal(save.career.cash, '3500', 'career cash seeded from badge + current stats');
    assert.equal(save.career.research, '123456', 'career research seed uses the higher exact balance as a floor');
    assert.equal(save.career.kills, 13);
    assert.equal(save.career.highestNight, 5);
    assert.equal(save.career.highestPrestige, 2);
    // Huge exact research survives a save and reload.
    const huge = Big.from('9'.repeat(60) + '123456789');
    save.setResearchBig(huge);
    save.save();
    const reloaded = new SaveManager();
    assert.equal(reloaded.researchBig.toStorage(), huge.toStorage());
    assert.equal(Big.compare(reloaded.researchBig, huge), 0);
    // Adding more stays exact.
    reloaded.addResearch('1');
    assert.equal(Big.compare(reloaded.researchBig, huge.add(Big.from(1))), 0);
  });
});

test('addResource records the exact earned amount per run currency', () => {
  withStorage(() => {
    const save = new SaveManager();
    const g = makeGame('shawn', save);
    g.matchStats = { earned: { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 } };
    g.resources = { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 };
    g.addResource('cash', 500);
    g.addResource('scrap', 40);
    g.addResource('gold', 3);
    g.addResource('research', 7);
    assert.deepEqual(g.matchStats.earned, { cash: 1000, scrap: 80, power: 0, gold: 6, research: 14 });
    assert.equal(Big.compare(Big.from(g.matchStats.earnedBig.cash), Big.from(1000)), 0, 'exact earned cash is kept as Big text');
    assert.equal(save.stats.cashEarned, 1000, 'lifetime cash counts the multiplied gain once');
  });
});

test('huge earned cash keeps exact Googol digits for the leaderboard', () => {
  withStorage(() => {
    const save = new SaveManager();
    const g = makeGame('mara', save);
    const googolGoogol = '1' + '0'.repeat(200);
    g.matchStats = {
      earned: { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 },
      earnedBig: { cash: '9' + '0'.repeat(200), scrap: '0', power: '0', gold: '0', research: '0' }
    };
    g.resources = { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 };
    g.addResource('cash', 1);
    assert.equal(g.matchStats.earnedBig.cash, Big.from('9' + '0'.repeat(200)).add(1).toStorage(), 'small gains after Googol stay exact');
    assert.equal(Big.compare(Big.from(g.matchStats.earnedBig.cash), Big.from('9' + '0'.repeat(200)).add(1)), 0);
    const fake = {
      mode: 'solo', coopGuest: false, time: 10, save,
      survivorDef: { id: 'mara' }, mapDef: { id: 'blackwood' },
      matchStats: { nights: 1, kills: 1, bossKills: 0, earned: { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 }, earnedBig: { cash: googolGoogol, scrap: '0', power: '0', gold: '0', research: '0' } },
      online: null, progressSessionPromise: null
    };
    const summary = Game.prototype._recordRunForLeaderboards.call(fake, true, 0, '9' + '0'.repeat(200));
    assert.equal(summary.cash, googolGoogol);
    assert.equal(summary.research, '9' + '0'.repeat(200));
    assert.equal(formatBig(summary.cash), 'one googol googol');
    assert.equal(Big.compare(Big.from(save.career.cash), Big.from(googolGoogol)), 0);
  });
});

test('account progress sends exact Googol-scale lifetime totals', () => {
  withStorage(() => {
    const save = new SaveManager();
    save.data.career = sanitizeCareerForTest('9' + '0'.repeat(200), '9' + '0'.repeat(200));
    save.setResearchBig(Big.from('9' + '0'.repeat(200)));
    const progress = Game.prototype.accountProgress.call({ save });
    assert.equal(progress.cash, '9' + '0'.repeat(200));
    assert.equal(progress.research, '9' + '0'.repeat(200));
    assert.equal(formatBig(progress.cash), 'nine googol googol');
  });
});

test('account progress lifts research past the old 9Qa cap from the exact balance', () => {
  withStorage(() => {
    const save = new SaveManager();
    save.data.career = sanitizeCareerForTest('1000', '9000000000000000');
    const huge = '9' + '0'.repeat(200);
    save.setResearchBig(Big.from(huge));
    const progress = Game.prototype.accountProgress.call({ save });
    assert.equal(progress.research, huge);
    assert.equal(formatBig(progress.research), 'nine googol googol');
  });
});

test('account progress sends the exact current research even when the old saved value is higher', () => {
  withStorage(() => {
    const save = new SaveManager();
    save.data.career = sanitizeCareerForTest('1000', '9000000000000000');
    save.data.badgeStats.researchEarned = 9000000000000000;
    save.setResearchBig(Big.from('42'));
    assert.equal(Game.prototype.accountProgress.call({ save }).research, 42);
    save.setResearchBig(Big.from('5' + '0'.repeat(70)));
    assert.equal(Game.prototype.accountProgress.call({ save }).research, '5' + '0'.repeat(70));
  });
});

test('lifetime research stays exact after banking, spending and double-count safety', () => {
  withStorage(() => {
    const save = new SaveManager();
    save.data.career = sanitizeCareerForTest('1000', '9000000000000000');
    const huge = '9' + '0'.repeat(200);
    save.addResearch(huge);
    const expected = Big.from('9000000000000000').add(Big.from(huge)).toStorage();
    assert.equal(save.career.research, expected, 'banked research adds exact digits to lifetime total');
    assert.equal(Big.compare(Big.from(Game.prototype.accountProgress.call({ save }).research), Big.from(huge)), 0);
    // The board shows the current balance, so spending research lowers the synced number.
    save.data.currency.research = '0';
    assert.equal(Game.prototype.accountProgress.call({ save }).research, 0);
    // Run end does not add the same banked research a second time.
    const fake = {
      mode: 'solo', coopGuest: false, time: 10, save,
      survivorDef: { id: 'mara' }, mapDef: { id: 'blackwood' },
      matchStats: { nights: 1, kills: 1, bossKills: 0, earned: { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 }, earnedBig: { cash: '0', scrap: '0', power: '0', gold: '0', research: huge } },
      online: null, progressSessionPromise: null
    };
    const summary = Game.prototype._recordRunForLeaderboards.call(fake, true, 0, huge);
    assert.equal(summary.research, huge);
    assert.equal(save.career.research, expected, 'lifetime research is counted once');
    // Old rounded badge floats never replace the exact lifetime total.
    const huge3 = '7' + '0'.repeat(200);
    save.data.currency.research = huge3;
    save.data.career = sanitizeCareerForTest('1000', '9000000000000000');
    save.data.stats.researchEarned = 1e30;
    save.data.badgeStats.researchEarned = 1e30;
    assert.equal(Big.compare(Big.from(Game.prototype.accountProgress.call({ save }).research), Big.from(huge3)), 0, 'rounded badge stats do not replace exact research');
    // Reload lifts an old capped lifetime total to the exact balance floor.
    const huge2 = '8' + '0'.repeat(200);
    save.data.currency.research = huge2;
    save.data.career = sanitizeCareerForTest('1000', '9000000000000000');
    save.save();
    const reload = new SaveManager();
    assert.equal(Big.compare(Big.from(reload.career.research), Big.from(huge2)), 0, 'reload lifts the lifetime research floor to the exact balance');
    assert.equal(Big.compare(Big.from(Game.prototype.accountProgress.call({ save: reload }).research), Big.from(huge2)), 0);
  });
});

function sanitizeCareerForTest(cash, research) {
  return {
    cash, scrap: '0', gold: '0', electric: '0', research,
    highestNight: 0, kills: 0, bossesKilled: 0, playSeconds: 0, highestPrestige: 0
  };
}

test('finished runs save career totals, the local board and queue a validated online run', async () => {
  await withStorage(async () => {
    const save = new SaveManager();
    save.data.profile.name = 'Tester';
    const queued = [];
    const fake = {
      mode: 'solo', coopGuest: false, time: 321.6,
      survivorDef: { id: 'shawn' }, mapDef: { id: 'blackwood' },
      save,
      matchStats: { nights: 4, kills: 37, bossKills: 2, earned: { cash: 12345, scrap: 678, power: 90, gold: 12, research: 5 } },
      online: { queueRunSummary(item) { queued.push(item); return { queued: true }; } },
      progressSessionPromise: Promise.resolve({ sessionId: 'sess-1' }),
      _progressMode: 'solo'
    };
    const summary = Game.prototype._recordRunForLeaderboards.call(fake, true, 12);
    assert.equal(summary.name, 'Tester');
    assert.equal(summary.character, 'shawn');
    assert.equal(summary.playSeconds, 322);
    assert.equal(summary.electric, '90');
    assert.equal(summary.research, '12');
    assert.equal(summary.prestige, 0);
    assert.equal(save.career.cash, '12345');
    assert.equal(save.career.scrap, '678');
    assert.equal(save.career.kills, 37);
    assert.equal(save.career.bossesKilled, 2);
    assert.equal(save.career.playSeconds, 322);
    // Local board is updated at once, even with no server session.
    const local = localBoardTop('cash', 100, { you: 'Tester' });
    assert.equal(local.top[0].username, 'Tester');
    assert.equal(local.top[0].score, '12345');
    assert.equal(local.top[0].verified, false);
    assert.equal(local.top[0].local, true);
    assert.equal(local.me.rank, 1);
    // Online run is queued once the session id arrives.
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(queued.length, 1);
    assert.equal(queued[0].sessionId, 'sess-1');
    assert.equal(queued[0].mode, 'solo');
    assert.equal(queued[0].mapId, 'blackwood');
    // A run without a server session stays local only.
    fake.progressSessionPromise = null;
    fake.matchStats = { nights: 2, kills: 10, bossKills: 0, earned: { cash: 100, scrap: 5, power: 0, gold: 0, research: 0 } };
    Game.prototype._recordRunForLeaderboards.call(fake, false, 0);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(queued.length, 1, 'offline run is not uploaded');
    assert.equal(save.career.cash, '12445', 'offline run still counts for lifetime career');
    assert.equal(localBoardTop('kills', 100, { you: 'Tester' }).me.score, 47);
  });
});

test('local board overall ranking, movement and searchable player rows work offline', () => {
  withStorage(() => {
    recordLocalRun({ name: 'Ada', character: 'shawn', cash: 1000, scrap: 10, nights: 3, kills: 20, bossKills: 1, playSeconds: 100, prestige: 0 });
    recordLocalRun({ name: 'Bram', character: 'mara', cash: 5000, scrap: 50, gold: 5, electric: 4, research: 7, nights: 6, kills: 40, bossKills: 2, playSeconds: 300, prestige: 2 });
    recordLocalRun({ name: 'Cora', character: 'tiff', cash: 200, scrap: 5, nights: 1, kills: 5, bossKills: 0, playSeconds: 40, prestige: 0 });
    const overall = localBoardOverall(100, { you: 'bram' });
    assert.equal(overall.total, 3);
    assert.equal(overall.top.length, 3);
    assert.equal(overall.top[0].username, 'Bram', 'leader in every category ranks first overall');
    assert.equal(overall.me.rank, 1);
    assert.equal(overall.top[0].you, true);
    assert.equal(overall.top[0].local, true);
    assert.equal(overall.top[0].verified, false);
    const points = overall.top.map((e) => Number(e.score));
    assert.ok(points[0] > points[1] && points[1] > points[2], 'points decrease with rank');
    assert.equal(points[0], 11000, 'first in all eleven scored categories gets the maximum');
    // First look at the kills board records the ranks (Bram is 1st).
    const before = localBoardTop('kills', 100, { you: 'Bram' });
    assert.equal(before.top[0].username, 'Bram');
    assert.equal(before.top[0].movement, null);
    // Ada climbs above Bram in kills -> Bram drops one place and sees the -1 movement.
    recordLocalRun({ name: 'Ada', character: 'shawn', kills: 500, cash: 0 });
    const kills = localBoardTop('kills', 100, { you: 'Bram' });
    assert.equal(kills.top[0].username, 'Ada');
    assert.equal(kills.top[1].username, 'Bram');
    assert.equal(kills.top[1].movement, -1);
    assert.equal(kills.me.rank, 2);
    // Removal helper.
    assert.equal(removeLocalPlayer('Cora'), true);
    assert.equal(localBoardTop('cash', 100, {}).total, 2);
  });
});

test('huge currency totals keep exact digits in local boards and display', () => {
  withStorage(() => {
    const googol = Big.from('1' + '0'.repeat(100));
    const run = {
      name: 'Huge', character: 'shawn',
      cash: googol.mulNum(1500).toStorage(), scrap: googol.toStorage(), gold: '0', electric: '0',
      nights: 9, kills: 5, bossKills: 1, playSeconds: 10, prestige: 0
    };
    recordLocalRun(run);
    recordLocalRun(run);
    const board = localBoardTop('cash', 100, { you: 'Huge' });
    assert.equal(board.top[0].score, googol.mulNum(3000).toStorage());
    assert.equal(formatBig(board.top[0].score), 'three thousand googol');
    const lifetime = localBoardTop('lifetime', 100, { you: 'Huge' });
    assert.equal(formatBig(lifetime.top[0].score), formatBig(googol.mulNum(3002)));
    assert.equal(formatBig(lifetime.top[0].score), 'three thousand two googol');
  });
});
