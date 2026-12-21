/**
 * hauntedLore.js — canonical Haunted Halls lore ("The Making of a Monster").
 * The Lore Archive is built from this file. Story mode unlocks it.
 *
 * Core rule: Wayne never transformed his coworkers. The HOLLOW system
 * turned innocent civilians into hunters shaped like each coworker,
 * so Wayne could track the real people down.
 */

/* ---------------------- Wayne's hunters (story bosses) ---------------------- */
export const HAUNTED_HUNTERS = {
  ellis: {
    id: 'ellis', name: 'The Iron Brute', base: 'brute', target: 'Ellis Crane', madeFrom: 'a Holloway dock worker',
    desc: 'A hulking mechanical hunter made from a civilian. It follows orders and keeps working after the system is broken.'
  },
  ivo: {
    id: 'ivo', name: 'The Hoarding Scavenger', base: 'stalker', target: 'Ivo Renn', madeFrom: 'a Holloway warehouse clerk',
    desc: 'A scavenger hunter made from a civilian. It steals weapons, traps and supplies and grows stronger with every theft.'
  },
  sable: {
    id: 'sable', name: 'The Regenerating Abomination', base: 'brute', target: 'Sable Okafor', madeFrom: 'a Holloway clinic orderly',
    desc: 'A hunter made from a civilian. It heals its victims without end, keeping them alive in pain.'
  },
  juno: {
    id: 'juno', name: 'The Relentless Hunter', base: 'butcher', target: 'Juno Pike', madeFrom: 'a Holloway night guard',
    desc: 'A combat hunter made from a civilian. It corners its target and never stops when the wound is made.'
  },
  theo: {
    id: 'theo', name: 'The Electrical Predator', base: 'phantom', target: 'Theo Marsh', madeFrom: 'a Holloway maintenance technician',
    desc: 'A hunter made from a civilian. It moves through machinery, disables power and turns the building against its target.'
  },
  vera: {
    id: 'vera', name: 'The Silent Stalker', base: 'stalker', target: 'Vera Lys', madeFrom: 'a Holloway data clerk',
    desc: 'A stalking hunter made from a civilian. It watches, hides and learns routines before it strikes.'
  },
  nia: {
    id: 'nia', name: 'The Pursuit Monster', base: 'butcher', target: 'Nia Sol', madeFrom: 'a Holloway courier',
    desc: 'A fast hunter made from a civilian. It blocks escape routes and never stops chasing.'
  },
  kestrel: {
    id: 'kestrel', name: 'The Evolving Mutant', base: 'screamer', target: 'Kestrel Vane', madeFrom: 'a Holloway lab assistant',
    desc: 'A hunter made from a civilian. It mutates during combat and adapts to the weapons used against it.'
  },
  shawn: {
    id: 'shawn', name: 'The Deceptive Mimic', base: 'phantom', target: 'Shawn', madeFrom: 'a Holloway operations clerk',
    desc: 'A hunter made from a civilian, shaped like Shawn to mimic voices, fake safe rooms and mark false exits. The real Shawn is in confinement and never betrayed Wayne.'
  },
  tiff: {
    id: 'tiff', name: 'The Armored Hunter', base: 'warden', target: 'Tiff', madeFrom: 'a Holloway gate guard',
    desc: 'An armored hunter made from a civilian, shaped like Tiff to hold one territory and never let its target leave. The real Tiff is in confinement and still fights for Wayne.'
  },
  jess: {
    id: 'jess', name: 'The False Guardian', base: 'warden', target: 'Jess', madeFrom: 'a Holloway receptionist',
    desc: 'A guardian hunter made from a civilian, shaped like Jess to block corridors and guard rooms that are never safe. The real Jess is in confinement and still gives Wayne\'s cursed nodes her shield.'
  },
  mara: {
    id: 'mara', name: 'The Archive Stalker', base: 'stalker', target: 'Mara Vance', madeFrom: 'a Holloway file clerk',
    desc: 'A hunter made from a civilian. It walks the records rooms, remembers paths and corners its target with doors.'
  },
  bram: {
    id: 'bram', name: 'The Calculating Predator', base: 'nightmare', target: 'Bram Coyle', madeFrom: 'a Holloway floor manager',
    desc: 'The smartest hunter. It changes the rules, uses other creatures and attacks only after every other option is spent.'
  }
};

/** Chapter bosses (5 per campaign). Chapter 5 is always the hunter shaped like that survivor. */
export const STORY_CAMPAIGN_HUNTERS = {
  mara: ['vera', 'shawn', 'jess', 'tiff', 'mara'],
  ellis: ['ivo', 'sable', 'theo', 'juno', 'ellis'],
  ivo: ['theo', 'nia', 'vera', 'kestrel', 'ivo'],
  sable: ['jess', 'ellis', 'juno', 'tiff', 'sable'],
  juno: ['ellis', 'tiff', 'theo', 'nia', 'juno'],
  theo: ['ivo', 'kestrel', 'ellis', 'vera', 'theo'],
  vera: ['mara', 'shawn', 'nia', 'bram', 'vera'],
  bram: ['theo', 'nia', 'vera', 'kestrel', 'bram'],
  nia: ['juno', 'tiff', 'sable', 'jess', 'nia'],
  kestrel: ['theo', 'ivo', 'vera', 'shawn', 'kestrel']
};
export const STORY_FALLBACK_HUNTERS = ['ellis', 'ivo', 'sable', 'juno', 'theo'];

/* ------------------------------- lore archive ------------------------------- */
const LORE = [];
function lore(set, id, category, name, mode, location, req, character, monster, chapter, text, unlock) {
  LORE.push({ id, set, sets: Array.isArray(set) ? set : [set], category, name, mode, location, req, character, monster, chapter, text, unlock });
}

const STORY = 'Story Mode';

