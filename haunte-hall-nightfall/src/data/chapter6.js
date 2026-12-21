/**
 * chapter6.js — Secret Chapter 6: THE ONES WHO MADE HIM.
 *
 * A hidden revenge campaign that stays locked until Wayne's ten-night cursed
 * campaign is complete. Four playable heroes (Wayne, Tiff, Jess, Shawn) hunt
 * the five people who made Wayne a monster, drag them into the original
 * medical bay and secure each one on their own table.
 *
 * Pure data + rules so Node tests can import it without the renderer.
 */

export const CHAPTER6_ID = 'chapter6';
export const CHAPTER6_NUMBER = 6;
export const CHAPTER6_TITLE = 'THE ONES WHO MADE HIM';
export const CHAPTER6_UNLOCK_NOTICE = 'THE HUNT WAS NEVER OVER.';
export const CHAPTER6_OBJECTIVE = 'BRING THEM ALL TO THE PLACE THAT MADE HIM.';
export const CHAPTER6_COMPLETE = {
  title: 'CHAPTER 6 COMPLETE',
  name: CHAPTER6_TITLE,
  badge: 'SECRET ENDING UNLOCKED'
};
export const CHAPTER6_META = {
  id: CHAPTER6_ID,
  number: CHAPTER6_NUMBER,
  title: CHAPTER6_TITLE,
  kicker: 'SECRET CHAPTER 6',
  tagline: 'The medical bay remembers. So does Wayne.',
  summary: 'Wayne\'s hunt is over, but the people who strapped him to the table are still breathing. Take Wayne, Tiff, Jess and Shawn back into the dorm. Break into five guarded rooms, capture the ones who made him, and drag them to the place that made him.',
  unlockText: 'Complete all 10 nights of Wayne\'s cursed campaign to unlock this chapter.'
};

/** Playable heroes for Chapter 6. Order is also the selection order. */
export const CHAPTER6_HERO_ORDER = ['wayne', 'tiff', 'jess', 'shawn'];

