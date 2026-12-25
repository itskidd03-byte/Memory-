/**
 * Tutorial.js — short first-run checklists for survivor and monster play.
 * It reacts to real actions instead of blocking the game with a long modal.
 */
const SURVIVOR_STEPS = [
  { id: 'claim', text: 'Walk into an empty bedroom and press USE to claim it.' },
  { id: 'build', text: 'Press BUILD, choose a Bed and tap a glowing slot.' },
  { id: 'sleep', text: 'Stand at the bed and press USE to sleep for cash.' },
  { id: 'defend', text: 'Buy a barricade or turret before the night timer ends.' },
  { id: 'survive', text: 'Survive the first night. Repair your door with USE or the REPAIR action in the action wheel.' }
];

const MONSTER_STEPS = [
  { id: 'door', text: 'Find a bedroom and break its door with ATK.' },
  { id: 'ability', text: 'Use an ability from the action wheel or with keys 1–0.' },
  { id: 'kill', text: 'Attack a survivor until they fall.' },
  { id: 'evolve', text: 'Open EVOLVE (M) and spend blood on a mutation. Doors and equipment give blood; survivors give a lot more. Chains can be upgraded again and again.' }
];

const TITLES = { survivor: 'FIRST NIGHT', monster: 'FIRST HUNT' };

export class Tutorial {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.kind = 'survivor';
    this.steps = SURVIVOR_STEPS;
    this.done = new Set();
  }

  start(kind = 'survivor') {
    const save = this.game.save.data;
    if (kind === 'monster' ? save.monsterGuideDone : save.tutorialDone) return;
    this.kind = kind;
    this.steps = kind === 'monster' ? MONSTER_STEPS : SURVIVOR_STEPS;
    this.active = true;
    this.done.clear();
    this.game.ui.showTutorial(this.view(), this.title());
    this.game.audio.play('click');
  }

  /** Title text for the guide panel (UI adds the step count). */
  title() {
    return TITLES[this.kind];
  }

  /** Id of the next unfinished guide step, or null. */
  nextStep() {
    return this.steps.find((s) => !this.done.has(s.id))?.id || null;
  }

  view() {
    return this.steps.map((s) => ({ ...s, done: this.done.has(s.id) }));
  }

  /** Short line for the HUD hint area: what to do next in the active guide. */
  hint() {
    if (!this.active) return null;
    const next = this.steps.find((s) => !this.done.has(s.id));
    if (!next) return null;
    const g = this.game;
    if (this.kind === 'survivor') {
      if (next.id === 'claim') return 'Find a bedroom door, walk inside, then press USE to claim it';
      if (next.id === 'build') return g.playerRoom ? 'Open BUILD (B) and choose a Bed' : 'Claim a bedroom first';
      if (next.id === 'sleep') return 'Stand at the bed and press USE to sleep for cash';
      if (next.id === 'defend') return 'Open BUILD (B). Buy a turret or barricade before the night comes.';
      if (next.id === 'survive') return 'Hold your door until dawn. Repair it with USE or REPAIR.';
    } else {
      if (next.id === 'door') return 'Find a room door and break it with ATK';
      if (next.id === 'ability') return 'Use a monster ability from the action wheel or with keys 1–0';
      if (next.id === 'kill') return 'Attack a survivor until they fall';
      if (next.id === 'evolve') return 'Break doors and gear for blood, then press EVOLVE (M) to buy a mutation';
    }
    return null;
  }

  /** True while the very first run waits for the player to get a bedroom. */
  holdPrep() {
    return this.active && this.kind === 'survivor' && this.game.night === 1 && this.game.phase === 'prep' && this.game.time < 10 && !this.game.playerRoom;
  }

  /** Mark a step done from a real player action. */
  event(id) {
    if (!this.active) return;
    if (!this.steps.some((s) => s.id === id)) return;
    if (this.done.has(id)) return;
    this.done.add(id);
    this.game.ui.showTutorial(this.view(), this.title());
    const allDone = this.steps.every((s) => this.done.has(s.id));
    if ((this.kind === 'survivor' && id === 'survive') || allDone) { this.finish(); return; }
    // Checkpoint: say the step is done and what comes next.
    const next = this.hint();
    if (next) this.game.ui.toast?.(`Guide ${this.done.size}/${this.steps.length} done. ${next}`, 'good');
  }

  finish() {
    if (!this.active) return;
    this.active = false;
    this.game.ui.hideGoalMarker?.();
    const save = this.game.save;
    if (this.kind === 'monster') save.data.monsterGuideDone = true;
    else save.data.tutorialDone = true;
    save.save();
    this.game.ui.hideTutorial();
    this.game.ui.toast(this.kind === 'monster' ? 'Monster guide complete. Hunt well.' : 'Tutorial complete. Good luck.', 'good');
  }

  skip() {
    if (!this.active) return;
    this.finish();
  }

  stop() {
    this.active = false;
    this.game.ui?.hideTutorial();
    this.game.ui?.hideGoalMarker?.();
  }
}