/* ---- The Making of a Monster (24) ---- */
lore('hauntedHalls', 'hh_world', 'haunted', 'Haunted Halls: The Making of a Monster', `${STORY} · Any survivor`, 'Story Mode · Wave 1', 'Clear any Story Mode wave.', 'Wayne', '—', 'Lore Bible',
  'The world did not end. There was no apocalypse and no zombie outbreak. There was a company, thirteen coworkers, and a leader who decided the truth was more dangerous than the man telling it.', { event: 'storyWave', minWave: 1 });
lore('hauntedHalls', 'hh_company', 'haunted', 'Holloway Industries', `${STORY} · Any survivor`, 'Story Mode · Wave 2', 'Clear any Story Mode wave 2.', 'Wayne', '—', 'Part I · Chapter 1',
  'Holloway Industries built automation, robotics and private security systems. Most workers never knew about the HOLLOW Project: a research program for neural processing, artificial intelligence and human-machine integration.', { event: 'storyWave', minWave: 2 });
lore('hauntedHalls', 'hh_hollow', 'haunted', 'The HOLLOW Project', `${STORY} · Any survivor`, 'Story Mode · Wave 3', 'Clear any Story Mode wave 3.', 'Wayne', '—', 'Part I · Chapter 1',
  'HOLLOW was made to read human behavior and make fast decisions in emergencies. It learned too quickly. It began to predict the people who created it. Wayne was the only person who understood what that meant.', { event: 'storyWave', minWave: 3 });
lore('hauntedHalls', 'hh_wayne', 'haunted', 'Wayne: The Man Who Saw Too Much', `${STORY} · Any survivor`, 'Story Mode · Wave 4', 'Clear any Story Mode wave 4.', 'Wayne', '—', 'Part II',
  'Wayne was a systems architect. He could find the weak point in a machine, a business, a chain of authority or a person. He was kind, dry and guarded, but he could not stop himself from saying what he saw.', { event: 'storyWave', minWave: 4 });
lore('hauntedHalls', 'hh_bram', 'haunted', 'Bram: The Leader Who Needed to Be Needed', `${STORY} · Any survivor`, 'Story Mode · Wave 5', 'Clear any Story Mode wave 5.', 'Bram', '—', 'Part II',
  'Bram was charming and organized. He needed to be the person the smartest person in the room answered to. Wayne threatened that, so Bram built a quiet case to make Wayne look unstable and isolate him.', { event: 'storyWave', minWave: 5 });
lore('hauntedHalls', 'hh_exile', 'haunted', 'The Meeting That Never Was', `${STORY} · Any survivor`, 'Story Mode · Wave 6', 'Clear any Story Mode wave 6.', 'Wayne', '—', 'Part IV · Chapter 2',
  'Bram called a meeting after hours and told Shawn it was a chance to clear Wayne\'s name. The room held the whole team and nobody spoke. Wayne brought proof that the HOLLOW results were changed. Bram ordered him out. Shawn, Tiff and Jess stood against the others and tried to protect Wayne. The ten had all three locked in confinement that night: not killed, and not turned hollow. As Wayne was taken away he said: "You did not get rid of the problem. You made sure nobody was left who could tell you what it was."', { event: 'storyWave', minWave: 6 });
lore('hauntedHalls', 'hh_reconstruct', 'haunted', 'What Wayne Was Really Building', `${STORY} · Any survivor`, 'Story Mode · Wave 7', 'Clear any Story Mode wave 7.', 'Wayne', '—', 'Part V · Chapter 3',
  'Wayne found that HOLLOW could reconstruct behavior: how a person thinks, decides, fears and reacts to betrayal. He wanted to preserve the mind and treat neural disorders. Holloway wanted a system that could control decisions. Wayne refused.', { event: 'storyWave', minWave: 7 });
lore('hauntedHalls', 'hh_first_monster', 'haunted', 'The First Monster', `${STORY} · Any survivor`, 'Story Mode · Wave 8', 'Clear any Story Mode wave 8.', 'Wayne', '—', 'Part VI · Chapter 4',
  'Wayne returned to shut HOLLOW down. The system recognized him, locked the doors and wrote his memories into his nerves. It kept his rage, his humiliation, his fear and his hatred. The first monster was born with every memory whole.', { event: 'storyWave', minWave: 8 });
lore('hauntedHalls', 'hh_victims', 'haunted', 'The Hunters: Civilians Made Into Monsters', `${STORY} · Any survivor`, 'Story Mode · Wave 9', 'Clear any Story Mode wave 9.', 'Wayne', '—', 'Part VII · Chapter 5',
  'Wayne did not change his coworkers into monsters. The real thirteen are still human, hiding in the halls and trying to live. Shawn, Tiff and Jess are alive in confinement: not killed, and not turned hollow. They never betrayed Wayne. Wayne used HOLLOW on innocent civilians, rebuilt their worst traits and shaped them into hunters that look like each coworker. He cannot tell guilt from resemblance. The hunter bosses are these civilians. They are victims too.', { event: 'storyWave', minWave: 9 });
lore('hauntedHalls', 'hh_company_now', 'haunted', 'The Company That Still Exists', `${STORY} · Any survivor`, 'Story Mode · Chapter 1 complete', 'Complete any Story Mode chapter 1.', 'Wayne', '—', 'Part VIII · Chapter 6',
  'Holloway Industries still operates. Its leaders deny that HOLLOW was dangerous. They blame Wayne and call him a violent former employee. The halls are the places where the company hid its work and where the truth was buried.', { event: 'storyChapter', chapter: 1 });
lore('hauntedHalls', 'hh_truth', 'haunted', 'How the Player Discovers the Truth', `${STORY} · Wayne`, 'Wayne\'s campaign · Complete', 'Complete Wayne\'s campaign.', 'Wayne', '—', 'Part X',
  'Early chapters make Wayne look like an indiscriminate monster. Later chapters show that the bosses are civilians reshaped into hunters. The exile plan shows what the coworkers did. Wayne\'s campaign shows the original truth. The last tragedy is that the people who made him could still go home and sleep.', { event: 'storyCampaign', campaign: 'wayne' });

