import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Small in-memory storage so SaveManager can save and reload during the test.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
  clear: () => { mem.clear(); },
  key: (i) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; }
};

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

import { QUALITY, SURVIVORS, MONSTERS } from '../src/data/content.js';
import { SaveManager } from '../src/save/SaveManager.js';
import { SKILL_BRANCHES, SKILL_SLOTS, SKILL_COST } from '../src/core/SkillTree.js';
import { LORE_ENTRIES } from '../src/data/expansionData.js';
import { unlockLore, getExp } from '../src/core/Expansion.js';
import { lorePageOrder } from '../src/ui/ExpansionUI.js';

const freshSave = () => { localStorage.clear(); return new SaveManager(); };

test('overhaul: quality tiers include Ultra with full effects and scale upward from Low', () => {
  assert.deepEqual(Object.keys(QUALITY), ['low', 'medium', 'high', 'ultra']);
  const keys = ['label', 'pixelRatio', 'shadows', 'particles', 'fog', 'lights', 'ambient'];
  for (const id of Object.keys(QUALITY)) {
    const q = QUALITY[id];
    for (const k of keys) assert.ok(q[k] !== undefined && q[k] !== null, `${id}.${k} exists`);
    assert.ok(q.ambient > 0 && q.particles > 0, `${id} has particles and ambient motes`);
    assert.ok(q.pixelRatio >= 1 && q.lights >= 2, `${id} stays usable`);
  }
  assert.equal(QUALITY.low.shadows, false);
  assert.equal(QUALITY.high.shadows, true);
  assert.equal(QUALITY.ultra.shadows, true);
  assert.ok(QUALITY.low.ambient < QUALITY.medium.ambient && QUALITY.medium.ambient < QUALITY.high.ambient && QUALITY.high.ambient < QUALITY.ultra.ambient);
  assert.ok(QUALITY.low.particles < QUALITY.medium.particles && QUALITY.medium.particles < QUALITY.high.particles && QUALITY.high.particles < QUALITY.ultra.particles);
  assert.ok(QUALITY.ultra.lights > QUALITY.high.lights);
  assert.ok(QUALITY.ultra.pixelRatio >= QUALITY.high.pixelRatio);
});

test('overhaul: settings offers Low, Medium, High and Ultra and the world builds ambient particles', () => {
  const ui = read('src/ui/UI.js');
  assert.ok(ui.includes("['low', 'medium', 'high', 'ultra']"));
  assert.ok(ui.includes("data-quality=\"${q}\""));
  const world = read('src/world/MapBuilder.js');
  assert.ok(world.includes('_buildAmbient()'));
  assert.ok(world.includes('_updateAmbient('));
  assert.ok(world.includes("points.name = 'ambient'"));
  assert.ok(world.includes('cfg.ambient'), 'ambient particle count follows the quality tier');
  for (const id of ['blackwood', 'hollowcreek', 'ashwood', 'chapel', 'crypt']) {
    assert.ok(world.includes(`${id}: ['#`), `${id} has its own ambience colours`);
  }
});

test('overhaul: branching skill tree keeps every branch once across all four tiers and all ranks', () => {
  const ui = read('src/ui/UI.js');
  const start = ui.indexOf('const SKILL_TIERS = [');
  const end = ui.indexOf('];', start);
  assert.ok(start > 0 && end > start);
  const block = ui.slice(start, end);
  const ids = [...block.matchAll(/ids:\s*\[([^\]]+)\]/g)].flatMap((m) => m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean));
  const branchIds = SKILL_BRANCHES.map((b) => b.id);
  assert.equal(ids.length, branchIds.length, 'every branch is placed in a tier once');
  assert.deepEqual([...ids].sort(), [...branchIds].sort());
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(SKILL_SLOTS, 10);
  assert.equal(SKILL_COST, 100000);
  assert.equal(SKILL_BRANCHES.length, 21);
  // Real branching canvas: root medallion, tier hubs, SVG veins and positioned nodes.
  assert.ok(ui.includes('_renderSkillCanvas'));
  assert.ok(ui.includes('skill-veins'));
  assert.ok(ui.includes('skill-core'));
  assert.ok(ui.includes('skill-hub'));
  assert.ok(ui.includes('skill-branch-col'));
  assert.ok(ui.includes('skill-node${state}'));
  assert.ok(ui.includes('createElementNS(ns, \'svg\')'));
  assert.ok(ui.includes('veinLit'));
  const css = read('src/gothic.css');
  assert.ok(css.includes('.skill-veins'));
  assert.ok(css.includes('.skill-core-ring'));
  assert.ok(css.includes('#skill-tree .skill-node.next'));
  assert.ok(css.includes('.skill-branch-col.selected'));
});

