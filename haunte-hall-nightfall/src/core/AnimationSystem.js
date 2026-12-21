/**
 * AnimationSystem.js — character animation state machine for Haunted Halls.
 *
 * Every survivor, companion and Chapter 6 NPC plays through one animator.
 * It is plain logic (no renderer), so Node tests can import it directly.
 *
 * A state picks a base GLB clip (idle / walk / run / grasp), a procedural
 * pose (bone offsets in degrees, see POSES) and rig offsets (crouch, crawl,
 * lie down). GLBCharacter turns those tables into blended bone rotations.
 *
 * Bone axis notes for this rig (24 joints, y up, facing +z, +x is the
 * character's left):
 *   arms / legs hang along local +Y; negative X raises a limb forward,
 *   positive X sends it back. Forearm negative X bends the elbow forward.
 *   Shin positive X bends the knee back. Spine positive X leans forward.
 *   LeftArm negative Z lifts sideways, RightArm positive Z lifts sideways.
 */

/** Pose offsets in degrees: [x, y, z] per bone. */
export const POSES = {
  aim: { RightArm: [-80, 0, 6], RightForeArm: [-10, 0, 0], LeftArm: [-64, -18, 0], LeftForeArm: [-42, 0, 0], Spine01: [-3, 0, 0] },
  aim_pistol: { RightArm: [-84, 0, 4], RightForeArm: [-5, 0, 0], LeftArm: [-72, -26, 0], LeftForeArm: [-52, 0, 0] },
  aim_rifle: { RightArm: [-72, 0, 9], RightForeArm: [-26, 0, 0], LeftArm: [-68, -24, 0], LeftForeArm: [-34, 0, 0], Spine01: [5, 0, 0], Head: [4, 0, 0] },
  aim_shotgun: { RightArm: [-68, 0, 10], RightForeArm: [-30, 0, 0], LeftArm: [-66, -24, 0], LeftForeArm: [-34, 0, 0], Spine01: [8, 0, 0] },
  recoil: { RightArm: [-94, 0, 4], RightForeArm: [-24, 0, 0], LeftArm: [-76, -26, 0], LeftForeArm: [-58, 0, 0], Spine01: [-10, 0, 0], Head: [-6, 0, 0] },
  hip_fire: { RightArm: [-60, 0, 8], RightForeArm: [-18, 0, 0], LeftArm: [-48, -14, 0], LeftForeArm: [-55, 0, 0], Spine01: [6, 0, 0] },
  reload: { RightArm: [-34, 0, 12], RightForeArm: [-98, 0, 0], LeftArm: [-56, -16, 0], LeftForeArm: [-72, 0, 0], Spine01: [8, 0, 0], Head: [20, 0, 0] },
  swing_up: { RightArm: [-152, 0, 12], RightForeArm: [-28, 0, 0], LeftArm: [-34, -14, 0], LeftForeArm: [-42, 0, 0], Spine01: [-6, -10, 0] },
  swing_hit: { RightArm: [-72, 0, 6], RightForeArm: [-8, 0, 0], LeftArm: [-20, -12, 0], LeftForeArm: [-46, 0, 0], Spine01: [14, 12, 0] },
  swing_heavy: { RightArm: [-130, 0, 18], RightForeArm: [-60, 0, 0], LeftArm: [-60, -20, 0], LeftForeArm: [-70, 0, 0], Spine01: [-8, -16, 0] },
  swing_fast: { RightArm: [-96, 0, 4], RightForeArm: [-14, 0, 0], LeftArm: [-28, -10, 0], LeftForeArm: [-50, 0, 0], Spine01: [8, 10, 0] },
  block: { LeftArm: [-52, -22, 0], LeftForeArm: [-104, 0, 0], RightArm: [-54, 22, 0], RightForeArm: [-102, 0, 0], Spine01: [6, 0, 0], Head: [8, 0, 0] },
  punch: { RightArm: [-90, 0, 0], RightForeArm: [-4, 0, 0], LeftArm: [-26, -10, 0], LeftForeArm: [-102, 0, 0], Spine01: [6, 10, 0] },
  kick: { RightUpLeg: [-74, 0, 0], RightLeg: [18, 0, 0], LeftUpLeg: [10, 0, 0], LeftLeg: [8, 0, 0], Spine01: [-8, 0, 0], LeftArm: [-30, -18, 0], RightArm: [20, 14, 0] },
  grapple: { LeftArm: [-82, -10, 0], LeftForeArm: [-24, 0, 0], RightArm: [-82, 10, 0], RightForeArm: [-24, 0, 0], Spine01: [12, 0, 0] },
  grabbed: { LeftArm: [-104, 0, 28], RightArm: [-104, 0, -28], LeftForeArm: [-20, 0, 0], RightForeArm: [-20, 0, 0], Spine01: [-12, 0, 0], Head: [-8, 0, 0] },
  break_free: { LeftArm: [-70, 0, 42], RightArm: [-70, 0, -42], LeftForeArm: [-46, 0, 0], RightForeArm: [-46, 0, 0], Spine01: [10, 16, 0] },
  hold_arm: { LeftArm: [-52, -46, 0], LeftForeArm: [-62, 0, 0], RightArm: [-14, 10, 0], RightForeArm: [-58, 0, 0], Spine01: [12, 0, 0], Head: [20, 12, 0] },
  hold_leg: { Spine01: [36, 0, 0], LeftUpLeg: [-62, 0, 0], LeftLeg: [72, 0, 0], LeftArm: [-46, -20, 0], LeftForeArm: [-32, 0, 0], RightArm: [-46, 20, 0], RightForeArm: [-32, 0, 0], Head: [12, 0, 0] },
  cower: { Spine01: [26, 0, 0], neck: [14, 0, 0], Head: [16, 0, 0], LeftArm: [-122, -26, 0], LeftForeArm: [-108, 0, 0], RightArm: [-122, 26, 0], RightForeArm: [-108, 0, 0] },
  shield_face: { LeftArm: [-130, -30, 0], LeftForeArm: [-96, 0, 0], RightArm: [-130, 30, 0], RightForeArm: [-96, 0, 0], Spine01: [16, 0, 0], Head: [12, 0, 0] },
  plead: { LeftArm: [-72, -30, 0], LeftForeArm: [-82, 0, 0], RightArm: [-72, 30, 0], RightForeArm: [-82, 0, 0], Spine01: [12, 0, 0], Head: [-8, 0, 0] },
  talk: { RightArm: [-32, 16, 0], RightForeArm: [-86, 0, 0], LeftArm: [-10, -8, 0], LeftForeArm: [-28, 0, 0], Head: [0, 8, 0] },
  argue: { LeftArm: [-42, -16, 0], LeftForeArm: [-70, 0, 0], RightArm: [-56, 16, 0], RightForeArm: [-64, 0, 0], Spine01: [8, 0, 0] },
  threaten: { RightArm: [-86, 0, 0], RightForeArm: [-6, 0, 0], LeftArm: [10, -6, 0], LeftForeArm: [-30, 0, 0], Spine01: [8, 0, 0], Head: [-4, 0, 0] },
  cry: { LeftArm: [-96, -30, 0], LeftForeArm: [-124, 0, 0], RightArm: [-96, 30, 0], RightForeArm: [-124, 0, 0], Spine01: [22, 0, 0], Head: [22, 0, 0] },
  laugh: { Spine01: [-10, 0, 0], Head: [-10, 0, 0], LeftArm: [-36, -20, 0], LeftForeArm: [-96, 0, 0], RightArm: [-36, 20, 0], RightForeArm: [-96, 0, 0] },
  fear: { LeftArm: [-56, -16, 0], LeftForeArm: [-86, 0, 0], RightArm: [-56, 16, 0], RightForeArm: [-86, 0, 0], Spine01: [-6, 0, 0], Head: [-6, 0, 0] },
  anger: { Spine01: [12, 0, 0], Head: [-12, 0, 0], LeftArm: [-20, -18, 0], LeftForeArm: [-56, 0, 0], RightArm: [-20, 18, 0], RightForeArm: [-56, 0, 0] },
  exhausted: { Spine01: [42, 0, 0], Spine: [18, 0, 0], Head: [15, 0, 0], LeftArm: [-36, -10, 0], LeftForeArm: [-16, 0, 0], RightArm: [-36, 10, 0], RightForeArm: [-16, 0, 0] },
  read: { LeftArm: [-50, -28, 0], LeftForeArm: [-96, 0, 0], RightArm: [-50, 28, 0], RightForeArm: [-96, 0, 0], Head: [22, 0, 0], Spine01: [8, 0, 0] },
  examine: { RightArm: [-62, 20, 0], RightForeArm: [-96, 0, 0], LeftArm: [-26, -10, 0], LeftForeArm: [-42, 0, 0], Head: [10, 12, 0] },
  sit: { LeftUpLeg: [-88, 0, 0], LeftLeg: [88, 0, 0], RightUpLeg: [-88, 0, 0], RightLeg: [88, 0, 0], Spine01: [8, 0, 0] },
  sit_read: { LeftUpLeg: [-88, 0, 0], LeftLeg: [88, 0, 0], RightUpLeg: [-88, 0, 0], RightLeg: [88, 0, 0], LeftArm: [-52, -28, 0], LeftForeArm: [-96, 0, 0], RightArm: [-52, 28, 0], RightForeArm: [-96, 0, 0], Spine01: [14, 0, 0], Head: [24, 0, 0] },
  sit_up: { LeftUpLeg: [-70, 0, 0], LeftLeg: [80, 0, 0], RightUpLeg: [-70, 0, 0], RightLeg: [80, 0, 0], Spine01: [14, 0, 0], LeftArm: [-46, -22, 0], LeftForeArm: [-30, 0, 0], RightArm: [-46, 22, 0], RightForeArm: [-30, 0, 0], Head: [8, 0, 0] },
  interact: { RightArm: [-56, 10, 0], RightForeArm: [-20, 0, 0], Spine01: [18, 0, 0], LeftArm: [-16, -10, 0], LeftForeArm: [-36, 0, 0] },
  work: { LeftArm: [-42, -12, 0], LeftForeArm: [-38, 0, 0], RightArm: [-68, 10, 0], RightForeArm: [-56, 0, 0], Spine01: [20, 0, 0], Head: [14, 0, 0] },
  search: { Spine01: [40, 0, 0], LeftArm: [-30, -15, 0], LeftForeArm: [-30, 0, 0], RightArm: [-30, 15, 0], RightForeArm: [-30, 0, 0], Head: [10, 0, 0] },
  crouch: { Spine01: [18, 0, 0], LeftUpLeg: [-38, 0, 0], LeftLeg: [56, 0, 0], RightUpLeg: [-38, 0, 0], RightLeg: [56, 0, 0], LeftArm: [-22, -10, 0], LeftForeArm: [-40, 0, 0], RightArm: [-22, 10, 0], RightForeArm: [-40, 0, 0] },
  crawl: { LeftArm: [-112, -10, 0], LeftForeArm: [-12, 0, 0], RightArm: [-112, 10, 0], RightForeArm: [-12, 0, 0], LeftUpLeg: [-8, 0, 0], LeftLeg: [12, 0, 0], RightUpLeg: [6, 0, 0], RightLeg: [20, 0, 0], Spine01: [-16, 0, 0], Head: [-36, 0, 0] },
  downed: { LeftArm: [-72, -26, 0], LeftForeArm: [-72, 0, 0], RightArm: [-32, 20, 0], RightForeArm: [-42, 0, 0], Head: [-10, 0, 0] },
  hold_face: { LeftArm: [-96, -30, 0], LeftForeArm: [-120, 0, 0], RightArm: [-96, 30, 0], RightForeArm: [-120, 0, 0], Spine01: [24, 0, 0], Head: [22, 0, 0] },
  drag: { LeftArm: [30, -12, 0], LeftForeArm: [-32, 0, 0], RightArm: [30, 12, 0], RightForeArm: [-32, 0, 0], Spine: [12, 0, 0], Spine01: [6, 0, 0], Head: [-4, 0, 0] },
  dragged: { LeftArm: [-132, -14, 0], LeftForeArm: [-14, 0, 0], RightArm: [-132, 14, 0], RightForeArm: [-14, 0, 0], Spine01: [-14, 0, 0], Head: [-12, 0, 0] },
  struggle_drag: { LeftArm: [-96, -20, 0], LeftForeArm: [-70, 0, 0], RightArm: [-96, 20, 0], RightForeArm: [-70, 0, 0], Spine01: [10, 0, 0], Head: [6, 0, 0] },
  strapped: { LeftArm: [-10, 0, -78], RightArm: [-10, 0, 78], LeftForeArm: [-8, 0, 0], RightForeArm: [-8, 0, 0], LeftUpLeg: [-6, 0, -10], RightUpLeg: [-6, 0, 10], Head: [-8, 0, 0] },
  carry: { LeftArm: [-150, -10, 0], LeftForeArm: [-50, 0, 0], RightArm: [22, 15, 0], RightForeArm: [-32, 0, 0], Spine01: [10, 0, -6] },
  restrain: { LeftArm: [-76, -15, 0], LeftForeArm: [-40, 0, 0], RightArm: [-76, 15, 0], RightForeArm: [-40, 0, 0], Spine01: [18, 0, 0] },
  operate: { LeftArm: [-60, -15, 0], LeftForeArm: [-36, 0, 0], RightArm: [-60, 15, 0], RightForeArm: [-36, 0, 0], Head: [10, 0, 0] },
  table_activate: { LeftArm: [-72, -15, 0], LeftForeArm: [-36, 0, 0], RightArm: [-72, 15, 0], RightForeArm: [-36, 0, 0], Spine01: [12, 0, 0], Head: [15, 0, 0] },
  transform: { LeftArm: [-30, 0, -46], RightArm: [-30, 0, 46], LeftForeArm: [-12, 0, 0], RightForeArm: [-12, 0, 0], Spine: [-18, 0, 0], Head: [-24, 0, 0] },
  jump: { LeftUpLeg: [-42, 0, 0], LeftLeg: [64, 0, 0], RightUpLeg: [-24, 0, 0], RightLeg: [48, 0, 0], LeftArm: [-40, 0, -18], RightArm: [-40, 0, 18], Spine01: [6, 0, 0] },
  land: { LeftUpLeg: [-44, 0, 0], LeftLeg: [66, 0, 0], RightUpLeg: [-44, 0, 0], RightLeg: [66, 0, 0], Spine01: [22, 0, 0], LeftArm: [-30, -14, 0], RightArm: [-30, 14, 0] },
  breach: { Spine01: [26, 12, 0], LeftArm: [-70, -30, 0], LeftForeArm: [-100, 0, 0], RightArm: [-70, 30, 0], RightForeArm: [-100, 0, 0], LeftUpLeg: [-30, 0, 0], LeftLeg: [36, 0, 0] },
  stumble: { Spine01: [24, -8, 0], LeftArm: [-58, -22, 0], LeftForeArm: [-40, 0, 0], RightArm: [-40, 22, 0], LeftUpLeg: [-34, 0, 0], LeftLeg: [44, 0, 0], Head: [8, 0, 0] },
  crouch_drag: { LeftArm: [22, -12, 0], LeftForeArm: [-34, 0, 0], RightArm: [22, 12, 0], RightForeArm: [-34, 0, 0], Spine: [16, 0, 0], LeftUpLeg: [-20, 0, 0], LeftLeg: [34, 0, 0], RightUpLeg: [-20, 0, 0], RightLeg: [34, 0, 0] }
};