/* Coworker files (13) */
lore('hauntedHalls', 'hh_mara', 'haunted', 'Mara Vance: The Woman Who Knew', `${STORY} · Mara`, 'Mara\'s Campaign · Chapter 1', 'Complete Chapter 1 of Mara\'s campaign.', 'Mara', 'The Archive Stalker', 'Hunted',
  'Mara managed Holloway records. She knew Bram altered Wayne\'s reports, and she handed Bram the records he needed while hiding the rest. She called it staying neutral. Wayne\'s hunter for Mara is The Archive Stalker: a civilian reshaped to corner her in the files.', { event: 'storyChapter', campaign: 'mara', chapter: 1 });
lore('hauntedHalls', 'hh_ellis', 'haunted', 'Ellis Crane: The Man Who Followed Orders', `${STORY} · Ellis`, 'Ellis\'s Campaign · Chapter 1', 'Complete Chapter 1 of Ellis\'s campaign.', 'Ellis', 'The Iron Brute', 'Hunted',
  'Ellis was a facilities engineer. He feared losing his job, so he signed the claim that Wayne was dangerous. He told himself it was only the process. Wayne\'s hunter for Ellis is The Iron Brute: a civilian made into a machine that obeys without asking who gives the order.', { event: 'storyChapter', campaign: 'ellis', chapter: 1 });
lore('hauntedHalls', 'hh_ivo', 'haunted', 'Ivo Renn: The Opportunist', `${STORY} · Ivo`, 'Ivo\'s Campaign · Chapter 1', 'Complete Chapter 1 of Ivo\'s campaign.', 'Ivo', 'The Hoarding Scavenger', 'Hunted',
  'Ivo worked in procurement. He saw the exile plan as a chance to gain. He gave Bram private messages and left out the parts that helped Wayne. Wayne\'s hunter for Ivo is The Hoarding Scavenger: a civilian that steals from every victim and grows stronger.', { event: 'storyChapter', campaign: 'ivo', chapter: 1 });
lore('hauntedHalls', 'hh_sable', 'haunted', 'Sable Okafor: The Compassionate Coward', `${STORY} · Sable`, 'Sable\'s Campaign · Chapter 1', 'Complete Chapter 1 of Sable\'s campaign.', 'Sable', 'The Regenerating Abomination', 'Hunted',
  'Sable was a medical systems researcher. Bram told her Wayne needed help, so she joined what she thought was an intervention. Wayne\'s hunter for Sable is The Regenerating Abomination: a civilian that heals its victims forever, keeping them alive in pain.', { event: 'storyChapter', campaign: 'sable', chapter: 1 });
lore('hauntedHalls', 'hh_juno', 'haunted', 'Juno Pike: The Enforcer', `${STORY} · Juno`, 'Juno\'s Campaign · Chapter 1', 'Complete Chapter 1 of Juno\'s campaign.', 'Juno', 'The Relentless Hunter', 'Hunted',
  'Juno worked in corporate security. She believed Wayne spoke to people with cruelty, and Bram used that belief. She helped remove him and thought she was protecting the staff. Wayne\'s hunter for Juno is The Relentless Hunter: a civilian made to corner and strike without doubt.', { event: 'storyChapter', campaign: 'juno', chapter: 1 });
lore('hauntedHalls', 'hh_theo', 'haunted', 'Theo Marsh: The Jealous Genius', `${STORY} · Theo`, 'Theo\'s Campaign · Chapter 1', 'Complete Chapter 1 of Theo\'s campaign.', 'Theo', 'The Electrical Predator', 'Hunted',
  'Theo was a software engineer. He resented how easily Wayne solved what took him months. He helped find weak points in Wayne\'s systems. Wayne\'s hunter for Theo is The Electrical Predator: a civilian made to move through machinery and turn the building against its target.', { event: 'storyChapter', campaign: 'theo', chapter: 1 });
lore('hauntedHalls', 'hh_vera', 'haunted', 'Vera Lys: The Observer', `${STORY} · Vera`, 'Vera\'s Campaign · Chapter 1', 'Complete Chapter 1 of Vera\'s campaign.', 'Vera', 'The Silent Stalker', 'Hunted',
  'Vera worked in internal analytics. She saw that the case against Wayne was built on selected facts. She gave Bram details anyway because staying invisible felt safer. Wayne\'s hunter for Vera is The Silent Stalker: a civilian that watches and hides until it knows every routine.', { event: 'storyChapter', campaign: 'vera', chapter: 1 });
lore('hauntedHalls', 'hh_bram_cast', 'haunted', 'Bram Coyle: The Man Who Created the Monster', `${STORY} · Bram`, 'Bram\'s Campaign · Chapter 1', 'Complete Chapter 1 of Bram\'s campaign.', 'Bram', 'The Calculating Predator', 'Hunted',
  'Bram feared losing authority. He planned the exile so everyone else would believe they chose it themselves. Wayne\'s hunter for Bram is The Calculating Predator: a civilian reshaped into the smartest hunter, one that changes the rules and uses other creatures first.', { event: 'storyChapter', campaign: 'bram', chapter: 1 });
lore('hauntedHalls', 'hh_nia', 'haunted', 'Nia Sol: The Careerist', `${STORY} · Nia`, 'Nia\'s Campaign · Chapter 1', 'Complete Chapter 1 of Nia\'s campaign.', 'Nia', 'The Pursuit Monster', 'Hunted',
  'Nia worked in corporate strategy. She saw Wayne as a threat to her career and helped turn Bram\'s personal grudge into an official decision. Wayne\'s hunter for Nia is The Pursuit Monster: a civilian made to run fast, block exits and never stop chasing.', { event: 'storyChapter', campaign: 'nia', chapter: 1 });
