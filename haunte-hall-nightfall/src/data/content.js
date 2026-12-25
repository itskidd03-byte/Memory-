/**
 * Static game content: survivors, monsters, structures, maps, achievements.
 * All numbers are tuning values and live here so balance is easy to change.
 */
import { doublingCost } from '../core/utils.js';
import { MYTHIC_WEAPONS, MYTHIC_TURRETS, PRESTIGE_TURRET_IDS } from '../core/Prestige.js';
import { STORY_REWARD_TURRETS, STORY_REWARD_WEAPONS, WAYNE_REVENGE_TURRET_ID } from './storyRewards.js';

export const SURVIVORS = [
  { id: 'mara', name: 'Mara Vance', role: 'Night Porter', desc: 'Knows every shortcut in the dorm. Keeps calm when the lights fail.', skin: '#c99b76', hair: '#2c2320', shirt: '#6a4b3a', pants: '#2d2f38', accent: '#e8a743', unlock: 1, perk: 'Start with +50 cash' },
  { id: 'ellis', name: 'Ellis Crane', role: 'Builder', desc: 'Carpenter who barricaded his own house for a year. Doors hold longer for him.', skin: '#e0b18d', hair: '#8a5a36', shirt: '#4b5c45', pants: '#3a3630', accent: '#c7d18b', unlock: 1, perk: 'Doors +10% health' },
  { id: 'ivo', name: 'Ivo Renn', role: 'Scavenger', desc: 'Finds scrap where nobody else looks. Never comes back empty handed.', skin: '#8a5c3f', hair: '#1d1614', shirt: '#5b4632', pants: '#33353c', accent: '#b6c3cc', unlock: 1, perk: 'Scrap piles give +25%' },
  { id: 'sable', name: 'Sable Okafor', role: 'Medic', desc: 'Field nurse. Patches people up in the dark without a word.', skin: '#6f4a33', hair: '#141110', shirt: '#c9c4bb', pants: '#2b3138', accent: '#8fd6b8', unlock: 2, perk: 'Heals 25% faster' },
  { id: 'juno', name: 'Juno Pike', role: 'Fighter', desc: 'Ex-security. Hits harder with whatever is in her hand.', skin: '#d9a982', hair: '#a83f32', shirt: '#3a3f4a', pants: '#25272d', accent: '#d6554a', unlock: 3, perk: '+30% melee damage' },
  { id: 'theo', name: 'Theo Marsh', role: 'Engineer', desc: 'Keeps the generators alive. Understands what the wiring wants.', skin: '#b98a63', hair: '#4a3a2c', shirt: '#3f5a63', pants: '#2c3039', accent: '#7fd0e8', unlock: 3, perk: 'Generators +20% power' },
  { id: 'vera', name: 'Vera Lys', role: 'The Quiet One', desc: 'Moves without sound. Survived the last dorm alone.', skin: '#dcc0ab', hair: '#c7c2b8', shirt: '#3b3a44', pants: '#24242b', accent: '#b8a0ff', unlock: 4, perk: 'Footsteps 30% quieter' },
  { id: 'bram', name: 'Bram Coyle', role: 'Leader', desc: 'Keeps the group together. Survivors near him work faster.', skin: '#a97652', hair: '#3a2a20', shirt: '#5a4232', pants: '#30323a', accent: '#e8cf8d', unlock: 5, perk: 'Nearby survivors build faster' },
  { id: 'nia', name: 'Nia Sol', role: 'Runner', desc: 'Fast, light, and always first to the scrap pile.', skin: '#7d5238', hair: '#221a16', shirt: '#6b4455', pants: '#33303c', accent: '#e88fa8', unlock: 6, perk: '+15% sprint speed' },
  { id: 'kestrel', name: 'Kestrel Vane', role: 'Researcher', desc: 'Collects the dorm\'s old records. Every night teaches her something.', skin: '#cfa07f', hair: '#5b4a3a', shirt: '#46485c', pants: '#2c2b33', accent: '#b8a0ff', unlock: 8, perk: 'Research +25%' },
  { id: 'wayne', name: 'Wayne', role: 'Cursed', desc: 'Every step Wayne takes rings through the hall. One hit is all it takes.', skin: '#d8c4b0', hair: '#2a2420', shirt: '#2f3542', pants: '#1f222b', accent: '#8fe8ff', unlock: 1, perk: 'Louder footsteps · Only 1 health', curses: ['Louder footsteps', 'Only 1 health'], modes: ['solo', 'endless'] },
  { id: 'shawn', name: 'Shawn', role: 'Broker', desc: 'Turns every find into a better deal. Nothing in the dorm goes to waste.', skin: '#b98763', hair: '#2e2119', shirt: '#3b4a5c', pants: '#242a33', accent: '#f0c96a', unlock: 1, perk: '2× cash, scrap, electric, gold and research' },
  { id: 'tiff', name: 'Tiff', role: 'Bruiser', desc: 'Fights twice as hard as anyone else in the dorm.', skin: '#d7a98a', hair: '#5a2e2a', shirt: '#5a2f38', pants: '#26242b', accent: '#ff7a5c', unlock: 1, perk: '2× all damage' },
  { id: 'jess', name: 'Jess', role: 'Guardian', desc: 'Raises a shield over her door. Monsters must break it before the door takes damage.', skin: '#c28f6d', hair: '#1f1a18', shirt: '#324b45', pants: '#26302e', accent: '#6fd6e8', unlock: 1, perk: 'Door shield: 300 health before the door' }
];

/** The ten original survivors. They share the default leaderboard class. */
export const STANDARD_SURVIVOR_IDS = ['mara', 'ellis', 'ivo', 'sable', 'juno', 'theo', 'vera', 'bram', 'nia', 'kestrel'];

/** Wayne's hidden stats. His card shows only his curses, never these bonuses. */
export const WAYNE = { hp: 1, speedMult: 2, noiseMult: 2 };
/** Shawn doubles every resource gain. */
export const SHAWN = { resourceMult: 2 };
/** Tiff doubles all damage from the player side. */
export const TIFF = { damageMult: 2 };
/** Jess starts with a shield over her door that absorbs damage first. */
export const JESS = { shieldHp: 300 };

/** Melee weapons the player can pick on the home screen. */
export const MELEE_WEAPONS = [
  { id: 'pipe', name: 'Iron Pipe', icon: '▬', desc: 'Balanced reach and damage.', damage: 1, reach: 2.4, cooldown: 0.55, swing: 0.42, color: '#c9c2b4' },
  { id: 'machete', name: 'Machete', icon: '⚔', desc: 'Fast swings with a little more reach.', damage: 1.15, reach: 2.6, cooldown: 0.45, swing: 0.36, color: '#dfe8ee' },
  { id: 'fireAxe', name: 'Fire Axe', icon: '⚒', desc: 'Slow heavy swings with high damage.', damage: 1.45, reach: 2.8, cooldown: 0.72, swing: 0.52, color: '#ff8a5c' },
  { id: 'sledge', name: 'Heavy Sledge', icon: '⚒', desc: 'Slow, crushing swings with long reach.', damage: 1.75, reach: 3.0, cooldown: 0.78, swing: 0.56, color: '#d8d2c4', shopItem: 'sledge' },
  { id: 'runeBlade', name: 'Rune Blade', icon: '⚔', desc: 'Fast blade cut with old runes.', damage: 1.65, reach: 2.9, cooldown: 0.4, swing: 0.32, color: '#9fe8ff', shopItem: 'runeBlade' },
  { id: 'crowbar', name: 'Crowbar', icon: '⌇', desc: 'Quick steel hook with solid reach.', damage: 1.2, reach: 2.5, cooldown: 0.5, swing: 0.38, color: '#b7bcc4', shopItem: 'crowbar', shopCost: 700 },
  { id: 'hatchet', name: 'Hatchet', icon: '⚒', desc: 'Light axe with fast chops.', damage: 1.25, reach: 2.5, cooldown: 0.48, swing: 0.36, color: '#d9864a', shopItem: 'hatchet', shopCost: 800 },
  { id: 'katana', name: 'Katana', icon: '⚔', desc: 'Long, fast blade with clean cuts.', damage: 1.6, reach: 2.9, cooldown: 0.4, swing: 0.3, color: '#e8eef2', shopItem: 'katana', shopCost: 1000 },
  { id: 'boneSaw', name: 'Bone Saw', icon: '⚔', desc: 'Jagged saw with a wicked bite.', damage: 1.55, reach: 2.7, cooldown: 0.42, swing: 0.34, color: '#d8d2c4', shopItem: 'boneSaw', shopCost: 1100 },
  { id: 'stopSign', name: 'Stop Sign', icon: '▬', desc: 'Road sign with a wide swing.', damage: 1.4, reach: 2.9, cooldown: 0.6, swing: 0.44, color: '#d6554a', shopItem: 'stopSign', shopCost: 1200 },
  { id: 'rebarSpear', name: 'Rebar Spear', icon: '⌁', desc: 'Long spear with extra reach.', damage: 1.3, reach: 3.2, cooldown: 0.5, swing: 0.34, color: '#9a8a76', shopItem: 'rebarSpear', shopCost: 1300 },
  { id: 'chainsaw', name: 'Chainsaw', icon: '⚙', desc: 'Roaring teeth with fast, heavy cuts.', damage: 1.9, reach: 2.6, cooldown: 0.38, swing: 0.28, color: '#ff8a5c', shopItem: 'chainsaw', shopCost: 1600 },
  { id: 'warHammer', name: 'War Hammer', icon: '⚒', desc: 'Slow hammer with crushing damage.', damage: 2.0, reach: 3.0, cooldown: 0.85, swing: 0.58, color: '#c9a23a', shopItem: 'warHammer', shopCost: 1700 },
  { id: 'cleaver', name: 'Butcher Cleaver', icon: '⚒', desc: 'Heavy butcher blade for close work.', damage: 1.5, reach: 2.5, cooldown: 0.46, swing: 0.34, color: '#d8dde0', shopItem: 'cleaver', shopCost: 1500 },
  { id: 'pitchfork', name: 'Pitchfork', icon: '⌁', desc: 'Very long reach for keeping monsters back.', damage: 1.35, reach: 3.3, cooldown: 0.55, swing: 0.36, color: '#b59a6a', shopItem: 'pitchfork', shopCost: 1400 },
  { id: 'golfClub', name: 'Golf Club', icon: '▬', desc: 'Fast club with a wide arc.', damage: 1.3, reach: 2.8, cooldown: 0.48, swing: 0.34, color: '#cfd8e3', shopItem: 'golfClub', shopCost: 1250 },
  { id: 'wrench', name: 'Pipe Wrench', icon: '⚒', desc: 'Heavy wrench with strong swings.', damage: 1.45, reach: 2.6, cooldown: 0.6, swing: 0.4, color: '#c8382f', shopItem: 'wrench', shopCost: 1350 },
  { id: 'combatKnife', name: 'Combat Knife', icon: '⚔', desc: 'Very fast blade with short reach.', damage: 1.45, reach: 2.4, cooldown: 0.32, swing: 0.24, color: '#c9c2b4', shopItem: 'combatKnife', shopCost: 1550 },
  { id: 'shovel', name: 'Trench Shovel', icon: '⚒', desc: 'Balanced shovel with sturdy reach.', damage: 1.5, reach: 2.8, cooldown: 0.62, swing: 0.42, color: '#8a6a4a', shopItem: 'shovel', shopCost: 1650 },
  { id: 'barbedBat', name: 'Barbed Bat', icon: '▬', desc: 'Nailed club with brutal swings.', damage: 1.55, reach: 2.8, cooldown: 0.5, swing: 0.36, color: '#b8743a', shopItem: 'barbedBat', shopCost: 1800 },
  { id: 'boneAxe', name: 'Bone Axe', icon: '⚒', desc: 'Carved axe with heavy chops.', damage: 1.7, reach: 2.8, cooldown: 0.66, swing: 0.46, color: '#e0d8c0', shopItem: 'boneAxe', shopCost: 2000 },
  { id: 'plasmaBlade', name: 'Plasma Blade', icon: '⚔', desc: 'Hot energy edge with fast cuts.', damage: 1.95, reach: 2.9, cooldown: 0.36, swing: 0.26, color: '#8fe8ff', shopItem: 'plasmaBlade', shopCost: 2600 },
  { id: 'voidScythe', name: 'Void Scythe', icon: '⚔', desc: 'Wide scythe with dark power.', damage: 2.1, reach: 3.1, cooldown: 0.55, swing: 0.38, color: '#b8a0ff', shopItem: 'voidScythe', shopCost: 3200 },
  { id: 'dragonMaul', name: 'Dragon Maul', icon: '⚒', desc: 'Enormous maul with crushing blows.', damage: 2.25, reach: 3.0, cooldown: 0.8, swing: 0.55, color: '#ff6a3d', shopItem: 'dragonMaul', shopCost: 3900 },
  { id: 'googolBlade', name: 'Googol Blade', icon: '⚔', desc: 'Master blade with huge damage and fast cuts.', damage: 2.5, reach: 3.2, cooldown: 0.35, swing: 0.24, color: '#ffe07a', shopItem: 'googolBlade', shopCost: 5000 },
  { id: 'obsidianCleaver', name: 'Obsidian Cleaver', icon: '⚔', desc: 'Volcanic glass blade with deep cuts.', damage: 3.4, reach: 3.2, cooldown: 0.34, swing: 0.24, color: '#ff8a5c', shopItem: 'obsidianCleaver', shopCost: 100000, tier: 'legendary' },
  { id: 'sunFireAxe', name: 'Sunfire Axe', icon: '⚒', desc: 'Blazing axe with heavy burning chops.', damage: 4.2, reach: 3.2, cooldown: 0.42, swing: 0.3, color: '#ffb347', shopItem: 'sunFireAxe', shopCost: 400000, tier: 'legendary' },
  { id: 'voidReaper', name: 'Void Reaper', icon: '⚔', desc: 'Reaper blade that cuts through the dark.', damage: 5.5, reach: 3.4, cooldown: 0.3, swing: 0.22, color: '#b8a0ff', shopItem: 'voidReaper', shopCost: 1000000, tier: 'legendary' },
  { id: 'titanBreaker', name: 'Titan Breaker', icon: '⚒', desc: 'Massive hammer with crushing blows.', damage: 7, reach: 3.5, cooldown: 0.38, swing: 0.28, color: '#ffe07a', shopItem: 'titanBreaker', shopCost: 2500000, tier: 'legendary' },
  { id: 'heavenSplitter', name: 'Heaven Splitter', icon: '⚔', desc: 'Master blade with lightning-fast cuts.', damage: 10, reach: 3.6, cooldown: 0.25, swing: 0.2, color: '#8fe8ff', shopItem: 'heavenSplitter', shopCost: 5000000, tier: 'legendary' },
  // 20 more shop melee weapons, from common to legendary.
  { id: 'pocketKnife', name: 'Pocket Knife', icon: '⚔', desc: 'Quick small blade. Common starter upgrade.', damage: 1.1, reach: 2.3, cooldown: 0.3, swing: 0.22, color: '#c9c2b4', shopItem: 'pocketKnife', shopCost: 600, tier: 'common' },
  { id: 'woodenClub', name: 'Wooden Club', icon: '▬', desc: 'Simple heavy club with a sturdy swing.', damage: 1.2, reach: 2.6, cooldown: 0.55, swing: 0.4, color: '#9a6a3a', shopItem: 'woodenClub', shopCost: 700, tier: 'common' },
  { id: 'rustyCleaver', name: 'Rusty Cleaver', icon: '⚒', desc: 'Old kitchen cleaver that still cuts.', damage: 1.28, reach: 2.5, cooldown: 0.48, swing: 0.34, color: '#b8743a', shopItem: 'rustyCleaver', shopCost: 850, tier: 'common' },
  { id: 'tireIron', name: 'Tire Iron', icon: '⌇', desc: 'Long steel bar with a hard hit.', damage: 1.35, reach: 2.9, cooldown: 0.52, swing: 0.36, color: '#8a929c', shopItem: 'tireIron', shopCost: 1100, tier: 'common' },
  { id: 'policeBaton', name: 'Police Baton', icon: '▬', desc: 'Fast baton with a clean strike.', damage: 1.5, reach: 2.7, cooldown: 0.4, swing: 0.3, color: '#3a4a78', shopItem: 'policeBaton', shopCost: 1600, tier: 'uncommon' },
  { id: 'firePoker', name: 'Fire Poker', icon: '⌁', desc: 'Long iron poker with extra reach.', damage: 1.6, reach: 3.1, cooldown: 0.46, swing: 0.3, color: '#ff7a3d', shopItem: 'firePoker', shopCost: 1900, tier: 'uncommon' },
  { id: 'spikedClub', name: 'Spiked Club', icon: '✸', desc: 'Club with nails that bite deep.', damage: 1.72, reach: 2.8, cooldown: 0.58, swing: 0.4, color: '#b0a89a', shopItem: 'spikedClub', shopCost: 2300, tier: 'uncommon' },
  { id: 'switchblade', name: 'Switchblade', icon: '⚔', desc: 'Very fast blade for close fights.', damage: 1.8, reach: 2.4, cooldown: 0.27, swing: 0.2, color: '#dfe8ee', shopItem: 'switchblade', shopCost: 2800, tier: 'uncommon' },
  { id: 'electricAxe', name: 'Electric Axe', icon: '⚡', desc: 'Arcing axe with a fast, strong bite.', damage: 2.0, reach: 2.9, cooldown: 0.4, swing: 0.28, color: '#8fe8ff', shopItem: 'electricAxe', shopCost: 3400, tier: 'rare' },
  { id: 'frostHatchet', name: 'Frost Hatchet', icon: '❄', desc: 'Ice-cold hatchet with quick chops.', damage: 2.05, reach: 2.7, cooldown: 0.36, swing: 0.26, color: '#6fd6e8', shopItem: 'frostHatchet', shopCost: 3900, tier: 'rare' },
  { id: 'serratedBlade', name: 'Serrated Blade', icon: '⚔', desc: 'Jagged sword with deep tearing cuts.', damage: 2.2, reach: 3.0, cooldown: 0.38, swing: 0.26, color: '#d8dde0', shopItem: 'serratedBlade', shopCost: 4500, tier: 'rare' },
  { id: 'crusherMaul', name: 'Crusher Maul', icon: '⚒', desc: 'Heavy maul with crushing blows.', damage: 2.35, reach: 3.1, cooldown: 0.75, swing: 0.5, color: '#c9a23a', shopItem: 'crusherMaul', shopCost: 5400, tier: 'rare' },
  { id: 'infernoSword', name: 'Inferno Sword', icon: '⚔', desc: 'Epic blade wrapped in living fire.', damage: 2.9, reach: 3.2, cooldown: 0.34, swing: 0.24, color: '#ff8a3d', shopItem: 'infernoSword', shopCost: 12000, tier: 'epic' },
  { id: 'thunderHammer', name: 'Thunder Hammer', icon: '⚒', desc: 'Epic hammer that strikes like lightning.', damage: 3.2, reach: 3.2, cooldown: 0.56, swing: 0.38, color: '#8fe8ff', shopItem: 'thunderHammer', shopCost: 30000, tier: 'epic' },
  { id: 'eclipseBlade', name: 'Eclipse Blade', icon: '⚔', desc: 'Epic dark blade with fast, heavy cuts.', damage: 3.5, reach: 3.3, cooldown: 0.32, swing: 0.22, color: '#b8a0ff', shopItem: 'eclipseBlade', shopCost: 60000, tier: 'epic' },
  { id: 'dragonSlayer', name: 'Dragon Slayer', icon: '⚒', desc: 'Epic greatsword made to fell beasts.', damage: 3.9, reach: 3.4, cooldown: 0.42, swing: 0.3, color: '#ff6a3d', shopItem: 'dragonSlayer', shopCost: 90000, tier: 'epic' },
  { id: 'celestialAxe', name: 'Celestial Axe', icon: '⚒', desc: 'Legendary axe with shining power.', damage: 4.6, reach: 3.4, cooldown: 0.36, swing: 0.26, color: '#ffe07a', shopItem: 'celestialAxe', shopCost: 150000, tier: 'legendary' },
  { id: 'abyssReaver', name: 'Abyss Reaver', icon: '⚔', desc: 'Legendary blade from the deep dark.', damage: 6.0, reach: 3.5, cooldown: 0.3, swing: 0.22, color: '#7a5aff', shopItem: 'abyssReaver', shopCost: 500000, tier: 'legendary' },
  { id: 'starlightBlade', name: 'Starlight Blade', icon: '⚔', desc: 'Legendary sword with blazing fast cuts.', damage: 8.0, reach: 3.6, cooldown: 0.24, swing: 0.18, color: '#dff8ff', shopItem: 'starlightBlade', shopCost: 1200000, tier: 'legendary' },
  { id: 'worldEnder', name: 'World Ender', icon: '☠', desc: 'Legendary weapon. Ends every fight.', damage: 12, reach: 3.8, cooldown: 0.26, swing: 0.2, color: '#ff4a4a', shopItem: 'worldEnder', shopCost: 5000000, tier: 'legendary' }
];

