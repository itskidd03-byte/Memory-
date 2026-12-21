/**
 * Shop.js — permanent home-screen shop paid with echoes.
 * Items unlock weapons, guns, armor kits and better structures for the in-game build menu.
 */
import { MELEE_WEAPONS, GUNS, ARMOR_KITS, STRUCTURES, isTurretKind, isTrapKind, buildCategory, shopTierForCost, SHOP_TIERS, tierPerkInfo } from '../data/content.js';
import { appUrl } from './paths.js';
import { prestigeShopMult } from './Prestige.js';

export const SHOP_CATEGORIES = [
  { id: 'weapons', name: 'MELEE WEAPONS', desc: 'Buy a melee weapon, then equip it in EQUIPMENT. Each tier adds a stronger perk: Sharpened, Swift, Serrated, Executioner and Mythic.' },
  { id: 'guns', name: 'GUNS', desc: 'Buy a gun for the player, then equip it in EQUIPMENT. Each tier adds a stronger weapon perk, from Sharpened to Mythic.' },
  { id: 'armor', name: 'ARMOR KITS', desc: 'Buy armor kits to take less damage. Your best owned kit applies automatically.' },
  { id: 'turrets', name: 'BETTER TURRETS', desc: 'Stronger turrets for the in-game BUILD menu. Each tier adds a stronger perk: Steady Aim, Long Barrel, Overcharge, Blast Rounds and Annihilator.' },
  { id: 'traps', name: 'BETTER TRAPS', desc: 'Stronger traps for the in-game BUILD menu. Each tier adds a stronger perk: Keen Edge, Lingering, Wide Trigger, Crippling and Devastation.' },
  { id: 'security', name: 'BETTER SECURITY', desc: 'Cameras, sensors, strobes and alarms for the in-game BUILD menu. Common shows a red area on the minimap. Uncommon adds red monster outlines and a red direction cone. Higher tiers mark monsters for more damage and slow them. Legendary shows every monster.' },
  { id: 'helpers', name: 'HELPERS', desc: 'Hire a Defender or Assault Team, or buy helper gear from common to legendary. Each room holds up to 5 helpers and up to 2 Defenders. Hiring opens the Armory.' },
  { id: 'abilities', name: 'ABILITIES', desc: 'Buy active survivor abilities with echoes. Each owned ability joins your ability bar in every Solo and Endless match. Press its key or tap it to use it.' }
];

const BASE_SHOP_ITEMS = [
  {
    id: 'sledge', category: 'weapons', kind: 'weapon', name: 'Heavy Sledge', icon: '⚒', cost: 600, tier: 'common',
    desc: 'Slow, crushing swings with long reach. DMG x1.75, reach 3.0 m.'
  },
  {
    id: 'runeBlade', category: 'weapons', kind: 'weapon', name: 'Rune Blade', icon: '⚔', cost: 800, tier: 'common',
    desc: 'Fast rune-cut blade. DMG x1.65, reach 2.9 m.'
  },
  {
    id: 'heavyTurret', category: 'turrets', kind: 'structure', name: 'Twin Cannon Turret', icon: '⌖', cost: 600, tier: 'common',
    desc: 'Two heavy barrels. High damage and fire rate. Place it from BUILD.'
  },
  {
    id: 'longshotTurret', category: 'turrets', kind: 'structure', name: 'Longshot Turret', icon: '⌁', cost: 900, tier: 'common',
    desc: 'Very long range, heavy single shot. Place it from BUILD.'
  },
  {
    id: 'arcTrap', category: 'traps', kind: 'structure', name: 'Arc Trap', icon: '✸', cost: 500, tier: 'common',
    desc: 'Wide electric burst that hits every monster in range. Place it from BUILD.'
  },
  {
    id: 'plasmaTrap', category: 'traps', kind: 'structure', name: 'Plasma Trap', icon: '♨', cost: 750, tier: 'common',
    desc: 'Hot plasma burst with heavy burn. Place it from BUILD.'
  },
  {
    id: 'thermalCamera', category: 'security', kind: 'structure', name: 'Thermal Camera', icon: '◉', cost: 450, tier: 'common',
    desc: 'Longer camera range. Reveals monsters on the minimap. Place it from BUILD.'
  },
  {
    id: 'radarSensor', category: 'security', kind: 'structure', name: 'Radar Sensor', icon: '◌', cost: 600, tier: 'common',
    desc: 'Very large sensor range. Reveals monsters on the minimap. Place it from BUILD.'
  },
  {
    id: 'guardHelper', category: 'helpers', kind: 'structure', name: 'Hire Defender', icon: '🛡', cost: 800, tier: 'common',
    desc: 'You can place up to 2 Defenders in each owned room. Each stays in its room and takes hits for you. Upgrades expand its guard radius. Armory adds health, damage and gear. Unlocks the Armory.'
  },
  {
    id: 'assaultHelper', category: 'helpers', kind: 'structure', name: 'Hire Assault Team', icon: '⚔', cost: 1000, max: 5, tier: 'common',
    desc: 'Buy one Assault Team member at a time, up to 5 in total. Each patrols the halls or hunts monsters by your Armory order. Upgrades raise fire rate and range. Armory adds health, damage and gear. Unlocks the Armory.'
  }
];