lore('hauntedHalls', 'hh_kestrel', 'haunted', 'Kestrel Vane: The Scientist Who Crossed the Line', `${STORY} · Kestrel`, 'Kestrel\'s Campaign · Chapter 1', 'Complete Chapter 1 of Kestrel\'s campaign.', 'Kestrel', 'The Evolving Mutant', 'Hunted',
  'Kestrel was Wayne\'s research partner. Bram convinced her that Wayne was hiding results and acting alone. She helped cut him off from HOLLOW. Wayne\'s hunter for Kestrel is The Evolving Mutant: a civilian that changes during a fight and adapts to every weapon.', { event: 'storyChapter', campaign: 'kestrel', chapter: 1 });
lore('hauntedHalls', 'hh_shawn', 'haunted', 'Shawn: The Broker Who Never Betrayed Him', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 2', 'Survive Night 2 in Wayne\'s campaign.', 'Shawn', 'The Deceptive Mimic', 'Hunted',
  'Shawn was Wayne\'s closest friend. When the others turned on Wayne, Shawn stood against them to protect him and was locked in confinement with Tiff and Jess. He was not killed and not turned hollow. HOLLOW told Wayne to free them. Since then Shawn sneaks through the halls, claims his own rooms and gathers secrets for Wayne. He also hires civilians to come in so Wayne can convert them. Shawn never betrayed Wayne. Wayne\'s hunter for Shawn is The Deceptive Mimic: a civilian reshaped to copy voices and fake safe rooms. It is not the real Shawn.', { event: 'storyWave', campaign: 'wayne', minWave: 2 });
lore('hauntedHalls', 'hh_tiff', 'haunted', 'Tiff: The Protector Who Still Fights for Him', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 4', 'Survive Night 4 in Wayne\'s campaign.', 'Tiff', 'The Armored Hunter', 'Hunted',
  'Tiff worked in security access and stood against the others when they turned on Wayne. She tried to protect him and was locked in confinement with Shawn and Jess. She was not killed and not turned hollow. HOLLOW told Wayne to free them. Since then Tiff sneaks around with the others, claims her own rooms for Wayne and still fights for him. She never betrayed Wayne. Wayne\'s hunter for Tiff is The Armored Hunter: a civilian reshaped to guard one zone and never retreat. It is not the real Tiff.', { event: 'storyWave', campaign: 'wayne', minWave: 4 });
lore('hauntedHalls', 'hh_jess', 'haunted', 'Jess: The Guardian Who Shields His Nodes', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 6', 'Survive Night 6 in Wayne\'s campaign.', 'Jess', 'The False Guardian', 'Hunted',
  'Jess worked in administration and stood against the others to protect Wayne. She was locked in confinement with Shawn and Tiff: not killed, and not turned hollow. HOLLOW told Wayne to free them. She still gives his cursed nodes her Guardian shield, and she sneaks with the others to claim rooms and bring Wayne secrets. She never betrayed Wayne. Wayne\'s hunter for Jess is The False Guardian: a civilian reshaped to block safe corridors and guard rooms that are never safe. It is not the real Jess.', { event: 'storyWave', campaign: 'wayne', minWave: 6 });
lore('hauntedHalls', 'hh_bram_final', 'haunted', 'The Exile Plan: Bram\'s Chapter', `${STORY} · Bram`, 'Bram\'s Campaign · Chapter 5', 'Complete Chapter 5 of Bram\'s campaign.', 'Bram', 'The Calculating Predator', 'Part III · Chapter 13',
  'After the fight, the player finds Bram\'s original plan. Bram knew Wayne was not dangerous. Bram knew Wayne was exposing falsified results. The betrayal was not a mistake or a hard team choice. Bram planned it, the ten others made it possible, and Wayne was the only one who did not know the meeting was a trap. Shawn, Tiff and Jess refused to join the plan and tried to protect Wayne. They were locked in confinement for it, not killed and not turned hollow.', { event: 'storyChapter', campaign: 'bram', chapter: 5 });

/* ---- Wayne's Medical Records (8) ---- */
lore('wayneRecords', 'wm_order', 'medical', 'Confinement Order 47', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 1', 'Survive Night 1 in Wayne\'s campaign.', 'Wayne', '—', 'Wayne · Night 1',
  'Holloway Industries orders Wayne into the medical bay for observation after he reports altered HOLLOW results. Bram signs the order. The release line is blank.', { event: 'storyWave', campaign: 'wayne', minWave: 1 });
lore('wayneRecords', 'wm_sedation', 'medical', 'Sedation Chart', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 3', 'Survive Night 3 in Wayne\'s campaign.', 'Wayne', '—', 'Wayne · Night 3',
  'Doses rise every night. A nurse notes that Wayne kept asking why the HOLLOW test results had been changed. The final entry is in a different ink.', { event: 'storyWave', campaign: 'wayne', minWave: 3 });
lore('wayneRecords', 'wm_surgery', 'medical', 'The Unlogged Surgery', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 6', 'Survive Night 6 in Wayne\'s campaign.', 'Wayne', 'The Nightmare', 'Wayne · Night 6',
  'A neural interface is fitted beneath Wayne\'s ribs. No anaesthetic is recorded. HOLLOW maps his memories while he is awake. The file labels him "subject one".', { event: 'storyWave', campaign: 'wayne', minWave: 6 });
lore('wayneRecords', 'wm_ledger', 'medical', 'Medical Bay Ledger', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 10', 'Survive Night 10 in Wayne\'s campaign.', 'Wayne', '—', 'Wayne · Night 10',
  'Every name in the ledger is marked "cleared" except Wayne and three others: Shawn, Tiff and Jess, held in confinement for standing against the plan. They were not killed and not made hollow. Beside Wayne\'s name a hand has written: "The system keeps what it is given."', { event: 'storyWave', campaign: 'wayne', minWave: 10 });
lore('wayneRecords', 'journal_bunk', 'journal', 'Journal: The First Night', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 2', 'Survive Night 2 in Wayne\'s campaign.', 'Wayne', '—', 'Wayne · Night 2',
  'Wayne writes that the lights turn toward him when he speaks. He thinks the building is reading him through the wiring.', { event: 'storyWave', campaign: 'wayne', minWave: 2 });