/** Guns the player can buy in the SHOP and equip in EQUIPMENT. */
export const GUNS = [
  { id: 'pistol', name: '9mm Pistol', icon: '▸', desc: 'Reliable sidearm. Shoots the nearest monster in front of you.', damage: 1.8, range: 11, cooldown: 0.35, swing: 0.18, pellets: 1, cone: 0.28, color: '#ffd27a', shopItem: 'pistol', shopCost: 1500, tier: 'common' },
  { id: 'revolver', name: 'Heavy Revolver', icon: '◉', desc: 'Slow, hard-hitting hand cannon.', damage: 3, range: 13, cooldown: 0.65, swing: 0.22, pellets: 1, cone: 0.24, color: '#ffe07a', shopItem: 'revolver', shopCost: 8000, tier: 'uncommon' },
  { id: 'shotgun', name: 'Pump Shotgun', icon: '≣', desc: 'Wide blast that hits monsters close to you.', damage: 2.8, range: 9, cooldown: 0.8, swing: 0.24, pellets: 5, cone: 0.44, color: '#ffb347', shopItem: 'shotgun', shopCost: 15000, tier: 'uncommon' },
  { id: 'smg', name: 'Compact SMG', icon: '▤', desc: 'Very fast fire rate with short range.', damage: 1.7, range: 12, cooldown: 0.14, swing: 0.1, pellets: 1, cone: 0.32, color: '#e8e4dc', shopItem: 'smg', shopCost: 40000, tier: 'rare' },
  { id: 'assaultRifle', name: 'Assault Rifle', icon: '⌁', desc: 'Balanced rifle with good range and speed.', damage: 2.4, range: 16, cooldown: 0.2, swing: 0.12, pellets: 1, cone: 0.26, color: '#ffd27a', shopItem: 'assaultRifle', shopCost: 75000, tier: 'rare' },
  { id: 'sniper', name: 'Rail Sniper', icon: '✛', desc: 'Long-range heavy shot. One hit can change a night.', damage: 6.5, range: 26, cooldown: 1, swing: 0.3, pellets: 1, cone: 0.16, color: '#8fe8ff', shopItem: 'sniper', shopCost: 150000, tier: 'epic' },
  { id: 'plasmaRifle', name: 'Plasma Rifle', icon: '⚡', desc: 'Rapid plasma bolts with strong damage.', damage: 4.2, range: 18, cooldown: 0.24, swing: 0.12, pellets: 1, cone: 0.26, color: '#8fe8ff', shopItem: 'plasmaRifle', shopCost: 400000, tier: 'epic' },
  { id: 'dragonCannon', name: 'Dragon Cannon', icon: '☄', desc: 'Legendary cannon. Fires a burning spread of shots.', damage: 7, range: 20, cooldown: 0.5, swing: 0.24, pellets: 3, cone: 0.32, color: '#ff8a5c', shopItem: 'dragonCannon', shopCost: 250000, tier: 'legendary' },
  { id: 'voidRifle', name: 'Void Rifle', icon: '✦', desc: 'Legendary rifle. Fast void shots tear through monsters.', damage: 9, range: 24, cooldown: 0.28, swing: 0.14, pellets: 1, cone: 0.28, color: '#b8a0ff', shopItem: 'voidRifle', shopCost: 750000, tier: 'legendary' },
  { id: 'godslayer', name: 'Godslayer Rifle', icon: '✹', desc: 'Legendary rifle with huge damage and long range.', damage: 15, range: 30, cooldown: 0.24, swing: 0.14, pellets: 1, cone: 0.24, color: '#ffe07a', shopItem: 'godslayer', shopCost: 2500000, tier: 'legendary' },
  { id: 'apocalypse', name: 'Apocalypse Gun', icon: '☠', desc: 'Legendary gun. A storm of shots at any monster in front of you.', damage: 20, range: 34, cooldown: 0.16, swing: 0.1, pellets: 5, cone: 0.36, color: '#8fe8ff', shopItem: 'apocalypse', shopCost: 5000000, tier: 'legendary' },
  { id: 'derringer', name: 'Derringer', icon: '▸', desc: 'Small common pocket gun for close shots.', damage: 1.5, range: 8, cooldown: 0.5, swing: 0.18, pellets: 1, cone: 0.26, color: '#c9a23a', shopItem: 'derringer', shopCost: 900, tier: 'common' },
  { id: 'huntingRifle', name: 'Hunting Rifle', icon: '⌁', desc: 'Long rifle with steady damage.', damage: 3.2, range: 18, cooldown: 0.55, swing: 0.22, pellets: 1, cone: 0.2, color: '#b59a6a', shopItem: 'huntingRifle', shopCost: 2600, tier: 'uncommon' },
  { id: 'doubleBarrel', name: 'Double Barrel', icon: '≣', desc: 'Two wide blasts for close fights.', damage: 3.6, range: 8, cooldown: 0.9, swing: 0.26, pellets: 6, cone: 0.48, color: '#ffb347', shopItem: 'doubleBarrel', shopCost: 2800, tier: 'uncommon' },
  { id: 'carbine', name: 'Carbine', icon: '⌁', desc: 'Quick rifle with good range.', damage: 2.8, range: 17, cooldown: 0.22, swing: 0.12, pellets: 1, cone: 0.24, color: '#e8cf8d', shopItem: 'carbine', shopCost: 5200, tier: 'rare' },
  { id: 'tacticalShotgun', name: 'Tactical Shotgun', icon: '≣', desc: 'Fast shotgun with a tight blast.', damage: 3.4, range: 10, cooldown: 0.62, swing: 0.2, pellets: 6, cone: 0.4, color: '#ffd27a', shopItem: 'tacticalShotgun', shopCost: 5800, tier: 'rare' },
  { id: 'teslaGun', name: 'Tesla Gun', icon: '⚡', desc: 'Epic gun. Twin arcs shock monsters in front.', damage: 5, range: 14, cooldown: 0.3, swing: 0.14, pellets: 2, cone: 0.36, color: '#8fe8ff', shopItem: 'teslaGun', shopCost: 65000, tier: 'epic' },
  { id: 'marksmanRifle', name: 'Marksman Rifle', icon: '✛', desc: 'Epic rifle. Long range with hard shots.', damage: 8, range: 28, cooldown: 0.5, swing: 0.2, pellets: 1, cone: 0.14, color: '#c8a0ff', shopItem: 'marksmanRifle', shopCost: 90000, tier: 'epic' },
  { id: 'starCannon', name: 'Star Cannon', icon: '✦', desc: 'Legendary cannon. Fires burning star shots.', damage: 12, range: 26, cooldown: 0.32, swing: 0.16, pellets: 2, cone: 0.28, color: '#ffe07a', shopItem: 'starCannon', shopCost: 500000, tier: 'legendary' },
  { id: 'worldBreaker', name: 'World Breaker', icon: '☠', desc: 'Legendary gun. Heavy shots at long range.', damage: 25, range: 32, cooldown: 0.18, swing: 0.1, pellets: 3, cone: 0.34, color: '#ff4a4a', shopItem: 'worldBreaker', shopCost: 4000000, tier: 'legendary' }
];

/** Mythic weapons unlocked by prestige. They are not sold in the SHOP. */
export const MYTHIC_WEAPON_LIST = Object.values(MYTHIC_WEAPONS);

/** Hell Story reward weapons (Wayne's Revenge Pistol). */
export const STORY_REWARD_WEAPON_LIST = STORY_REWARD_WEAPONS;

/** Every weapon the player can equip: melee, guns, prestige mythic weapons and Hell Story rewards. */
for (const w of MELEE_WEAPONS) w.kind = 'melee';
for (const g of GUNS) g.kind = 'gun';
export const ALL_PLAYER_WEAPONS = [...MELEE_WEAPONS, ...GUNS, ...MYTHIC_WEAPON_LIST, ...STORY_REWARD_WEAPON_LIST];
// Weapons without a fixed tier take the shop tier of their price, the same way the
// SHOP groups them, so the tier perk in a match always matches the tier badge.
for (const w of ALL_PLAYER_WEAPONS) {
  if (!w.tier) w.tier = w.shopCost ? shopTierForCost(w.shopCost) : 'common';
}

/** Armor kits reduce the damage the player takes. The best owned kit applies automatically. */
export const ARMOR_KITS = [
  { id: 'armorBasic', name: 'Padded Vest', icon: '🛡', desc: 'Reduces damage you take by 5%.', reduction: 0.05, shopItem: 'armorBasic', shopCost: 1200, tier: 'common' },
  { id: 'armorUncommon', name: 'Kevlar Vest', icon: '🛡', desc: 'Reduces damage you take by 10%.', reduction: 0.1, shopItem: 'armorUncommon', shopCost: 9000, tier: 'uncommon' },
  { id: 'armorRare', name: 'Riot Armor', icon: '🛡', desc: 'Reduces damage you take by 18%.', reduction: 0.18, shopItem: 'armorRare', shopCost: 45000, tier: 'rare' },
  { id: 'armorEpic', name: 'Tactical Exo Armor', icon: '🛡', desc: 'Reduces damage you take by 28%.', reduction: 0.28, shopItem: 'armorEpic', shopCost: 180000, tier: 'epic' },
  { id: 'armorLegendary', name: 'Juggernaut Armor', icon: '🛡', desc: 'Legendary armor. Reduces damage you take by 38%.', reduction: 0.38, shopItem: 'armorLegendary', shopCost: 250000, tier: 'legendary' },
  { id: 'armorAegis', name: 'Aegis Armor', icon: '🛡', desc: 'Legendary armor. Reduces damage you take by 50%.', reduction: 0.5, shopItem: 'armorAegis', shopCost: 1000000, tier: 'legendary' },
  { id: 'armorTitan', name: 'Titan Relic Armor', icon: '🛡', desc: 'Legendary armor. Reduces damage you take by 62%.', reduction: 0.62, shopItem: 'armorTitan', shopCost: 4000000, tier: 'legendary' }
];

export const MAX_ARMOR_REDUCTION = 0.75;

/** Best armor reduction from owned kits. owned(id) checks a shop purchase. */
export function armorReductionFor(owned) {
  let best = 0;
  for (const kit of ARMOR_KITS) {
    if (owned && owned(kit.id)) best = Math.max(best, kit.reduction || 0);
  }
  return Math.min(MAX_ARMOR_REDUCTION, best);
}

/** Shop rarity tiers, from common to legendary. */
export const SHOP_TIERS = {
  common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary'
};