/** Direction table for hit reactions. Angle is relative to the character's facing. */
export const HIT_PARTS = ['torso', 'arm', 'leg', 'shoulder'];

export const ANIM_PRIORITY = { locomotion: 0, action: 1, reaction: 2, downed: 3, death: 4, cinematic: 5 };

/**
 * State table. Fields:
 *   clip     base GLB clip (idle / walk / run / grasp / null)
 *   loop     true = loops, false = one-shot that ends after dur seconds
 *   dur      one-shot length in seconds
 *   prio     priority (see ANIM_PRIORITY). A one-shot blocks lower priorities.
 *   pose     key in POSES, or null
 *   rig      whole-body offsets: x/y/z radians, py/pz metres (rig relative to the feet)
 *   step     metres per footstep (footstep events), 0 = silent
 *   events   one-shot events: [{ at: 0..1, name }]. Loops use step for footsteps.
 *   upper    true = may run as an upper-body overlay during locomotion
 *   speedMult optional movement multiplier the gameplay code can read
 *   wobble   subtle sway added to the pose weight (pain, limp, fear)
 *   flags    tags for gameplay (injured, crawl, downed, death, drag, cinematics)
 */
export const ANIM_STATES = {
  /* ------------------------------ movement ------------------------------ */
  idle: { clip: 'idle', pose: null, prio: 0 },
  idle_injured: { clip: 'idle', pose: 'hold_arm', rig: { x: 0.1 }, prio: 0, flags: ['injured'], wobble: true },
  walk_slow: { clip: 'walk', step: 1.0, speedMult: 0.55, prio: 0 },
  walk: { clip: 'walk', step: 1.25, speedMult: 0.75, prio: 0 },
  walk_fast: { clip: 'walk', step: 1.45, rate: 1.25, speedMult: 1.0, prio: 0 },
  run: { clip: 'run', step: 1.85, rate: 1.05, speedMult: 1.35, prio: 0 },
  sprint: { clip: 'run', step: 2.1, rate: 1.28, speedMult: 1.6, prio: 0 },
  limp: { clip: 'walk', pose: 'stumble', rig: { x: 0.08, z: 0.07 }, step: 0.95, speedMult: 0.5, prio: 0, flags: ['injured'], wobble: true },
  injured_run: { clip: 'run', pose: 'hold_arm', rig: { x: 0.12, z: 0.09 }, step: 1.35, rate: 1.0, speedMult: 1.1, prio: 0, flags: ['injured'], wobble: true },
  backpedal: { clip: 'walk', rate: -1.0, step: 1.05, speedMult: 0.6, prio: 0 },
  crouch_idle: { clip: 'idle', pose: 'crouch', rig: { py: -0.38 }, prio: 0, flags: ['crouch'] },
  sneak: { clip: 'walk', pose: 'crouch', rig: { py: -0.38 }, step: 0.9, rate: 0.9, speedMult: 0.55, prio: 0, flags: ['crouch'] },
  hide: { clip: 'idle', pose: 'cower', rig: { x: 0.45, y: -0.6 }, prio: 1 },
  jump: { clip: 'idle', pose: 'jump', rig: { py: 0.35 }, loop: false, dur: 0.55, prio: 1, events: [{ at: 0.05, name: 'jump' }] },
  fall: { clip: 'idle', pose: 'jump', rig: { x: -0.1 }, prio: 1 },
  land: { clip: 'idle', pose: 'land', rig: { py: -0.25 }, loop: false, dur: 0.35, prio: 1, events: [{ at: 0.08, name: 'land' }] },
  get_up: { clip: 'idle', pose: 'sit_up', rig: { py: -0.2 }, loop: false, dur: 0.8, prio: 2 },
  crawl: { clip: null, pose: 'crawl', rig: { x: 1.32, py: -0.72, pz: -0.66 }, step: 0.75, speedMult: 0.32, prio: 1, flags: ['crawl'] },
  crawl_injured: { clip: null, pose: 'crawl', rig: { x: 1.32, py: -0.72, pz: -0.66 }, step: 0.6, speedMult: 0.26, prio: 1, flags: ['crawl', 'injured'], wobble: true },
  crawl_away: { clip: null, pose: 'crawl', rig: { x: 1.32, py: -0.72, pz: -0.66 }, step: 0.85, speedMult: 0.4, prio: 1, flags: ['crawl'] },
  stumble: { clip: 'walk', pose: 'stumble', rig: { x: 0.12, z: 0.08 }, loop: false, dur: 0.7, prio: 1, events: [{ at: 0.35, name: 'stumble' }] },
  slide_cover: { clip: 'walk', pose: 'crouch', rig: { py: -0.38 }, loop: false, dur: 0.6, prio: 1, flags: ['crouch'] },

  /* ------------------------------- combat ------------------------------- */
  draw: { clip: 'idle', pose: 'aim', loop: false, dur: 0.4, prio: 1, upper: true },
  aim: { pose: 'aim', upper: true, prio: 1 },
  aim_pistol: { pose: 'aim_pistol', upper: true, prio: 1 },
  aim_rifle: { pose: 'aim_rifle', upper: true, prio: 1 },
  aim_shotgun: { pose: 'aim_shotgun', upper: true, prio: 1 },
  fire_pistol: { pose: 'recoil', loop: false, dur: 0.22, prio: 1, upper: true, events: [{ at: 0.05, name: 'fire' }] },
  fire_rifle: { pose: 'recoil', loop: false, dur: 0.18, prio: 1, upper: true, events: [{ at: 0.05, name: 'fire' }] },
  fire_shotgun: { pose: 'aim_shotgun', loop: false, dur: 0.34, prio: 1, upper: true, events: [{ at: 0.05, name: 'fire' }] },
  fire_hip: { pose: 'hip_fire', loop: false, dur: 0.22, prio: 1, upper: true, events: [{ at: 0.05, name: 'fire' }] },
  fire_precision: { pose: 'aim_rifle', loop: false, dur: 0.32, prio: 1, upper: true, events: [{ at: 0.12, name: 'fire' }] },
  fire_injured: { pose: 'recoil', loop: false, dur: 0.28, prio: 1, upper: true, events: [{ at: 0.05, name: 'fire' }] },
  recoil: { pose: 'recoil', loop: false, dur: 0.25, prio: 1, upper: true },
  reload: { pose: 'reload', loop: false, dur: 1.4, prio: 1, upper: true, events: [{ at: 0.85, name: 'reload' }] },
  reload_pressure: { pose: 'reload', loop: false, dur: 0.95, prio: 1, upper: true, events: [{ at: 0.55, name: 'reload' }] },
  swing_light: { pose: 'swing_hit', loop: false, dur: 0.42, prio: 1, events: [{ at: 0.16, name: 'swing' }, { at: 0.42, name: 'impact' }] },
  swing_fast: { pose: 'swing_fast', loop: false, dur: 0.3, prio: 1, events: [{ at: 0.12, name: 'swing' }, { at: 0.3, name: 'impact' }] },
  swing_heavy: { pose: 'swing_heavy', loop: false, dur: 0.7, prio: 1, events: [{ at: 0.3, name: 'swing' }, { at: 0.5, name: 'impact' }] },
  melee_block: { pose: 'block', upper: true, prio: 1 },
  melee_impact: { pose: 'swing_hit', loop: false, dur: 0.25, prio: 1, upper: true, events: [{ at: 0.05, name: 'impact' }] },
  melee_recover: { pose: 'swing_hit', loop: false, dur: 0.35, prio: 1, upper: true },
  punch: { pose: 'punch', loop: false, dur: 0.35, prio: 1, events: [{ at: 0.12, name: 'swing' }, { at: 0.2, name: 'impact' }] },
  kick: { pose: 'kick', loop: false, dur: 0.45, prio: 1, events: [{ at: 0.16, name: 'swing' }, { at: 0.24, name: 'impact' }] },
  grapple: { pose: 'grapple', loop: false, dur: 0.6, prio: 1, upper: true },
  enemy_grab: { pose: 'grabbed', loop: false, dur: 0.6, prio: 2 },
  break_free: { pose: 'break_free', loop: false, dur: 0.55, prio: 2 },
  stagger_enemy: { pose: 'punch', loop: false, dur: 0.3, prio: 1, upper: true, events: [{ at: 0.12, name: 'impact' }] },
  execute: { pose: 'swing_heavy', loop: false, dur: 1.0, prio: 2, events: [{ at: 0.35, name: 'swing' }, { at: 0.55, name: 'impact' }] },

  /* ------------------------------- damage ------------------------------- */
  hit_torso: { pose: null, loop: false, dur: 0.38, prio: 2, flags: ['hit'] },
  hit_arm: { pose: 'hold_arm', loop: false, dur: 0.5, prio: 2, flags: ['hit'] },
  hit_leg: { pose: 'hold_leg', loop: false, dur: 0.55, prio: 2, flags: ['hit'] },
  hit_shoulder: { pose: 'hold_arm', loop: false, dur: 0.45, prio: 2, flags: ['hit'] },
  hit_back: { pose: 'stumble', loop: false, dur: 0.45, prio: 2, flags: ['hit'] },
  hit_explosive: { pose: 'stumble', loop: false, dur: 0.7, prio: 2, flags: ['hit'] },
  knockback: { pose: 'grabbed', loop: false, dur: 0.9, prio: 3, flags: ['hit'] },
  explosion_fall: { pose: 'jump', loop: false, dur: 1.1, prio: 3, flags: ['hit'] },
  stagger: { pose: 'stumble', loop: false, dur: 0.5, prio: 2, flags: ['hit'] },
  pain: { pose: 'hold_arm', loop: false, dur: 0.4, prio: 2, upper: true, flags: ['hit'] },
  hold_limb: { pose: 'hold_arm', prio: 1, upper: true, flags: ['injured'], wobble: true },
  collapse: { pose: 'sit_up', rig: { x: -0.3, py: -0.4 }, loop: false, dur: 0.8, prio: 3 },
  downed: { clip: 'idle', pose: 'downed', rig: { x: -1.2, py: -0.55 }, prio: 3, flags: ['downed'] },
  crawl_downed: { clip: null, pose: 'crawl', rig: { x: 1.25, py: -0.74, pz: -0.66 }, step: 0.6, speedMult: 0.25, prio: 3, flags: ['crawl', 'downed'] },
  death: { clip: 'idle', pose: null, prio: 4, flags: ['death'] },
  respawn: { clip: 'idle', pose: 'sit_up', rig: { py: -0.3 }, loop: false, dur: 1.0, prio: 4, flags: ['downed'] },
  revive_other: { pose: 'work', rig: { py: -0.45 }, loop: false, dur: 1.6, prio: 2, events: [{ at: 0.6, name: 'revive' }] },
  being_revived: { clip: 'idle', pose: 'downed', rig: { x: -1.2, py: -0.55 }, prio: 3, flags: ['downed'] },

  /* ---------------------------- environment ---------------------------- */
  shockwave: { pose: 'cower', rig: { x: 0.1 }, loop: false, dur: 0.7, prio: 2 },
  debris_hit: { pose: 'shield_face', loop: false, dur: 0.45, prio: 2, upper: true },
  fire_react: { pose: 'fear', loop: false, dur: 0.7, prio: 2 },
  smoke_cough: { pose: 'hold_face', prio: 1, upper: true, wobble: true },
  shield_face: { pose: 'shield_face', prio: 1, upper: true, flags: ['guard'] },
  debris_fall: { pose: 'cower', rig: { py: -0.35 }, loop: false, dur: 0.8, prio: 2 },
  breach_door: { pose: 'breach', loop: false, dur: 0.9, prio: 1, events: [{ at: 0.35, name: 'impact' }, { at: 0.75, name: 'swing' }] },
  break_barricade: { pose: 'swing_heavy', loop: false, dur: 0.8, prio: 1, events: [{ at: 0.4, name: 'impact' }] },
  open_door: { pose: 'interact', loop: false, dur: 0.5, prio: 1, events: [{ at: 0.25, name: 'use' }] },
  lock_door: { pose: 'interact', loop: false, dur: 0.5, prio: 1, events: [{ at: 0.25, name: 'use' }] },
  unlock_door: { pose: 'interact', loop: false, dur: 0.5, prio: 1, events: [{ at: 0.25, name: 'use' }] },
  search_container: { pose: 'search', prio: 1, events: [{ at: 0.3, name: 'search' }] },
  use_machinery: { pose: 'operate', prio: 1, events: [{ at: 0.5, name: 'use' }] },
  use_medical: { pose: 'table_activate', prio: 1 },
  activate_generator: { pose: 'work', loop: false, dur: 1.1, prio: 1, events: [{ at: 0.4, name: 'use' }] },
  repair: { pose: 'work', prio: 1, events: [{ at: 0.5, name: 'use' }] },
  set_trap: { pose: 'crouch', rig: { py: -0.38 }, loop: false, dur: 1.3, prio: 1, events: [{ at: 0.8, name: 'use' }] },

  /* ---------------------------- lore and social ---------------------------- */
  discover_note: { pose: 'examine', loop: false, dur: 0.8, prio: 1, events: [{ at: 0.4, name: 'use' }] },
  pick_manuscript: { pose: 'interact', loop: false, dur: 0.9, prio: 1, events: [{ at: 0.4, name: 'use' }] },
  read_note: { pose: 'read', prio: 1, upper: true },
  read_journal: { pose: 'read', prio: 1, upper: true },
  examine_photo: { pose: 'examine', prio: 1, upper: true },
  examine_evidence: { pose: 'examine', prio: 1, upper: true },
  study_clue: { pose: 'examine', prio: 1, upper: true },
  discover_room: { pose: 'fear', loop: false, dur: 1.0, prio: 1 },
  disturbing: { pose: 'hold_face', loop: false, dur: 1.1, prio: 2 },
  turn_pages: { pose: 'read', prio: 1, upper: true, events: [{ at: 0.55, name: 'page' }] },
  place_lore: { pose: 'interact', loop: false, dur: 0.8, prio: 1, events: [{ at: 0.5, name: 'use' }] },
  discuss: { pose: 'talk', prio: 0 },
  sit: { pose: 'sit', rig: { py: -0.48 }, prio: 1 },
  sit_read: { pose: 'sit_read', rig: { py: -0.48 }, prio: 1 },
  sleep: { clip: 'idle', prio: 1, flags: ['sleep'] },
  wake: { pose: 'sit_up', loop: false, dur: 1.0, prio: 1 },
  nightmare: { clip: 'idle', pose: 'grabbed', prio: 1, wobble: true },
  toss_turn: { clip: 'idle', pose: 'sit_up', prio: 1, wobble: true },
  sit_up: { pose: 'sit_up', loop: false, dur: 0.9, prio: 2 },
  talk: { pose: 'talk', prio: 1, upper: true },
  argue: { pose: 'argue', prio: 1 },
  threaten: { pose: 'threaten', prio: 1, upper: true },
  plead: { pose: 'plead', rig: { py: -0.4 }, prio: 1 },
  cry: { pose: 'cry', prio: 1 },
  laugh: { pose: 'laugh', prio: 1 },
  fear: { pose: 'fear', prio: 1, wobble: true },
  anger: { pose: 'anger', prio: 1 },
  exhausted: { pose: 'exhausted', prio: 1, wobble: true },

  /* ------------------------------- special ------------------------------- */
  drag: { clip: 'walk', pose: 'drag', step: 1.15, prio: 1, speedMult: 0.55, flags: ['drag'] },
  drag_injured: { clip: 'walk', pose: 'drag', step: 1.0, prio: 1, speedMult: 0.45, flags: ['drag', 'injured'], wobble: true },
  drag_resist: { clip: 'walk', pose: 'drag', step: 1.05, prio: 1, speedMult: 0.45, flags: ['drag'], wobble: true },
  pull_arms: { pose: 'drag', prio: 1, flags: ['drag'] },
  carry: { clip: 'walk', pose: 'carry', step: 1.2, prio: 1, speedMult: 0.5, flags: ['drag'] },
  dragged: { clip: 'idle', pose: 'dragged', rig: { x: -0.45 }, prio: 3, flags: ['dragged'] },
  struggle_drag: { clip: 'idle', pose: 'struggle_drag', rig: { x: -0.2 }, prio: 3, wobble: true, flags: ['dragged'] },
  escape_restraints: { clip: 'idle', pose: 'break_free', prio: 3, wobble: true },
  strapped: { clip: 'idle', pose: 'strapped', prio: 4, wobble: true, flags: ['restrained'] },
  restrain: { pose: 'restrain', prio: 1 },
  break_restraints: { pose: 'break_free', loop: false, dur: 1.0, prio: 4 },
  medical_exam: { pose: 'table_activate', prio: 1 },
  table_activate: { pose: 'table_activate', prio: 1 },
  transform: { pose: 'transform', loop: false, dur: 1.0, prio: 5, flags: ['cinematic'] },
  dust: { pose: 'transform', loop: false, dur: 2.0, prio: 5, flags: ['cinematic'] },
  death_cinematic: { pose: 'stumble', loop: false, dur: 1.2, prio: 5, flags: ['cinematic'] },
  victory_group: { pose: 'talk', prio: 1, flags: ['cinematic'] }
};

