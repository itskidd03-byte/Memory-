/**
 * Browser smoke test for HAUNTE HALL — Nightfall.
 *
 * Usage:
 *   npm i -D playwright && npx playwright install chromium
 *   node scripts/smoke.mjs https://haunte-hall-nightfall-zgibll-preview.freebuff.site/
 *
 * Checks: menu boot, music playlist, match start, claim, build, upgrade,
 * sleep income, dawn, results, save and save reload. Exits 1 on any failure.
 */
const url = process.argv[2] || 'http://localhost:3000/';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Smoke test needs Playwright: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, ok: Boolean(cond), detail: String(detail ?? '') });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const pageErrors = [];
page.on('pageerror', (err) => pageErrors.push(String(err)));

try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.__game && window.__game.state === 'menu', null, { timeout: 90000 });
  check('menu boots', true, url);

  const boot = await page.evaluate(() => ({
    errors: window.__errors?.() || [],
    core: window.__models?.list().core?.length ?? 0,
    failed: window.__models?.list().failed?.length ?? 0
  }));
  check('no boot errors', boot.errors.length === 0 && boot.failed === 0, `core ${boot.core}, errors ${boot.errors.length}`);

  // ---- music ----
  const music0 = await page.evaluate(() => {
    const a = window.__game.audio;
    if (a.musicEl?.paused) a.unlockMusic?.();
    return { track: a.currentTrack, src: a.musicEl?.getAttribute('src') || '', volume: a.musicVolume };
  });
  check('menu music plays from the playlist', music0.track === 'menu' && music0.src.includes('/audio/menu.mp3'), music0.src);

  // ---- match start ----
  await page.evaluate(() => {
    const g = window.__game;
    g.save.data.tutorialDone = true;
    g.startMatch({ mode: 'solo', mapId: 'blackwood', survivorId: 'mara' });
  });
  await page.waitForTimeout(500);
  const start = await page.evaluate(() => {
    const g = window.__game;
    return {
      state: g.state, phase: g.phase, night: g.night, mode: g.mode,
      alive: g.player?.alive, cash: g.resources.cash, scrap: g.resources.scrap,
      track: g.audio.currentTrack, rooms: g.world.rooms.length,
      hint: document.getElementById('txt-hint')?.textContent || ''
    };
  });
  check('match starts in prep', start.state === 'playing' && start.phase === 'prep' && start.night === 1 && start.alive, `${start.rooms} rooms`);
  check('music keeps playing after match start', start.track === 'menu', `track ${start.track}`);
  check('prep hint shows the next step', /bedroom/i.test(start.hint), start.hint);

  // ---- claim ----
  const claim = await page.evaluate(() => {
    const g = window.__game;
    const room = g.world.rooms.find((r) => !r.owner);
    const p = g.player;
    p.x = room.center.x; p.z = room.center.z;
    for (const s of g.world.scrap) if (Math.hypot(s.x - p.x, s.z - p.z) < 3) s.taken = true;
    g.interact();
    return { owner: room.owner, isPlayerRoom: g.playerRoom === room, name: room.name, buildOpen: !document.getElementById('build-panel').classList.contains('hidden') };
  });
  check('claim a bedroom with USE', claim.owner === 'player' && claim.isPlayerRoom, claim.name);

  // ---- build shop and build ----
  const shop = await page.evaluate(() => {
    const g = window.__game;
    if (document.getElementById('build-panel').classList.contains('hidden')) g.openBuild();
    const items = [...document.querySelectorAll('#build-grid .build-item')];
    const tabs = [...document.querySelectorAll('#build-tabs .build-tab')];
    const main = {
      count: items.length,
      hasBed: items.some((e) => /\bbed\b/i.test(e.innerText)),
      tabs: tabs.map((t) => t.textContent.trim())
    };
    // Turret cards sit on their own tab now.
    const turretTab = tabs.find((t) => /turret/i.test(t.textContent));
    if (turretTab) turretTab.click();
    const turretItems = [...document.querySelectorAll('#build-grid .build-item')];
    const hasMissile = turretItems.some((e) => /missile battery/i.test(e.innerText));
    tabs[0]?.click();
    return {
      open: !document.getElementById('build-panel').classList.contains('hidden'),
      items: main.count,
      hasBed: main.hasBed,
      tabs: main.tabs,
      hasMissile,
      res: document.getElementById('build-res')?.textContent || ''
    };
  });
  check('build shop opens on the Structures tab with Bed and category tabs', shop.open && shop.items === 12 && shop.hasBed && shop.tabs.length >= 5, `${shop.items} items · ${shop.tabs.join('/')}`);
  check('build shop Turrets tab holds the Missile Battery', shop.hasMissile);
  check('build shop shows resources and generator rate', /electric/i.test(shop.res) && /generator/i.test(shop.res));

  const build = await page.evaluate(() => {
    const g = window.__game;
    const room = g.playerRoom;
    const before = { cash: g.resources.cash, scrap: g.resources.scrap, built: g.matchStats.built };
    const slot = room.slots.find((s) => !s.structure);
    g.chooseBuild('bed');
    g.buildAt(slot, 'bed');
    const bed = room.structures.find((s) => s.kind === 'bed');
    if (bed) { bed.buildProgress = bed.def.buildTime; bed.update(0.01); }
    return { ok: Boolean(bed?.built), costCash: before.cash - g.resources.cash, name: bed?.def.name, hint: document.getElementById('txt-hint')?.textContent || '' };
  });
  check('build a bed', build.ok, `${build.name}, cash spent ${build.costCash}`);
  await page.waitForTimeout(500);
  const hintAfterBed = await page.locator('#txt-hint').textContent();
  check('hint moves on after the bed', /build|turret|barricade/i.test(hintAfterBed) && !/choose Bed/i.test(hintAfterBed), hintAfterBed);

  // ---- upgrade ----
  const upgrade = await page.evaluate(() => {
    const g = window.__game;
    const room = g.playerRoom;
    const bed = room.structures.find((s) => s.kind === 'bed');
    g.resources.cash += 1000;
    g.resources.scrap += 100;
    g.selectedStructure = bed;
    g.ui.openStructure(bed);
    const before = { cash: g.resources.cash, scrap: g.resources.scrap };
    const btn = document.getElementById('btn-struct-upgrade');
    const label = btn.textContent;
    const disabled = btn.disabled;
    g.upgradeSelected();
    const after = { cash: g.resources.cash, scrap: g.resources.scrap };
    return { level: bed.level, income: bed.incomeAt(), cashSpent: before.cash - after.cash, scrapSpent: before.scrap - after.scrap, label, disabled };
  });
  check('upgrade the bed to level 2', upgrade.level === 2 && upgrade.income === 10 && upgrade.cashSpent === 180 && upgrade.scrapSpent === 0, `${upgrade.label}, income ${upgrade.income}/s`);

  // ---- sleep ----
  const sleep = await page.evaluate(() => {
    const g = window.__game;
    const p = g.player;
    const bed = g.playerRoom.structures.find((s) => s.kind === 'bed');
    g.ui.closeStructure?.();
    p.x = bed.slot.x; p.z = bed.slot.z;
    for (const s of g.world.scrap) if (Math.hypot(s.x - p.x, s.z - p.z) < 3) s.taken = true;
    g.interact();
    const before = g.resources.cash;
    if (p.sleeping) g.collectSleepIncome(2);
    const gained = g.resources.cash - before;
    g.interact();
    return { sleepingAfterUse: gained > 0, awakeAfterSecondUse: !p.sleeping, gained };
  });
  check('sleep earns cash and wake with USE', sleep.sleepingAfterUse && sleep.awakeAfterSecondUse && sleep.gained >= 19, `+${sleep.gained.toFixed(1)} cash in 2 s`);

  // ---- dawn ----
  await page.evaluate(() => {
    const g = window.__game;
    g.night = g.maxNights;
    g.phase = 'night';
    g.timer = 0.02;
  });
  await page.waitForFunction(() => {
    const g = window.__game;
    const res = document.getElementById('results');
    return g.state !== 'playing' && res && !res.classList.contains('hidden');
  }, null, { timeout: 20000 });
  const dawn = await page.evaluate(() => ({
    title: document.getElementById('res-title')?.textContent || '',
    state: window.__game.state,
    saved: Boolean(localStorage.getItem('hauntehall.save.v1'))
  }));
  check('final night ends in dawn and results', /DAWN BREAKS/.test(dawn.title) && dawn.saved, dawn.title);

  // ---- save and reload ----
  const marker = await page.evaluate(() => {
    const g = window.__game;
    g.save.data.stats.bestEndless = 7;
    g.save.save();
    return { raw: Boolean(localStorage.getItem('hauntehall.save.v1')), tutorialDone: g.save.data.tutorialDone };
  });
  check('save writes to local storage', marker.raw && marker.tutorialDone);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__game && window.__game.state === 'menu', null, { timeout: 90000 });
  const loaded = await page.evaluate(() => ({
    bestEndless: window.__game.save.data.stats.bestEndless,
    tutorialDone: window.__game.save.data.tutorialDone,
    track: window.__game.audio.currentTrack,
    errors: window.__errors?.() || []
  }));
  check('save loads after reload', loaded.bestEndless === 7 && loaded.tutorialDone === true && loaded.errors.length === 0, `bestEndless ${loaded.bestEndless}`);
  check('music resumes at the menu after reload', loaded.track === 'menu', `track ${loaded.track}`);
  check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));
} catch (err) {
  console.error('Smoke test stopped:', err);
  results.push({ name: 'smoke run', ok: false, detail: String(err) });
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} smoke checks passed.`);
process.exit(failed.length ? 1 : 0);
