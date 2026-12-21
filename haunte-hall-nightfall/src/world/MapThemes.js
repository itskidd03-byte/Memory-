/**
 * MapThemes.js — ten visual skins for the playable maps. A skin changes room
 * wallpapers and floors, the hall floor and walls, fog colour and the gothic
 * props placed in the hall and around the building. Collision, navigation,
 * room sizes, doors, enemies, objectives and balance never change.
 */
import { GOTHIC_ASSET_BY_ID } from '../data/gothicAssets.js';

export const MAP_THEMES = [
  {
    id: 'black-gothic', name: 'Black Gothic',
    desc: 'Crimson damask, dark oak and black marble with iron candelabra.',
    walls: ['crimson-damask', 'oak-panel', 'blue-damask'], floors: ['black-marble', 'gothic-tile', 'crimson-carpet'],
    hallWall: 'oak-panel', hallFloor: 'gothic-tile', fog: '#08060c', accent: '#d6a14a', props: ['hw-five-arm-candelabrum', 'hw-scroll-wall-sconce', 'vc-gargoyle-corbel', 'hw-watchful-raven', 'vc-bone-pile', 'hw-gothic-sarcophagus']
  },
  {
    id: 'blood-victorian', name: 'Blood Red Victorian',
    desc: 'Red damask walls, velvet carpets and heavy walnut floors.',
    walls: ['crimson-damask', 'mansion-damask', 'ivory-plaster'], floors: ['crimson-carpet', 'walnut-plank', 'oak-plank'],
    hallWall: 'mansion-damask', hallFloor: 'crimson-carpet', fog: '#1a0709', accent: '#e0453c', props: ['vc-iron-chandelier', 'hw-five-arm-candelabrum', 'vc-portrait-frame', 'vc-velvet-throne', 'vc-coffin-closed', 'vc-candelabra']
  },
  {
    id: 'demonic-hellstone', name: 'Demonic Hellstone',
    desc: 'Volcanic hellstone walls, blood-stone floors, braziers and skulls.',
    walls: ['hellstone', 'ritual-brick', 'nightmare-stone'], floors: ['crimson-carpet', 'hellstone-floor', 'black-marble'],
    hallWall: 'hellstone', hallFloor: 'hellstone-floor', fog: '#240806', accent: '#ff6a2a', props: ['hw-ritual-fire-brazier', 'drb-brazier', 'hw-skull-votive', 'vc-skull-shrine', 'vc-gargoyle-corbel', 'drb-ritual-circle']
  },
  {
    id: 'haunted-decay', name: 'Haunted Decay',
    desc: 'Peeling wallpaper, rotten planks, cobwebs, ravens and broken graves.',
    walls: ['cracked-plaster', 'moss-damask', 'decay-rot'], floors: ['decay-floor', 'old-tile', 'oak-plank'],
    hallWall: 'cracked-plaster', hallFloor: 'old-tile', fog: '#0d120d', accent: '#8fae6a', props: ['hw-round-cobweb-frame', 'hw-watchful-raven', 'hw-perched-horned-owl', 'vc-dead-tree', 'hw-round-arch-headstone', 'vc-headstone-broken']
  },
  {
    id: 'abandoned-asylum', name: 'Abandoned Asylum',
    desc: 'Sickly painted plaster, dirty tiles, cages and iron gates.',
    walls: ['asylum-plaster', 'asylum-tile', 'cracked-plaster'], floors: ['asylum-floor', 'old-tile', 'gothic-tile'],
    hallWall: 'asylum-tile', hallFloor: 'asylum-floor', fog: '#0c1418', accent: '#9fc4c8', props: ['vc-cage', 'vc-iron-gate', 'vc-feeding-chair', 'vc-chained-servant-pos', 'hw-long-legged-spider', 'vc-bone-pile']
  },
  {
    id: 'possessed-mansion', name: 'Possessed Mansion',
    desc: 'Ivory plaster, oak panels, polished planks and a haunted parlour.',
    walls: ['ivory-plaster', 'oak-panel', 'mansion-damask'], floors: ['walnut-plank', 'oak-plank', 'crimson-carpet'],
    hallWall: 'ivory-plaster', hallFloor: 'walnut-plank', fog: '#120c18', accent: '#d8b472', props: ['vc-portrait-frame-oval', 'vc-mirror-frame-empty', 'vc-secret-bookcase', 'vc-ornate-bed', 'hw-five-arm-candelabrum', 'vc-velvet-throne']
  },
  {
    id: 'cursed-cathedral', name: 'Cursed Cathedral',
    desc: 'Carved stone, mosaic floors, pews, organ, altar and rose window.',
    walls: ['cathedral-stone', 'ivory-plaster', 'ritual-brick'], floors: ['cathedral-floor', 'gothic-tile', 'black-marble'],
    hallWall: 'cathedral-stone', hallFloor: 'cathedral-floor', fog: '#0b1020', accent: '#e8cf8d', props: ['vc-pew', 'vc-altar', 'vc-rose-window', 'vc-organ', 'vc-votive-candle-rack', 'vc-iron-chandelier', 'vc-angel-statue']
  },
  {
    id: 'dark-ritual', name: 'Dark Ritual',
    desc: 'Dungeon brick, slate floors with a burning ritual circle, grimoires and cauldrons.',
    walls: ['ritual-brick', 'hellstone', 'oak-panel'], floors: ['ritual-floor', 'crimson-carpet', 'gothic-tile'],
    hallWall: 'ritual-brick', hallFloor: 'ritual-floor', fog: '#170614', accent: '#e03a4a', props: ['drb-ritual-circle', 'hw-open-ritual-grimoire', 'hw-moon-cauldron', 'hw-tall-pillar-candle', 'drb-altar', 'hw-crossed-bones-relic', 'drb-torch-stand']
  },
  {
    id: 'corrupted-heaven', name: 'Corrupted Heaven',
    desc: 'Pale marble and gold mosaic lit by a cold golden haze.',
    walls: ['heaven-marble-wall', 'ivory-plaster', 'cathedral-stone'], floors: ['heaven-floor', 'cathedral-floor', 'gothic-tile'],
    hallWall: 'heaven-marble-wall', hallFloor: 'heaven-floor', fog: '#1b1606', accent: '#ffe08a', props: ['vc-angel-statue', 'vc-rose-window', 'vc-altar', 'vc-candelabra', 'drb-statue-plinth', 'hw-crystal-gazing-orb']
  },
  {
    id: 'nightmare-realm', name: 'Nightmare Realm',
    desc: 'Dark brick, black marble, violet haze, chains, cages and antlers.',
    walls: ['nightmare-stone', 'ritual-brick', 'decay-rot'], floors: ['nightmare-floor', 'black-marble', 'crimson-carpet'],
    hallWall: 'nightmare-stone', hallFloor: 'nightmare-floor', fog: '#050308', accent: '#b088ff', props: ['vc-cage', 'vc-chained-servant-pos', 'hw-weathered-human-skull', 'vc-bat-roost-cluster', 'drb-chained-cage', 'vc-gargoyle-corbel', 'drb-obelisk']
  }
];

export const MAP_THEME_BY_ID = Object.fromEntries(MAP_THEMES.map((t) => [t.id, t]));

/** Resolve a theme id; 'classic' (or unknown) returns null so maps keep their old random room styles. */
export function mapThemeFor(id) {
  if (!id || id === 'classic') return null;
  return MAP_THEME_BY_ID[id] || null;
}

export function validThemeId(id) { return id === 'classic' || Boolean(MAP_THEME_BY_ID[id]); }

/** Props for a theme, dropping any id that is missing from the imported manifest. */
export function themeProps(theme) {
  if (!theme) return [];
  return (theme.props || []).filter((id) => GOTHIC_ASSET_BY_ID[id]);
}