/** Every name from the animation brief maps to a canonical state. */
export const ANIM_ALIASES = {
  // movement
  idle_breathing: 'idle', subtle_idle: 'idle', slow_walking: 'walk_slow', normal_walking: 'walk', fast_walking: 'walk_fast',
  sprinting: 'sprint', running: 'run', running_while_injured: 'injured_run', limping: 'limp',
  crawling_on_hands_and_knees: 'crawl', crawling_while_injured: 'crawl_injured', crawling_away_from_enemies: 'crawl_away',
  jumping: 'jump', jump_landing: 'land', jumping_over_obstacles: 'jump', falling: 'fall', getting_back_up: 'get_up', getting_back_up_after_falling: 'get_up',
  crouching: 'crouch_idle', sneaking: 'sneak', hiding: 'hide', turning_looking_around: 'idle', "turning_and_looking_around": 'idle',
  backpedaling: 'backpedal', stumbling: 'stumble', sliding_into_cover: 'slide_cover',
  // combat
  drawing_a_firearm: 'draw', raising_a_firearm: 'aim', aiming: 'aim', hip_firing: 'fire_hip', precision_shooting: 'fire_precision',
  shooting_while_moving: 'fire_rifle', shooting_while_crouched: 'fire_pistol', shooting_while_injured: 'fire_injured',
  reloading: 'reload', reloading_under_pressure: 'reload_pressure', reloading_while_under_pressure: 'reload_pressure', weapon_recoil: 'recoil',
  shotgun_firing: 'fire_shotgun', rifle_firing: 'fire_rifle', pistol_firing: 'fire_pistol',
  melee_weapon_swinging: 'swing_light', heavy_melee_swing: 'swing_heavy', fast_melee_swing: 'swing_fast',
  melee_weapon_blocking: 'melee_block', melee_weapon_impact: 'melee_impact', melee_weapon_recovery: 'melee_recover',
  punching: 'punch', kicking: 'kick', grappling: 'grapple', enemy_grabbing_the_player: 'enemy_grab',
  breaking_free_from_a_grab: 'break_free', staggering_an_enemy: 'stagger_enemy', executing_a_finishing_attack: 'execute',
  // damage and death
  getting_shot_in_the_arm: 'hit_arm', getting_shot_in_the_leg: 'hit_leg', getting_shot_in_the_torso: 'hit_torso',
  getting_shot_in_the_shoulder: 'hit_shoulder', getting_shot_from_behind: 'hit_back', taking_explosive_damage: 'hit_explosive',
  being_knocked_backward: 'knockback', falling_from_an_explosion: 'explosion_fall', staggering_from_damage: 'stagger',
  pain_reaction: 'pain', holding_an_injured_limb: 'hold_limb', limping_after_damage: 'limp', collapsing: 'collapse',
  downed_state: 'downed', crawling_while_downed: 'crawl_downed', final_death_animation: 'death', respawn_animation: 'respawn',
  reviving_another_character: 'revive_other', being_revived: 'being_revived',
  // environment
  explosion_shockwave_reaction: 'shockwave', knockback_from_explosions: 'knockback', debris_impact_reaction: 'debris_hit',
  fire_damage_reaction: 'fire_react', smoke_coughing: 'smoke_cough', shielding_the_face_from_an_explosion: 'shield_face',
  falling_debris: 'debris_fall', door_breaching: 'breach_door', breaking_barricades: 'break_barricade',
  opening_doors: 'open_door', locking_doors: 'lock_door', unlocking_doors: 'unlock_door', searching_containers: 'search_container',
  interacting_with_machinery: 'use_machinery', operating_medical_equipment: 'use_medical', activating_generators: 'activate_generator',
  repairing_defenses: 'repair', setting_traps: 'set_trap',
  // lore and story
  discovering_a_note: 'discover_note', picking_up_an_old_manuscript: 'pick_manuscript', reading_a_note: 'read_note',
  reading_a_journal: 'read_journal', examining_a_photograph: 'examine_photo', examining_evidence: 'examine_evidence',
  studying_a_clue: 'study_clue', discovering_a_hidden_room: 'discover_room', reacting_to_a_disturbing_discovery: 'disturbing',
  turning_pages_in_the_lore_archive: 'turn_pages', placing_collected_lore_on_a_table: 'place_lore',
  discussing_clues_with_another_character: 'discuss', sitting_and_reading: 'sit_read', sleeping_in_a_bed: 'sleep',
  waking_up: 'wake', nightmares: 'nightmare', tossing_and_turning: 'toss_turn', sitting_up_suddenly_after_a_nightmare: 'sit_up',
  talking_to_npcs: 'talk', arguing: 'argue', threatening: 'threaten', pleading: 'plead', crying: 'cry', laughing: 'laugh',
  showing_fear: 'fear', showing_anger: 'anger', showing_exhaustion: 'exhausted',
  // special
  dragging_an_unconscious_character: 'drag', dragging_an_injured_character: 'drag_injured', dragging_a_resisting_character: 'drag_resist',
  pulling_someone_by_the_arms: 'pull_arms', carrying_someone_over_a_shoulder: 'carry', struggling_while_being_dragged: 'struggle_drag',
  trying_to_escape_restraints: 'escape_restraints', being_strapped_to_a_medical_table: 'strapped', restraining_someone: 'restrain',
  breaking_free_from_restraints: 'break_restraints', medical_examination: 'medical_exam', medical_table_activation: 'table_activate',
  transformation_animation: 'transform', dust_disintegration: 'dust', character_death_cinematic: 'death_cinematic',
  group_victory_cinematic: 'victory_group'
};