export const CHAPTER6_HEROES = {
  wayne: {
    id: 'wayne', name: 'Wayne', role: 'The Cursed', title: 'The monster they made',
    tagline: 'The curse feeds on every death. He hits hardest when the bay calls him back.',
    bio: 'Wayne was a systems architect until Bram and the five locked him in the medical bay. The curse is his now. Every death in this chapter makes him stronger.',
    portrait: 'wayne', modelId: 'wayne', weaponId: 'cleaver', weaponName: 'Butcher Cleaver',
    stats: { hp: 120, stamina: 110, damageMult: 1.15, speedMult: 1.0, armor: 0.06, meleeMult: 1.15, rangedMult: 1.0 },
    passive: { id: 'cursedVessel', name: 'Cursed Vessel', desc: 'The bay\'s power runs through him: every curse stack gives Wayne +50% more damage than it gives the others.' },
    special: { id: 'curseBurst', name: 'Curse Burst', desc: 'A cursed shockwave (5 m) that damages every defender and stuns them for 1.5 s.', cooldown: 14 },
    dialogue: {
      start: ['They made me a monster. Now they answer for it.', 'The bay is close. I can hear it breathing.'],
      revive: 'The bay spat me back out. It wants me to finish this.',
      secured: 'One table quiet. Four left.',
      special: 'Feel that? That is what they gave me.',
      final: ['They made me a monster.', 'Now they know what it feels like.']
    }
  },
  tiff: {
    id: 'tiff', name: 'Tiff', role: 'Bruiser', title: 'The muscle of the hunt',
    tagline: 'She swings the heavy sledge and never steps back from a barricade.',
    bio: 'Tiff was locked in confinement for standing with Wayne. She never stopped fighting. Her hammer opens doors, barricades and anyone who hides behind them.',
    portrait: 'tiff', modelId: 'tiff', weaponId: 'sledge', weaponName: 'Heavy Sledge',
    stats: { hp: 150, stamina: 100, damageMult: 1.1, speedMult: 0.96, armor: 0.1, meleeMult: 1.45, rangedMult: 0.9 },
    passive: { id: 'breaker', name: 'Breaker', desc: 'Deals double damage to barricades, locked doors, traps and turrets.' },
    special: { id: 'slam', name: 'Ground Slam', desc: 'A crushing slam (4.5 m in front) that deals heavy damage and knocks defenders back.', cooldown: 12 },
    dialogue: {
      start: ['I broke out of one cage for Wayne. I can break five more.', 'Point me at the first door.'],
      revive: 'Still standing. Still swinging.',
      secured: 'That is one of them. Drag the next one.',
      special: 'Stay down!',
      final: ['For Wayne.', 'Always.']
    }
  },
  jess: {
    id: 'jess', name: 'Jess', role: 'Guardian', title: 'The shield that never fell',
    tagline: 'Her aegis keeps the hunt alive. She covers whoever is dragging a target.',
    bio: 'Jess raised a shield for Wayne\'s door while he was locked away. In Chapter 6 her guardian light protects the whole hunting team.',
    portrait: 'jess', modelId: 'jess', weaponId: 'crowbar', weaponName: 'Crowbar',
    stats: { hp: 135, stamina: 105, damageMult: 1.0, speedMult: 1.02, armor: 0.14, meleeMult: 1.0, rangedMult: 1.0 },
    passive: { id: 'ward', name: 'Ward', desc: 'Companions near Jess take 25% less damage and her revive light restores more health.' },
    special: { id: 'aegis', name: 'Guardian Aegis', desc: 'A bright shield: 5 s of invulnerability and a 25 health mend.', cooldown: 22 },
    dialogue: {
      start: ['I guarded a door once. This time I guard all of you.', 'No one gets left on a table. Except them.'],
      revive: 'The shield held. Get up.',
      secured: 'That is another one. The bay is doing the rest.',
      special: 'Stay inside the light!',
      final: ['We never betrayed you, Wayne.', 'Never.']
    }
  },
  shawn: {
    id: 'shawn', name: 'Shawn', role: 'Broker', title: 'The one who funded the hunt',
    tagline: 'Fast hands, a 9mm pistol and an eye for the weak point.',
    bio: 'Shawn kept Wayne supplied while he hunted the ten. Now he brings his pistol, his money and his mark to Chapter 6.',
    portrait: 'shawn', modelId: 'shawn', weaponId: 'pistol', weaponName: '9mm Pistol',
    stats: { hp: 105, stamina: 120, damageMult: 1.0, speedMult: 1.08, armor: 0.04, meleeMult: 0.9, rangedMult: 1.35 },
    passive: { id: 'mark', name: 'Marked Debt', desc: 'Hits deal +35% damage to injured targets and cost him less stamina to drag them.' },
    special: { id: 'contract', name: 'Closing Contract', desc: 'Marks the nearest defender within 7 m and strikes for 80 damage, slowing them for 4 s.', cooldown: 15 },
    dialogue: {
      start: ['I hired half the dorm for Wayne once. Now I am collecting a debt.', 'Five names. Five tables. Let us move.'],
      revive: 'Do not count me out yet. I still owe Wayne a shipment.',
      secured: 'Deal closed. Next name.',
      special: 'Your account is overdue.',
      final: ['Send them the bill.', 'Wayne paid everything already.']
    }
  }
};

/**
 * The five people who made Wayne a monster.
 * behavior: how the target reacts once the player enters the room.
 *   hide  — stays behind personal defenses and calls guards
 *   fight — fires back with a firearm
 *   flee  — runs for the back of the room / tries to slip away
 *   surrender — drops to pleading once the guards fall
 */