/** Helper gear bought in the shop. Applies to every Defender and Assault Team member. */
const HELPER_UPGRADE_ITEMS = [
  { id: 'helperSidearms', category: 'helpers', kind: 'helperUpgrade', name: 'Defender Sidearms', icon: '⌖', cost: 2500, tier: 'common', effect: { damage: 0.15 }, desc: 'All Defenders and Assault Team deal +15% damage.' },
  { id: 'helperFlak', category: 'helpers', kind: 'helperUpgrade', name: 'Helper Flak Vests', icon: '🛡', cost: 12000, tier: 'uncommon', effect: { hp: 0.25 }, desc: 'All Defenders and Assault Team get +25% health.' },
  { id: 'helperTraining', category: 'helpers', kind: 'helperUpgrade', name: 'Tactical Training', icon: '⚔', cost: 45000, tier: 'rare', effect: { damage: 0.25, hp: 0.2 }, desc: 'All helpers gain +25% damage and +20% health.' },
  { id: 'helperOvercharge', category: 'helpers', kind: 'helperUpgrade', name: 'Overclocked Weapons', icon: '⚡', cost: 180000, tier: 'epic', effect: { damage: 0.4, rate: 0.15 }, desc: 'All helpers gain +40% damage and +15% fire rate.' },
  { id: 'helperLegendGear', category: 'helpers', kind: 'helperUpgrade', name: 'Legendary Armory', icon: '✦', cost: 200000, tier: 'legendary', effect: { damage: 1, hp: 1, rate: 0.25 }, desc: 'Legendary gear. All helpers gain +100% damage and health, and +25% fire rate.' },
  { id: 'helperTitanGear', category: 'helpers', kind: 'helperUpgrade', name: 'Titan Armory', icon: '✹', cost: 1000000, tier: 'legendary', effect: { damage: 3, hp: 3 }, desc: 'Legendary gear. All helpers gain +300% damage and health.' },
  { id: 'helperGodGear', category: 'helpers', kind: 'helperUpgrade', name: 'Godsteel Armory', icon: '☠', cost: 3000000, tier: 'legendary', effect: { damage: 8, hp: 8 }, desc: 'Legendary gear. All helpers gain +800% damage and health.' }
];

// New shop items are built from their weapon and structure definitions, one source of truth.
const BASE_SHOP_IDS = new Set(BASE_SHOP_ITEMS.map((item) => item.id));
const EXTRA_WEAPON_ITEMS = MELEE_WEAPONS
  .filter((w) => w.shopItem && w.shopCost && !BASE_SHOP_IDS.has(w.shopItem))
  .map((w) => ({
    id: w.shopItem, category: 'weapons', kind: 'weapon', name: w.name, icon: w.icon, cost: w.shopCost,
    tier: w.tier || shopTierForCost(w.shopCost),
    desc: `${w.desc} DMG ×${w.damage}, reach ${w.reach} m. Equip it in EQUIPMENT.`
  }));
const GUN_ITEMS = GUNS
  .filter((g) => g.shopItem && g.shopCost)
  .map((g) => ({
    id: g.shopItem, category: 'guns', kind: 'gun', name: g.name, icon: g.icon, cost: g.shopCost,
    tier: g.tier || shopTierForCost(g.shopCost),
    desc: `${g.desc} DMG ×${g.damage}, range ${g.range} m. Equip it in EQUIPMENT.`
  }));
const ARMOR_ITEMS = ARMOR_KITS
  .filter((k) => k.shopItem && k.shopCost)
  .map((k) => ({
    id: k.shopItem, category: 'armor', kind: 'armor', name: k.name, icon: k.icon, cost: k.shopCost,
    tier: k.tier || shopTierForCost(k.shopCost), reduction: k.reduction,
    desc: `${k.desc} Your best owned kit applies automatically.`
  }));