/** Rarity tier for a shop price in echoes. Legendary items cost 100,000 or more. */
export function shopTierForCost(cost = 0) {
  const c = Number(cost) || 0;
  if (c < 1500) return 'common';
  if (c < 3000) return 'uncommon';
  if (c < 6000) return 'rare';
  if (c < 100000) return 'epic';
  return 'legendary';
}

/** Tier order from weakest to strongest. */
export const TIER_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

/** Rank 0..4 for a tier name. Missing tiers count as common. */
export function tierRank(tier) {
  const i = TIER_ORDER.indexOf(tier);
  return i < 0 ? 0 : i;
}

/**
 * Cumulative gameplay bonuses for each tier. Higher tiers include the bonuses
 * of the tiers below them. Categories: weapons (melee and guns), turrets,
 * traps and security.
 */
export const TIER_MODS = {
  weapons: [
    { dmg: 1.10 },
    { dmg: 1.20, speed: 1.10 },
    { dmg: 1.30, speed: 1.10, bleed: 0.15 },
    { dmg: 1.50, speed: 1.15, bleed: 0.20, reach: 1.15, crit: 0.10, execute: 0.5, executeBelow: 0.4 },
    { dmg: 2.00, speed: 1.30, bleed: 0.30, reach: 1.25, crit: 0.20, execute: 1.0, executeBelow: 0.5, splash: 2.5, splashFrac: 0.5, lifesteal: 0.08 }
  ],
  turrets: [
    { dmg: 1.10 },
    { dmg: 1.20, range: 1.15 },
    { dmg: 1.35, range: 1.15, rate: 1.20 },
    { dmg: 1.60, range: 1.20, rate: 1.30, splash: 1.6, splashFrac: 0.4 },
    { dmg: 2.50, range: 1.30, rate: 1.50, splash: 2.8, splashFrac: 0.6, chain: 3, slow: 0.3 }
  ],
  traps: [
    { dmg: 1.10, slowBonus: 0.04 },
    { dmg: 1.25, slowBonus: 0.06, duration: 1.5 },
    { dmg: 1.40, slowBonus: 0.08, duration: 1.5, range: 1.25, interval: 0.85 },
    { dmg: 1.70, slowBonus: 0.12, duration: 1.7, range: 1.30, interval: 0.75, vuln: 0.25, markSlow: 0.30 },
    { dmg: 2.80, slowBonus: 0.20, duration: 2.0, range: 1.40, interval: 0.60, vuln: 0.50, markSlow: 0.50 }
  ],
  security: [
    { range: 1.00, reveal: 1.0 },
    { range: 1.10, reveal: 1.4, outline: true },
    { range: 1.20, reveal: 1.8, outline: true, markBonus: 0.15, markSlow: 0.10 },
    { range: 1.35, reveal: 2.5, outline: true, markBonus: 0.30, markSlow: 0.20 },
    { range: 1.50, reveal: 4.0, outline: true, markBonus: 0.60, markSlow: 0.35, global: true }
  ]
};

/** Perk names and text shown in the shop and on structure panels. */
export const TIER_PERKS = {
  weapons: [
    { tier: 'common', name: 'Sharpened', desc: '+10% weapon damage.' },
    { tier: 'uncommon', name: 'Swift', desc: '+20% damage and 10% faster attacks.' },
    { tier: 'rare', name: 'Serrated', desc: '+30% damage, 10% faster attacks and hits make monsters bleed.' },
    { tier: 'epic', name: 'Executioner', desc: '+50% damage, +15% range, +10% crit, and +50% damage to monsters under 40% health.' },
    { tier: 'legendary', name: 'Mythic', desc: '+100% damage, +25% range, 30% faster attacks, crit +20%, hits splatter nearby monsters and heal you for 8% of damage dealt.' }
  ],
  turrets: [
    { tier: 'common', name: 'Steady Aim', desc: '+10% turret damage.' },
    { tier: 'uncommon', name: 'Long Barrel', desc: '+20% damage and +15% range.' },
    { tier: 'rare', name: 'Overcharge', desc: '+35% damage, +15% range and 20% faster fire.' },
    { tier: 'epic', name: 'Blast Rounds', desc: '+60% damage, +20% range, 30% faster fire and shots hit nearby monsters.' },
    { tier: 'legendary', name: 'Annihilator', desc: '+150% damage, +30% range, 50% faster fire, shots blast nearby monsters, arc to 3 more monsters and slow them.' }
  ],
  traps: [
    { tier: 'common', name: 'Keen Edge', desc: '+10% trap damage and stronger slow.' },
    { tier: 'uncommon', name: 'Lingering', desc: '+25% damage and trap effects last 50% longer.' },
    { tier: 'rare', name: 'Wide Trigger', desc: '+40% damage, +25% range and 15% faster triggers.' },
    { tier: 'epic', name: 'Crippling', desc: '+70% damage, +30% range, 25% faster triggers; trapped monsters take +25% damage and are slowed more.' },
    { tier: 'legendary', name: 'Devastation', desc: '+180% damage, +40% range, 40% faster triggers; trapped monsters take +50% damage and are slowed 50%.' }
  ],
  security: [
    { tier: 'common', name: 'Watch', desc: 'Shows a red area on the minimap and reveals monsters inside it.' },
    { tier: 'uncommon', name: 'Red Outline', desc: '+10% range. Detected monsters get a red outline on the minimap and a red cone shows the camera direction.' },
    { tier: 'rare', name: 'Marked', desc: '+20% range. Marked monsters take +15% damage and move 10% slower.' },
    { tier: 'epic', name: 'Overwatch', desc: '+35% range. Marks last longer. Marked monsters take +30% damage and move 20% slower.' },
    { tier: 'legendary', name: 'Godsight', desc: '+50% range. Shows every monster on the minimap. Marked monsters take +60% damage and move 35% slower.' }
  ]
};

/** Bonus object for one category and tier. Missing category or tier returns an empty object. */
export function tierMods(category, tier = 'common') {
  const table = TIER_MODS[category === 'guns' ? 'weapons' : category];
  if (!table) return {};
  return table[tierRank(tier)] || table[0] || {};
}

/** Perk name and text for one category and tier. */
export function tierPerkInfo(category, tier = 'common') {
  const key = category === 'guns' ? 'weapons' : category;
  const list = TIER_PERKS[key];
  if (!list) return null;
  const info = list[tierRank(tier)] || list[0];
  return { ...info, tierName: SHOP_TIERS[info.tier], rank: tierRank(tier) };
}

/** Can this survivor be picked as the player in this mode? Wayne is solo/endless only. */
export function survivorAllowedInMode(id, mode = 'solo', opts = {}) {
  const def = SURVIVORS.find((s) => s.id === id);
  if (!def) return false;
  if (!def.modes) return true;
  if (opts.coop) return false;
  return def.modes.includes(mode);
}

/** Survivors that can be AI bots, co-op partners or monster disguises. */
export function aiSurvivorTeam() {
  return SURVIVORS.filter((s) => !s.modes);
}

export const MONSTERS = [
  {
    id: 'stalker', name: 'The Stalker', role: 'Tracker', unlock: 1,
    desc: 'Tall and thin. It follows the sound of your feet and remembers your door.',
    colors: { body: '#262b36', dark: '#0b0d13', eyes: '#cfe9ff', glow: '#7fb4ff' },
    stats: { hp: 160, speed: 2.9, damage: 12, doorDamage: 18, vision: 15, hearing: 22, radius: 0.5, scale: 1.06 },
    abilities: ['roar', 'bloodhunt'], ai: 'tracker'
  },
  {
    id: 'brute', name: 'The Brute', role: 'Breaker', unlock: 1,
    desc: 'Slow and enormous. Doors are just wood to it.',
    colors: { body: '#33211b', dark: '#120b09', eyes: '#ff8a3d', glow: '#ff5a1e' },
    stats: { hp: 320, speed: 1.9, damage: 24, doorDamage: 48, vision: 11, hearing: 16, radius: 0.78, scale: 1.3 },
    abilities: ['roar', 'charge'], ai: 'breaker'
  },
  {
    id: 'phantom', name: 'The Phantom', role: 'Phaser', unlock: 3,
    desc: 'Flickers through walls. Traps barely touch it.',
    colors: { body: '#2a2340', dark: '#100b1c', eyes: '#d2a8ff', glow: '#9a5cff' },
    stats: { hp: 140, speed: 2.5, damage: 14, doorDamage: 12, vision: 17, hearing: 20, radius: 0.5, scale: 1.04 },
    abilities: ['darkness', 'ambush'], ai: 'phaser'
  },
  {
    id: 'screamer', name: 'The Screamer', role: 'Saboteur', unlock: 5,
    desc: 'Its scream kills power and cameras in the room.',
    colors: { body: '#2e2433', dark: '#110c14', eyes: '#ff6b6b', glow: '#ff2f2f' },
    stats: { hp: 190, speed: 3.1, damage: 10, doorDamage: 22, vision: 14, hearing: 26, radius: 0.52, scale: 1.08 },
    abilities: ['sabotage', 'roar'], ai: 'saboteur'
  },
  {
    id: 'butcher', name: 'The Butcher', role: 'Hunter', unlock: 8,
    desc: 'Grows hungrier as the night goes on. Its cuts will not close.',
    colors: { body: '#2c1817', dark: '#0e0707', eyes: '#ff3a26', glow: '#ff2414' },
    stats: { hp: 260, speed: 2.7, damage: 20, doorDamage: 26, vision: 16, hearing: 18, radius: 0.62, scale: 1.15 },
    abilities: ['bloodhunt', 'roar'], ai: 'hunter'
  },
  {
    id: 'nightmare', name: 'The Nightmare', role: 'Boss', unlock: 12,
    desc: 'A horned executioner with a rusted blade. It arrives on the final night.',
    colors: { body: '#1b0f1b', dark: '#070407', eyes: '#ff1e1e', glow: '#ff1010' },
    stats: { hp: 620, speed: 2.4, damage: 30, doorDamage: 46, vision: 20, hearing: 30, radius: 0.9, scale: 1.55 },
    abilities: ['roar', 'darkness', 'sabotage', 'charge'], ai: 'boss'
  },
  {
    id: 'warden', name: 'The Warden', role: 'Jailer', unlock: 10,
    desc: 'A gaunt keeper with a ring of keys. It hears every lock and tears through gear to reach you.',
    colors: { body: '#2b3028', dark: '#0b0d0a', eyes: '#ffe07a', glow: '#e8a93a' },
    stats: { hp: 210, speed: 2.65, damage: 16, doorDamage: 34, vision: 14, hearing: 26, radius: 0.56, scale: 1.1 },
    abilities: ['roar', 'sabotage', 'charge'], ai: 'warden'
  }
];

/** Abilities used by monsters (AI and player-controlled). */
export const ABILITIES = {
  roar: { name: 'Roar', desc: 'Reveals survivors nearby for 6s', cooldown: 18, cost: 15 },
  charge: { name: 'Charge', desc: 'Rush ahead and smash what you hit', cooldown: 10, cost: 20 },
  darkness: { name: 'Darkness', desc: 'Cut light and vision around you', cooldown: 22, cost: 20 },
  sabotage: { name: 'Sabotage', desc: 'Disable structures in the room', cooldown: 20, cost: 18 },
  bloodhunt: { name: 'Blood Hunt', desc: 'See injured survivors through walls', cooldown: 24, cost: 12 },
  ambush: { name: 'Ambush', desc: 'Go unseen for 5s', cooldown: 16, cost: 14 },
  regen: { name: 'Regenerate', desc: 'Heal over time', cooldown: 26, cost: 25 },
  disguise: { name: 'Disguise', desc: 'Wear a survivor disguise, or drop it', cooldown: 3, cost: 0 },
  clones: { name: 'Clones', desc: 'Spawn two fake clones that run to the nearest door and hit it with you', cooldown: 26, cost: 30 }
};