export const CHAPTER6_TARGETS = [
  {
    id: 'bram', name: 'Bram Coyle', role: 'Leader', title: 'The One Who Gave the Order',
    modelId: 'bram', portrait: 'bram', behavior: 'hide', accent: '#e8cf8d', tableColor: '#e8cf8d',
    hp: 260, speed: 2.4, barricadeHp: 560, guards: 2, traps: 1, turret: false, guardWeapon: 'melee',
    order: 1,
    crime: 'Bram wrote the order that declared Wayne unstable and staged the meeting that ended his old life.',
    taunt: ['You should have stayed dead, Wayne.', 'I gave the order once. I will give it again: kill them!'],
    plead: ['Wait! We can talk about this. I am still your leader!', 'I held everyone together. You needed me!'],
    dragged: ['Let go of me! This is not how a leader is treated!', 'Someone! Anyone! Stop them!'],
    table: ['No! Not this room. Not this table!', 'I ordered it for your own good, Wayne!'],
    secured: 'Bram\'s order is ash. The leader of the lie is gone.'
  },
  {
    id: 'sable', name: 'Sable Okafor', role: 'Medic', title: 'The One Who Held the Syringe',
    modelId: 'sable', portrait: 'sable', behavior: 'flee', accent: '#8fd6b8', tableColor: '#8fd6b8',
    hp: 230, speed: 2.9, barricadeHp: 440, guards: 2, traps: 2, turret: false, guardWeapon: 'melee',
    order: 2,
    crime: 'Sable signed Wayne in as a patient and kept him calm with sedatives while the bay changed him.',
    taunt: ['Hold still, Wayne. It is easier with the needle.', 'The others are coming. You have minutes.'],
    plead: ['I was following medical orders! I never said you were sick!', 'I can help you. I know how the bay works!'],
    dragged: ['Careful! I am a medic! You need me!', 'I know what the tables do. Do not put me on one!'],
    table: ['The dose was too high... I knew it was too high...', 'Let me wake up. Please. Let me wake up.'],
    secured: 'Sable\'s needle is ash. Her hands can do no more harm.'
  },
  {
    id: 'ellis', name: 'Ellis Crane', role: 'Builder', title: 'The One Who Built the Cage',
    modelId: 'ellis', portrait: 'ellis', behavior: 'fight', accent: '#c7d18b', tableColor: '#c7d18b',
    hp: 300, speed: 2.3, barricadeHp: 760, guards: 1, traps: 1, turret: true, guardWeapon: 'ranged',
    order: 3,
    crime: 'Ellis built the hidden observation room, the heavy locks and the one-way glass Wayne pounded on.',
    taunt: ['That door is reinforced. I built it. You cannot get in.', 'I kept the glass clean. I know who you are, monster.'],
    plead: ['I only installed the locks! Bram told me it was a patient room!', 'I am an engineer, not a killer!'],
    dragged: ['My door held you for weeks. How are you doing this?', 'I watched you from behind the glass. I watched you...'],
    table: ['I built this room. I did not want to know what it was for.', 'No one checked. I never checked.'],
    secured: 'Ellis\'s lockwork is ash. The cage is finally open.'
  },
  {
    id: 'theo', name: 'Theo Marsh', role: 'Engineer', title: 'The One Who Wired the Machine',
    modelId: 'theo', portrait: 'theo', behavior: 'fight', accent: '#7fd0e8', tableColor: '#7fd0e8',
    hp: 280, speed: 2.2, barricadeHp: 620, guards: 2, traps: 1, turret: true, guardWeapon: 'ranged',
    order: 4,
    crime: 'Theo wired the medical bay so its doors, table and needles could all be driven from one room.',
    taunt: ['You hear that hum? I wired that. It still answers to me.', 'Generators at full. Fry the hunters!'],
    plead: ['I just ran the cables! Sable said the machines were for treatment!', 'I can shut it all down! Let me shut it down!'],
    dragged: ['Do not drag me near that machine! I know what it draws!', 'It has been drawing power every night since you left...'],
    table: ['Listen! The bay is listening to you! It never stopped!', 'The cables are singing... it is waking up...'],
    secured: 'Theo\'s machines are ash. The hum is quieter now.'
  },
  {
    id: 'kestrel', name: 'Kestrel Vane', role: 'Researcher', title: 'The One Who Studied the Curse',
    modelId: 'kestrel', portrait: 'kestrel', behavior: 'surrender', accent: '#bfe8ff', tableColor: '#bfe8ff',
    hp: 210, speed: 2.5, barricadeHp: 500, guards: 3, traps: 0, turret: false, guardWeapon: 'ranged',
    order: 5,
    crime: 'Kestrel called Wayne\'s curse a wound, measured it, and never used what she learned to free him.',
    taunt: ['Fascinating. The curse followed you back to the bay.', 'Measure them, then break them.'],
    plead: ['I wrote it down! "This is a wound, not a sickness." I knew!', 'I can end it! I just need more samples!'],
    dragged: ['I am the only one who understands the curse!', 'You will need me when this is over!'],
    table: ['The pattern... it is in the table... it was always in the table...', 'It is beautiful. Wayne... I am sorry it is beautiful.'],
    secured: 'Kestrel\'s notes are ash. The wound can finally close.'
  }
];

export const CHAPTER6_TARGET_IDS = CHAPTER6_TARGETS.map((t) => t.id);

/** Curse escalation: every death makes the hunter stronger. */
export const CHAPTER6_CURSE = {
  dmgPerStack: 0.12,
  hpPerStack: 0.1,
  resistPerStack: 0.04,
  resistCap: 0.6,
  staminaRegenPerStack: 0.05,
  meleePerStack: 0.1,
  specialCdPerStack: 0.05,
  specialCdFloor: 0.4,
  specialPowerPerStack: 0.12,
  enemyAggroPerStack: 0.08,
  enemyAggroPerCapture: 0.1,
  enemyDmgPerStack: 0.03,
  enemyHpPerCapture: 0.08,
  enemySpeedPerStack: 0.015
};