/** Names that locomotionState() produces (the base loop may be overwritten by movement each frame). */
export const LOCOMOTION_STATES = new Set([
  'idle', 'idle_injured', 'walk_slow', 'walk', 'walk_fast', 'run', 'sprint', 'limp', 'injured_run', 'backpedal',
  'crouch_idle', 'sneak', 'crawl', 'crawl_injured', 'crawl_away', 'downed', 'crawl_downed', 'drag', 'drag_injured', 'drag_resist'
]);

/** Resolve a state name or brief alias. Returns null when unknown. */
export function resolveAnimName(name) {
  if (!name) return null;
  if (ANIM_STATES[name]) return name;
  const alias = ANIM_ALIASES[name];
  return alias && ANIM_STATES[alias] ? alias : null;
}

/** Base movement state from the character's current movement context. */
export function locomotionState({ speed = 0, sprinting = false, injured = false, crouch = false, backpedal = false, dragging = false, downed = false, crawling = false } = {}) {
  const v = Math.abs(Number(speed) || 0);
  if (downed) return v > 0.2 ? 'crawl_downed' : 'downed';
  if (crawling) return injured ? 'crawl_injured' : (v > 1.25 ? 'crawl_away' : 'crawl');
  if (dragging) return injured ? 'drag_injured' : (v > 3.4 ? 'drag_resist' : 'drag');
  if (crouch) return v > 0.15 ? 'sneak' : 'crouch_idle';
  if (v < 0.15) return injured ? 'idle_injured' : 'idle';
  if (backpedal) return 'backpedal';
  if (injured) return v < 2.6 ? 'limp' : 'injured_run';
  if (sprinting && v >= 4.2) return 'sprint';
  if (v < 1.3) return 'walk_slow';
  if (v < 2.6) return 'walk';
  if (v < 3.8) return 'walk_fast';
  if (v < 4.9) return 'run';
  return 'sprint';
}

