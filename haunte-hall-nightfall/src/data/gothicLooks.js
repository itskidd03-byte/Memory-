/**
 * gothicLooks.js — appearance variants built from the imported Vinish.Dev
 * character packs (GLB models, CC BY 4.0, credit "vinish.dev").
 *
 * A look only changes the visible figure. Stats, hit boxes, AI and weapons
 * stay on the original survivor or monster definition.
 */
import { GOTHIC_ASSET_BY_ID } from './gothicAssets.js';

export const GOTHIC_LOOK_CREDIT = 'Character models by vinish.dev (CC BY 4.0)';

// id: { kind, height (m) } — every id is also a GOTHIC_ASSETS id (goth:<id>).
export const GOTHIC_LOOKS = {
  // Ghosts and Demons (12)
  'ghost-knight': { kind: 'ghost', height: 1.89 },
  'ghost-lady': { kind: 'ghost', height: 1.69 },
  'ghost-pirate-captain': { kind: 'ghost', height: 1.90 },
  'chained-ghost': { kind: 'ghost', height: 1.77 },
  'hooded-spectre': { kind: 'ghost', height: 2.19 },
  'ghost-butler': { kind: 'ghost', height: 1.78 },
  'crimson-demon': { kind: 'demon', height: 2.10 },
  'shadow-demon': { kind: 'demon', height: 2.16 },
  'lava-demon': { kind: 'demon', height: 2.19 },
  'bat-winged-fiend': { kind: 'demon', height: 2.26 },
  'demon-warlord': { kind: 'demon', height: 2.30 },
  'fire-imp': { kind: 'demon', height: 1.29 },
  // Monsters (6 of 12, with Attack, Roar and Die clips)
  'horned-demon': { kind: 'monster', height: 2.37, clips: 6 },
  'stone-golem': { kind: 'monster', height: 2.33, clips: 6 },
  'blind-stalker': { kind: 'monster', height: 1.75, clips: 6 },
  'gargoyle': { kind: 'monster', height: 2.29, clips: 6 },
  'antler-wraith': { kind: 'monster', height: 2.65, clips: 6 },
  'lava-brute': { kind: 'monster', height: 2.12, clips: 6 },
  // Vampires and Werewolves (8 of 10)
  'vampire-lord': { kind: 'vampire', height: 1.86 },
  'vampire-countess': { kind: 'vampire', height: 1.73 },
  'vampire-knight': { kind: 'vampire', height: 1.91 },
  'vampire-maiden': { kind: 'vampire', height: 1.67 },
  'vampire-servant': { kind: 'vampire', height: 1.70 },
  'vampire-hunter': { kind: 'vampire', height: 1.88 },
  'alpha-werewolf': { kind: 'werewolf', height: 2.23 },
  'grey-werewolf': { kind: 'werewolf', height: 2.08 }
};

/** Looks offered to survivors. All are humanoid and can hold weapons. */
export const SURVIVOR_LOOK_IDS = [
  'vampire-hunter', 'vampire-lord', 'vampire-knight', 'vampire-countess', 'vampire-maiden', 'vampire-servant',
  'alpha-werewolf', 'grey-werewolf'
];

/** Looks offered to each monster, on top of its default model. */
export const MONSTER_LOOK_SETS = {
  stalker: ['shadow-demon', 'blind-stalker', 'hooded-spectre'],
  brute: ['lava-demon', 'lava-brute', 'horned-demon'],
  phantom: ['chained-ghost', 'hooded-spectre', 'ghost-lady'],
  screamer: ['ghost-lady', 'ghost-pirate-captain', 'chained-ghost'],
  butcher: ['crimson-demon', 'bat-winged-fiend', 'gargoyle'],
  nightmare: ['demon-warlord', 'antler-wraith', 'horned-demon'],
  warden: ['ghost-knight', 'stone-golem', 'ghost-butler']
};

/** Resolve a look id to its model metadata, or null for the default model. */
export function lookFor(lookId) {
  if (!lookId || lookId === 'default') return null;
  const info = GOTHIC_LOOKS[lookId];
  const asset = GOTHIC_ASSET_BY_ID[lookId];
  if (!info || !asset) return null;
  return { ...info, id: lookId, key: asset.key, name: asset.name, thumb: asset.thumb, credit: asset.credit, creditUrl: asset.creditUrl };
}

export function survivorLookIds() { return SURVIVOR_LOOK_IDS; }
export function monsterLookIds(monsterId) { return MONSTER_LOOK_SETS[monsterId] || []; }