/** Permanent bonuses from the number of deaths (curse stacks). */
export function chapter6CurseBonuses(stacks = 0) {
  const n = Math.max(0, Math.floor(Number(stacks) || 0));
  return {
    stacks: n,
    damageMult: 1 + n * CHAPTER6_CURSE.dmgPerStack,
    hpMult: 1 + n * CHAPTER6_CURSE.hpPerStack,
    resist: Math.min(CHAPTER6_CURSE.resistCap, n * CHAPTER6_CURSE.resistPerStack),
    staminaRegen: 1 + n * CHAPTER6_CURSE.staminaRegenPerStack,
    meleeMult: 1 + n * CHAPTER6_CURSE.meleePerStack,
    specialCooldownMult: Math.max(CHAPTER6_CURSE.specialCdFloor, 1 - n * CHAPTER6_CURSE.specialCdPerStack),
    specialPowerMult: 1 + n * CHAPTER6_CURSE.specialPowerPerStack,
    recoveryMult: 1 + n * CHAPTER6_CURSE.staminaRegenPerStack
  };
}

/** Enemies grow more aggressive and tougher as the hunt goes on. */
export function chapter6EnemyScale({ stacks = 0, captures = 0 } = {}) {
  const s = Math.max(0, Math.floor(Number(stacks) || 0));
  const c = Math.max(0, Math.floor(Number(captures) || 0));
  return {
    aggression: 1 + s * CHAPTER6_CURSE.enemyAggroPerStack + c * CHAPTER6_CURSE.enemyAggroPerCapture,
    damageMult: 1 + s * CHAPTER6_CURSE.enemyDmgPerStack,
    hpMult: 1 + c * CHAPTER6_CURSE.enemyHpPerCapture,
    speedMult: 1 + s * CHAPTER6_CURSE.enemySpeedPerStack
  };
}

/** Final cutscene timeline (seconds since start). */
export const CHAPTER6_CUTSCENE = [
  { t: 0.0, kind: 'silence', text: 'The medical bay falls silent.' },
  { t: 1.4, kind: 'gather', text: 'The four hunters stand together.' },
  { t: 2.8, kind: 'tables', text: 'Every table activates.' },
  { t: 4.4, kind: 'pulse', text: 'The cursed machinery begins to pulse. Light fills the room.' },
  { t: 6.2, kind: 'dust', text: 'The captured begin to turn to ash and dust.' },
  { t: 9.4, kind: 'shutdown', text: 'The dust rises and scatters. The machinery shuts down.' },
  { t: 10.8, kind: 'look', text: 'Wayne looks at the empty tables.' },
  { t: 12.2, kind: 'line', who: 'Wayne', text: 'They made me a monster.' },
  { t: 14.8, kind: 'line', who: 'Wayne', text: 'Now they know what it feels like.' },
  { t: 17.2, kind: 'fade' },
  { t: 18.6, kind: 'title' }
];
export const CHAPTER6_CUTSCENE_DURATION = 20.5;

/** Lines shown in the bay sequence when a secured target is placed on their table. */
export const CHAPTER6_TABLE_SEQUENCE = [
  { t: 0.0, kind: 'place', text: 'Positioned on the table.' },
  { t: 0.9, kind: 'struggle', text: 'The target struggles.' },
  { t: 2.2, kind: 'strap', text: 'Straps lock over wrists and ankles.' },
  { t: 3.6, kind: 'activate', text: 'The medical table activates.' },
  { t: 4.8, kind: 'glow', text: 'The cursed machinery begins to glow.' },
  { t: 6.0, kind: 'curse', text: 'Wayne\'s curse reaches the target.' },
  { t: 7.4, kind: 'dust', text: 'The body turns to ash and rises.' },
  { t: 8.6, kind: 'done' }
];
export const CHAPTER6_TABLE_SEQUENCE_DURATION = 9.2;