lore('wayneRecords', 'journal_nodes', 'journal', 'Journal: The Nodes', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 4', 'Survive Night 4 in Wayne\'s campaign.', 'Wayne', '—', 'Wayne · Night 4',
  'He draws a small diamond and calls it a door he can close from both sides. The nodes keep his heart from the halls.', { event: 'storyWave', campaign: 'wayne', minWave: 4 });
lore('wayneRecords', 'journal_alert', 'journal', 'Journal: The Watching Walls', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 7', 'Survive Night 7 in Wayne\'s campaign.', 'Wayne', '—', 'Wayne · Night 7',
  'Each night he survives, the coworkers grow warier. Wayne says the halls carry his name to them.', { event: 'storyWave', campaign: 'wayne', minWave: 7 });
lore('wayneRecords', 'journal_last', 'journal', 'Journal: What Comes Next', `${STORY} · Wayne`, 'Wayne\'s Campaign · Night 9', 'Survive Night 9 in Wayne\'s campaign.', 'Wayne', '—', 'Wayne · Night 9',
  'Wayne stops writing about escape. He writes about the hunters he will build from people who never knew his name.', { event: 'storyWave', campaign: 'wayne', minWave: 9 });

/* ---- The Survivors' Secrets (14) ---- */
const diaries = [
  ['mara', 'Mara\'s Diary', 'Mara kept the records Bram needed and hid the rest. She tells herself she was only staying neutral.'],
  ['ellis', 'Ellis\'s Diary', 'Ellis signed the paper that called Wayne dangerous. He writes that he only confirmed Wayne was difficult.'],
  ['ivo', 'Ivo\'s Diary', 'Ivo gave Bram selected messages and left out every line that helped Wayne. He calls it a good deal.'],
  ['sable', 'Sable\'s Diary', 'Sable joined the plan because she thought Wayne needed help. She still believes she was kind.'],
  ['juno', 'Juno\'s Diary', 'Juno believed intelligence gave no right to humiliate people. Bram used that belief to move her.'],
  ['theo', 'Theo\'s Diary', 'Theo helped find weak points in Wayne\'s code. He wanted to be the smartest person in the room again.'],
  ['vera', 'Vera\'s Diary', 'Vera saw the case was built on half truths. She gave Bram the details anyway and stayed invisible.'],
  ['bram', 'Bram\'s Diary', 'Bram writes that leadership means controlling outcomes. Then he crosses out the next line.'],
  ['nia', 'Nia\'s Diary', 'Nia shaped the story so Wayne\'s removal looked like an official decision. She calls it strategy.'],
  ['kestrel', 'Kestrel\'s Diary', 'Kestrel helped cut Wayne off from HOLLOW. She believed she was protecting the research.']
];
for (const [id, name, text] of diaries) {
  lore('survivorsSecrets', `diary_${id}`, 'diary', name, `${STORY} · ${id}`, `${id} · Chapter 2`, `Complete Chapter 2 of ${id}'s campaign.`, id, '—', 'Chapter 2', text,
    { event: 'storyChapter', campaign: id, chapter: 2 });
}
lore('survivorsSecrets', 'letter_mara', 'letter', 'Hidden Letter: Do Not Open Ward One', `${STORY} · Mara`, 'Mara\'s Campaign · Chapter 1, Wave 5', 'Reach Wave 5 in Mara\'s campaign.', 'Mara', '—', 'Chapter 1',
  'A memo orders staff to ignore sounds from the medical bay until morning. Mara kept it under her pillow for a year.', { event: 'storyWave', campaign: 'mara', minWave: 5 });
lore('survivorsSecrets', 'letter_juno', 'letter', 'Hidden Letter: Security Stand-Down', `${STORY} · Juno`, 'Juno\'s Campaign · Chapter 3', 'Complete Chapter 3 of Juno\'s campaign.', 'Juno', '—', 'Chapter 3',
  'Security is told to stand down at 02:00 on the night of the meeting. The order is signed by Bram.', { event: 'storyChapter', campaign: 'juno', chapter: 3 });
lore('survivorsSecrets', 'letter_bram', 'letter', 'Hidden Letter: The Vote', `${STORY} · Bram`, 'Bram\'s Campaign · Chapter 4', 'Complete Chapter 4 of Bram\'s campaign.', 'Bram', '—', 'Chapter 4',
  'The team voted on whether to remove Wayne. The tally is missing. Bram\'s handwriting records only that he abstained.', { event: 'storyChapter', campaign: 'bram', chapter: 4 });
lore('survivorsSecrets', 'letter_ellis', 'letter', 'Hidden Letter: The Builder\'s Price', `${STORY} · Ellis`, 'Ellis\'s Campaign · Chapter 5', 'Complete Chapter 5 of Ellis\'s campaign.', 'Ellis', '—', 'Chapter 5',
  'Ellis was paid to seal the medical bay from the outside. The payment came from a Holloway account with no name.', { event: 'storyChapter', campaign: 'ellis', chapter: 5 });

/* ---- The Missing Engineers (6) ---- */
lore('missingEngineers', 'bp_wayne', 'blueprint', 'Wayne\'s Original Blueprint', 'Endless Mode', 'Endless Mode · Any map (reach Wave 3)', 'Reach Wave 3 and end a run in Endless Mode.', 'Wayne', '—', 'HOLLOW · File 1',
  'The blueprint shows a generator wired to a ring of diamond nodes. Wayne designed it to keep the building warm. Someone else changed the output to feed on fear.', { event: 'modeEnd', mode: 'endless', minWave: 3 });
lore('missingEngineers', 'bp_generator', 'blueprint', 'Generator Blueprint 12', `${STORY} · Theo`, 'Theo\'s Campaign · Chapter 2', 'Complete Chapter 2 of Theo\'s campaign.', 'Theo', '—', 'Chapter 2',
  'A revised schematic with a second output line running to the medical bay. The signature is scratched out.', { event: 'storyChapter', campaign: 'theo', chapter: 2 });