export const STRUCTURES = {
  bed: {
    id: 'bed', name: 'Bed', icon: '▭', kind: 'income', slots: 1,
    desc: 'Sleep to earn cash. Each upgrade adds +5 cash/s.',
    cost: { cash: 100 }, buildTime: 2.0, hp: 60,
    upgrade: { cash: 180 }, income: 5
  },
  barricade: {
    id: 'barricade', name: 'Barricade', icon: '▥', kind: 'door', slots: 1,
    desc: 'Adds armour to the door of this room.',
    cost: { cash: 90 }, buildTime: 1.5, hp: 150,
    upgrade: { cash: 110 }, doorArmor: 50
  },
  turret: {
    id: 'turret', name: 'Gun Turret', icon: '⌖', kind: 'defense', slots: 1,
    desc: 'Automatic gun. Fires through walls. Needs electric from a generator. Each upgrade adds damage, fire rate and range.',
    cost: { cash: 250 }, buildTime: 3.0, hp: 120,
    upgrade: { cash: 220 }, damage: 9, damagePerLevel: 5.5, fireRate: 1.8, fireRatePerLevel: 0.18, range: 8.5, rangePerLevel: 0.8, powerPerShot: 0.7
  },
  missile: {
    id: 'missile', name: 'Missile Battery', icon: '➤', kind: 'defense', slots: 1,
    desc: 'Long-range rockets with splash damage. Fires through walls. Needs electric from a generator. Each upgrade adds damage, blast radius, fire rate and range.',
    cost: { cash: 800 }, buildTime: 3.6, hp: 150,
    upgrade: { cash: 680 }, damage: 55, damagePerLevel: 22, fireRate: 0.45, fireRatePerLevel: 0.03, range: 13, rangePerLevel: 0.9, splash: 2.6, splashPerLevel: 0.15, powerPerShot: 2.2
  },
  impaler: {
    id: 'impaler', name: 'Impaler', icon: '✹', kind: 'defense', slots: 1, onlyFor: 'wayne',
    desc: 'Wayne\'s secret. Fires a harpoon through walls. It pins a monster in place and bleeds it to death. Needs electric from a generator. Each upgrade adds damage, bleed, fire rate and range.',
    cost: { cash: 600 }, buildTime: 3.2, hp: 140,
    upgrade: { cash: 500 }, damage: 30, damagePerLevel: 15, bleed: 10, bleedPerLevel: 6, fireRate: 0.7, fireRatePerLevel: 0.07, range: 10, rangePerLevel: 0.8, powerPerShot: 1.2
  },
  cursedStation: {
    id: 'cursedStation', name: 'Cursed Station', icon: '❖', kind: 'utility', slots: 1, onlyFor: 'wayne',
    desc: 'Wayne\'s cursed blood font. Makes blood over time in Wayne\'s campaign. Spend blood with EVOLVE on mutations and ability upgrades. Each upgrade makes more blood.',
    cost: { cash: 300 }, buildTime: 2.4, hp: 140,
    upgrade: { cash: 260 }, blood: 1.2, bloodPerLevel: 1.2
  },
  electricTrap: {
    id: 'electricTrap', name: 'Electric Trap', icon: '⚡', kind: 'defense', slots: 1,
    desc: 'Shocks anything that steps on it. Needs power.',
    cost: { cash: 180 }, buildTime: 2.2, hp: 90,
    upgrade: { cash: 160 }, damage: 14, range: 2.8, interval: 1.2, powerPerTrigger: 0.8
  },
  slowTrap: {
    id: 'slowTrap', name: 'Slow Trap', icon: '◎', kind: 'defense', slots: 1,
    desc: 'Sticky floor. Slows monsters that cross it.',
    cost: { cash: 140 }, buildTime: 1.8, hp: 80,
    upgrade: { cash: 120 }, slow: 0.45, range: 2.8
  },
  generator: {
    id: 'generator', name: 'Generator', icon: '⚙', kind: 'power', slots: 1,
    desc: 'Makes +8 electric/s and +0.5 scrap/s at level 1. Each upgrade doubles both. Loud, so monsters hear it.',
    cost: { cash: 300 }, buildTime: 3.5, hp: 100,
    upgrade: { cash: 260 }, power: 8, scrap: 0.5
  },
  copperOre: {
    id: 'copperOre', name: 'Copper Ore', icon: '◆', kind: 'income', slots: 1,
    desc: 'Gives 8 cash/s. Costs electric only. Cheapest ore to start with.',
    cost: { power: 510 }, buildTime: 2.4, hp: 160, income: 8
  },
  silverOre: {
    id: 'silverOre', name: 'Silver Ore', icon: '◇', kind: 'income', slots: 1,
    desc: 'Gives 40 cash/s. Costs electric only. Five times the cash of Copper Ore for twice the electric.',
    cost: { power: 1020 }, buildTime: 2.8, hp: 200, income: 40
  },
  goldOre: {
    id: 'goldOre', name: 'Gold Ore', icon: '✦', kind: 'income', slots: 1,
    desc: 'Gives 200 cash/s and 1 gold/s at level 1. Costs electric only. Each upgrade doubles its cash and gold output. Gold and electric upgrade doors past level 6.',
    cost: { power: 2040 }, upgrade: { cash: 1600 }, buildTime: 3.2, hp: 240, income: 200, gold: 1
  },
  crystalOre: {
    id: 'crystalOre', name: 'Crystal Ore', icon: '❖', kind: 'income', slots: 1,
    desc: 'Gives 1200 cash/s. Costs electric only. The best cash per electric in the game.',
    cost: { power: 4080 }, buildTime: 3.6, hp: 300, income: 1200
  },
  camera: {
    id: 'camera', name: 'Security Camera', icon: '◉', kind: 'utility', slots: 1,
    desc: 'Shows nearby monsters on the minimap.',
    cost: { cash: 200 }, buildTime: 2.0, hp: 40,
    upgrade: { cash: 170 }, range: 16, rangePerLevel: 2, powerDrain: 0.25
  },
  repairStation: {
    id: 'repairStation', name: 'Repair Station', icon: '✚', kind: 'utility', slots: 1,
    desc: 'Repairs this room\'s door while monsters hit it, and fixes damaged structures. Each upgrade repairs more health and repairs faster. Upgrades cost scrap only.',
    cost: { cash: 250 }, buildTime: 3.0, hp: 90,
    upgrade: { scrap: 40 }, repair: 6, repairPerLevel: 4, repairInterval: 1.0, repairIntervalStep: 0.1, repairMinInterval: 0.25, powerDrain: 0.3
  },
  medStation: {
    id: 'medStation', name: 'Medical Station', icon: '♥', kind: 'utility', slots: 1,
    desc: 'Heals you while you stay in the room.',
    cost: { cash: 340 }, buildTime: 3.0, hp: 80,
    upgrade: { cash: 280 }, heal: 4, powerDrain: 0.35
  },
  researchStation: {
    id: 'researchStation', name: 'Research Station', icon: '⌬', kind: 'utility', slots: 1,
    desc: 'Makes research for upgrades and unlocks. Each upgrade doubles its research output.',
    cost: { cash: 300 }, buildTime: 3.0, hp: 70,
    upgrade: { cash: 240 }, research: 0.45
  },
  healthStation: {
    id: 'healthStation', name: 'Health Station', icon: '✚', kind: 'utility', slots: 1,
    desc: 'Restores your health when you use it. It stores healing charge, needs electric to recharge, and each upgrade raises charge capacity and recharge speed.',
    cost: { cash: 160 }, buildTime: 2.6, hp: 110,
    upgrade: { cash: 140 }, healCap: 75, healCapPerLevel: 25, healRate: 6, healRatePerLevel: 2, powerDrain: 0.25
  },
  oreMiningStation: {
    id: 'oreMiningStation', name: 'Ore Mining Station', icon: '⛏', kind: 'utility', slots: 1,
    desc: 'Mines ore over time and converts it straight into cash while powered. No need to collect: the cash goes to your purse. Needs electric. Each upgrade adds mining speed and cash output.',
    cost: { cash: 140 }, buildTime: 2.6, hp: 120,
    upgrade: { cash: 120 }, oreRate: 0.28, oreRatePerLevel: 0.16, oreCash: 20, powerDrain: 0.2
  },
  academy: {
    id: 'academy', name: 'Academy', icon: '✦', kind: 'utility', slots: 1,
    desc: 'Run-only upgrades. Use a powered Academy to spend run research on Health, Armor, Weapon Damage, Fire Rate and Weapon Range for this run only. Upgrades reset on a new run. Each Academy level doubles passive research (+0.1/s base), and upgrades cost double each level. At Prestige 3 and above, run Academy levels join a permanent base at run end, and each new run can buy Academy again on top of that base.',
    cost: { cash: 400 }, buildTime: 3.2, hp: 160,
    upgrade: { cash: 320 }, powerDrain: 0.25
  },
  alarm: {
    id: 'alarm', name: 'Alarm System', icon: '◈', kind: 'utility', slots: 1,
    desc: 'Warns when a monster comes near the door. Adds door armour.',
    cost: { cash: 160 }, buildTime: 1.6, hp: 50,
    upgrade: { cash: 140 }, range: 11, doorArmor: 25
  },
  frostTurret: {
    id: 'frostTurret', name: 'Frost Turret', icon: '❄', kind: 'defense', slots: 1,
    desc: 'Fires ice bolts through walls. Deals damage and slows monsters. Needs electric from a generator. Each upgrade adds damage, slow, fire rate and range.',
    cost: { cash: 420 }, buildTime: 3.0, hp: 120,
    upgrade: { cash: 360 }, damage: 12, damagePerLevel: 6, fireRate: 1.5, fireRatePerLevel: 0.14, range: 9, rangePerLevel: 0.8, slow: 0.35, slowPerLevel: 0.03, powerPerShot: 0.85
  },
  railTurret: {
    id: 'railTurret', name: 'Rail Turret', icon: '⌁', kind: 'defense', slots: 1,
    desc: 'Long-range rail gun. Fires a heavy shot through walls with a slow fire rate. Needs electric from a generator. Each upgrade adds damage, fire rate and range.',
    cost: { cash: 700 }, buildTime: 3.5, hp: 130,
    upgrade: { cash: 600 }, damage: 48, damagePerLevel: 22, fireRate: 0.55, fireRatePerLevel: 0.05, range: 18, rangePerLevel: 1.2, powerPerShot: 2.0
  },
  spikeTrap: {
    id: 'spikeTrap', name: 'Spike Trap', icon: '✸', kind: 'defense', slots: 1,
    desc: 'Springs spikes when a monster steps on it. Needs no electric. Each upgrade adds damage.',
    cost: { cash: 150 }, buildTime: 1.8, hp: 85,
    upgrade: { cash: 130 }, damage: 22, damagePerLevel: 9, range: 2.6, interval: 1.6, powerPerTrigger: 0
  },
  flameTrap: {
    id: 'flameTrap', name: 'Flame Trap', icon: '♨', kind: 'defense', slots: 1,
    desc: 'Bursts fire on monsters in range and sets them burning. Needs electric. Each upgrade adds damage, burn and range.',
    cost: { cash: 260 }, buildTime: 2.2, hp: 90,
    upgrade: { cash: 220 }, damage: 20, damagePerLevel: 9, range: 3.0, interval: 1.5, powerPerTrigger: 1.1, burn: 8, burnPerLevel: 4
  },
  motionSensor: {
    id: 'motionSensor', name: 'Motion Sensor', icon: '◌', kind: 'utility', slots: 1,
    desc: 'Security sensor. Shows every nearby monster on the minimap. Larger range than a camera. Needs electric.',
    cost: { cash: 240 }, buildTime: 1.8, hp: 45,
    upgrade: { cash: 200 }, range: 22, rangePerLevel: 2, powerDrain: 0.2
  },
  strobeLight: {
    id: 'strobeLight', name: 'Strobe Light', icon: '✺', kind: 'utility', slots: 1,
    desc: 'Security strobe. Flashes and slows monsters in range while powered. Needs electric.',
    cost: { cash: 320 }, buildTime: 2.2, hp: 60,
    upgrade: { cash: 260 }, range: 6.5, rangePerLevel: 0.6, slow: 0.25, slowPerLevel: 0.03, powerDrain: 0.35
  },
  heavyTurret: {
    id: 'heavyTurret', name: 'Twin Cannon Turret', icon: '⌖', kind: 'defense', slots: 1,
    desc: 'Two heavy barrels. High damage and fire rate. Needs electric. Each upgrade adds damage, fire rate and range.',
    cost: { cash: 1200 }, buildTime: 3.2, hp: 160,
    upgrade: { cash: 1000 }, damage: 34, damagePerLevel: 16, fireRate: 0.9, fireRatePerLevel: 0.08, range: 11, rangePerLevel: 0.9, powerPerShot: 1.2,
    shopItem: 'heavyTurret', modelKind: 'turret'
  },
  longshotTurret: {
    id: 'longshotTurret', name: 'Longshot Turret', icon: '⌁', kind: 'defense', slots: 1,
    desc: 'Very long range heavy shot. Needs electric. Each upgrade adds damage, fire rate and range.',
    cost: { cash: 1600 }, buildTime: 3.5, hp: 170,
    upgrade: { cash: 1350 }, damage: 85, damagePerLevel: 35, fireRate: 0.45, fireRatePerLevel: 0.04, range: 22, rangePerLevel: 1.4, powerPerShot: 2.4,
    shopItem: 'longshotTurret', modelKind: 'railTurret'
  },
  arcTrap: {
    id: 'arcTrap', name: 'Arc Trap', icon: '✸', kind: 'defense', slots: 1,
    desc: 'Wide electric burst that damages and slows every monster in range. Needs electric.',
    cost: { cash: 520 }, buildTime: 2.0, hp: 110,
    upgrade: { cash: 440 }, damage: 34, damagePerLevel: 14, range: 3.4, interval: 1.3, powerPerTrigger: 1.5,
    shopItem: 'arcTrap', modelKind: 'electricTrap'
  },
  plasmaTrap: {
    id: 'plasmaTrap', name: 'Plasma Trap', icon: '♨', kind: 'defense', slots: 1,
    desc: 'Hot plasma burst that sets monsters burning. Needs electric.',
    cost: { cash: 760 }, buildTime: 2.2, hp: 120,
    upgrade: { cash: 640 }, damage: 32, damagePerLevel: 15, range: 3.4, interval: 1.35, burn: 16, burnPerLevel: 8, powerPerTrigger: 1.6,
    shopItem: 'plasmaTrap', modelKind: 'flameTrap'
  },
  thermalCamera: {
    id: 'thermalCamera', name: 'Thermal Camera', icon: '◉', kind: 'utility', slots: 1,
    desc: 'Longer camera range. Reveals nearby monsters on the minimap. Needs electric.',
    cost: { cash: 380 }, buildTime: 2.0, hp: 55,
    upgrade: { cash: 320 }, range: 24, rangePerLevel: 2, powerDrain: 0.3,
    shopItem: 'thermalCamera', modelKind: 'camera'
  },
  radarSensor: {
    id: 'radarSensor', name: 'Radar Sensor', icon: '◌', kind: 'utility', slots: 1,
    desc: 'Very large sensor range. Shows every nearby monster on the minimap. Needs electric.',
    cost: { cash: 460 }, buildTime: 1.8, hp: 60,
    upgrade: { cash: 380 }, range: 32, rangePerLevel: 2, powerDrain: 0.28,
    shopItem: 'radarSensor', modelKind: 'motionSensor'
  },
  laserGrid: {
    id: 'laserGrid', name: 'Laser Grid', icon: '✺', kind: 'utility', slots: 1, behavior: 'strobeLight',
    desc: 'Security laser grid. Slows monsters in a wide area. Needs electric. Each upgrade adds range and slow.',
    cost: { cash: 20000 }, buildTime: 2.2, hp: 150,
    upgrade: { cash: 12000 }, range: 12, rangePerLevel: 0.8, slow: 0.45, slowPerLevel: 0.02, powerDrain: 0.8,
    shopItem: 'laserGrid', shopCost: 35000, tier: 'epic', modelKind: 'strobeLight'
  },
  sentinelArray: {
    id: 'sentinelArray', name: 'Sentinel Array', icon: '◌', kind: 'utility', slots: 1, behavior: 'radarSensor',
    desc: 'Legendary sensor array. Huge range reveals every monster on the minimap. Needs electric.',
    cost: { cash: 60000 }, buildTime: 2.2, hp: 210,
    upgrade: { cash: 30000 }, range: 48, rangePerLevel: 2, powerDrain: 0.6,
    shopItem: 'sentinelArray', shopCost: 150000, tier: 'legendary', modelKind: 'motionSensor'
  },
  omniRadar: {
    id: 'omniRadar', name: 'Omni Radar', icon: '◍', kind: 'utility', slots: 1, behavior: 'radarSensor',
    desc: 'Legendary radar. Covers most of the dorm. Needs electric.',
    cost: { cash: 200000 }, buildTime: 2.4, hp: 320,
    upgrade: { cash: 90000 }, range: 64, rangePerLevel: 3, powerDrain: 0.8,
    shopItem: 'omniRadar', shopCost: 500000, tier: 'legendary', modelKind: 'radarSensor'
  },
  aegisNetwork: {
    id: 'aegisNetwork', name: 'Aegis Network', icon: '✺', kind: 'utility', slots: 1, behavior: 'strobeLight',
    desc: 'Legendary security net. Greatly slows every monster in range. Needs electric.',
    cost: { cash: 600000 }, buildTime: 2.6, hp: 420,
    upgrade: { cash: 250000 }, range: 20, rangePerLevel: 1, slow: 0.75, slowPerLevel: 0.02, powerDrain: 1.5,
    shopItem: 'aegisNetwork', shopCost: 1500000, tier: 'legendary', modelKind: 'strobeLight'
  },
  godEye: {
    id: 'godEye', name: 'God Eye', icon: '◉', kind: 'utility', slots: 1, behavior: 'camera',
    desc: 'Legendary camera. Sees across the whole dorm. Needs electric.',
    cost: { cash: 2000000 }, buildTime: 2.8, hp: 600,
    upgrade: { cash: 800000 }, range: 80, rangePerLevel: 4, powerDrain: 1.0,
    shopItem: 'godEye', shopCost: 4000000, tier: 'legendary', modelKind: 'camera'
  },
  guardHelper: {
    id: 'guardHelper', name: 'Defender', icon: '🛡', kind: 'helper', slots: 1,
    desc: 'Hired guard. Stays in the room where you place it, attacks nearby monsters and takes hits for you. Up to 2 Defenders per owned room, with up to 5 helpers in each room. Upgrades add guard radius. Armory adds attack, health and gear.',
    cost: { cash: 700 }, buildTime: 2.4, hp: 160,
    upgrade: { cash: 560 }, damage: 14, fireRate: 0.9, range: 2.6, speed: 4.2, guardRadius: 4, guardRadiusPerLevel: 1.2,
    shopItem: 'guardHelper', helperType: 'guard'
  },
  assaultHelper: {
    id: 'assaultHelper', name: 'Assault Team', icon: '⚔', kind: 'helper', slots: 1,
    desc: 'Hired assault fighter. Patrols the halls or hunts monsters by your Armory order. Upgrades add fire rate and range. Armory adds attack, health and gear. Up to 5 hired in total.',
    cost: { cash: 900 }, buildTime: 2.4, hp: 130,
    upgrade: { cash: 740 }, damage: 18, fireRate: 0.8, fireRatePerLevel: 0.12, range: 2.8, rangePerLevel: 0.35, huntRadius: 15, huntRadiusPerLevel: 1.5, speed: 3.8,
    shopItem: 'assaultHelper', helperType: 'assault'
  },
  armory: {
    id: 'armory', name: 'Armory', icon: '⚒', kind: 'utility', slots: 1,
    desc: 'Unlocked by hiring a helper. Each upgrade gives every helper better armor and weapons, more attack and more health. One placeable.',
    cost: { cash: 550 }, buildTime: 2.8, hp: 140,
    upgrade: { cash: 450 }, helperAttack: 0.3, helperHp: 0.3
  },
  vent: {
    id: 'vent', name: 'Vent', icon: '▣', kind: 'utility', slots: 1,
    desc: 'Teleports you to the other built vent in another room. Press USE at a vent. Max 2 vents; place them in different rooms.',
    cost: { cash: 150 }, buildTime: 1.5, hp: 70
  },
  expand: {
    id: 'expand', name: 'Expansion Gear', icon: '⤢', kind: 'utility', slots: 1,
    desc: 'Adds an outer bay behind your room: more floor and extra build spots. Build it again to expand further behind the other rooms (up to 3 times).',
    cost: { cash: 10000 }, buildTime: 4.0, hp: 100
  }
};