/** Which side an attack came from, relative to the victim's facing. dir: 0 = front, PI = behind. */
export function hitSide(dir = 0) {
  const a = Math.atan2(Math.sin(dir), Math.cos(dir));
  const abs = Math.abs(a);
  if (abs > 2.2) return 'back';
  if (abs > 0.75) return a > 0 ? 'right' : 'left';
  return 'front';
}

/** Damage reaction state for an incoming hit direction and body part. */
export function hurtState({ dir = 0, part = 'torso' } = {}) {
  const side = hitSide(dir);
  const p = HIT_PARTS.includes(part) ? part : 'torso';
  if (side === 'back') return { state: 'hit_back', side, part: p };
  const state = p === 'arm' ? 'hit_arm' : p === 'leg' ? 'hit_leg' : p === 'shoulder' ? 'hit_shoulder' : 'hit_torso';
  return { state, side, part: p };
}

/** Rig tilt offsets for a hit reaction (radians are added to the character rig). */
export function hitRigTilt(side = 'front', part = 'torso') {
  const out = { x: 0, z: 0 };
  if (side === 'front') out.x = -0.22;
  else if (side === 'back') out.x = part === 'leg' ? 0.18 : 0.24;
  else out.z = side === 'left' ? 0.2 : -0.2;
  if (part === 'leg') out.x += side === 'front' ? 0.08 : 0;
  return out;
}