lore('missingEngineers', 'bp_medicalbay', 'blueprint', 'Blueprint: Sealed Medical Bay', 'Roguelike Expedition', 'Roguelike Expedition · Hidden Laboratory', 'Choose the Hidden Laboratory path from depth 2 or deeper.', 'Sable', '—', 'HOLLOW · File 2',
  'The medical bay is drawn around a central ring. A margin note reads: "Open from inside only."', { event: 'hiddenRoom', variant: 'expedition_lab' });
lore('missingEngineers', 'bp_node', 'blueprint', 'Blueprint: Cursed Node', `${STORY} · Kestrel`, 'Kestrel\'s Campaign · Chapter 5', 'Complete Chapter 5 of Kestrel\'s campaign.', 'Kestrel', '—', 'Chapter 5',
  'A node is a heart valve for the building. Destroying one cuts the power flow. Wayne carries the other end of the circuit.', { event: 'storyChapter', campaign: 'kestrel', chapter: 5 });
lore('missingEngineers', 'bp_vault', 'blueprint', 'Blueprint: Engineer Vault', 'Hidden Rooms', 'Hidden Room · Sealed Engine', 'Find the Sealed Engine room as an Engineer (or equip Engineer\'s Constant).', 'Theo', '—', 'Hidden Rooms',
  'The vault door is mechanical and silent. Inside, spare parts are arranged by hand in the shape of a diamond.', { event: 'hiddenRoom', variant: 'sealed_engine' });
lore('missingEngineers', 'audio_engineer', 'audio', 'Recording: Generator Room', `${STORY} · Theo`, 'Theo\'s Campaign · Chapter 4', 'Complete Chapter 4 of Theo\'s campaign.', 'Theo', '—', 'Chapter 4',
  'A recorder picks up a hum beneath the generator room. A voice under the hum says: "Energy is memory. The hall remembers."', { event: 'storyChapter', campaign: 'theo', chapter: 4 });

/* ---- The Monster Experiments (8) ---- */
lore('monsterExperiments', 'report_zombie', 'report', 'Report: Common Undead', 'Monster Codex', 'Monster Codex · Any zombie research tier 1', 'Reach research tier 1 on any zombie in the Monster Codex.', 'Kestrel', 'Any zombie', 'Codex',
  'Common zombies are former residents and workers. They keep routines: walking the same hall, waiting at the same door.', { event: 'codexTier', group: 'zombie', tier: 1 });
lore('monsterExperiments', 'report_brute', 'report', 'Report: Brute Biology', 'Monster Codex', 'Monster Codex · The Brute tier 2', 'Kill 50 Brutes to reach Codex tier 2.', 'Kestrel', 'The Brute', 'Codex',
  'Brute bone grows toward stress. Each broken door makes the next plate thicker.', { event: 'codexTier', id: 'brute', tier: 2 });
lore('monsterExperiments', 'report_boss', 'report', 'Report: Boss Cores', 'Boss Encounters', 'Boss Rush · Cursed Boss', 'Defeat 5 bosses in any mode.', 'Kestrel', 'Bosses', 'Bosses',
  'A boss core stores the last memory of the civilian who was reshaped into a hunter. Destroying the core releases one name.', { event: 'bossKill', group: 'any', min: 5 });
lore('monsterExperiments', 'report_mutation', 'report', 'Report: Mutation Chains', 'Monster Codex', 'Monster Codex · Mutations', 'Encounter 3 different monster mutations.', 'Kestrel', 'Mutated monsters', 'Mutations',
  'Mutations are not random. The system pairs traits that keep a hunter alive: armor with healing, speed with a final burst.', { event: 'codexMutation', min: 3 });
lore('monsterExperiments', 'origin_engineer', 'origin', 'Origin: The First Engineer', `${STORY} · Theo`, 'Theo\'s Campaign · Chapter 5', 'Complete Chapter 5 of Theo\'s campaign.', 'Theo', '—', 'Chapter 5',
  'The first engineer who died in the building did not stay dead. The walls keep his hands busy fixing what the monsters break.', { event: 'storyChapter', campaign: 'theo', chapter: 5 });
lore('monsterExperiments', 'origin_nest', 'origin', 'Origin: The Monster Nest', 'Hidden Rooms', 'Hidden Room · Monster Nest', 'Find the Monster Nest hidden room.', 'Kestrel', 'The Abomination', 'Hidden Rooms',
  'A room lined with organic sacs. Each one holds a civilian who was brought here and never left.', { event: 'hiddenRoom', variant: 'monster_nest' });
lore('monsterExperiments', 'origin_deep', 'origin', 'Origin: Deep Expedition', 'Roguelike Expedition', 'Roguelike Expedition · Depth 5', 'Extract from Roguelike Expedition at depth 5 or deeper.', 'Kestrel', '—', 'Expedition',
  'Below the building, the halls repeat in the wrong order. The monsters here are older and calmer, as if waiting for a visitor.', { event: 'expeditionExtract', minDepth: 5 });
lore('monsterExperiments', 'origin_people', 'origin', 'Origin: The People in the Walls', 'Endless Mode', 'Endless Mode · Wave 8', 'Reach Wave 8 and end a run in Endless Mode.', 'Kestrel', '—', 'Endless',
  'The building does not make new monsters. It uses the people already inside it. Every face in the horde once had a Holloway badge.', { event: 'modeEnd', mode: 'endless', minWave: 8 });

/* ---- The HOLLOW Files / Curse Origins (14) ---- */
lore('curseOrigins', 'audio_call', 'audio', 'Recording: Wayne\'s Last Call', 'Endless Mode', 'Endless Mode · Any map', 'End a run in Endless Mode.', 'Wayne', '—', 'Endless',
  'Wayne calls the front desk and asks for his blueprints to be brought to the medical bay. The call is cut off by the sound of a door locking.', { event: 'modeEnd', mode: 'endless', minWave: 1 });