const EXTRA_STRUCTURE_ITEMS = Object.values(STRUCTURES)
  .filter((s) => s.shopItem && s.shopCost && !BASE_SHOP_IDS.has(s.shopItem))
  .map((s) => {
    const cat = buildCategory(s.id);
    return {
      id: s.shopItem, category: cat === 'turrets' || cat === 'security' ? cat : 'traps', kind: 'structure',
      name: s.name, icon: s.icon, cost: s.shopCost, tier: s.tier || shopTierForCost(s.shopCost),
      desc: `${s.desc} Place it from BUILD.`
    };
  });

const ABILITY_SHOP_ITEMS = [
  { id: 'abilityBlink', category: 'abilities', kind: 'ability', name: 'Blink', icon: '➤', cost: 400, tier: 'common', desc: 'Ability. Teleport 9 m forward. Cooldown 25s.' },
  { id: 'abilityScavenger', category: 'abilities', kind: 'ability', name: 'Scavenger', icon: '◆', cost: 600, tier: 'common', desc: 'Ability. Instantly collect every scrap pile on the map. Cooldown 45s.' },
  { id: 'abilityPayday', category: 'abilities', kind: 'ability', name: 'Payday', icon: '¢', cost: 800, tier: 'uncommon', desc: 'Ability. Gain a cash and scrap windfall that grows each night. Cooldown 60s.' },
  { id: 'abilityShockwave', category: 'abilities', kind: 'ability', name: 'Shockwave', icon: '✦', cost: 1100, tier: 'uncommon', desc: 'Ability. Damage and stun every monster within 6.5 m. Cooldown 40s.' },
  { id: 'abilityRepairSurge', category: 'abilities', kind: 'ability', name: 'Repair Surge', icon: '✚', cost: 1400, tier: 'rare', desc: 'Ability. Heal 60 health and fully repair your doors and structures. Cooldown 60s.' },
  { id: 'abilityBerserk', category: 'abilities', kind: 'ability', name: 'Berserk', icon: '⚔', cost: 1800, tier: 'rare', desc: 'Ability. Double melee and gun damage for 12s. Cooldown 50s.' },
  { id: 'abilityVanish', category: 'abilities', kind: 'ability', name: 'Vanish', icon: '◌', cost: 2400, tier: 'epic', desc: 'Ability. Go invisible to monsters for 10s. They cannot see or hear you. Cooldown 55s.' },
  { id: 'abilityTimeFreeze', category: 'abilities', kind: 'ability', name: 'Time Freeze', icon: '◷', cost: 3000, tier: 'epic', desc: 'Ability. Slow all monsters by 85% for 6s. Cooldown 75s.' },
  { id: 'abilityUndying', category: 'abilities', kind: 'ability', name: 'Immortality', icon: '♥', cost: 4000, tier: 'legendary', desc: 'Ability. Take no damage for 8s. Cooldown 70s.' },
  { id: 'abilityEvict', category: 'abilities', kind: 'ability', name: 'Steal Room', icon: '⚑', cost: 5000, tier: 'legendary', desc: 'Ability. Steal a nearby NPC room and throw its NPCs out into the hall. Cooldown 90s.' }
];

const EXTRA_SHOP_ITEMS = [
  ...ABILITY_SHOP_ITEMS, ...EXTRA_WEAPON_ITEMS, ...GUN_ITEMS, ...ARMOR_ITEMS,
  ...EXTRA_STRUCTURE_ITEMS, ...HELPER_UPGRADE_ITEMS
];

export const SHOP_ITEMS = [...BASE_SHOP_ITEMS, ...EXTRA_SHOP_ITEMS]
  .map((item) => {
    const tier = item.tier || shopTierForCost(item.cost);
    const perk = ['weapons', 'guns', 'turrets', 'traps', 'security'].includes(item.category) ? tierPerkInfo(item.category, tier) : null;
    return {
      ...item, tier, tierName: SHOP_TIERS[tier],
      perkName: perk?.name || '', perkDesc: perk?.desc || '', perkTierName: perk?.tierName || ''
    };
  });

export const SHOP_BY_ID = Object.fromEntries(SHOP_ITEMS.map((item) => [item.id, item]));

export const HELPER_ITEMS = ['guardHelper', 'assaultHelper'];

/** Total multiplier for helpers from bought helper gear. Prestige buffs each gear piece. */
export function helperShopBonus(save) {
  let damage = 0, hp = 0, rate = 0;
  const prestige = prestigeShopMult(save);
  for (const item of SHOP_ITEMS) {
    if (item.kind !== 'helperUpgrade' || !item.effect) continue;
    if (!save?.shopOwned?.(item.id)) continue;
    damage += (item.effect.damage || 0) * prestige;
    hp += (item.effect.hp || 0) * prestige;
    rate += (item.effect.rate || 0) * prestige;
  }
  return { damage: 1 + damage, hp: 1 + hp, rate: 1 + rate };
}