/** Normalised whole-body offset targets for a state. */
export function stateRig(def) {
  const r = def?.rig || {};
  return { x: r.x || 0, y: r.y || 0, z: r.z || 0, py: r.py || 0, pz: r.pz || 0 };
}

/**
 * CharacterAnimator — one state machine per character.
 *
 *   setBase(name)     looping base (ignored while a higher-priority one-shot runs)
 *   trigger(name)     one-shot action; respects priority and notifies events
 *   setOverlay(name)  upper-body action layered over the current locomotion
 *   hurt(dir, part)   directional damage reaction (front/back/left/right)
 *   update(dt, ctx)   advance timers, resolve locomotion, return events
 */
export class CharacterAnimator {
  constructor({ injured = false } = {}) {
    this.injured = Boolean(injured);
    this.crouch = false; this.crawling = false; this.downed = false; this.dragging = false; this.backpedal = false;
    this.manualBase = false;
    this.base = 'idle';
    this.state = 'idle';
    this.oneShot = null;
    this.overlay = null;
    this.hitSide = 'front';
    this.hitPart = 'torso';
    this.hitT = 0;
    this.events = [];
    this._stepDist = 0;
    this._loopT = 0;
    this._lastLoopT = 0;
    this.dead = false;
  }

  /** Set the looping base state. Movement states re-enable automatic locomotion. */
  setBase(name, { force = false } = {}) {
    const id = resolveAnimName(name);
    const def = id && ANIM_STATES[id];
    if (!def) return false;
    if (def.loop === false) return this.trigger(id, { force });
    if (id === 'death' || def.flags?.includes('death')) { this.dead = true; this.manualBase = true; this.dragging = false; this.crouch = false; this.crawling = false; this.downed = false; this.base = id; this.oneShot = null; this._recompute(); return true; }
    if (this.oneShot && !force && def.prio < this.oneShot.prio) return false;
    if (this.dead && !force) return false;
    if (force) this.oneShot = null;
    if (LOCOMOTION_STATES.has(id)) {
      // Movement flags are derived from the state's own tags, then locomotionState() takes over.
      const flags = def.flags || [];
      this.manualBase = false;
      this.crouch = flags.includes('crouch') || id === 'crouch_idle' || id === 'sneak';
      this.crawling = flags.includes('crawl');
      this.downed = flags.includes('downed');
      this.dragging = flags.includes('drag');
      this.backpedal = id === 'backpedal';
    } else {
      this.manualBase = true;
    }
    this.base = id;
    this._recompute();
    return true;
  }