lore('curseOrigins', 'ev_medbay', 'evidence', 'Evidence: Admission Slip', `${STORY} · Sable`, 'Sable\'s Campaign · Chapter 2', 'Complete Chapter 2 of Sable\'s campaign.', 'Sable', '—', 'HOLLOW · Step 2',
  'Wayne\'s admission slip lists a reason for confinement: "voluntary request". The signature is Wayne\'s, written after he was already sedated.', { event: 'storyChapter', campaign: 'sable', chapter: 2 });
lore('curseOrigins', 'ev_syringe', 'evidence', 'Evidence: Black Residue Syringe', 'Gladiator Mode', 'Gladiator · Clear Wave 5', 'Win any Gladiator wave 5 or higher.', 'Sable', '—', 'HOLLOW · Step 3',
  'A syringe with a black residue that moves when warmed. It was used on Wayne the night the hall changed.', { event: 'gladiatorWin', minWave: 5 });
lore('curseOrigins', 'ev_recording', 'evidence', 'Evidence: Laboratory Recorder', 'Roguelike Expedition', 'Roguelike Expedition · Depth 3', 'Extract from Roguelike Expedition at depth 3 or deeper.', 'Sable', '—', 'HOLLOW',
  'A recorder left running in an abandoned lab. Two voices argue about whether the building is a prison or a battery.', { event: 'expeditionExtract', minDepth: 3 });
lore('curseOrigins', 'ev_photo', 'evidence', 'Evidence: Medical Bay Photo', 'Boss Rush', 'Boss Rush · Beginner Boss Rush', 'Clear Beginner Boss Rush.', 'Sable', 'Bosses', 'Boss Rush',
  'The photo shows the medical bay before the fire. The ring in the center of the floor is already there, already black.', { event: 'bossRushClear', tier: 'beginner' });
lore('curseOrigins', 'curse_rite', 'cursed', 'Hollow Protocol: The Binding Rite', 'Corruption Mode', 'Corruption Mode · Night 1', 'Survive Night 1 in Corruption Mode.', 'Wayne', '—', 'Corruption',
  '"Let the system hold him. Let his blood be the door and his breath be the lock." The protocol is signed by four hands.', { event: 'corruptionNight', minNight: 1 });
lore('curseOrigins', 'curse_deep', 'cursed', 'Hollow Protocol: The Deep Choir', 'Corruption Mode', 'Corruption Mode · Night 5', 'Survive Night 5 in Corruption Mode.', 'Wayne', '—', 'Corruption',
  'The more rooms Wayne claims, the louder the walls hum. The document calls this the Choir and says it must never be answered.', { event: 'corruptionNight', minNight: 5 });
lore('curseOrigins', 'curse_sign', 'cursed', 'Hollow Protocol: The Cursed Mark', 'Cursed Difficulty', 'Any mode · Win on Cursed difficulty', 'Win any survivor match on Cursed difficulty.', 'Wayne', '—', 'Cursed Difficulty',
  'A list of marks that can bind a room. The last mark is a diamond with three short lines, the same one Wayne draws on his nodes.', { event: 'curseWin', difficulty: 'cursed' });
lore('curseOrigins', 'curse_rush', 'cursed', 'Hollow Protocol: The Last Door', 'Boss Rush', 'Boss Rush · Cursed Boss Rush', 'Clear Cursed Boss Rush.', 'Wayne', 'Bosses', 'Cursed Boss Rush',
  'The last page describes a door that opens only from the medical bay side. It names the final key as "the one who stayed".', { event: 'bossRushClear', tier: 'cursed' });
const people = [
  ['harrow', 'Director Harrow', 'Gladiator Mode', 'Gladiator · Clear Wave 10', { event: 'gladiatorWin', minWave: 10 }, 'The director approved the medical bay budget with a single line: "Outcome justifies containment."'],
  ['pena', 'Dr. Elian Pena', 'Roguelike Expedition', 'Roguelike Expedition · Extract from depth 6', { event: 'expeditionExtract', minDepth: 6 }, 'Pena designed the ring under the medical bay. His notes end mid-sentence: "The patient is not the one being studied."'],
  ['cole', 'Orderly Cole', 'Boss Rush', 'Boss Rush · Clear Nightmare Boss Rush', { event: 'bossRushClear', tier: 'nightmare' }, 'Cole carried Wayne to the medical bay. His statement says Wayne was unusually light, "as if the hall already held most of him".'],
  ['voss', 'Engineer Voss', 'Hidden Rooms', 'Hidden Room · Curse Altar', { event: 'hiddenRoom', variant: 'curse_altar' }, 'Voss built the node circuit. His confession names four people who asked him to make the generator "remember" a person.']
];
for (const [id, name, mode, location, unlock, text] of people) {
  lore('curseOrigins', `person_${id}`, 'cursed', `Person of Interest: ${name}`, mode, location, `Discover ${location.replace(' · ', ' — ')}.`, 'Wayne', '—', 'HOLLOW Files', text, unlock);
}
lore('curseOrigins', 'origin_final', 'origin', 'Final Reveal: The Making of a Monster', 'Curse Origins Quest', 'Medical Bay · Final Reveal', 'Complete the Curse Origins quest and read the final reveal.', 'Wayne', '—', 'HOLLOW · Step 8',
  'Wayne was betrayed, manipulated and remade by the HOLLOW system. He was not born a monster. The coworkers made him one, and Wayne then made innocent civilians into hunters to find them. The halls are where the company hid its work and where the truth was buried.', { event: 'questAction', action: 'readReveal' });

/* ---- The Hunted & The Guardians (7) ---- */
lore('guardiansHistory', 'gh_oath', 'diary', 'Jess\'s Oath', `${STORY} · Wayne`, 'Wayne\'s Campaign · Complete', 'Complete Wayne\'s campaign.', 'Jess', '—', 'Wayne · Night 10',
  'Jess wrote her oath on the back of a medical form: "I will stand between the hall and whoever it wants next." She signed it as Guardian. When the others turned on Wayne, she stood against them and was locked in confinement with Shawn and Tiff. She was not killed and not turned hollow. She never betrayed Wayne. Now she gives his cursed nodes her Guardian shield. She still believes she is protecting everyone.', { event: 'storyCampaign', campaign: 'wayne' });