/** Downloaded CC0 render previews for shop cards (Mint library, public/assets/ui/imported). */
const SHOP_RENDER = {
  sledge: 'cross-pein-hammer', runeBlade: 'low-poly-sword', crowbar: 'medieval-war-hammer',
  hatchet: 'low-poly-medieval-hand-axe', katana: 'antique-katana', boneSaw: 'saw-blade',
  chainsaw: 'saw-blade', rebarSpear: 'medieval-pike-spear', warHammer: 'dwarven-war-hammer',
  cleaver: 'fantasy-orc-cleaver-sword', pitchfork: 'medieval-halberd', golfClub: 'wooden-baseball-bat',
  wrench: 'cross-pein-hammer', combatKnife: 'fixed-blade-survival-knife', barbedBat: 'wooden-baseball-bat',
  boneAxe: 'double-bladed-war-axe', plasmaBlade: 'sci-fi-energy-sword', voidScythe: 'sci-fi-energy-sword',
  dragonMaul: 'fantasy-war-hammer', googolBlade: 'claymore-greatsword',
  obsidianCleaver: 'fantasy-orc-cleaver-sword', sunFireAxe: 'double-bladed-war-axe',
  voidReaper: 'sci-fi-energy-sword', titanBreaker: 'dwarven-war-hammer', heavenSplitter: 'claymore-greatsword',
  heavyTurret: 'sci-fi-laser-turret', longshotTurret: 'sci-fi-laser-turret',
  arcTrap: 'medieval-ball-and-chain-flail', plasmaTrap: 'medieval-ball-and-chain-flail',
  thermalCamera: 'sci-fi-laser-turret', radarSensor: 'sci-fi-laser-turret',
  guardHelper: 'armored-gauntlet', assaultHelper: 'armored-gauntlet'
};
const CATEGORY_RENDER = {
  turrets: 'sci-fi-laser-turret', traps: 'medieval-ball-and-chain-flail',
  security: 'sci-fi-laser-turret', helpers: 'armored-gauntlet'
};

/** Image URL for a shop item preview, or null when no render is assigned. */
export function shopImageFor(item) {
  if (!item) return null;
  const slug = SHOP_RENDER[item.id] || (item.category === 'weapons' || item.category === 'guns' || item.category === 'armor' ? null : CATEGORY_RENDER[item.category]);
  return slug ? appUrl(`assets/ui/imported/${slug}.webp`) : null;
}

/** Armory level where helpers get body armor and their first gun. */
export const ARMORY_GUN_LEVEL = 10;

/** Armory gear tiers for helpers. Models come from the model packs library. */
export const HELPER_GUNS = [
  { id: 'pistol', name: 'Pistol', level: 10, model: 'mw:gun_pistol', damageMult: 1.2, rateMult: 1.0, rangeBonus: 0.8 },
  { id: 'smg', name: 'SMG', level: 12, model: 'mw:gun_p90', damageMult: 1.35, rateMult: 1.3, rangeBonus: 1.0 },
  { id: 'assaultRifle', name: 'Assault Rifle', level: 14, model: 'mw:gun_rifle', damageMult: 1.55, rateMult: 1.3, rangeBonus: 1.6 },
  { id: 'lmg', name: 'LMG', level: 16, model: 'lib:lmg_tactical', damageMult: 1.85, rateMult: 1.5, rangeBonus: 1.8 }
];

/** Body armor model kept as the fallback heavy figure from the model packs library. */
export const HELPER_ARMOR_MODEL = 'lib:char_heavy';

/** Realistic human figures for helpers: Defender is a soldier, Assault Team is black tactical gear. */
export const HELPER_MODELS = {
  guard: 'char:sable',
  assault: 'char:cursed'
};

/** Model key for a helper type ('guard' for Defenders, 'assault' for Assault Team). */
export function helperModelKey(type) {
  return type === 'guard' ? HELPER_MODELS.guard : HELPER_MODELS.assault;
}

/** Gun for a given Armory level, or null below Armory LV 10. */
export function armoryGunFor(armoryLevel = 0) {
  let gun = null;
  for (const g of HELPER_GUNS) if (armoryLevel >= g.level) gun = g;
  return gun;
}

/** Research needed for one echo when converting research points. */
export const RESEARCH_PER_ECHO = 1000000;

/** True once at least one helper type is hired, which unlocks the Armory structure. */
export function helpersHired(owned = []) {
  return HELPER_ITEMS.some((id) => owned.includes(id));
}