  /** Leave an explicit looping base (hide, talk, sleep, plead, strapped...) and resume locomotion. */
  releaseBase() { this.manualBase = false; this._recompute(); }

  /** Play a one-shot state. Higher priority interrupts lower ones. */
  trigger(name, { force = false } = {}) {
    const id = resolveAnimName(name);
    const def = id && ANIM_STATES[id];
    if (!def) return false;
    const prio = def.prio || 0;
    if (this.dead && !force) return false;
    const cur = this.oneShot;
    if (cur && !force && prio < cur.prio) return false;
    if (cur && cur.name === id && cur.t < cur.dur * 0.65 && !force) return false;
    if (!cur && !force && this.manualBase) {
      const baseDef = ANIM_STATES[this.base];
      const basePrio = baseDef?.prio || 0;
      if (prio < basePrio) return false;
    }
    this.oneShot = { name: id, t: 0, dur: Math.max(0.05, def.dur || 0.4), prio, fired: -1 };
    this._recompute();
    return true;
  }

  /** Play an upper-body action over the current locomotion clip. */
  setOverlay(name, { force = false } = {}) {
    const id = resolveAnimName(name);
    const def = id && ANIM_STATES[id];
    if (!def) return false;
    if (this.dead) return false;
    if (this.overlay && !force && (this.overlay.name === id || def.prio < this.overlay.prio)) return false;
    this.overlay = { name: id, t: 0, dur: def.loop === false ? Math.max(0.05, def.dur || 0.4) : 0, prio: def.prio || 1, fired: -1 };
    return true;
  }