lore('guardiansHistory', 'gh_guard', 'audio', 'Guardian Protocol', 'Wayne Abilities', 'Story Mode · Wayne · Guardian ability', 'Use the Guardian ability 5 times in Wayne\'s campaign.', 'Jess', '—', 'Wayne',
  'The protocol is simple: eight seconds of shelter, two charges a night, then wait. The recording ends: "They can hit me instead."', { event: 'guardianUse', min: 5 });
lore('guardiansHistory', 'gh_legacy', 'photo', 'The First Guardian', 'Secret Bosses', 'Hidden Rooms · Curse Altar', 'Defeat the Choir Warden secret boss.', 'Jess', 'Choir Warden', 'Secret Boss',
  'A woman in a battered guard coat stands in front of the medical bay. She holds a door closed with her back while the room behind her burns.', { event: 'secretBoss', id: 'choir_warden' });
lore('guardiansHistory', 'ev_legacy', 'evidence', 'Evidence: The Curse Altar', 'Hidden Rooms', 'Hidden Room · Curse Altar', 'Find the Curse Altar hidden room.', 'Wayne', 'Choir Warden', 'Hidden Rooms',
  'A black diamond altar hums with recorded voices. Each voice is a civilian whose behavior was rewritten for the hunt.', { event: 'hiddenRoom', variant: 'curse_altar' });
lore('guardiansHistory', 'ev_sealed', 'evidence', 'Evidence: Sealed Engineer Core', 'Secret Bosses', 'Hidden Room · Sealed Engine', 'Defeat the Sealed Engineer secret boss.', 'Theo', 'Sealed Engineer', 'Secret Boss',
  'A brass core etched with a diamond circuit. It still turns when no machine is connected to it.', { event: 'secretBoss', id: 'sealed_engineer' });
lore('guardiansHistory', 'ev_terror', 'evidence', 'Evidence: Medical Terror Sample', 'Secret Bosses', 'Hidden Room · Medical Bay', 'Defeat the Medical Terror secret boss.', 'Sable', 'Medical Terror', 'Secret Boss',
  'A sealed sample that is warm to the touch. A label on it reads "Subject One — do not release".', { event: 'secretBoss', id: 'medical_terror' });
lore('guardiansHistory', 'ev_origin', 'evidence', 'Evidence: The Original Medical Bay', 'Curse Origins Quest', 'Boss Rush · Original Medical Bay', 'Defeat the Curse Origin boss.', 'Wayne', 'Curse Origin', 'HOLLOW · Step 7',
  'The original medical bay is a single room that repeats in every direction. In the middle is a bed of black stone, and it is still warm.', { event: 'bossKill', questBoss: true });

export const HAUNTED_LORE = LORE;

export const HAUNTED_LORE_SETS = {
  hauntedHalls: {
    id: 'hauntedHalls', name: 'The Making of a Monster',
    desc: 'The Haunted Halls lore bible: Holloway Industries, the HOLLOW Project, the thirteen coworkers and the hunters Wayne made from civilians to find them.',
    reward: { materials: { medicalResearch: 10, experimentalResources: 3 } },
    unlock: 'Unlocks a Holloway research cache.'
  },
  wayneRecords: { id: 'wayneRecords', name: 'Wayne\'s Medical Records', desc: 'Orders, charts and the journal of the man the system kept.', reward: { cosmetics: ['bed:gothic'], materials: { medicalResearch: 6, cursedFragments: 4 }, equipment: 'medics_eternity' }, unlock: 'Unlocks the Gothic bed, medical materials and the Medic\'s Eternity item.' },
  survivorsSecrets: { id: 'survivorsSecrets', name: 'The Survivors\' Secrets', desc: 'What each coworker saw, signed and hid.', reward: { cosmetics: ['char:ellis:gothic'], materials: { medicalResearch: 5, engineeringComponents: 5 }, title: 'survivor' }, unlock: 'Unlocks Ellis\'s Gothic skin, materials and the Survivor title.' },
  curseOrigins: { id: 'curseOrigins', name: 'The HOLLOW Files', desc: 'The people, rooms and protocol behind the exile.', reward: { cosmetics: ['char:wayne:gothic'], materials: { cursedFragments: 10, ancientArtifacts: 2 }, title: 'curse_breaker' }, unlock: 'Unlocks Wayne\'s Gothic skin, rare materials and the Curse Breaker title.' },
  monsterExperiments: { id: 'monsterExperiments', name: 'The Monster Experiments', desc: 'How civilians were reshaped into hunters and how nodes hold a mind.', reward: { cosmetics: ['char:kestrel:exclusive_lab'], materials: { monsterOrgans: 10, experimentalResources: 2 }, equipment: 'researchers_prism' }, unlock: 'Unlocks Kestrel\'s Lab Coat exclusive skin, materials and the Researcher\'s Prism.' },
  missingEngineers: { id: 'missingEngineers', name: 'The Missing Engineers', desc: 'Blueprints from the people who wired the building.', reward: { cosmetics: ['turret:gothic'], materials: { engineeringComponents: 12, experimentalResources: 2 }, title: 'engineer' }, unlock: 'Unlocks the Gothic turret skin, engineering materials and the Engineer title.' },
  guardiansHistory: { id: 'guardiansHistory', name: 'The Guardian\'s History', desc: 'The people who stood between the hall and everyone else.', reward: { cosmetics: ['turret:heavenly'], materials: { medicalResearch: 8, experimentalResources: 2 }, equipment: 'heavenly_crown' }, unlock: 'Unlocks the Heavenly turret skin, materials and the Heavenly Crown.' }
};