// ---- Shop-only turrets and traps (v1.6.1): 20 new turrets and 20 new traps ----
// Each uses an existing defense behavior and visual family with its own stats.
const NEW_TURRET_SPECS = [
  { id: 'sentryGun', name: 'Sentry Gun', icon: '⌖', behavior: 'turret', cash: 300, echo: 1100, dmg: 14, dpl: 6, rate: 2.2, rpl: 0.2, range: 9.5, rgpl: 0.8, power: 0.75 },
  { id: 'pulseTurret', name: 'Pulse Turret', icon: '⌁', behavior: 'turret', cash: 420, echo: 1400, dmg: 20, dpl: 9, rate: 2.6, rpl: 0.25, range: 10, rgpl: 0.9, power: 0.85 },
  { id: 'gatlingTurret', name: 'Gatling Turret', icon: '✶', behavior: 'turret', cash: 600, echo: 1800, dmg: 12, dpl: 5, rate: 4.5, rpl: 0.4, range: 9.5, rgpl: 0.7, power: 0.55 },
  { id: 'cannonTurret', name: 'Cannon Turret', icon: '⊙', behavior: 'heavyTurret', cash: 560, echo: 1700, dmg: 42, dpl: 18, rate: 0.9, rpl: 0.08, range: 11, rgpl: 0.9, power: 1.1 },
  { id: 'twinCannon', name: 'Twin Cannon', icon: '⊕', behavior: 'heavyTurret', cash: 800, echo: 2200, dmg: 58, dpl: 24, rate: 1.0, rpl: 0.09, range: 12, rgpl: 1.0, power: 1.4 },
  { id: 'mortarTurret', name: 'Mortar Turret', icon: '➤', behavior: 'missile', cash: 760, echo: 2100, dmg: 70, dpl: 28, rate: 0.5, rpl: 0.04, range: 15, rgpl: 1.0, power: 2.0, splash: 2.8, splashPl: 0.2 },
  { id: 'rocketNest', name: 'Rocket Nest', icon: '➹', behavior: 'missile', cash: 980, echo: 2600, dmg: 95, dpl: 36, rate: 0.55, rpl: 0.045, range: 16, rgpl: 1.1, power: 2.4, splash: 3.1, splashPl: 0.22 },
  { id: 'seekerBattery', name: 'Seeker Battery', icon: '⌖', behavior: 'missile', cash: 1250, echo: 3200, dmg: 120, dpl: 44, rate: 0.7, rpl: 0.05, range: 18, rgpl: 1.2, power: 2.8, splash: 2.6, splashPl: 0.18 },
  { id: 'cryoTurret', name: 'Cryo Turret', icon: '❄', behavior: 'frostTurret', cash: 520, echo: 1600, dmg: 18, dpl: 8, rate: 2.0, rpl: 0.18, range: 10, rgpl: 0.9, power: 0.9, slow: 0.42, slowPl: 0.035 },
  { id: 'iceSpire', name: 'Ice Spire', icon: '❅', behavior: 'frostTurret', cash: 760, echo: 2300, dmg: 28, dpl: 12, rate: 2.2, rpl: 0.2, range: 11.5, rgpl: 1.0, power: 1.1, slow: 0.5, slowPl: 0.04 },
  { id: 'railCannon', name: 'Rail Cannon', icon: '⌁', behavior: 'railTurret', cash: 900, echo: 2500, dmg: 100, dpl: 42, rate: 0.5, rpl: 0.045, range: 20, rgpl: 1.3, power: 2.6 },
  { id: 'arcRailgun', name: 'Arc Railgun', icon: '⚡', behavior: 'railTurret', cash: 1150, echo: 3000, dmg: 130, dpl: 52, rate: 0.55, rpl: 0.05, range: 22, rgpl: 1.4, power: 3.0 },
  { id: 'longshotMk2', name: 'Longshot Mk II', icon: '↠', behavior: 'longshotTurret', cash: 1450, echo: 3600, dmg: 175, dpl: 70, rate: 0.5, rpl: 0.04, range: 25, rgpl: 1.5, power: 3.4 },
  { id: 'sniperTurret', name: 'Sniper Turret', icon: '✛', behavior: 'longshotTurret', cash: 1750, echo: 4200, dmg: 220, dpl: 88, rate: 0.42, rpl: 0.035, range: 28, rgpl: 1.6, power: 3.8 },
  { id: 'flakTurret', name: 'Flak Turret', icon: '✺', behavior: 'missile', cash: 1500, echo: 3800, dmg: 150, dpl: 55, rate: 0.8, rpl: 0.06, range: 14, rgpl: 1.0, power: 3.0, splash: 3.8, splashPl: 0.25 },
  { id: 'starfireTurret', name: 'Starfire Turret', icon: '✦', behavior: 'heavyTurret', cash: 1900, echo: 4600, dmg: 110, dpl: 46, rate: 1.35, rpl: 0.12, range: 13, rgpl: 1.1, power: 2.6 },
  { id: 'teslaTurret', name: 'Tesla Turret', icon: '⚡', behavior: 'railTurret', cash: 2100, echo: 5000, dmg: 160, dpl: 64, rate: 0.9, rpl: 0.08, range: 12, rgpl: 1.0, power: 3.2 },
  { id: 'acidTurret', name: 'Acid Turret', icon: '☣', behavior: 'frostTurret', cash: 1350, echo: 3400, dmg: 46, dpl: 20, rate: 1.6, rpl: 0.15, range: 11, rgpl: 0.9, power: 1.6, slow: 0.58, slowPl: 0.045 },
  { id: 'heavyGatling', name: 'Heavy Gatling', icon: '⁂', behavior: 'turret', cash: 2400, echo: 5600, dmg: 30, dpl: 13, rate: 6.0, rpl: 0.5, range: 11.5, rgpl: 0.8, power: 1.1 },
  { id: 'doomCannon', name: 'Doom Cannon', icon: '☄', behavior: 'missile', cash: 3200, echo: 7000, dmg: 420, dpl: 160, rate: 0.35, rpl: 0.03, range: 22, rgpl: 1.5, power: 5.0, splash: 5.0, splashPl: 0.3 },
  { id: 'vulcanTurret', name: 'Vulcan Turret', icon: '⁂', behavior: 'turret', cash: 20000, echo: 35000, tier: 'epic', dmg: 80, dpl: 30, rate: 9.0, rpl: 0.6, range: 14, rgpl: 1.0, power: 1.4 },
  { id: 'plasmaCannon', name: 'Plasma Cannon', icon: '☄', behavior: 'missile', cash: 75000, echo: 150000, tier: 'legendary', dmg: 900, dpl: 350, rate: 0.55, rpl: 0.05, range: 20, rgpl: 1.2, power: 4.0, splash: 4.5, splashPl: 0.3 },
  { id: 'singularityTurret', name: 'Singularity Turret', icon: '✺', behavior: 'missile', cash: 250000, echo: 500000, tier: 'legendary', dmg: 3200, dpl: 1200, rate: 0.45, rpl: 0.04, range: 24, rgpl: 1.4, power: 6.0, splash: 6.0, splashPl: 0.4 },
  { id: 'annihilatorTurret', name: 'Annihilator Turret', icon: '↠', behavior: 'longshotTurret', cash: 1000000, echo: 2000000, tier: 'legendary', dmg: 12000, dpl: 4500, rate: 0.6, rpl: 0.05, range: 30, rgpl: 1.5, power: 8.0 },
  { id: 'godTurret', name: 'God Turret', icon: '✹', behavior: 'railTurret', cash: 2500000, echo: 5000000, tier: 'legendary', dmg: 50000, dpl: 20000, rate: 1.0, rpl: 0.08, range: 35, rgpl: 1.6, power: 10.0 }
];

const NEW_TRAP_SPECS = [
  { id: 'bearTrap', name: 'Bear Trap', icon: '⊠', behavior: 'spikeTrap', cash: 200, echo: 900, dmg: 26, dpl: 12, range: 2.8, interval: 1.1 },
  { id: 'caltropField', name: 'Caltrop Field', icon: '⁂', behavior: 'spikeTrap', cash: 280, echo: 1200, dmg: 36, dpl: 16, range: 3.2, interval: 1.0 },
  { id: 'cleaverTrap', name: 'Cleaver Trap', icon: '⚔', behavior: 'spikeTrap', cash: 360, echo: 1500, dmg: 50, dpl: 22, range: 2.8, interval: 0.95 },
  { id: 'jawTrap', name: 'Jaw Trap', icon: '◫', behavior: 'spikeTrap', cash: 460, echo: 1900, dmg: 68, dpl: 30, range: 3.0, interval: 0.9 },
  { id: 'shredderTrap', name: 'Shredder Trap', icon: '✸', behavior: 'spikeTrap', cash: 600, echo: 2400, dmg: 92, dpl: 40, range: 3.2, interval: 0.85 },
  { id: 'emberVent', name: 'Ember Vent', icon: '♨', behavior: 'flameTrap', cash: 260, echo: 1100, dmg: 22, dpl: 10, burn: 10, burnPl: 5, range: 2.9, interval: 1.4, power: 0.9 },
  { id: 'firePit', name: 'Fire Pit', icon: '♨', behavior: 'flameTrap', cash: 380, echo: 1500, dmg: 32, dpl: 14, burn: 16, burnPl: 7, range: 3.1, interval: 1.35, power: 1.1 },
  { id: 'infernoTrap', name: 'Inferno Trap', icon: '♨', behavior: 'flameTrap', cash: 520, echo: 2000, dmg: 46, dpl: 20, burn: 24, burnPl: 10, range: 3.3, interval: 1.3, power: 1.3 },
  { id: 'napalmTrap', name: 'Napalm Trap', icon: '♨', behavior: 'flameTrap', cash: 700, echo: 2600, dmg: 62, dpl: 26, burn: 36, burnPl: 14, range: 3.5, interval: 1.25, power: 1.6 },
  { id: 'sunburstTrap', name: 'Sunburst Trap', icon: '☀', behavior: 'flameTrap', cash: 920, echo: 3200, dmg: 85, dpl: 36, burn: 50, burnPl: 20, range: 3.8, interval: 1.2, power: 2.0 },
  { id: 'shockMat', name: 'Shock Mat', icon: '⚡', behavior: 'electricTrap', cash: 240, echo: 1000, dmg: 24, dpl: 11, range: 2.9, interval: 1.1, power: 0.85 },
  { id: 'teslaCoil', name: 'Tesla Coil', icon: '⚡', behavior: 'electricTrap', cash: 360, echo: 1400, dmg: 38, dpl: 17, range: 3.1, interval: 1.05, power: 1.05 },
  { id: 'voltTrap', name: 'Volt Trap', icon: '⚡', behavior: 'electricTrap', cash: 500, echo: 1900, dmg: 56, dpl: 24, range: 3.3, interval: 1.0, power: 1.25 },
  { id: 'lightningPlate', name: 'Lightning Plate', icon: '⚡', behavior: 'electricTrap', cash: 680, echo: 2500, dmg: 78, dpl: 34, range: 3.5, interval: 0.95, power: 1.5 },
  { id: 'stormTrap', name: 'Storm Trap', icon: '⚡', behavior: 'electricTrap', cash: 900, echo: 3100, dmg: 110, dpl: 46, range: 3.8, interval: 0.9, power: 1.9 },
  { id: 'tarPit', name: 'Tar Pit', icon: '◎', behavior: 'slowTrap', cash: 220, echo: 950, range: 3.0, slow: 0.55 },
  { id: 'frostMat', name: 'Frost Mat', icon: '◎', behavior: 'slowTrap', cash: 340, echo: 1300, range: 3.2, slow: 0.62 },
  { id: 'mireTrap', name: 'Mire Trap', icon: '◎', behavior: 'slowTrap', cash: 480, echo: 1800, range: 3.4, slow: 0.68 },
  { id: 'quicksandTrap', name: 'Quicksand Trap', icon: '◎', behavior: 'slowTrap', cash: 660, echo: 2400, range: 3.6, slow: 0.74 },
  { id: 'gravityTrap', name: 'Gravity Trap', icon: '◎', behavior: 'slowTrap', cash: 880, echo: 3000, range: 3.8, slow: 0.8 },
  { id: 'gravityWell', name: 'Gravity Well', icon: '◎', behavior: 'slowTrap', cash: 15000, echo: 35000, tier: 'epic', range: 4.2, slow: 0.85, slowPl: 0.01 },
  { id: 'plasmaMine', name: 'Plasma Mine', icon: '♨', behavior: 'flameTrap', cash: 60000, echo: 150000, tier: 'legendary', dmg: 800, dpl: 300, burn: 250, burnPl: 100, range: 4.2, interval: 1.0, power: 4.0 },
  { id: 'voidTrap', name: 'Void Trap', icon: '⚡', behavior: 'electricTrap', cash: 200000, echo: 500000, tier: 'legendary', dmg: 1400, dpl: 500, range: 4.2, interval: 0.9, power: 5.0 },
  { id: 'solarFlareTrap', name: 'Solar Flare Trap', icon: '☀', behavior: 'flameTrap', cash: 700000, echo: 1500000, tier: 'legendary', dmg: 5000, dpl: 2000, burn: 1500, burnPl: 500, range: 4.5, interval: 0.9, power: 8.0 },
  { id: 'doomField', name: 'Doom Field', icon: '⚡', behavior: 'electricTrap', cash: 1800000, echo: 4000000, tier: 'legendary', dmg: 12000, dpl: 4000, range: 5.0, interval: 0.8, power: 12.0 }
];