/** A hero's effective stats after hero base, curse stacks and hero passive. */
export function chapter6HeroStats(heroId, stacks = 0) {
  const hero = CHAPTER6_HEROES[heroId] || CHAPTER6_HEROES.wayne;
  const c = chapter6CurseBonuses(stacks);
  const wayneBonus = hero.id === 'wayne' ? 1.5 : 1;
  const dmgBonus = 1 + (c.damageMult - 1) * wayneBonus;
  return {
    heroId: hero.id,
    maxHp: Math.round(hero.stats.hp * c.hpMult),
    maxStamina: Math.round(hero.stats.stamina),
    damageMult: hero.stats.damageMult * dmgBonus,
    meleeMult: hero.stats.meleeMult * (1 + (c.meleeMult - 1) * (hero.id === 'tiff' ? 1.5 : 1)),
    rangedMult: hero.stats.rangedMult * dmgBonus,
    speedMult: hero.stats.speedMult,
    armor: Math.min(0.7, hero.stats.armor + c.resist),
    resist: c.resist,
    staminaRegen: c.staminaRegen,
    specialCooldown: Math.max(4, hero.special.cooldown * c.specialCooldownMult),
    specialPower: c.specialPowerMult,
    stacks: c.stacks
  };
}

/** Default saved Chapter 6 progress. */
export function defaultChapter6Save() {
  const targets = {};
  for (const id of CHAPTER6_TARGET_IDS) targets[id] = false;
  return { completed: false, runs: 0, curses: 0, bestTime: 0, lastHero: null, targets, finalSeen: false, notified: false };
}

/** Repair saved Chapter 6 progress. Locked values never unlock early. */
export function sanitizeChapter6(raw, wayneDone = false) {
  const base = defaultChapter6Save();
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const out = { ...base, targets: { ...base.targets } };
  out.runs = Math.max(0, Math.floor(Number(r.runs) || 0));
  out.curses = Math.max(0, Math.floor(Number(r.curses) || 0));
  out.bestTime = Math.max(0, Math.floor(Number(r.bestTime) || 0));
  out.lastHero = CHAPTER6_HEROES[r.lastHero] ? r.lastHero : null;
  const rt = r.targets && typeof r.targets === 'object' ? r.targets : {};
  for (const id of CHAPTER6_TARGET_IDS) out.targets[id] = Boolean(rt[id]);
  out.completed = Boolean(r.completed) && Boolean(wayneDone);
  out.finalSeen = out.completed && Boolean(r.finalSeen);
  out.notified = Boolean(r.notified);
  return out;
}

/** Chapter 6 stays locked until Wayne's full cursed campaign is complete. */
export function chapter6Unlocked(story) {
  return Boolean(story?.campaigns?.wayne?.completed);
}

/** Summary for the Story screen card. */
export function chapter6Summary(story) {
  const ss = story || {};
  const unlocked = chapter6Unlocked(ss);
  const c6 = ss.chapter6 || defaultChapter6Save();
  const secured = CHAPTER6_TARGET_IDS.filter((id) => c6.targets?.[id]).length;
  return {
    id: CHAPTER6_ID, number: CHAPTER6_NUMBER, title: CHAPTER6_TITLE, kicker: CHAPTER6_META.kicker,
    objective: CHAPTER6_OBJECTIVE, unlocked, completed: Boolean(c6.completed) && unlocked,
    secured, total: CHAPTER6_TARGET_IDS.length, targets: c6.targets || {},
    curses: c6.curses || 0, runs: c6.runs || 0, lastHero: c6.lastHero || null,
    notice: CHAPTER6_UNLOCK_NOTICE, heroes: CHAPTER6_HERO_ORDER, targetsList: CHAPTER6_TARGETS,
    unlockText: CHAPTER6_META.unlockText
  };
}

/** Mark one target as secured in the saved run state. Returns how many are secured. */
export function chapter6SecureTarget(targets, targetId) {
  const out = { ...defaultChapter6Save().targets, ...(targets || {}) };
  if (!CHAPTER6_TARGET_IDS.includes(targetId)) return { targets: out, secured: 0, allSecured: false };
  out[targetId] = true;
  const secured = CHAPTER6_TARGET_IDS.filter((id) => out[id]).length;
  return { targets: out, secured, allSecured: secured >= CHAPTER6_TARGET_IDS.length };
}

/** True only when every target is secured, so the final cutscene can never start early. */
export function chapter6AllSecured(targets) {
  return CHAPTER6_TARGET_IDS.every((id) => Boolean(targets?.[id]));
}

/** True only when every required capture in the run is complete. */
export function chapter6CanFinish(targets) { return chapter6AllSecured(targets); }

/** Format a target's grip strength for the drag bar. */
export function chapter6DragSlowdown(heroId, { dragging = false, injured = false } = {}) {
  if (!dragging) return 1;
  const hero = CHAPTER6_HEROES[heroId] || CHAPTER6_HEROES.wayne;
  let m = 0.55;
  if (hero.id === 'shawn') m = 0.62;
  if (hero.id === 'tiff') m = 0.6;
  if (injured) m *= 0.85;
  return m;
}