  clearOverlay(name = null) {
    if (!this.overlay) return false;
    if (name && this.overlay.name !== resolveAnimName(name)) return false;
    this.overlay = null;
    return true;
  }

  /** Directional damage reaction. dir is the attacker angle relative to this character's facing. */
  hurt(dir = 0, part = 'torso', { force = false } = {}) {
    const h = hurtState({ dir, part });
    if (this.dead) return h;
    if (this.oneShot && !force && this.oneShot.prio > 2) return h;
    const basePrio = this.manualBase ? (ANIM_STATES[this.base]?.prio || 0) : 0;
    if (basePrio > 2) return h;
    if (this.trigger(h.state, { force: force || basePrio < 2 })) {
      this.hitSide = h.side;
      this.hitPart = h.part;
      this.hitT = 0;
    }
    return h;
  }

  /** Advance timers and resolve the effective state. Returns an array of events. */
  update(dt, ctx = {}) {
    const out = [];
    if (!this.manualBase && !this.dead) {
      this.base = locomotionState({
        speed: ctx.speed || 0, sprinting: Boolean(ctx.sprinting), injured: this.injured,
        crouch: this.crouch, backpedal: this.backpedal, dragging: this.dragging,
        downed: this.downed, crawling: this.crawling
      });
    }
    this.hitT += dt;
    if (this.oneShot) {
      const st = this.oneShot;
      const def = ANIM_STATES[st.name];
      st.t += dt;
      for (let i = 0; i < (def.events || []).length; i++) {
        const ev = def.events[i];
        if (ev.at * st.dur <= st.t && i > st.fired) { out.push(ev.name); st.fired = i; }
      }
      if (st.t >= st.dur) this.oneShot = null;
    }
    if (this.overlay) {
      const ov = this.overlay;
      const def = ANIM_STATES[ov.name];
      if (ov.dur > 0) {
        ov.t += dt;
        for (let i = 0; i < (def.events || []).length; i++) {
          const ev = def.events[i];
          if (ev.at * ov.dur <= ov.t && i > ov.fired) { out.push(ev.name); ov.fired = i; }
        }
        if (ov.t >= ov.dur) this.overlay = null;
      }
    }
    this._recompute();
    // Footsteps: distance based, so the sound stays locked to ground speed and clip rate.
    const baseDef = ANIM_STATES[this.base];
    if (!this.oneShot && baseDef?.step && (ctx.speed || 0) > 0.12) {
      let d = this._stepDist + Math.abs(ctx.speed) * dt;
      while (d >= baseDef.step) { out.push('footstep'); d -= baseDef.step; }
      this._stepDist = d;
    } else this._stepDist = 0;
    // Looping action events (work cycles, page turns, searches).
    const effDef = this.effectiveDef();
    if (!this.oneShot && !this.overlay && effDef?.events?.length) {
      const period = effDef.period || 1.6;
      this._loopT += dt;
      const tt = (this._loopT % period) / period;
      for (let i = 0; i < effDef.events.length; i++) {
        const ev = effDef.events[i];
        if (tt >= ev.at && this._lastLoopT <= ev.at) out.push(ev.name);
      }
      this._lastLoopT = tt;
    } else { this._loopT = 0; this._lastLoopT = 0; }
    this.events = out;
    return out;
  }

  _recompute() {
    if (this.dead || ANIM_STATES[this.base]?.flags?.includes('death')) this.state = 'death';
    else this.state = this.oneShot ? this.oneShot.name : this.base;
  }

  /** Effective state name, including a running one-shot. */
  current() { return this.state; }

  /** Definition of the state that supplies the pose: overlay first, then the one-shot, then the base. */
  effectiveDef() {
    if (this.overlay) return ANIM_STATES[this.overlay.name];
    return ANIM_STATES[this.state] || ANIM_STATES.idle;
  }

  /** Base definition for the clip and rig (overlays never change the walking clip or rig). */
  baseDef() { return ANIM_STATES[this.oneShot ? this.state : this.base] || ANIM_STATES.idle; }

  poseName() { return this.effectiveDef()?.pose || null; }
  get flags() { return this.effectiveDef()?.flags || []; }
  get isDead() { return this.dead; }
  get isMoving() { return !this.manualBase && !this.oneShot && ['walk_slow', 'walk', 'walk_fast', 'run', 'sprint', 'limp', 'injured_run', 'sneak', 'backpedal', 'crawl', 'crawl_injured', 'crawl_away', 'crawl_downed', 'drag', 'drag_injured', 'drag_resist'].includes(this.base); }
  get speedMult() { return ANIM_STATES[this.base]?.speedMult ?? 1; }
  get busy() { return Boolean(this.oneShot) || this.manualBase; }
}