// 30 more turrets, 30 more traps and 50 more security systems (common to legendary).
// Stats scale from the echo price so every tier stays balanced.
const MORE_TURRETS = [
  ['pocketSentry', 'Pocket Sentry', '⌖', 'turret', 700, 'common'],
  ['nailGun', 'Nail Gun', '⌁', 'turret', 850, 'common'],
  ['slingTurret', 'Sling Turret', '➤', 'missile', 1000, 'common'],
  ['dartTurret', 'Dart Turret', '⌖', 'turret', 1150, 'common'],
  ['scrapGun', 'Scrap Gun', '⌁', 'heavyTurret', 1300, 'common'],
  ['watchtowerGun', 'Watchtower Gun', '↠', 'longshotTurret', 1450, 'common'],
  ['stormRifleTurret', 'Storm Rifle', '⚡', 'turret', 1600, 'uncommon'],
  ['twinBolter', 'Twin Bolter', '⊕', 'heavyTurret', 1800, 'uncommon'],
  ['flameSpitter', 'Flame Spitter', '♨', 'turret', 2000, 'uncommon'],
  ['frostLance', 'Frost Lance', '❄', 'frostTurret', 2250, 'uncommon'],
  ['heavyPistolTurret', 'Heavy Pistol Turret', '⌖', 'turret', 2500, 'uncommon'],
  ['buzzsawTurret', 'Buzzsaw Turret', '⚙', 'heavyTurret', 2850, 'uncommon'],
  ['prismTurret', 'Prism Turret', '✦', 'railTurret', 3300, 'rare'],
  ['thornBattery', 'Thorn Battery', '➹', 'missile', 3700, 'rare'],
  ['thunderclapTurret', 'Thunderclap Turret', '⚡', 'railTurret', 4200, 'rare'],
  ['glacierTurret', 'Glacier Turret', '❄', 'frostTurret', 4700, 'rare'],
  ['havocCannon', 'Havoc Cannon', '☄', 'missile', 5200, 'rare'],
  ['wardenTurret', 'Warden Turret', '⌖', 'heavyTurret', 5800, 'rare'],
  ['oblivionMortar', 'Oblivion Mortar', '➤', 'missile', 15000, 'epic'],
  ['novaCannon', 'Nova Cannon', '☄', 'heavyTurret', 25000, 'epic'],
  ['tempestTurret', 'Tempest Turret', '⚡', 'railTurret', 40000, 'epic'],
  ['executionerTurret', 'Executioner Turret', '↠', 'longshotTurret', 65000, 'epic'],
  ['starlightTurret', 'Starlight Turret', '✦', 'turret', 85000, 'epic'],
  ['ragnarokGun', 'Ragnarok Gun', '⁂', 'turret', 99000, 'epic'],
  ['celestialTurret', 'Celestial Turret', '✦', 'railTurret', 120000, 'legendary'],
  ['eclipseCannon', 'Eclipse Cannon', '☄', 'missile', 300000, 'legendary'],
  ['infinityTurret', 'Infinity Turret', '✺', 'missile', 600000, 'legendary'],
  ['omegaTurret', 'Omega Turret', '↠', 'longshotTurret', 1200000, 'legendary'],
  ['novaPrime', 'Nova Prime', '✹', 'turret', 2500000, 'legendary'],
  ['eternalSentinel', 'Eternal Sentinel', '⚡', 'railTurret', 5000000, 'legendary']
];

const MORE_TRAPS = [
  ['tripwireTrap', 'Tripwire Trap', '⊠', 'spikeTrap', 700, 'common'],
  ['nailBoard', 'Nail Board', '✸', 'spikeTrap', 850, 'common'],
  ['snapTrap', 'Snap Trap', '◫', 'spikeTrap', 1000, 'common'],
  ['poisonDarts', 'Poison Darts', '⌁', 'spikeTrap', 1150, 'common'],
  ['oilSlick', 'Oil Slick', '◎', 'slowTrap', 1300, 'common'],
  ['emberCoals', 'Ember Coals', '♨', 'flameTrap', 1450, 'common'],
  ['venomTrap', 'Venom Trap', '♨', 'flameTrap', 1600, 'uncommon'],
  ['sawbladeTrap', 'Sawblade Trap', '✸', 'spikeTrap', 1800, 'uncommon'],
  ['frostTrapMat', 'Frost Trap', '◎', 'slowTrap', 2000, 'uncommon'],
  ['shockWire', 'Shock Wire', '⚡', 'electricTrap', 2250, 'uncommon'],
  ['flameJet', 'Flame Jet', '♨', 'flameTrap', 2500, 'uncommon'],
  ['thornPatch', 'Thorn Patch', '⊠', 'spikeTrap', 2850, 'uncommon'],
  ['acidPool', 'Acid Pool', '◎', 'slowTrap', 3300, 'rare'],
  ['blastMine', 'Blast Mine', '✸', 'spikeTrap', 3700, 'rare'],
  ['teslaWeb', 'Tesla Web', '⚡', 'electricTrap', 4200, 'rare'],
  ['hailTrap', 'Hail Trap', '◎', 'slowTrap', 4700, 'rare'],
  ['cycloneTrap', 'Cyclone Trap', '◎', 'slowTrap', 5200, 'rare'],
  ['searingGrid', 'Searing Grid', '♨', 'flameTrap', 5800, 'rare'],
  ['meteorTrap', 'Meteor Trap', '♨', 'flameTrap', 15000, 'epic'],
  ['abyssTrap', 'Abyss Trap', '◎', 'slowTrap', 25000, 'epic'],
  ['thunderstormTrap', 'Thunderstorm Trap', '⚡', 'electricTrap', 40000, 'epic'],
  ['infernoField', 'Inferno Field', '♨', 'flameTrap', 65000, 'epic'],
  ['voidMine', 'Void Mine', '⚡', 'electricTrap', 85000, 'epic'],
  ['supernovaTrap', 'Supernova Trap', '♨', 'flameTrap', 99000, 'epic'],
  ['armageddonTrap', 'Armageddon Trap', '☀', 'flameTrap', 120000, 'legendary'],
  ['blackHoleTrap', 'Black Hole Trap', '◎', 'slowTrap', 300000, 'legendary'],
  ['starfallTrap', 'Starfall Trap', '♨', 'flameTrap', 600000, 'legendary'],
  ['oblivionField', 'Oblivion Field', '⚡', 'electricTrap', 1200000, 'legendary'],
  ['genesisTrap', 'Genesis Trap', '♨', 'flameTrap', 2500000, 'legendary'],
  ['eventHorizon', 'Event Horizon', '◎', 'slowTrap', 5000000, 'legendary']
];

const TIER_INDEX = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
for (const [id, name, icon, behavior, echo, tier] of MORE_TURRETS) {
  const s = Math.pow(Math.max(1, echo / 1000), 0.82);
  const ti = TIER_INDEX[tier] || 0;
  const rate = behavior === 'turret' ? 2.4 : behavior === 'heavyTurret' ? 1.1 : behavior === 'missile' ? 0.6 : behavior === 'frostTurret' ? 2.0 : behavior === 'railTurret' ? 0.7 : 0.5;
  const spec = {
    id, name, icon, behavior, echo, tier,
    cash: Math.max(120, Math.round(echo * 0.06)),
    dmg: Math.max(8, Math.round(16 * s)), dpl: Math.max(4, Math.round(7 * s)),
    rate, rpl: 0.06,
    range: Math.round(8 + Math.log10(Math.max(10, echo)) * 1.6 + ti * 1.2), rgpl: 0.7,
    power: Math.round((0.7 + Math.log10(Math.max(10, echo)) * 0.35) * 10) / 10
  };
  if (behavior === 'missile') { spec.splash = 2.5 + ti * 0.5; spec.splashPl = 0.2; spec.range += 3; }
  if (behavior === 'frostTurret') { spec.slow = Math.min(0.85, 0.4 + ti * 0.08); spec.slowPl = 0.03; }
  NEW_TURRET_SPECS.push(spec);
}
for (const [id, name, icon, behavior, echo, tier] of MORE_TRAPS) {
  const s = Math.pow(Math.max(1, echo / 1000), 0.82);
  const ti = TIER_INDEX[tier] || 0;
  const spec = { id, name, icon, behavior, echo, tier, cash: Math.max(100, Math.round(echo * 0.05)), range: Math.round((2.8 + ti * 0.25) * 10) / 10 };
  if (behavior === 'slowTrap') {
    spec.slow = Math.min(0.92, 0.45 + ti * 0.08); spec.slowPl = 0.025;
  } else if (behavior === 'flameTrap') {
    spec.dmg = Math.max(8, Math.round(16 * s)); spec.dpl = Math.max(4, Math.round(7 * s));
    spec.burn = Math.max(4, Math.round(8 * s)); spec.burnPl = Math.max(2, Math.round(4 * s));
    spec.interval = 1.25; spec.power = Math.round((0.8 + ti * 0.3) * 10) / 10;
  } else if (behavior === 'electricTrap') {
    spec.dmg = Math.max(8, Math.round(18 * s)); spec.dpl = Math.max(4, Math.round(8 * s));
    spec.interval = 1.05; spec.power = Math.round((0.8 + ti * 0.3) * 10) / 10;
  } else {
    spec.dmg = Math.max(8, Math.round(20 * s)); spec.dpl = Math.max(4, Math.round(8 * s)); spec.interval = 1.15;
  }
  NEW_TRAP_SPECS.push(spec);
}

const MORE_SECURITY = [
  ['bellCamera', 'Door Bell Cam', '◉', 'camera', 600, 0], ['hallLight', 'Hall Light', '✺', 'strobeLight', 700, 1],
  ['peepCam', 'Peep Camera', '◉', 'camera', 750, 2], ['floorSwitch', 'Floor Switch', '◌', 'motionSensor', 800, 3],
  ['windowSensor', 'Window Sensor', '◌', 'motionSensor', 850, 4], ['motionBell', 'Motion Bell', '◈', 'alarm', 900, 5],
  ['basicStrobe', 'Basic Strobe', '✺', 'strobeLight', 1000, 6], ['sirenBox', 'Siren Box', '◈', 'alarm', 1100, 7],
  ['pathLight', 'Path Light', '✺', 'strobeLight', 1200, 8], ['entrySensor', 'Entry Sensor', '◌', 'motionSensor', 1400, 9],
  ['nightWatchCam', 'Night Watch Cam', '◉', 'camera', 1600, 0], ['laserTripwire', 'Laser Tripwire', '✺', 'strobeLight', 1750, 1],
  ['flashBeacon', 'Flash Beacon', '✺', 'strobeLight', 1850, 2], ['twinSensor', 'Twin Sensor', '◌', 'motionSensor', 1950, 3],
  ['guardRadar', 'Guard Radar', '◌', 'motionSensor', 2050, 4], ['buzzerGrid', 'Buzzer Grid', '◈', 'alarm', 2200, 5],
  ['hallStrobe', 'Hall Strobe', '✺', 'strobeLight', 2350, 6], ['doorSentry', 'Door Sentry', '◉', 'camera', 2500, 7],
  ['motionBeacon', 'Motion Beacon', '◌', 'motionSensor', 2650, 8], ['entryAlarm', 'Entry Alarm', '◈', 'alarm', 2800, 9],
  ['thermalScope', 'Thermal Scope', '◉', 'camera', 3200, 0], ['pulseSensor', 'Pulse Sensor', '◌', 'motionSensor', 3500, 1],
  ['floodLight', 'Flood Light', '✺', 'strobeLight', 3800, 2], ['laserFence', 'Laser Fence', '✺', 'strobeLight', 4100, 3],
  ['echoRadar', 'Echo Radar', '◌', 'motionSensor', 4350, 4], ['alertSiren', 'Alert Siren', '◈', 'alarm', 4600, 5],
  ['beaconArray', 'Beacon Array', '◈', 'alarm', 4800, 6], ['watchGrid', 'Watch Grid', '◉', 'camera', 5000, 7],
  ['sonicSensor', 'Sonic Sensor', '◌', 'motionSensor', 5200, 8], ['hunterLight', 'Hunter Light', '✺', 'strobeLight', 5500, 9],
  ['omniScope', 'Omni Scope', '◉', 'camera', 12000, 0], ['photonGrid', 'Photon Grid', '✺', 'strobeLight', 18000, 1],
  ['quakeSensor', 'Quake Sensor', '◌', 'motionSensor', 25000, 2], ['hyperStrobe', 'Hyper Strobe', '✺', 'strobeLight', 32000, 3],
  ['aegisBeacon', 'Aegis Beacon', '◈', 'alarm', 40000, 4], ['titanRadar', 'Titan Radar', '◌', 'motionSensor', 50000, 5],
  ['novaLight', 'Nova Light', '✺', 'strobeLight', 60000, 6], ['sentinelEye', 'Sentinel Eye', '◉', 'camera', 70000, 7],
  ['prismFence', 'Prism Fence', '✺', 'strobeLight', 80000, 8], ['wardenSiren', 'Warden Siren', '◈', 'alarm', 90000, 9],
  ['oracleEye', 'Oracle Eye', '◉', 'camera', 120000, 0], ['starGrid', 'Star Grid', '✺', 'strobeLight', 300000, 1],
  ['voidRadar', 'Void Radar', '◌', 'motionSensor', 600000, 2], ['solarStrobe', 'Solar Strobe', '✺', 'strobeLight', 1000000, 3],
  ['heavenWatch', 'Heaven Watch', '◉', 'camera', 1500000, 4], ['titanEye', 'Titan Eye', '◉', 'camera', 2000000, 5],
  ['omniGrid', 'Omni Grid', '◌', 'motionSensor', 2500000, 6], ['novaSiren', 'Nova Siren', '◈', 'alarm', 3000000, 7],
  ['godlightArray', 'Godlight Array', '✺', 'strobeLight', 4000000, 8], ['infinityWatch', 'Infinity Watch', '◉', 'camera', 5000000, 9]
];
for (const [id, name, icon, behavior, echo, idx] of MORE_SECURITY) {
  const tier = shopTierForCost(echo);
  const ti = TIER_INDEX[tier] || 0;
  const p = ti * 10 + idx;
  const spec = {
    id, name, icon, kind: 'utility', slots: 1, behavior, shopItem: id, shopCost: echo, tier, modelKind: behavior,
    cost: { cash: Math.max(80, Math.round(echo * 0.04)) }, buildTime: 2.0, hp: 45 + p * 6,
    upgrade: { cash: Math.max(60, Math.round(echo * 0.03)) }, tierName: SHOP_TIERS[tier]
  };
  if (behavior === 'camera') {
    spec.range = 14 + p * 1.2; spec.rangePerLevel = 1.5; spec.powerDrain = 0.25 + ti * 0.1;
    spec.desc = 'Security camera. Reveals nearby monsters on the minimap. Needs electric. Each upgrade adds range.';
  } else if (behavior === 'motionSensor') {
    spec.range = 18 + p * 1.6; spec.rangePerLevel = 2; spec.powerDrain = 0.24 + ti * 0.1;
    spec.desc = 'Security sensor. Shows monsters on the minimap over a wide area. Needs electric. Each upgrade adds range.';
  } else if (behavior === 'strobeLight') {
    spec.range = Math.round((7 + p * 0.45) * 10) / 10; spec.rangePerLevel = 0.5;
    spec.slow = Math.min(0.92, 0.25 + p * 0.014); spec.slowPerLevel = 0.02; spec.powerDrain = 0.35 + ti * 0.15;
    spec.desc = 'Security strobe. Slows and reveals monsters in range while powered. Needs electric. Each upgrade adds range and slow.';
  } else {
    spec.range = 10 + p; spec.rangePerLevel = 1.5; spec.doorArmor = 20 + p * 2; spec.powerDrain = 0.1 + ti * 0.05;
    spec.desc = 'Security alarm. Warns when a monster comes near and adds door armour. Each upgrade adds range and door armour.';
  }
  STRUCTURES[id] = spec;
}

