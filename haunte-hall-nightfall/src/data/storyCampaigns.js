/**
 * storyCampaigns.js — narrative data for Story Mode.
 * Ten survivor campaigns (five chapters each) and Wayne's ten-night cursed campaign.
 */
export const STORY_CAMPAIGNS = {
  mara: {
    id: 'mara', name: 'Mara Vance', role: 'Nighter Porter', perk: 'Start with +50 cash',
    summary: 'Mara kept Holloway\'s records. She gave Bram what he needed to exile Wayne and hid the rest. Now The Archive Stalker hunts her through the files.',
    backstory: 'Mara managed records at Holloway Industries. She saw Wayne\'s reports were altered and saw Bram building a case. She called it staying neutral. The real Mara is still human. The hunter in the halls is a civilian Wayne reshaped to find her.',
    chapters: [
      {
        title: 'The Shift Before',
        summary: 'Mara works the halls and notices the monsters avoiding the medical wing. The Silent Stalker, shaped like Vera, sweeps the records for her.',
        clues: [
          'Mara finds her old night log. One page is torn out: the night Wayne was admitted.',
          'A monster stops at the medical bay door, bows its head, then walks away.',
          'Mara remembers Wayne fixing the hall lights for her without being asked.',
          'The torn page is hidden behind the porter desk. It names Wayne as a patient, not a patient.'
        ],
        reveal: 'Mara admits she was on shift when Wayne was taken. She saw Ellis and Juno carry him into the medical bay, and she locked the corridor door behind them.'
      },
      {
        title: 'The Key Ring',
        summary: 'A missing keycard leads Mara into the sealed corridor. The Deceptive Mimic, shaped like Shawn, fakes a safe room there.',
        clues: [
          'Mara finds her spare keycard in a vent, still warm from the medical bay lock.',
          'The seal on the medical door was replaced twice in one night.',
          'Wayne called her name once. She pretended not to hear.',
          'Sable signed the admission form. Bram signed the order beneath it.'
        ],
        reveal: 'Mara kept the master key to the medical bay and never used it. Her silence helped keep Wayne locked inside while HOLLOW learned him.'
      },
      {
        title: 'The Long Hall',
        summary: 'Mara follows the monsters to the medical bay where Wayne was held. The False Guardian, shaped like Jess, blocks the safe doors.',
        clues: [
          'Scratch marks on the medical floor spell Wayne\'s name in binary.',
          'A nurse\'s tape recorder repeats one line: "He is still awake."',
          'Mara hears Wayne\'s voice through the wall, asking for a glass of water.',
          'The curse first woke in the room beside the medical bay, not inside it.'
        ],
        reveal: 'Mara realizes the halls changed because of what the group did to Wayne. Wayne was awake for all of it.'
      },
      {
        title: 'The Porter\'s Choice',
        summary: 'Mara finds the records she hid to protect her job. The Armored Hunter, shaped like Tiff, holds the corridor she needs.',
        clues: [
          'Mara\'s hidden ledger lists every supply taken to the medical bay that night.',
          'Ivo brought the restraints. Nia carried the sedative.',
          'The ledger shows Mara clocked out early, then clocked back in at dawn.',
          'A photo shows the whole group standing outside the sealed medical door.'
        ],
        reveal: 'Mara helped cover up the confinement by changing the duty roster. She made it look like Wayne had left on his own.'
      },
      {
        title: 'The Open Door',
        summary: 'Mara faces Wayne and The Archive Stalker, the hunter shaped like her, at the door she never opened.',
        clues: [
          'The master key still works. The medical bay has waited for her.',
          'Wayne\'s old toolbox sits by the door, dusted with fresh ash.',
          'The final log entry is in Mara\'s handwriting: "No one came."',
          'The curse tests her: every lock in the dorm opens at once.'
        ],
        reveal: 'Mara confesses everything she saw. She gives the master key to the others and vows to open every locked door Wayne was denied.'
      }
    ]
  },
  ellis: {
    id: 'ellis', name: 'Ellis Crane', role: 'Builder', perk: 'Doors +10% health',
    summary: 'Ellis sealed the medical bay and signed the paper that called Wayne dangerous. Now The Iron Brute hunts him.',
    backstory: 'Ellis was a Holloway facilities engineer. He feared losing his job, so he followed Bram\'s order and told himself it was only the process. The Iron Brute is a civilian reshaped into a machine that follows orders. The real Ellis is still human.',
    chapters: [
      {
        title: 'The Blueprints',
        summary: 'Ellis finds old plans with a room that is not on any map. The Hoarding Scavenger, shaped like Ivo, strips the supply rooms.',
        clues: [
          'Ellis\'s blueprint shows a sealed observation room behind the medical bay.',
          'The blueprint has his own signature in the corner.',
          'Fresh tool marks show someone changed the medical door this week.',
          'Wayne\'s engineering notes are mixed into Ellis\'s drawing roll.'
        ],
        reveal: 'Ellis built the hidden observation room and the heavy lock on Wayne\'s door. He knew the room was meant to hold a person.'
      },
      {
        title: 'The Hidden Room',
        summary: 'Ellis opens the room he built and finds what was left inside. The Regenerating Abomination, shaped like Sable, waits within.',
        clues: [
          'A chair with leather straps stands in the middle of the hidden room.',
          'A child\'s drawing of a smiling engineer is taped to the wall: "Uncle Wayne".',
          'Ellis finds his own payment ledger. Bram paid him in gold.',
          'Bram told Ellis the room was for a dangerous patient. Ellis never checked.'
        ],
        reveal: 'Ellis installed the hidden locks and the one-way window. He watched Wayne pound on the glass and did nothing.'
      },
      {
        title: 'The Weight of Stone',
        summary: 'Ellis repairs the dorm and sees how his work still traps everyone. The Electrical Predator, shaped like Theo, turns the lights against him.',
        clues: [
          'Every reinforced door in the dorm uses Ellis\'s lock pattern.',
          'The hidden room connects to a service tunnel the group used to move Wayne unseen.',
          'Theo helped Ellis wire the medical bay so the locks could be controlled remotely.',
          'Ellis finds the receipt for the diamond door material. It was meant for Wayne all along.'
        ],
        reveal: 'Ellis realizes his building skill made the confinement possible. The group used his own work to hide Wayne from the rest of the dorm.'
      },
      {
        title: 'The Foundations',
        summary: 'Ellis digs into who gave the order and who paid for it. The Relentless Hunter, shaped like Juno, closes in.',
        clues: [
          'The construction order is dated two days before Wayne was taken.',
          'Bram approved the work. Sable approved the medical reason. Juno approved security.',
          'A note from Wayne asks Ellis to help him test a new kind of lock.',
          'Ellis finds the key Wayne built for him, still in its box.'
        ],
        reveal: 'Ellis learns the confinement was planned in advance. He was not tricked at the last minute; he was hired for it.'
      },
      {
        title: 'What He Built',
        summary: 'Ellis returns to the sealed room to take it apart. The Iron Brute, the hunter shaped like him, guards the door.',
        clues: [
          'The hidden room\'s door will only open from Ellis\'s master panel.',
          'Wayne\'s voice comes through the wall: "You built it well."',
          'The curse has grown along the walls like black veins.',
          'Ellis can tear the room down, but the memory will stay.'
        ],
        reveal: 'Ellis tears down the hidden room and admits his part. He tells the group he will rebuild the dorm with doors that only open from the inside.'
      }
    ]
  },
  ivo: {
    id: 'ivo', name: 'Ivo Renn', role: 'Scavenger', perk: 'Scrap piles give +25%',
    summary: 'Ivo gave Bram selected messages that made Wayne look guilty. Now The Hoarding Scavenger hunts him.',
    backstory: 'Ivo worked in procurement at Holloway. He saw the exile plan as a chance to gain and never asked if Wayne was guilty. The Hoarding Scavenger is a civilian reshaped to steal and grow stronger. The real Ivo is still human.',
    chapters: [
      {
        title: 'The Good Haul',
        summary: 'Ivo searches old storage and finds a crate marked for the medical bay. The Electrical Predator, shaped like Theo, hunts among the shelves.',
        clues: [
          'A storage crate holds leather straps, sedatives and a shock blanket.',
          'The order slip is signed by Ivo himself.',
          'Ivo remembers delivering the crate after midnight and being told to leave quickly.',
          'A second receipt shows he was paid double to forget the delivery.'
        ],
        reveal: 'Ivo supplied the restraints and sedatives used to confine Wayne. He knew the delivery was wrong because he was paid to stay quiet.'
      },
      {
        title: 'Restricted Stock',
        summary: 'Ivo enters the restricted supply room and finds a hidden stash. The Pursuit Monster, shaped like Nia, blocks every exit.',
        clues: [
          'Behind a loose wall panel Ivo finds Wayne\'s stolen tool bag.',
          'The bag holds a prototype lockpick Wayne built for the whole group.',
          'Ivo hid the bag to sell later, then forgot where he put it.',
          'A note in Wayne\'s hand reads: "For Ivo, so he stops breaking locks."'
        ],
        reveal: 'Ivo found Wayne\'s tools and hid them instead of returning them. One of the tools was a gift Wayne made for him.'
      },
      {
        title: 'The Missing Supplies',
        summary: 'Ivo traces the food, medicine and parts that vanished before the haunting. The Silent Stalker, shaped like Vera, watches from the dark.',
        clues: [
          'The medical bay received twice its normal share of food the week Wayne was held.',
          'Nia carried the extra meals to the sealed door.',
          'Ivo finds a meal tray with a note: "Wayne says thank you."',
          'The group kept Wayne alive in secret while telling everyone he had run away.'
        ],
        reveal: 'Ivo sees that the group kept Wayne fed and hidden while lying to the dorm. He helped by keeping the supply records off the books.'
      },
      {
        title: 'The Buyer',
        summary: 'Ivo learns who paid for his silence and what else they bought. The Evolving Mutant, shaped like Kestrel, adapts to every blow.',
        clues: [
          'Bram paid Ivo from a hidden account labelled "Dorm Security".',
          'The same account paid Ellis and bought Sable\'s new medical kit.',
          'Wayne\'s stolen inventions were sold through the same buyer.',
          'Ivo kept one stolen invention: a small device that still hums with curse energy.'
        ],
        reveal: 'Ivo confesses he sold Wayne\'s inventions and hid the evidence. The money funded the very room Wayne was trapped in.'
      },
      {
        title: 'The Carrier',
        summary: 'Ivo carries the proof back through the cursed halls. The Hoarding Scavenger, the hunter shaped like him, comes to take it.',
        clues: [
          'The cursed device in Ivo\'s pack points toward Wayne\'s last workshop.',
          'Monsters ignore Ivo while he carries Wayne\'s prototype.',
          'The workshop contains a list of everyone who took something from Wayne.',
          'Ivo\'s name is at the top, underlined twice.'
        ],
        reveal: 'Ivo returns everything he took from Wayne. He tells the group Wayne\'s hunt grew from every stolen piece of his life.'
      }
    ]
  },
  sable: {
    id: 'sable', name: 'Sable Okafor', role: 'Medic', perk: 'Heals 25% faster',
    summary: 'Sable signed Wayne into the medical bay and believed she was helping him. Now The Regenerating Abomination hunts her.',
    backstory: 'Sable was a medical systems researcher at Holloway. Bram told her Wayne needed help, so she joined what she thought was an intervention. The Regenerating Abomination is a civilian reshaped to heal its victims forever. The real Sable is still human.',
    chapters: [
      {
        title: 'The Admission',
        summary: 'Sable finds Wayne\'s medical chart with her own signature. The False Guardian, shaped like Jess, stands in the clinic door.',
        clues: [
          'Wayne\'s chart lists "danger to self and others" but no examination.',
          'Sable\'s signature is at the bottom, dated before Wayne was even brought in.',
          'A nurse\'s note says Wayne argued with Bram about the dorm\'s power system.',
          'Sable remembers Bram saying: "He will ruin everything. Quiet him."'
        ],
        reveal: 'Sable falsified Wayne\'s admission and prepared the sedative before he arrived. She knew the confinement was not medical care.'
      },
      {
        title: 'The Dosage',
        summary: 'Sable checks the medicine cabinet and finds the real doses. The Iron Brute, shaped like Ellis, tears through the ward.',
        clues: [
          'The sedative log shows doses strong enough to keep Wayne asleep for days.',
          'Sable\'s handwriting appears beside a note: "Increase if he resists."',
          'A broken vial still carries a trace of the curse.',
          'The curse began in Wayne\'s blood after the third dose.'
        ],
        reveal: 'Sable gave Wayne the drugs that kept him weak while HOLLOW mapped him. She saw his eyes open and told herself he was dreaming.'
      },
      {
        title: 'The Vitals',
        summary: 'Sable reviews the monitors and sees what she ignored. The Relentless Hunter, shaped like Juno, drives her deeper.',
        clues: [
          'Wayne\'s heart rate was normal. The machine was not in alarm.',
          'A hidden recording captures Sable saying: "He is not sick. He is just angry."',
          'Sable wrote "stable" on the chart while Wayne screamed behind the door.',
          'Theo\'s machines recorded a HOLLOW signal running through Wayne\'s neural interface.'
        ],
        reveal: 'Sable knew Wayne was healthy and still signed the papers that justified his imprisonment.'
      },
      {
        title: 'The Cure',
        summary: 'Sable searches for a way to help Wayne. The Armored Hunter, shaped like Tiff, guards the last supply room.',
        clues: [
          'The curse sample reacts to Wayne\'s own blood, not to Sable\'s medicine.',
          'Kestrel\'s journal says the curse needs a willing apology to weaken.',
          'Sable finds an antidote she made and hid, afraid to use it.',
          'The antidote works only if Wayne is still alive and still himself.'
        ],
        reveal: 'Sable admits she had a chance to help Wayne and hid the cure to protect herself. She finally gives it to the group.'
      },
      {
        title: 'The Oath',
        summary: 'Sable faces Wayne and speaks the truth about her care. The Regenerating Abomination, the hunter shaped like her, will not stop.',
        clues: [
          'The medical bay lights turn red as Sable steps inside.',
          'Wayne\'s old chart lies open on the bed, waiting for a final note.',
          'Sable writes: "Patient was never sick. I failed him."',
          'The curse recoils from the written confession.'
        ],
        reveal: 'Sable confesses to Wayne and the group. She vows to use her medicine to heal what she helped break.'
      }
    ]
  },
  juno: {
    id: 'juno', name: 'Juno Pike', role: 'Fighter', perk: '+30% melee damage',
    summary: 'Juno followed Bram\'s order to remove Wayne from the building. Now The Relentless Hunter hunts her.',
    backstory: 'Juno was a Holloway security officer. Bram used her belief in duty and told her Wayne was unpredictable. The Relentless Hunter is a civilian reshaped to corner and strike. The real Juno is still human.',
    chapters: [
      {
        title: 'The Guard Post',
        summary: 'Juno walks her old patrol route and finds the medical bay on it. The Iron Brute, shaped like Ellis, patrols the same hall.',
        clues: [
          'Juno\'s patrol sheet has the medical bay marked "special watch".',
          'Her own note says: "Do not let Wayne pass."',
          'A dent in the corridor wall matches Wayne\'s shoulder.',
          'Juno remembers Wayne asking her to step aside.'
        ],
        reveal: 'Juno guarded the medical bay door on the night Wayne was trapped. She blocked his escape and heard him call her a coward.'
      },
      {
        title: 'The Restraint',
        summary: 'Juno finds the broken strap and remembers the struggle. The Armored Hunter, shaped like Tiff, holds the gate.',
        clues: [
          'A torn leather strap is caught in the medical bay door hinge.',
          'Juno finds her own knuckle marks in the plaster.',
          'Wayne did not go quietly. He fought until Sable used the needle.',
          'Juno held his arms while he begged her to let go.'
        ],
        reveal: 'Juno held Wayne down. She was not protecting anyone in that moment; she was obeying Bram.'
      },
      {
        title: 'The Order',
        summary: 'Juno checks who gave the command and who backed her up. The Electrical Predator, shaped like Theo, kills the lights.',
        clues: [
          'A written guard order from Bram is pinned inside Juno\'s locker.',
          'The order says: "Detain Wayne. No witnesses."',
          'Juno\'s payment was doubled that week.',
          'Nia delivered the note to Juno in person.'
        ],
        reveal: 'Juno acted on Bram\'s direct order for extra pay. She knew the detention was secret and wrong.'
      },
      {
        title: 'The Fighter\'s Fear',
        summary: 'Juno admits she was afraid of what Wayne could expose. The Pursuit Monster, shaped like Nia, runs her down.',
        clues: [
          'Juno\'s old diary says she feared Wayne would report her to the dorm board.',
          'Wayne had caught Juno taking bribes from Ivo.',
          'Wayne promised to keep quiet if Juno stopped.',
          'Juno chose Bram\'s protection over Wayne\'s mercy.'
        ],
        reveal: 'Juno helped trap Wayne partly to hide her own crimes. Wayne had tried to help her, and she betrayed him.'
      },
      {
        title: 'The Open Hand',
        summary: 'Juno drops her weapon and faces Wayne, the man she helped cage. The Relentless Hunter, the hunter shaped like her, attacks.',
        clues: [
          'Juno\'s old bat is still leaning by the medical door.',
          'The curse does not strike when she drops it.',
          'A message scratched into the wall reads: "You could have let me go."',
          'Juno answers the wall: "I know."'
        ],
        reveal: 'Juno confesses to holding Wayne down. She swears never to use force for a leader again.'
      }
    ]
  },
  theo: {
    id: 'theo', name: 'Theo Marsh', role: 'Engineer', perk: 'Generators +20% power',
    summary: 'Theo helped find weak points in Wayne\'s code. Now The Electrical Predator hunts him.',
    backstory: 'Theo was a Holloway software engineer. He resented how easily Wayne solved what took him months, so he helped Bram build the technical case. The Electrical Predator is a civilian reshaped to move through machinery. The real Theo is still human.',
    chapters: [
      {
        title: 'The Apprentice',
        summary: 'Theo finds Wayne\'s old lesson notes mixed with his own. The Hoarding Scavenger, shaped like Ivo, steals his tools.',
        clues: [
          'Wayne taught Theo everything he knew about the dorm\'s power grid.',
          'Theo\'s first repaired generator still carries Wayne\'s signature.',
          'Wayne asked Theo to co-sign his newest invention.',
          'Instead, Theo copied the design and gave it to Bram.'
        ],
        reveal: 'Theo learned from Wayne, then stole his design. He knew how brilliant Wayne was, and that made him jealous.'
      },
      {
        title: 'The Lock System',
        summary: 'Theo traces the remote locks back to his own workshop. The Evolving Mutant, shaped like Kestrel, changes as he fights.',
        clues: [
          'The medical bay locks use Theo\'s control board.',
          'The board is wired to Wayne\'s stolen prototype.',
          'Theo added a remote shut-off so Wayne could never open the door.',
          'A test log shows Theo checking the lock while Wayne was still inside.'
        ],
        reveal: 'Theo built the lock system that held Wayne in the medical bay. He tested it while Wayne pounded on the other side.'
      },
      {
        title: 'The Stolen Work',
        summary: 'Theo finds where Wayne\'s inventions were sold and by whom. The Iron Brute, shaped like Ellis, blocks the workshop.',
        clues: [
          'Wayne\'s power cell design is now powering the whole dorm.',
          'The patent was filed under Theo\'s name.',
          'Ivo sold the physical prototypes while Theo sold the plans.',
          'Wayne received nothing for any of it.'
        ],
        reveal: 'Theo and Ivo sold Wayne\'s inventions and split the profit. Theo built his career on Wayne\'s mind.'
      },
      {
        title: 'The Signal',
        summary: 'Theo detects the signal moving through the wiring he installed. The Silent Stalker, shaped like Vera, waits behind the machines.',
        clues: [
          'The curse is using the dorm\'s power lines as a nervous system.',
          'Every generator Theo built carries a tiny piece of Wayne\'s code.',
          'Wayne\'s prototype can send one message through the lights.',
          'The lights spell: "I taught you better."'
        ],
        reveal: 'Theo sees that Wayne\'s stolen designs let the curse spread through the dorm. His theft made the curse stronger.'
      },
      {
        title: 'The Teacher',
        summary: 'Theo gives Wayne\'s work back and accepts what he did. The Electrical Predator, the hunter shaped like him, stands in his way.',
        clues: [
          'Theo returns the patent folder to Wayne\'s workshop.',
          'He signs a new note: "Designed by Wayne."',
          'The curse energy in the wiring slows and dims.',
          'Wayne\'s voice in the radio says: "Thank you, Theo."'
        ],
        reveal: 'Theo confesses he stole Wayne\'s genius and helped cage him. He gives the designs back and tells the group the full truth.'
      }
    ]
  },
  vera: {
    id: 'vera', name: 'Vera Lys', role: 'The Quiet One', perk: 'Footsteps 30% quieter',
    summary: 'Vera saw the case against Wayne was built on half truths. Now The Silent Stalker hunts her.',
    backstory: 'Vera worked in internal analytics at Holloway. She gave Bram details about Wayne anyway, because staying invisible felt safer. The Silent Stalker is a civilian reshaped to watch and hide. The real Vera is still human.',
    chapters: [
      {
        title: 'The Hiding Place',
        summary: 'Vera returns to the hidden room behind the medical bay. The Archive Stalker, shaped like Mara, searches the files with her.',
        clues: [
          'A small handprint in the dust shows Vera hid behind the observation glass.',
          'Vera\'s old blanket is still folded in the corner.',
          'She watched Wayne being strapped to the chair.',
          'She covered her mouth so no one would hear her cry.'
        ],
        reveal: 'Vera was present for the entire confinement. She hid and listened while Wayne begged for help.'
      },
      {
        title: 'The Recording',
        summary: 'Vera finds the voice recorder she hid under the floor. The Deceptive Mimic, shaped like Shawn, calls to her in a familiar voice.',
        clues: [
          'The recorder still works. It holds six hours of the medical bay.',
          'On the tape, Bram calls Wayne a threat and orders everyone to stay quiet.',
          'Sable sounds afraid. Juno sounds angry. Ellis says nothing.',
          'Wayne\'s voice grows weaker as the HOLLOW process runs.'
        ],
        reveal: 'Vera recorded the whole plot. She could have ended the confinement at any time by playing the tape.'
      },
      {
        title: 'The Watcher',
        summary: 'Vera follows fresh clues to see who knew she was there. The Pursuit Monster, shaped like Nia, cuts off her escape.',
        clues: [
          'Nia once looked straight at Vera\'s hiding spot and said nothing.',
          'Kestrel left a cup of water by the hidden door for Vera.',
          'The group suspected Vera was watching, but no one stopped her.',
          'Vera stayed hidden because she feared Bram would lock her away too.'
        ],
        reveal: 'Vera chose silence out of fear. Some of the group knew she was there and let her carry the secret alone.'
      },
      {
        title: 'The Weight of Silence',
        summary: 'Vera listens to the tape again and hears a promise. The Calculating Predator, shaped like Bram, sets a trap.',
        clues: [
          'At the end of the tape, Wayne whispers: "Vera, I know you are there."',
          'He does not sound angry. He sounds tired.',
          'Vera never answered him.',
          'The recorder clicks off on his promise to remember her kindness.'
        ],
        reveal: 'Wayne knew Vera was hiding and never exposed her. Her silence hurt him more than any other betrayal.'
      },
      {
        title: 'The Quiet Truth',
        summary: 'Vera plays the recording for everyone to hear. The Silent Stalker, the hunter shaped like her, listens from the dark.',
        clues: [
          'The tape\'s playback echoes through the cursed halls.',
          'Monsters stop and listen to Wayne\'s voice.',
          'Vera speaks aloud for the first time: "I was there."',
          'The curse shivers, but it does not attack.'
        ],
        reveal: 'Vera plays the recording and admits she witnessed everything. She finally uses her voice to tell Wayne\'s story.'
      }
    ]
  },
  bram: {
    id: 'bram', name: 'Bram Coyle', role: 'Leader', perk: 'Nearby survivors build faster',
    summary: 'Bram planned the exile and made the team believe it was their own choice. Now The Calculating Predator hunts him.',
    backstory: 'Bram was a Holloway team leader. He feared losing authority, so he built a quiet case against Wayne and staged the meeting that ended Wayne\'s old life. The Calculating Predator is a civilian reshaped into the smartest hunter. The real Bram is still human.',
    chapters: [
      {
        title: 'The Leader\'s Order',
        summary: 'Bram finds the signed order that started everything. The Electrical Predator, shaped like Theo, cuts the power to the council room.',
        clues: [
          'The order to detain Wayne is in Bram\'s handwriting.',
          'It lists Wayne as "unstable" with no evidence.',
          'Bram wrote the order two days before the confinement.',
          'He called the group together and told them Wayne was dangerous.'
        ],
        reveal: 'Bram planned Wayne\'s confinement in advance and lied to the group about the reason.'
      },
      {
        title: 'The Council',
        summary: 'Bram reviews the meeting notes from the night of the plan. The Pursuit Monster, shaped like Nia, guards the corridor.',
        clues: [
          'The meeting notes show Bram asking who would help him "handle Wayne".',
          'He promised everyone protection and a share of Wayne\'s inventions.',
          'When Sable hesitated, Bram said Wayne would hurt them first.',
          'Every survivor who helped was following Bram\'s lead.'
        ],
        reveal: 'Bram organized the whole conspiracy. He used fear and greed to pull the others in.'
      },
      {
        title: 'The Secret Account',
        summary: 'Bram follows the money from Wayne\'s inventions. The Silent Stalker, shaped like Vera, watches him open the account.',
        clues: [
          'A hidden account paid Ellis, Ivo and Theo for their silence.',
          'Bram\'s name is on every transfer.',
          'He bought the diamond door material with Wayne\'s stolen patents.',
          'Wayne has been draining that account from the inside.'
        ],
        reveal: 'Bram funded the confinement with the profits from Wayne\'s work. He turned Wayne\'s own genius into his cage.'
      },
      {
        title: 'The Cover Story',
        summary: 'Bram remembers the lie he told the whole dorm. The Evolving Mutant, shaped like Kestrel, breaks through the records room.',
        clues: [
          'Bram told everyone Wayne had abandoned the group.',
          'He forged a goodbye note in Wayne\'s name.',
          'Nia delivered the note to the dorm board.',
          'The lie held until the monsters began to appear.'
        ],
        reveal: 'Bram hid the truth from the entire dorm and made Wayne look like a coward. His lie kept the group safe and guilty.'
      },
      {
        title: 'The Fallen Leader',
        summary: 'Bram stands before the group and gives up his command. The Calculating Predator, the hunter shaped like him, arrives.',
        clues: [
          'Bram\'s leader badge is cracked down the middle.',
          'He places it on the table in front of everyone.',
          'The forged goodbye note burns in his hand.',
          'Wayne\'s voice says: "You were never the strongest. You were just the loudest."'
        ],
        reveal: 'Bram confesses he ordered the confinement and covered it up. He gives up his leadership and accepts the group\'s judgment.'
      }
    ]
  },
  nia: {
    id: 'nia', name: 'Nia Sol', role: 'Runner', perk: '+15% sprint speed',
    summary: 'Nia helped turn Bram\'s grudge into an official decision. Now The Pursuit Monster hunts her.',
    backstory: 'Nia worked in corporate strategy at Holloway. She saw Wayne as a threat to her career and shaped the story against him. The Pursuit Monster is a civilian reshaped to run fast and block every exit. The real Nia is still human.',
    chapters: [
      {
        title: 'The Messenger',
        summary: 'Nia finds the delivery list from the night of the confinement. The Relentless Hunter, shaped like Juno, follows her route.',
        clues: [
          'Nia\'s route sheet lists a delivery to the medical bay at midnight.',
          'She carried a sealed box of sedatives and a forged goodbye note.',
          'Nia delivered the note to the dorm board before Wayne was even locked in.',
          'She did not open the box. She did not ask what was inside.'
        ],
        reveal: 'Nia delivered the drugs and the forged note that hid Wayne\'s disappearance. She never asked what she was carrying.'
      },
      {
        title: 'The Back Halls',
        summary: 'Nia runs her old route and finds what she saw along the way. The Armored Hunter, shaped like Tiff, seals the service door.',
        clues: [
          'From the back hall, Nia saw Wayne dragged through the service door.',
          'She saw Vera hiding behind the observation room curtain.',
          'She could have warned Wayne. She ran faster instead.',
          'A scrap of Wayne\'s coat is caught on the service door.'
        ],
        reveal: 'Nia saw Wayne being taken and chose to keep running. She knew the group was lying from the very first night.'
      },
      {
        title: 'The Letters',
        summary: 'Nia finds unsent letters Wayne wrote to the group. The Regenerating Abomination, shaped like Sable, guards the mail room.',
        clues: [
          'Wayne wrote a letter to every survivor, asking them to talk.',
          'He wrote to Nia: "You are faster than all of us. Run to someone who can help."',
          'Nia hid the letters instead of delivering them.',
          'The letters were written before the confinement, when Wayne still trusted them.'
        ],
        reveal: 'Nia hid Wayne\'s letters because they proved he was peaceful. Her silence kept the group\'s lie alive.'
      },
      {
        title: 'The Escape Plan',
        summary: 'Nia discovers the route Wayne planned to escape. The False Guardian, shaped like Jess, blocks the far door.',
        clues: [
          'Wayne had mapped a secret route out of the medical bay through the service tunnels.',
          'The route needed one person to unlock the far door.',
          'Nia was the only one fast enough to reach it in time.',
          'Wayne left the route under Nia\'s door, hoping she would help.'
        ],
        reveal: 'Nia found Wayne\'s escape plan and ignored it. She was the one person who could have saved him.'
      },
      {
        title: 'The Last Run',
        summary: 'Nia runs the escape route Wayne drew and delivers his truth. The Pursuit Monster, the hunter shaped like her, chases her to the end.',
        clues: [
          'Every door on Wayne\'s route opens for Nia.',
          'She reaches the far door and finds Wayne\'s old scarf waiting.',
          'The curse follows her run but does not stop her.',
          'At the end of the route, Nia leaves the letters where everyone can read them.'
        ],
        reveal: 'Nia confesses she carried the lie and hid the escape plan. She delivers Wayne\'s letters at last and tells the group everything.'
      }
    ]
  },
  kestrel: {
    id: 'kestrel', name: 'Kestrel Vane', role: 'Researcher', perk: 'Research +25%',
    summary: 'Kestrel helped cut Wayne off from the HOLLOW Project. Now The Evolving Mutant hunts her.',
    backstory: 'Kestrel was Wayne\'s research partner at Holloway. Bram convinced her that Wayne was hiding results, so she helped isolate him. The Evolving Mutant is a civilian reshaped to change during a fight. The real Kestrel is still human.',
    chapters: [
      {
        title: 'The First Sample',
        summary: 'Kestrel examines the curse and finds it is not a disease. The Electrical Predator, shaped like Theo, turns the lab against her.',
        clues: [
          'The curse sample reacts to memory, not infection.',
          'It grows strongest near Wayne\'s stolen inventions.',
          'Kestrel\'s notes say: "This is a wound, not a sickness."',
          'Every survivor\'s name appears in the curse pattern.'
        ],
        reveal: 'Kestrel proves the curse was born from the group\'s betrayal. It is tied to every person who hurt Wayne.'
      },
      {
        title: 'The Medical Bay',
        summary: 'Kestrel reconstructs the night of the confinement. The Hoarding Scavenger, shaped like Ivo, steals her notes.',
        clues: [
          'Bram planned it. Ellis built the room. Sable drugged Wayne. Juno held him.',
          'Theo built the locks. Ivo supplied the restraints. Vera watched.',
          'Mara locked the corridor. Nia carried the lie. Bram forged the note.',
          'Kestrel herself wrote the report that called Wayne\'s work dangerous.'
        ],
        reveal: 'Kestrel names every role in the confinement. She also admits she wrote the false report that justified it.'
      },
      {
        title: 'The Man Who Survived',
        summary: 'Kestrel traces how Wayne survived the medical bay and who he is now. The Silent Stalker, shaped like Vera, listens from the lab shadows.',
        clues: [
          'Wayne did not die in the medical bay. His mind refused to break.',
          'HOLLOW linked Wayne to the building\'s systems to keep him alive.',
          'Wayne is still himself. His memories stayed whole.',
          'Wayne can still choose. He answers to no curse.'
        ],
        reveal: 'Kestrel learns Wayne is still himself. He is not a monster. He is a betrayed man with power, and he is hunting the people who caged him.'
      },
      {
        title: 'The Origin',
        summary: 'Kestrel finds the old ritual mark under the medical bay. The Deceptive Mimic, shaped like Shawn, copies Wayne\'s voice to draw her in.',
        clues: [
          'A circle of black salt lies beneath the medical bay floor.',
          'The circle was drawn to keep something in, not to summon it.',
          'Bram chose the room because of the mark and hid it from everyone.',
          'When Wayne was trapped on the mark, his pain woke it.'
        ],
        reveal: 'The haunting rose from an old binding mark Bram used to keep Wayne trapped. Bram\'s plan made Wayne the enemy he is now.'
      },
      {
        title: 'The Whole Truth',
        summary: 'Kestrel writes the final account and gives it to Wayne. The Evolving Mutant, the hunter shaped like her, changes to match her.',
        clues: [
          'Kestrel\'s final report names all ten survivors and their exact roles.',
          'She leaves a blank line for her own confession.',
          'Wayne reads the report in silence.',
          'The curse around them softens for the first time.'
        ],
        reveal: 'Kestrel reveals the full conspiracy and her own part in it. She gives Wayne the truth he was denied for so long.'
      }
    ]
  },
  wayne: {
    id: 'wayne', name: 'Wayne', role: 'The Cursed', perk: 'Cursed nodes · Convert NPCs · Guardian',
    summary: 'Wayne saw the truth about Holloway. Bram and the other ten locked him in the medical bay. Shawn, Tiff and Jess went against the others to protect Wayne and were locked in confinement: not killed, and not turned hollow. HOLLOW told Wayne to free them. Now they sneak around, claim their own rooms and bring him secrets while he hunts the ten with hunters made from innocent civilians. They never betrayed him.',
    backstory: 'Wayne was a systems architect who found falsified HOLLOW results. Bram staged a meeting and the ten locked Wayne in the medical bay. When Wayne tried to shut HOLLOW down, the system locked the doors and linked him to the building. Shawn, Tiff and Jess refused to join the plan and tried to protect him. They were locked in confinement, not killed and not turned hollow. HOLLOW told Wayne to free them. Wayne is still himself. He did not change his coworkers into monsters. He reshaped innocent civilians into hunters that look like each coworker to find them, because he can no longer tell guilt from resemblance. Wayne knows which monsters and zombies are his. The others do not.',
    isWayne: true,
    companions: {
      shawn: { name: 'Shawn', role: 'Broker', perk: 'Hires civilians for Wayne to convert; 2× resources and extra starting cash.' },
      tiff: { name: 'Tiff', role: 'Bruiser', perk: 'Still fights for Wayne: 2× damage from Wayne\'s attacks.' },
      jess: { name: 'Jess', role: 'Guardian', perk: 'Gives Wayne\'s cursed nodes her shield: Wayne and his nodes take no damage for 8s. Cooldown 45s.' }
    },
    nights: [
      { title: 'The First Breath', clue: 'Wayne wakes in the medical bay. One cursed node holds the power that keeps him alive. He claims a room and makes it his own.', reveal: 'Wayne remembers the needle in his arm. He remembers Bram\'s voice ordering it. Tonight he stops being a victim and becomes the enemy.' },
      { title: 'The First Hunt', clue: 'Two cursed nodes now split Wayne\'s life. Survivors have begun searching for them. HOLLOW tells Wayne to free Shawn, Tiff and Jess from confinement. Shawn sneaks out to claim rooms and send funds, and Tiff stands ready.', reveal: 'Wayne learns the ten split up to hunt him. Shawn, Tiff and Jess were locked in confinement for standing with him. They never betrayed him. He sends his first hunter after the ten.' },
      { title: 'The Medical Bay', clue: 'Three cursed nodes keep Wayne alive. Sable\'s sedative still burns in his memory. The survivors grow bolder.', reveal: 'Wayne remembers Sable saying he was not sick. The medical bay was never treatment. It was a cage.' },
      { title: 'The Locksmith', clue: 'Wayne\'s diamond door holds his claimed room. Tiff sneaks out of confinement, claims a room of her own and still fights for Wayne.', reveal: 'Wayne finds Ellis\'s hidden room and tears the lock panel from the wall. Ellis built a prison. Wayne turns it into a fortress. Tiff still fights at his side.' },
      { title: 'The Quiet Witness', clue: 'The survivors are desperate. Vera\'s recording is being passed among them. Wayne converts their scouts into monsters.', reveal: 'Wayne remembers Vera behind the glass. She watched and said nothing. Tonight her silence ends.' },
      { title: 'The Full Roster', clue: 'Every hunter from Wayne\'s roster now walks the halls beside him. Shawn, Tiff and Jess claim their own rooms to get him secrets. The final hunt begins.', reveal: 'Wayne sees the ten assembled against him. For the first time, he is not alone. Shawn, Tiff and Jess stand with him. They were never turned hollow. Wayne knows which monsters and zombies are his. The ten do not.' },
      { title: 'The Alert', clue: 'Surviving the night has made Wayne\'s remaining nodes harder to reach. His cursed sentinels guard them.', reveal: 'The group realizes Wayne learns from every attack. Each night he survives, his nodes grow better protected.' },
      { title: 'The Broker\'s Plan', clue: 'Shawn\'s funding keeps Wayne\'s defenses strong. He hires civilians to bring in so Wayne can convert them. The survivors try to cut off his supplies.', reveal: 'Shawn admits he never betrayed Wayne. He hires civilians to come into the hall so Wayne can convert them, and he claims his own rooms to get Wayne secrets. He does not ask forgiveness. He asks where to send the next shipment.' },
      { title: 'The Guardian\'s Vow', clue: 'Jess raises her Guardian shield over Wayne and his cursed nodes. The survivors cannot break through while it lasts.', reveal: 'Jess tells Wayne she was locked in confinement for standing with him and was never turned hollow. She gives his nodes her shield. She will not let the curse take him while she can still stand.' },
      { title: 'The Last Night', clue: 'All zombies, mini-monsters and monster bosses return for the final assault. Wayne must defend his nodes, his rooms and his life.', reveal: 'Wayne stands over the broken circle where his old life ended. He names the ten who betrayed him, and the three who never did. The curse is his now, not theirs.' }
    ]
  }
};