test('overhaul: skill purchases, ranks and costs are unchanged for every branch', () => {
  const save = freshSave();
  assert.equal(save.skillLevel('vitality'), 0);
  assert.equal(save.canUpgradeSkill('vitality'), false);
  save.addResearch(SKILL_COST * 5);
  assert.equal(save.upgradeSkill('vitality'), true);
  assert.equal(save.skillLevel('vitality'), 1);
  assert.equal(save.research, SKILL_COST * 4);
  assert.equal(save.upgradeSkill('nope'), false);
  for (const b of SKILL_BRANCHES) {
    assert.equal(typeof b.name, 'string');
    assert.ok(b.name.length > 0);
    assert.equal(save.skillLevel(b.id) >= 0, true);
  }
});

test('overhaul: lore archive reader markup and library styles exist', () => {
  const html = read('index.html');
  for (const id of ['lore-reader', 'lore-page', 'lore-page-title', 'lore-page-body', 'lore-page-status', 'lore-page-count', 'lore-prev', 'lore-next', 'lore-zoom', 'lore-close']) {
    assert.ok(html.includes(`id="${id}"`), `index.html has #${id}`);
  }
  assert.ok(html.indexOf('id="lore-reader"') > html.indexOf('id="expansion-modal"'));
  const css = read('src/expansion.css');
  assert.ok(css.includes('.lore-library'));
  assert.ok(css.includes('.lore-shelf'));
  assert.ok(css.includes('.lore-books'));
  assert.ok(css.includes('.lore-book.found'));
  assert.ok(css.includes('.lore-book.sealed'));
  assert.ok(css.includes('.lore-reader.zoomed'));
  assert.ok(css.includes('Georgia'), 'page text uses a clean readable serif');
  const ui = read('src/ui/ExpansionUI.js');
  for (const fn of ['loreTab', 'renderLorePage', 'openLorePage', 'closeLorePage', 'stepLorePage', 'toggleLoreZoom', 'queueLoreCollectible', 'drainLoreCollectibles']) {
    assert.ok(ui.includes(fn), `ExpansionUI defines ${fn}`);
  }
  assert.ok(ui.includes('data-lore-read'));
  assert.ok(ui.includes('data-lore-open'));
});

test('overhaul: lorePageOrder lists only discovered pages in archive order', () => {
  const save = freshSave();
  assert.deepEqual(lorePageOrder(save), []);
  const picks = LORE_ENTRIES.filter((x) => ['diary', 'cursed', 'report'].includes(x.category)).slice(0, 3);
  for (const x of picks) unlockLore(save, x.id, null, { quiet: true, skipEvent: true });
  const order = lorePageOrder(save);
  assert.equal(order.length, picks.length);
  const expected = LORE_ENTRIES.filter((x) => picks.some((p) => p.id === x.id)).map((x) => x.id);
  assert.deepEqual(order, expected);
  // Every archive entry keeps its original story text and a readable body.
  for (const x of LORE_ENTRIES) {
    assert.ok(x.name && (x.text || x.desc), `${x.id} has a name and text`);
  }
});

test('overhaul: discovering lore queues its collectible page, quiet discoveries do not', () => {
  const save = freshSave();
  const queued = [];
  const fakeGame = { ui: { queueLoreCollectible: (id) => queued.push(id) } };
  const entry = LORE_ENTRIES.find((x) => x.sets && x.sets.length);
  assert.ok(entry);
  unlockLore(save, entry.id, fakeGame, { skipEvent: true });
  assert.ok(getExp(save).lore[entry.id], 'lore is stored as discovered');
  assert.deepEqual(queued, [entry.id], 'reader is queued with the discovered page');
  const second = LORE_ENTRIES.find((x) => x.id !== entry.id);
  unlockLore(save, second.id, fakeGame, { quiet: true, skipEvent: true });
  assert.deepEqual(queued, [entry.id], 'quiet unlock does not queue');
  assert.equal(unlockLore(save, entry.id, fakeGame, { skipEvent: true }), false, 'duplicate unlock is ignored');
  assert.deepEqual(queued, [entry.id]);
});

test('overhaul: content set is intact — survivors, monsters and static game systems remain', () => {
  assert.ok(SURVIVORS.length >= 14);
  assert.ok(MONSTERS.length >= 7);
  for (const m of MONSTERS) assert.ok(m.name && m.role && m.desc, `${m.id} stays a full enemy definition`);
  const game = read('src/core/Game.js');
  for (const mode of ['solo', 'horde', 'endless', 'gladiator', 'story']) {
    assert.ok(game.includes(mode) || read('src/data/content.js').includes(mode), `mode ${mode} still exists`);
  }
});