const TURRET_DESC = {
  turret: 'Automatic gun. Fires through walls. Needs electric from a generator. Each upgrade adds damage, fire rate and range.',
  heavyTurret: 'Heavy automatic gun. Fires through walls. Needs electric from a generator. Each upgrade adds damage, fire rate and range.',
  missile: 'Long-range rockets with splash damage. Fires through walls. Needs electric from a generator. Each upgrade adds damage, blast radius, fire rate and range.',
  frostTurret: 'Fires freezing bolts through walls. Deals damage and slows monsters. Needs electric from a generator. Each upgrade adds damage, slow, fire rate and range.',
  railTurret: 'Long-range heavy shot through walls. Needs electric from a generator. Each upgrade adds damage, fire rate and range.',
  longshotTurret: 'Very long-range heavy shot through walls. Needs electric from a generator. Each upgrade adds damage, fire rate and range.'
};
const TRAP_DESC = {
  spikeTrap: 'Hits every monster in range. Needs no electric. Each upgrade adds damage.',
  flameTrap: 'Burns every monster in range. Needs electric. Each upgrade adds damage and burn.',
  electricTrap: 'Shocks and slows every monster in range. Needs electric. Each upgrade adds damage.',
  slowTrap: 'Slows monsters that step on it. Needs no electric. Each upgrade adds slow.'
};
for (const t of NEW_TURRET_SPECS) {
  STRUCTURES[t.id] = {
    id: t.id, name: t.name, icon: t.icon, kind: 'defense', slots: 1, behavior: t.behavior, modelKind: t.modelKind || t.behavior, shopItem: t.id, shopCost: t.echo, tier: t.tier || shopTierForCost(t.echo),
    desc: TURRET_DESC[t.behavior], cost: { cash: t.cash }, buildTime: 3.0, hp: 120, upgrade: { cash: Math.round(t.cash * 0.85) },
    damage: t.dmg, damagePerLevel: t.dpl, fireRate: t.rate, fireRatePerLevel: t.rpl,
    range: t.range, rangePerLevel: t.rgpl, powerPerShot: t.power,
    ...(t.slow !== undefined ? { slow: t.slow, slowPerLevel: t.slowPl } : {}),
    ...(t.splash !== undefined ? { splash: t.splash, splashPerLevel: t.splashPl } : {})
  };
}
for (const t of NEW_TRAP_SPECS) {
  STRUCTURES[t.id] = {
    id: t.id, name: t.name, icon: t.icon, kind: 'defense', slots: 1, behavior: t.behavior, modelKind: t.modelKind || t.behavior, shopItem: t.id, shopCost: t.echo, tier: t.tier || shopTierForCost(t.echo),
    desc: TRAP_DESC[t.behavior], cost: { cash: t.cash }, buildTime: 2.2, hp: 95, upgrade: { cash: Math.round(t.cash * 0.85) },
    range: t.range,
    ...(t.dmg !== undefined ? { damage: t.dmg, damagePerLevel: t.dpl } : {}),
    ...(t.interval !== undefined ? { interval: t.interval } : {}),
    ...(t.power !== undefined ? { powerPerTrigger: t.power } : {}),
    ...(t.burn !== undefined ? { burn: t.burn, burnPerLevel: t.burnPl } : {}),
    ...(t.slow !== undefined ? { slow: t.slow, slowPerLevel: t.slowPl ?? 0.04 } : {})
  };
}

// Prestige mythic turrets: one per mythic set, unlocked by prestige level.
for (const [id, def] of Object.entries(MYTHIC_TURRETS)) STRUCTURES[id] = def;

// Hell Story reward turret: Wayne's Revenge. Unlocked by the Hell reward or Bram's Computer Station.
for (const [id, def] of Object.entries(STORY_REWARD_TURRETS)) STRUCTURES[id] = def;

// Prestige 1+ Toggle Switch: appears in STRUCTURES after a built Repair Station reaches LV 3.
STRUCTURES.diamondSwitch = {
  id: 'diamondSwitch', name: 'Toggle Switch', icon: '◈', kind: 'utility', slots: 1,
  desc: 'Prestige 1+ structure. Appears after you build a Repair Station and raise it to LV 3. Turn it on in the structure panel to make every owned room door and connecting door an unbreakable Diamond Door. While it is ON, movement speed returns to the original base speed (all speed bonuses pause). Works for every character, every mode and online co-op.',
  cost: { cash: 2500 }, buildTime: 2.4, hp: 140, prestigeReq: 1
};

// Secret computer station: not in the build menu. It appears only for Bram when a
// level-1 Health Station sits in a room or bay corner with a level-1 Solar Crown in that room.
STRUCTURES.computerStation = {
  id: 'computerStation', name: 'Computer Station', icon: '⌘', kind: 'utility', slots: 1,
  desc: 'Secret terminal. Appears for Bram when a level-1 Health Station sits in a corner of the room or any expanded bay with a level-1 Solar Crown in the same room. Use it to permanently unlock everything in Endgame & Collection. It vanishes if either structure gains a level.',
  cost: {}, buildTime: 0.1, hp: 80
};

/** True for every turret family, including shop-only ones. */
export function isTurretKind(kind) {
  const b = STRUCTURES[kind]?.behavior || kind;
  return ['turret', 'heavyTurret', 'missile', 'impaler', 'frostTurret', 'railTurret', 'longshotTurret', 'wayneTurret'].includes(b);
}

/** True for every trap family, including shop-only ones. */
export function isTrapKind(kind) {
  const b = STRUCTURES[kind]?.behavior || kind;
  return ['electricTrap', 'slowTrap', 'spikeTrap', 'flameTrap', 'arcTrap', 'plasmaTrap'].includes(b);
}

/** Ore buildings. They cost electric and make cash. */
export const ORE_KINDS = ['copperOre', 'silverOre', 'goldOre', 'crystalOre'];

/** Turret types that NPC survivors may place. No shop-only, story, mythic or prestige turrets. */
export const BOT_TURRET_KINDS = ['turret', 'frostTurret', 'railTurret', 'missile', 'heavyTurret', 'longshotTurret'];

/** Basic items that NPC survivors and Assault Team helpers may build. No shop, legendary, mythic or prestige gear. */
export const BOT_BASIC_BUILDS = ['bed', 'barricade', ...BOT_TURRET_KINDS, 'generator', 'goldOre', 'alarm', 'slowTrap', 'electricTrap', 'repairStation', 'medStation', 'researchStation'];
export function isBasicBotBuild(id) { return BOT_BASIC_BUILDS.includes(id); }

/** Security systems. */
export const SECURITY_KINDS = ['camera', 'motionSensor', 'strobeLight', 'alarm', 'thermalCamera', 'radarSensor', 'laserGrid', 'sentinelArray', 'omniRadar', 'aegisNetwork', 'godEye', ...MORE_SECURITY.map((s) => s[0])];

/** Guard helpers and the Armory that upgrades them. */
export const GUARD_KINDS = ['guardHelper', 'assaultHelper', 'armory'];

/** Tabs for the in-game build menu. */
export const BUILD_CATEGORIES = [
  { id: 'structures', name: 'STRUCTURES' },
  { id: 'turrets', name: 'TURRETS' },
  { id: 'traps', name: 'TRAPS' },
  { id: 'ores', name: 'ORES' },
  { id: 'security', name: 'SECURITY' },
  { id: 'guard', name: 'GUARD' }
];

/** Build menu tab for one structure kind. */
export function buildCategory(kind) {
  if (isTurretKind(kind)) return 'turrets';
  if (isTrapKind(kind)) return 'traps';
  if (ORE_KINDS.includes(kind)) return 'ores';
  if (SECURITY_KINDS.includes(kind)) return 'security';
  if (GUARD_KINDS.includes(kind)) return 'guard';
  return 'structures';
}

export const BUILD_ORDER = ['bed', 'barricade', 'turret', 'missile', 'frostTurret', 'railTurret', 'impaler', 'cursedStation', 'generator', 'copperOre', 'silverOre', 'goldOre', 'crystalOre', 'electricTrap', 'slowTrap', 'spikeTrap', 'flameTrap', 'camera', 'motionSensor', 'strobeLight', 'alarm', 'repairStation', 'medStation', 'researchStation', 'healthStation', 'oreMiningStation', 'academy', 'armory', 'guardHelper', 'assaultHelper', 'heavyTurret', 'longshotTurret', 'arcTrap', 'plasmaTrap', 'thermalCamera', 'radarSensor', 'laserGrid', 'sentinelArray', 'omniRadar', 'aegisNetwork', 'godEye', ...MORE_SECURITY.map((s) => s[0]), ...NEW_TURRET_SPECS.map((t) => t.id), ...NEW_TRAP_SPECS.map((t) => t.id), ...PRESTIGE_TURRET_IDS, WAYNE_REVENGE_TURRET_ID, 'diamondSwitch', 'vent', 'expand'];

/** Room size variants. The smallest has 10 build spots; the biggest has 16. */
export const ROOM_SIZES = [
  { id: 'small', cols: 5, rows: 2, w: 6, d: 4 },   // 10 spots
  { id: 'medium', cols: 4, rows: 3, w: 5, d: 5 },  // 12 spots
  { id: 'wide', cols: 6, rows: 2, w: 7, d: 4 },    // 12 spots
  { id: 'large', cols: 7, rows: 2, w: 8, d: 4 },   // 14 spots
  { id: 'tall', cols: 5, rows: 3, w: 6, d: 5 },    // 15 spots
  { id: 'grand', cols: 4, rows: 4, w: 5, d: 6 }    // 16 spots
];

/** Door upgrade is part of the room, not a build slot. Levels 1-6 cost cash only; level 7 and up cost gold and electric. */
export const DOOR_UPGRADE = {
  cost: { cash: 160 },
  cashLevels: 6,
  lateCost: { gold: 10, power: 1200 },
  hp: 150,
  names: ['Wooden Door', 'Reinforced Wood', 'Steel Door', 'Electrified Steel', 'Automated Security']
};

/** Cost to upgrade a door from its current level. Level 6 -> 7 switches to gold and electric. */
export function doorUpgradeCost(level) {
  if (level < DOOR_UPGRADE.cashLevels) return doublingCost(DOOR_UPGRADE.cost, level);
  return doublingCost(DOOR_UPGRADE.lateCost, level - DOOR_UPGRADE.cashLevels + 1);
}

/** Door tier name for any level. Levels past 5 use Fortified Door Mk numbers. */
export function doorTierName(level) {
  const names = DOOR_UPGRADE.names;
  return level <= names.length ? names[level - 1] : `Fortified Door Mk ${level - names.length + 1}`;
}

export const MAPS = [
  {
    id: 'blackwood', name: 'Blackwood Dormitory', tagline: 'Balanced starter map',
    desc: 'One long central hall with rooms on both sides. Cafeteria at the west end, security office at the east end. Outside, the grounds now hold Hollowwick Close: an old graveyard and a ruined cathedral.',
    roomsPerSide: 6, difficulty: 1,
    layout: { ring: false, banks: 1 },
    palette: { floor: '#4e473d', floor2: '#443d34', wall: '#332f28', wallTop: '#423c33', fog: '#0b0b0e', light: '#ffca7a' },
    nights: 10, monsterPool: ['stalker', 'brute', 'stalker', 'brute', 'stalker', 'brute', 'stalker', 'brute', 'stalker', 'nightmare']
  },
  {
    id: 'hollowcreek', name: 'Hollow Creek Hospital', tagline: 'Ring halls, small wards',
    desc: 'Small wards line the central hall. Back halls run behind the wards and join the cafeteria to the electrical room, so monsters can circle around you.',
    roomsPerSide: 8, difficulty: 2,
    layout: { ring: true, banks: 1 },
    sizePool: ['small', 'small', 'medium', 'small', 'medium', 'wide', 'small', 'tall'],
    palette: { floor: '#4a5658', floor2: '#414c4e', wall: '#2f3a3c', wallTop: '#3d494b', fog: '#080c0d', light: '#b9e3e8' },
    nights: 10, monsterPool: ['stalker', 'phantom', 'brute', 'stalker', 'phantom', 'brute', 'stalker', 'phantom', 'brute', 'nightmare']
  },
  {
    id: 'ashwood', name: 'Ashwood Academy', tagline: 'Twin-wing campus, big rooms',
    desc: 'Two banks of classrooms split by a middle spine hall. Back halls run north and south, so there are more routes around the dorm. Many rooms are large.',
    roomsPerSide: 10, difficulty: 3,
    layout: { ring: true, banks: 2 },
    sizePool: ['large', 'wide', 'large', 'tall', 'grand', 'medium', 'large', 'grand', 'tall', 'wide'],
    palette: { floor: '#50443f', floor2: '#463b37', wall: '#352b2c', wallTop: '#44383a', fog: '#0b0809', light: '#ffb58a' },
    nights: 10, monsterPool: ['stalker', 'screamer', 'butcher', 'brute', 'stalker', 'screamer', 'butcher', 'brute', 'butcher', 'nightmare']
  },
  {
    id: 'chapel', name: 'Mourning Chapel', tagline: 'Stone nave, tight cells, ringing bells',
    desc: 'A stone chapel wing with a ring of back halls behind small cells. Quiet floors carry every footstep, and The Warden walks the cloister.',
    roomsPerSide: 7, difficulty: 3,
    layout: { ring: true, banks: 1 },
    sizePool: ['medium', 'small', 'wide', 'medium', 'large', 'medium', 'small'],
    palette: { floor: '#3f4448', floor2: '#383d41', wall: '#2a2e33', wallTop: '#3a3f45', fog: '#07090b', light: '#d9c99a' },
    nights: 10, monsterPool: ['stalker', 'phantom', 'warden', 'screamer', 'stalker', 'phantom', 'warden', 'screamer', 'warden', 'nightmare']
  },
  {
    id: 'crypt', name: 'Hollowwick Crypt', tagline: 'Twin-gallery crypt under the chapel',
    desc: 'Two halls: an upper hall with bedrooms on both sides and a lower crypt gallery behind an inner row of chambers. Outer bedrooms line the gallery, and the inner chambers cannot expand. A ruined cathedral close and crypt wing stand outside.',
    roomsPerSide: 4, roomCount: 12, difficulty: 3,
    layout: { ring: false, banks: 1, style: 'gallery' },
    palette: { floor: '#3c4250', floor2: '#343a47', wall: '#242833', wallTop: '#363c4b', fog: '#05060b', light: '#9fc3e6' },
    nights: 10, monsterPool: ['stalker', 'phantom', 'warden', 'brute', 'stalker', 'phantom', 'warden', 'brute', 'butcher', 'nightmare']
  }
];

/** The four original maps: daily runs keep rotating on these only. */
export const CLASSIC_MAPS = MAPS.filter((m) => m.layout?.style !== 'gallery');

export { ACHIEVEMENTS, ACHIEVEMENT_COUNT, ACH_TIER_NAMES, BUFF_LABELS, buffText } from '../core/Achievements.js';

export const ROOM_TRAITS = {
  normal: { name: 'Standard', desc: '' },
  rich: { name: 'Rich Room', desc: 'Sleep income +25%.', income: 1.25 },
  quiet: { name: 'Quiet Room', desc: 'Monsters look here less often.', threat: 0.75 },
  cursed: { name: 'Cursed Room', desc: 'Door health -20%, but sleep income +15%.', income: 1.15, door: 0.8, threat: 1.25 }
};

/** Night modifiers for late Endless nights. */
export const MUTATORS = [
  { id: 'blackout', name: 'Blackout', desc: 'The hall lights fail. Your torch still works.' },
  { id: 'fog', name: 'Thick Fog', desc: 'You can see much less of the hall.' },
  { id: 'rush', name: 'Blood Rush', desc: 'Monsters move 25% faster. One extra monster.' },
  { id: 'horde', name: 'Horde', desc: 'Two extra monsters, but they have 25% less health.' }
];

/** Hunter scaling: each night makes AI hunters tougher, and your built
 *  upgrades add a small, capped boost. Caps keep every hunter beatable. */
export const HUNTER_SCALE = {
  hpNight: 0.18, hpLateNight: 0.06, hpPower: 0.013, hpMax: 5.0,
  speedNight: 0.045, speedMaxNight: 12, speedPower: 0.004, speedMax: 1.45,
  damageNight: 0.08, damageLateNight: 0.03, damagePower: 0.012, damageMax: 2.0,
  doorNight: 0.05, doorLateNight: 0.02, doorPower: 0.012, doorMax: 2.5,
  powerCap: 30
};

/** Multipliers for an AI hunter at a night with a given player build power.
 *  power is the sum of levels of built structures in the player's room. */
export function hunterScale(night = 1, power = 0) {
  const S = HUNTER_SCALE;
  const n = Math.max(0, (Number(night) || 1) - 1);
  const p = Math.max(0, Math.min(S.powerCap, Number(power) || 0));
  const late = Math.max(0, n - 15);
  const cap = (v, max) => Math.min(max, Math.max(1, v));
  return {
    hp: cap((1 + S.hpNight * Math.min(n, 20) + S.hpLateNight * Math.max(0, n - 20)) * (1 + S.hpPower * p), S.hpMax),
    speed: cap((1 + S.speedNight * Math.min(n, S.speedMaxNight)) * (1 + S.speedPower * p), S.speedMax),
    damage: cap((1 + S.damageNight * Math.min(n, 15) + S.damageLateNight * late) * (1 + S.damagePower * p), S.damageMax),
    doorDamage: cap((1 + S.doorNight * Math.min(n, 15) + S.doorLateNight * late) * (1 + S.doorPower * p), S.doorMax)
  };
}

/** Kills of a monster make its next respawn slightly stronger, up to a cap. */
export const KILL_BUFF = { hp: 0.06, speed: 0.03, damage: 0.06, maxKills: 8 };

/** Nightmare difficulty: each death adds 15% health and strength, with no cap. */
export const NIGHTMARE_KILL_BUFF = { hp: 0.15, damage: 0.15 };

/** Return the spawn multipliers for a monster that was killed this match. */
export function killBuff(kills = 0, table = KILL_BUFF) {
  const raw = Math.max(0, Math.floor(Number(kills) || 0));
  const n = table.maxKills == null ? raw : Math.min(table.maxKills, raw);
  return {
    hp: 1 + table.hp * n,
    speed: 1 + (table.speed || 0) * n,
    damage: 1 + table.damage * n
  };
}

/** Difficulty choices for survivor matches. Each tier has its own monster
 *  health, damage, speed, door damage and wave size, plus prep time and XP. */
export const DIFFICULTIES = {
  story: {
    id: 'story', name: 'Story',
    desc: 'Easier nights. Monsters have less health, hit softer, move slower and break doors slower. More preparation time. XP -20%.',
    hp: 0.8, damage: 0.7, speed: 0.9, door: 0.75, count: 0, prep: 1.25, xp: 0.8
  },
  standard: {
    id: 'standard', name: 'Standard',
    desc: 'The intended Haunte Hall experience. Monsters are faster, tougher and break doors quicker.',
    hp: 1.1, damage: 1.1, speed: 1.05, door: 1.1, count: 0, prep: 1, xp: 1
  },
  hard: {
    id: 'hard', name: 'Hard',
    desc: 'One extra monster each night. Monsters have more health, move faster, hit harder and break doors faster. Less preparation time. XP +35%.',
    hp: 1.5, damage: 1.35, speed: 1.15, door: 1.35, count: 1, prep: 0.85, xp: 1.35
  },
  nightmare: {
    id: 'nightmare', name: 'Nightmare',
    desc: 'Two extra monsters each night. Monsters have 2× health and damage, move faster and break doors much faster. Each death makes a monster 15% stronger in health and strength. Less preparation time. XP +100%.',
    hp: 2, damage: 2, speed: 1.25, door: 1.6, count: 2, prep: 0.75, xp: 2
  },
  // Cursed tiers. Unlocked by real wins: standard campaign -> Hell -> Cursed -> Abyssal -> Legendary.
  hell: {
    id: 'hell', name: 'Hell',
    desc: '3× health, 2.6× damage, +3 monsters and scarce starting cash. XP +160%. Better materials.',
    hp: 3.0, damage: 2.6, speed: 1.35, door: 1.9, count: 3, prep: 0.65, xp: 2.6, materialMult: 1.5, scarcity: 0.75, cursed: true, tier: 'hell'
  },
  cursed: {
    id: 'cursed', name: 'Cursed',
    desc: '4.2× health, 3.4× damage, +4 monsters, more mutants and half resources. XP +220%. Rare materials.',
    hp: 4.2, damage: 3.4, speed: 1.45, door: 2.2, count: 4, prep: 0.55, xp: 3.2, materialMult: 2.0, scarcity: 0.55, cursed: true, tier: 'cursed'
  },
  abyssal: {
    id: 'abyssal', name: 'Abyssal',
    desc: '6× health, 4.5× damage, +5 monsters and severe resource scarcity. XP +300%. Epic materials.',
    hp: 6.0, damage: 4.5, speed: 1.55, door: 2.6, count: 5, prep: 0.5, xp: 4.0, materialMult: 2.7, scarcity: 0.4, cursed: true, tier: 'abyssal'
  },
  legendary: {
    id: 'legendary', name: 'Legendary',
    desc: '8.5× health, 6× damage, +6 monsters, elite leaders and legendary rewards. XP +400%.',
    hp: 8.5, damage: 6.0, speed: 1.65, door: 3.0, count: 6, prep: 0.45, xp: 5.0, materialMult: 3.5, scarcity: 0.3, cursed: true, tier: 'legendary'
  }
};

/** Free Genie Bottle uses in each survivor run once it is unlocked. */
export const GENIE_USES = 3;

/** Fixed challenge setups ("Haunt List") built from the current maps, monsters and mutators. */
export const SCENARIOS = [
  { id: 'blackout', name: 'Blackout Dorm', mode: 'solo', mapId: 'blackwood', survivorId: 'ellis', nights: 3, mutator: 'blackout', desc: 'Three nights with the lights out. Your torch is all you have.' },
  { id: 'fog', name: 'Hospital Fog', mode: 'solo', mapId: 'hollowcreek', survivorId: 'ivo', nights: 3, mutator: 'fog', desc: 'Three nights in Hollow Creek. Thick fog hides the long halls.' },
  { id: 'horde', name: 'The Horde', mode: 'solo', mapId: 'blackwood', survivorId: 'mara', nights: 4, mutator: 'horde', desc: 'Four nights. Two extra monsters each night, with less health.' },
  { id: 'rush', name: 'Blood Rush', mode: 'solo', mapId: 'ashwood', survivorId: 'ellis', nights: 3, mutator: 'rush', desc: 'Three nights in Ashwood. Monsters move faster and there is one more.' },
  { id: 'broke', name: 'Empty Pockets', mode: 'solo', mapId: 'blackwood', survivorId: 'ivo', nights: 3, startResources: { cash: 150, scrap: 0 }, desc: 'You start with 150 cash and no scrap. Make every scrap pile count.' },
  { id: 'no_power', name: 'No Power', mode: 'solo', mapId: 'blackwood', survivorId: 'mara', nights: 3, banned: ['generator', 'turret', 'electricTrap'], desc: 'Turrets, electric traps and generators are banned. Hold the doors with steel and barricades.' },
  { id: 'long_hunt', name: 'Four Minute Hunt', mode: 'monster', mapId: 'blackwood', monsterId: 'brute', timer: 240, desc: 'Play as The Brute. Kill all four survivors in 4 minutes.' },
  { id: 'chapel_vigil', name: 'Chapel Vigil', mode: 'solo', mapId: 'chapel', survivorId: 'sable', nights: 4, mutator: 'fog', desc: 'Four nights in the Mourning Chapel. Thick fog fills the stone halls while The Warden listens.' }
];

/** Blood won in monster mode. Survivors give a lot more than doors and equipment. */
export const BLOOD_REWARD = { door: 60, structure: 30, survivor: 500 };

/** Mutation chains for monster mode. Tier 2 unlocks after its tier 1 is owned. */
export const MUTATION_CHAINS = {
  tank: { name: 'Tank Chain' },
  shadow: { name: 'Shadow Chain' },
  mimic: { name: 'Mimic Chain' },
  infiltrator: { name: 'Infiltrator Chain' },
  reaver: { name: 'Reaver Chain' }
};

/** Mutations cost blood. Tier 2 opens a chain that can be upgraded again and again. */
export const MUTATIONS = [
  // Tank chain: strength and health.
  { id: 'hide', name: 'Thick Hide', chain: 'tank', tier: 1, cost: 150, desc: '+30% max health and heal to full. Opens the Tank chain.', apply: (m) => { m.maxHp = Math.round(m.maxHp * 1.3); m.hp = m.maxHp; } },
  { id: 'tank', name: 'Tank', chain: 'tank', tier: 2, requires: 'hide', cost: 400, desc: 'Strength +40% (more damage) and max health +40%. Body grows larger. Opens repeatable Tank upgrades.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.4; m.maxHp = Math.round(m.maxHp * 1.4); m.hp = m.maxHp; m.grow?.(1.12); } },
  // Shadow chain: hide from security, turrets still target you.
  { id: 'shade', name: 'Shade', chain: 'shadow', tier: 1, cost: 150, desc: 'Cameras spot you at half their range and alarms react at half range. Opens the Shadow chain.', apply: (m) => { m.cameraRangeMult = Math.min(m.cameraRangeMult ?? 1, 0.5); m.alarmRangeMult = Math.min(m.alarmRangeMult ?? 1, 0.5); } },
  { id: 'shadow', name: 'Shadow', chain: 'shadow', tier: 2, requires: 'shade', cost: 400, desc: 'Security cameras and alarms cannot see you. Turrets still target you. Opens repeatable Shadow upgrades.', apply: (m) => { m.undetectedBySecurity = true; } },
  // Mimic chain: disguise as a survivor and walk to the door.
  { id: 'softstep', name: 'Soft Step', chain: 'mimic', tier: 1, cost: 150, desc: 'Move 10% faster and footsteps make 25% less noise. Opens the Mimic chain.', apply: (m) => { m.speedBase *= 1.1; m.noiseMult = (m.noiseMult || 1) * 0.75; } },
  { id: 'mimic', name: 'Mimic', chain: 'mimic', tier: 2, requires: 'softstep', cost: 400, desc: 'Unlocks DISGUISE: walk as a survivor. Cameras, alarms, turrets and survivors ignore you. ATK drops the disguise; you can only attack as a monster. Opens repeatable Mimic upgrades.', apply: (m) => { m.hasMimic = true; } },
  // Infiltrator chain: fake clones attack a door as a squad.
  { id: 'frenzy', name: 'Frenzy', chain: 'infiltrator', tier: 1, cost: 150, desc: 'Attacks come 25% faster. Opens the Infiltrator chain.', apply: (m) => { m.attackCdMult = (m.attackCdMult || 1) * 0.75; } },
  { id: 'infiltrator', name: 'Infiltrator', chain: 'infiltrator', tier: 2, requires: 'frenzy', cost: 400, desc: 'Unlocks CLONES: spawn two fake clones that run to the nearest door and hit it as a squad. Opens repeatable Infiltrator upgrades.', apply: (m) => { m.hasInfiltrator = true; } },
  // Reaver chain: raw damage and faster attacks.
  { id: 'whet', name: 'Whet', chain: 'reaver', tier: 1, cost: 150, desc: '+15% damage and +8% move speed. Opens the Reaver chain.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.15; m.speedBase *= 1.08; } },
  { id: 'reaver', name: 'Reaver', chain: 'reaver', tier: 2, requires: 'whet', cost: 400, desc: '+25% damage and attacks come 15% faster. Body grows larger. Opens repeatable Reaver upgrades.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.25; m.attackCdMult = (m.attackCdMult || 1) * 0.85; m.grow?.(1.08); } },
  // Standalone mutations.
  { id: 'claws', name: 'Long Claws', chain: null, tier: 1, cost: 120, desc: '+20% damage.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.2; } },
  { id: 'swift', name: 'Swift', chain: null, tier: 1, cost: 120, desc: '+12% move speed.', apply: (m) => { m.speedBase *= 1.12; } },
  { id: 'feast', name: 'Feast', chain: null, tier: 1, cost: 150, desc: 'Heal 25% max health on each kill.', apply: (m) => { m.feast = true; } }
];

/** Repeatable chain upgrades after tier 2. Each purchase costs more blood than the last. */
export const CHAIN_UPGRADES = {
  tank: { name: 'Tank', baseCost: 450, desc: '+25% strength and max health. Body grows larger.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.25; m.maxHp = Math.round(m.maxHp * 1.25); m.hp = m.maxHp; m.grow?.(1.06); } },
  shadow: { name: 'Shadow', baseCost: 450, desc: 'Turrets spot you 12% closer. They still target you.', apply: (m) => { m.turretRangeMult = Math.max(0.35, (m.turretRangeMult ?? 1) * 0.88); } },
  mimic: { name: 'Mimic', baseCost: 450, desc: 'Move faster while disguised (+0.07x) and +10% damage.', apply: (m) => { m.disguiseSpeed = Math.min(1, (m.disguiseSpeed ?? 0.72) + 0.07); m.damageMult = (m.damageMult || 1) * 1.1; } },
  infiltrator: { name: 'Infiltrator', baseCost: 450, desc: '+1 clone per cast (max 4) and clones live 6 s longer.', apply: (m) => { m.cloneCount = Math.min(4, (m.cloneCount || 2) + 1); m.cloneLife = (m.cloneLife || 24) + 6; } },
  reaver: { name: 'Reaver', baseCost: 450, desc: '+18% damage and attacks come 8% faster. Body grows larger.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.18; m.attackCdMult = (m.attackCdMult || 1) * 0.92; m.grow?.(1.04); } }
};

/** Blood cost for the next repeat upgrade of a chain. extra = upgrades already bought. */
export function chainUpgradeCost(chain, extra = 0) {
  const up = CHAIN_UPGRADES[chain];
  if (!up) return 0;
  return Math.round(up.baseCost * Math.pow(1.75, Math.max(0, extra)));
}

/** Extra abilities added by tier 2 mutations. */
export const MUTATION_ABILITIES = { mimic: 'disguise', infiltrator: 'clones' };

export const QUALITY = {
  low: { label: 'Low', pixelRatio: 1, shadows: false, shadowSize: 0, particles: 60, fog: 0.022, lights: 2, ambient: 26,
    postFx: false, bloom: 0, grain: 0, chromatic: 0, vignette: 0.2, glow: 0.25, mist: 0, decals: false, decalPool: 0,
    godRays: false, rain: false, reflections: false, puddles: 0, muzzleLights: 0, lampShadows: 0, propLights: 0, lowRes: true },
  medium: { label: 'Medium', pixelRatio: 1.4, shadows: true, shadowSize: 1024, particles: 140, fog: 0.011, lights: 4, ambient: 56,
    postFx: true, bloom: 0.16, bloomRadius: 0.35, bloomThreshold: 0.9, grain: 0, chromatic: 0, vignette: 0.2, glow: 0.35, mist: 6,
    decals: true, decalPool: 12, godRays: true, rain: true, reflections: false, puddles: 0, muzzleLights: 1, lampShadows: 0, propLights: 1, lowRes: false },
  high: { label: 'High', pixelRatio: 2, shadows: true, shadowSize: 2048, particles: 260, fog: 0.012, lights: 6, ambient: 96,
    postFx: true, bloom: 0.2, bloomRadius: 0.4, bloomThreshold: 0.86, grain: 0, chromatic: 0, vignette: 0.24, glow: 0.5, mist: 8,
    decals: true, decalPool: 16, godRays: true, rain: true, reflections: true, puddles: 6, muzzleLights: 2, lampShadows: 1, propLights: 2, lowRes: false },
  ultra: { label: 'Ultra', pixelRatio: 2, shadows: true, shadowSize: 2048, particles: 420, fog: 0.013, lights: 8, ambient: 150,
    postFx: true, bloom: 0.25, bloomRadius: 0.45, bloomThreshold: 0.82, grain: 0, chromatic: 0, vignette: 0.28, glow: 0.6, mist: 10,
    decals: true, decalPool: 20, godRays: true, rain: true, reflections: true, puddles: 10, muzzleLights: 2, lampShadows: 2, propLights: 3, lowRes: false }
};

export const CHARACTER_COLORS = [
  '#c99b76', '#e0b18d', '#8a5c3f', '#6f4a33', '#d9a982', '#b98a63',
  '#dcc0ab', '#a97652', '#7d5238', '#cfa07f', '#d8c4b0'
];
