/**
 * Assets.js — enhanced low-poly art built from shared geometry.
 * Characters and monsters are multi-part rigs (not cubes), animated
 * procedurally so there are no skeletal animation downloads to fetch.
 * Optional GLB packs can replace these builders later (see ASSETS.md).
 */
import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/utils.js';
import { ModelLibrary } from './ModelLibrary.js';

const geoCache = new Map();
const matCache = new Map();

export const TILE = 2;

export function mat(color, opts = {}) {
  const key = `${color}|${opts.emissive || ''}|${opts.emissiveIntensity ?? 1}|${opts.opacity ?? 1}|${opts.flat === false ? 's' : 'f'}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshLambertMaterial({
    color: new THREE.Color(color),
    flatShading: opts.flat !== false,
    emissive: new THREE.Color(opts.emissive || '#000000'),
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: (opts.opacity ?? 1) < 1,
    opacity: opts.opacity ?? 1,
    side: opts.side || THREE.FrontSide,
    depthWrite: (opts.opacity ?? 1) >= 0.92
  });
  matCache.set(key, m);
  return m;
}

function geo(key, build) {
  if (!geoCache.has(key)) geoCache.set(key, build());
  return geoCache.get(key);
}

export const BOX = (w = 1, h = 1, d = 1) => geo(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const CYL = (rt = 0.5, rb = 0.5, h = 1, seg = 6) => geo(`cyl${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
export const CONE = (r = 0.5, h = 1, seg = 5) => geo(`cone${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg));
export const SPH = (r = 0.5, w = 8, h = 6) => geo(`sph${r},${w},${h}`, () => new THREE.IcosahedronGeometry(r, 1));
export const ICO = (r = 0.5) => geo(`ico${r}`, () => new THREE.IcosahedronGeometry(r, 0));
export const PLANE = (w = 1, h = 1) => geo(`plane${w},${h}`, () => new THREE.PlaneGeometry(w, h));
export const TORUS = (r = 0.5, t = 0.06, seg = 8) => geo(`torus${r},${t},${seg}`, () => new THREE.TorusGeometry(r, t, 4, seg));

export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

/* =========================================================================
 * Textures
 * ========================================================================= */
function canvasTexture(size, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

export function floorTexture(palette, tilesX, tilesZ) {
  const tex = canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = palette.floor;
    ctx.fillRect(0, 0, s, s);
    const t = s / 2;
    ctx.fillStyle = palette.floor2;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        if ((x + y) % 2 === 0) ctx.fillRect(x * t, y * t, t, t);
      }
    }
    // grout lines
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(t, 0); ctx.lineTo(t, s);
    ctx.moveTo(0, t); ctx.lineTo(s, t);
    ctx.stroke();
    // grime
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.07})`;
      const r = 1 + Math.random() * 9;
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, Math.max(1, Math.round(tilesX / 2)), Math.max(1, Math.round(tilesZ / 2)));
  return tex;
}

export function posterTexture(kind) {
  return canvasTexture(128, (ctx, s) => {
    if (kind === 'map') {
      ctx.fillStyle = '#b8a98a'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#7a3b32'; ctx.fillRect(8, 8, s - 16, 22);
      ctx.strokeStyle = '#5a5142'; ctx.lineWidth = 2;
      ctx.strokeRect(14, 44, 44, 34);
      ctx.strokeRect(68, 44, 44, 34);
      ctx.beginPath(); ctx.moveTo(14, 100); ctx.lineTo(100, 100); ctx.stroke();
      ctx.fillStyle = '#6c6353';
      ctx.fillRect(18, 60, 30, 4); ctx.fillRect(18, 70, 26, 4);
    } else if (kind === 'warning') {
      ctx.fillStyle = '#d8c060'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#171410';
      ctx.beginPath();
      ctx.moveTo(s / 2, 18); ctx.lineTo(s - 18, s - 26); ctx.lineTo(18, s - 26); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d8c060';
      ctx.fillRect(s / 2 - 6, 52, 12, 34);
      ctx.fillRect(s / 2 - 6, 94, 12, 10);
    } else {
      ctx.fillStyle = '#2b2a30'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#8a6b4a'; ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, 12 + i * 8, i * 0.8, i * 0.8 + 2.4);
        ctx.stroke();
      }
      ctx.fillStyle = '#c8382f';
      ctx.beginPath(); ctx.arc(s / 2, s / 2, 8, 0, Math.PI * 2); ctx.fill();
    }
  });
}

function shade(hex, factor = 0.8) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * factor))).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

/* =========================================================================
 * Character rig
 * ========================================================================= */
export class Character {
  constructor(opts) {
    this.opts = opts;
    this.group = new THREE.Group();
    this.parts = {};
    this.phase = Math.random() * 6;
    this.anim = 'idle';
    this.speed = 0;
    this.attackT = 0;
    this.hitFlash = 0;
    this.deadT = 0;
    this.scaleY = opts.scale || 1;
    this.group.scale.setScalar(opts.scale || 1);
    this._build();
  }

  _build() {
    const o = this.opts;
    const skin = mat(o.skin);
    const shirt = mat(o.shirt);
    const shirtDark = mat(shade(o.shirt, 0.8));
    const pants = mat(o.pants);
    const hair = mat(o.hair);
    const leather = mat('#3a2a1c');
    const metal = mat('#70777e');
    const straw = mat('#c9a45c');
    const cream = mat('#e4dcc8');
    const accent = mat(o.accent || '#e8a743', { emissive: o.accentGlow ? o.accent : '#000000', emissiveIntensity: 0.5 });
    const dark = mat('#15141a');

    const root = new THREE.Group();
    this.group.add(root);
    this.parts.root = root;

    // Hips, tunic, waistcoat and belt: chunky low-poly villager body.
    const hips = mesh(BOX(0.36, 0.2, 0.24), pants, 0, 0.92, 0);
    root.add(hips);
    const spine = new THREE.Group();
    spine.position.y = 1.02;
    root.add(spine);
    this.parts.spine = spine;
    const torso = mesh(CYL(0.235, 0.28, 0.5, 6), shirt, 0, 0.25, 0);
    torso.scale.z = 0.78;
    spine.add(torso);
    const tunic = mesh(CYL(0.275, 0.34, 0.3, 6), shirt, 0, -0.15, 0);
    tunic.scale.z = 0.78;
    spine.add(tunic);
    const vestL = mesh(BOX(0.17, 0.36, 0.035), shirtDark, -0.105, 0.26, 0.2);
    const vestR = mesh(BOX(0.17, 0.36, 0.035), shirtDark, 0.105, 0.26, 0.2);
    spine.add(vestL, vestR);
    const belt = mesh(CYL(0.288, 0.288, 0.075, 6), leather, 0, 0.0, 0);
    belt.scale.z = 0.8;
    spine.add(belt);
    const buckle = mesh(BOX(0.09, 0.09, 0.035), accent, 0, 0.0, 0.235);
    spine.add(buckle);
    // Shoulder cape and neck scarf.
    const cape = mesh(CONE(0.3, 0.25, 6), shirtDark, 0, 0.45, 0);
    cape.scale.z = 0.78;
    spine.add(cape);
    const collar = mesh(CYL(0.17, 0.2, 0.07, 6), shirt, 0, 0.55, 0);
    collar.scale.z = 0.82;
    spine.add(collar);
    const scarf = mesh(TORUS(0.145, 0.042, 8), accent, 0, 0.58, 0);
    scarf.rotation.x = Math.PI / 2;
    scarf.scale.set(1, 0.82, 1);
    spine.add(scarf);

    // Head: big faceted villager head with nose, ears, eyes and brows.
    const headPivot = new THREE.Group();
    headPivot.position.y = 0.64;
    spine.add(headPivot);
    this.parts.head = headPivot;
    const neck = mesh(CYL(0.06, 0.075, 0.1, 5), skin, 0, 0, 0);
    headPivot.add(neck);
    const head = mesh(SPH(0.17, 7, 5), skin, 0, 0.16, 0.01);
    head.scale.set(0.95, 1.05, 0.95);
    headPivot.add(head);
    const jaw = mesh(BOX(0.2, 0.09, 0.17), skin, 0, 0.075, 0.07);
    headPivot.add(jaw);
    const nose = mesh(BOX(0.05, 0.075, 0.07), skin, 0, 0.145, 0.17);
    headPivot.add(nose);
    const earL = mesh(BOX(0.045, 0.09, 0.06), skin, -0.165, 0.15, 0.01);
    const earR = mesh(BOX(0.045, 0.09, 0.06), skin, 0.165, 0.15, 0.01);
    headPivot.add(earL, earR);
    const eyeL = mesh(BOX(0.052, 0.034, 0.02), cream, -0.06, 0.19, 0.15);
    const eyeR = mesh(BOX(0.052, 0.034, 0.02), cream, 0.06, 0.19, 0.15);
    headPivot.add(eyeL, eyeR);
    const pupilL = mesh(BOX(0.024, 0.03, 0.02), dark, -0.055, 0.19, 0.163);
    const pupilR = mesh(BOX(0.024, 0.03, 0.02), dark, 0.055, 0.19, 0.163);
    headPivot.add(pupilL, pupilR);
    const browL = mesh(BOX(0.075, 0.024, 0.03), hair, -0.06, 0.235, 0.153);
    const browR = mesh(BOX(0.075, 0.024, 0.03), hair, 0.06, 0.235, 0.153);
    browL.rotation.z = -0.16; browR.rotation.z = 0.16;
    headPivot.add(browL, browR);
    const mouth = mesh(BOX(0.095, 0.02, 0.025), mat('#4a2a22'), 0, 0.092, 0.158);
    headPivot.add(mouth);
    if (o.beard) {
      const beard = mesh(BOX(0.19, 0.13, 0.08), hair, 0, 0.055, 0.115);
      const stache = mesh(BOX(0.14, 0.035, 0.04), hair, 0, 0.105, 0.165);
      headPivot.add(beard, stache);
    }
    const hairMesh = mesh(SPH(0.18, 7, 4), hair, 0, 0.2, -0.035);
    hairMesh.scale.set(0.98, 0.76, 0.95);
    headPivot.add(hairMesh);
    const fringe = mesh(BOX(0.26, 0.06, 0.06), hair, 0, 0.29, 0.125);
    headPivot.add(fringe);

    // Villager headwear per role.
    const role = o.role;
    const hat = new THREE.Group();
    hat.position.y = 0.3;
    headPivot.add(hat);
    if (role === 'Builder' || role === 'Leader') {
      const brim = mesh(CYL(0.31, 0.33, 0.035, 8), straw, 0, 0.02, 0);
      const crown = mesh(CYL(0.16, 0.2, 0.17, 7), straw, 0, 0.12, 0);
      const band = mesh(CYL(0.205, 0.205, 0.05, 7), accent, 0, 0.065, 0);
      hat.add(brim, crown, band);
    } else if (role === 'Scavenger') {
      const hood = mesh(CONE(0.23, 0.36, 6), shirtDark, 0, 0.12, -0.07);
      hood.rotation.x = -0.2;
      hat.add(hood);
    } else if (role === 'Medic') {
      const coif = mesh(CYL(0.18, 0.2, 0.12, 7), cream, 0, 0.06, -0.01);
      const band = mesh(CYL(0.205, 0.205, 0.045, 7), accent, 0, 0.015, -0.01);
      const veil = mesh(BOX(0.3, 0.26, 0.06), cream, 0, -0.1, -0.16);
      hat.add(coif, band, veil);
    } else if (role === 'Fighter') {
      const helm = mesh(SPH(0.19, 7, 4), metal, 0, 0.05, -0.005);
      helm.scale.set(0.98, 0.66, 1.0);
      const brim = mesh(CYL(0.25, 0.27, 0.035, 8), metal, 0, 0.02, 0);
      const crest = mesh(BOX(0.05, 0.1, 0.26), accent, 0, 0.15, -0.01);
      hat.add(helm, brim, crest);
    } else if (role === 'Engineer') {
      const cap = mesh(CYL(0.185, 0.2, 0.09, 7), shirtDark, 0, 0.05, 0);
      const peak = mesh(BOX(0.24, 0.03, 0.14), shirtDark, 0, 0.012, 0.18);
      const rivet = mesh(SPH(0.03, 4, 3), accent, 0, 0.095, 0.02);
      hat.add(cap, peak, rivet);
    } else if (role === 'The Quiet One') {
      const hood = mesh(SPH(0.215, 7, 4), shirtDark, 0, 0.02, -0.055);
      hood.scale.set(1.02, 1.08, 0.9);
      const peak = mesh(CONE(0.15, 0.26, 5), shirtDark, 0, 0.2, -0.1);
      peak.rotation.x = -0.35;
      hat.add(hood, peak);
    } else if (role === 'Runner') {
      const scarfTie = mesh(SPH(0.185, 7, 4), accent, 0, 0.02, -0.03);
      scarfTie.scale.set(0.99, 0.74, 0.98);
      const tail = mesh(BOX(0.06, 0.24, 0.04), accent, 0, -0.06, -0.2);
      tail.rotation.x = 0.5;
      hat.add(scarfTie, tail);
    } else if (role === 'Researcher') {
      const brim = mesh(CYL(0.3, 0.31, 0.04, 8), shirtDark, 0, 0.02, 0);
      const crown = mesh(CYL(0.15, 0.17, 0.1, 7), shirtDark, 0, 0.09, 0);
      const feather = mesh(CONE(0.035, 0.24, 4), accent, 0.14, 0.16, -0.06);
      feather.rotation.z = -0.5;
      hat.add(brim, crown, feather);
    } else if (role === 'Night Porter') {
      const cap = mesh(CYL(0.18, 0.195, 0.15, 7), shirtDark, 0, 0.05, 0);
      const fold = mesh(CYL(0.2, 0.2, 0.05, 7), accent, 0, 0.0, 0);
      const pom = mesh(SPH(0.045, 5, 4), accent, 0, 0.14, 0);
      hat.add(cap, fold, pom);
    } else if (role === 'Cursed') {
      // Wayne: dark hood with a pale diamond shard on the brow.
      const hood = mesh(SPH(0.218, 7, 4), shirtDark, 0, 0.02, -0.05);
      hood.scale.set(1.02, 1.08, 0.92);
      const brow = mesh(BOX(0.34, 0.07, 0.1), shirtDark, 0, 0.04, 0.14);
      const gem = mesh(BOX(0.1, 0.1, 0.06), mat('#dff8ff', { emissive: '#8fe8ff', emissiveIntensity: 1.8 }), 0, 0.035, 0.2);
      gem.rotation.z = Math.PI / 4;
      hat.add(hood, brow, gem);
    }

    // Arms: rolled sleeves and wrist wraps.
    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.27, 0.43, 0);
      spine.add(shoulder);
      const upper = mesh(CYL(0.07, 0.088, 0.28, 5), shirt, 0, -0.14, 0);
      shoulder.add(upper);
      const cuff = mesh(CYL(0.092, 0.092, 0.055, 5), shirtDark, 0, -0.265, 0);
      shoulder.add(cuff);
      const elbow = new THREE.Group();
      elbow.position.y = -0.29;
      shoulder.add(elbow);
      const fore = mesh(CYL(0.052, 0.065, 0.26, 5), skin, 0, -0.13, 0);
      elbow.add(fore);
      const wrap = mesh(CYL(0.07, 0.07, 0.055, 5), leather, 0, -0.225, 0);
      elbow.add(wrap);
      const hand = mesh(BOX(0.09, 0.11, 0.09), skin, 0, -0.31, 0);
      elbow.add(hand);
      return { shoulder, elbow, hand };
    };
    this.parts.armL = makeArm(-1);
    this.parts.armR = makeArm(1);

    // Legs: breeches and tall boots.
    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, 0.9, 0);
      root.add(hip);
      const thigh = mesh(CYL(0.085, 0.1, 0.36, 5), pants, 0, -0.18, 0);
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.y = -0.36;
      hip.add(knee);
      const shin = mesh(CYL(0.065, 0.085, 0.3, 5), pants, 0, -0.15, 0);
      knee.add(shin);
      const boot = mesh(CYL(0.088, 0.098, 0.2, 5), leather, 0, -0.2, 0.005);
      knee.add(boot);
      const foot = mesh(BOX(0.13, 0.09, 0.25), leather, 0, -0.415, 0.055);
      knee.add(foot);
      const strap = mesh(CYL(0.1, 0.1, 0.035, 5), accent, 0, -0.115, 0.005);
      knee.add(strap);
      return { hip, knee };
    };
    this.parts.legL = makeLeg(-1);
    this.parts.legR = makeLeg(1);

    // Villager role extras.
    if (role === 'Scavenger') {
      const basket = mesh(CYL(0.18, 0.15, 0.32, 6), mat('#6a5434'), 0, 1.3, -0.24);
      root.add(basket);
      const roll = mesh(CYL(0.075, 0.075, 0.32, 5), accent, 0, 1.49, -0.24);
      roll.rotation.z = Math.PI / 2;
      root.add(roll);
    }
    if (role === 'Medic') {
      const bag = mesh(BOX(0.22, 0.19, 0.11), cream, -0.27, 1.0, 0.02);
      root.add(bag);
      const crossMat = mat('#2f8a6a', { emissive: '#2f8a6a', emissiveIntensity: 0.5 });
      const crossV = mesh(BOX(0.035, 0.1, 0.03), crossMat, -0.27, 1.0, 0.08);
      const crossH = mesh(BOX(0.1, 0.035, 0.03), crossMat, -0.27, 1.0, 0.08);
      root.add(crossV, crossH);
    }
    if (role === 'Engineer' || role === 'Builder') {
      const hammer = new THREE.Group();
      hammer.position.set(0.29, 0.98, 0.08);
      const handle = mesh(BOX(0.035, 0.26, 0.035), mat('#8a6a42'), 0, -0.1, 0);
      const head = mesh(BOX(0.11, 0.06, 0.06), metal, 0, 0.02, 0);
      hammer.add(handle, head);
      hammer.rotation.z = -0.12;
      root.add(hammer);
    }
    if (role === 'Fighter') {
      const shield = mesh(CYL(0.25, 0.25, 0.05, 8), shirtDark, 0, 1.3, -0.24);
      shield.rotation.x = Math.PI / 2;
      const boss = mesh(SPH(0.07, 5, 4), metal, 0, 1.3, -0.28);
      root.add(shield, boss);
    }
    if (role === 'Researcher') {
      root.add(mesh(BOX(0.07, 0.22, 0.16), accent, -0.24, 0.96, 0.06));
    }
    if (role === 'Cursed') {
      const gem = mesh(BOX(0.09, 0.09, 0.04), mat('#dff8ff', { emissive: '#8fe8ff', emissiveIntensity: 1.8 }), 0, 1.36, 0.215);
      gem.rotation.z = Math.PI / 4;
      root.add(gem);
    }
    if (o.flashlight) {
      const lensMat = mat('#fff4d0', { emissive: '#ffe9a8', emissiveIntensity: 2.4 });
      const flash = new THREE.Group();
      flash.position.set(0, -0.31, 0.06);
      const body = mesh(CYL(0.03, 0.035, 0.16, 6), mat('#2c2c30'), 0, 0, 0);
      body.rotation.x = Math.PI / 2;
      flash.add(body);
      const lens = mesh(CYL(0.04, 0.04, 0.02, 6), lensMat, 0, 0, 0.09);
      lens.rotation.x = Math.PI / 2;
      flash.add(lens);
      this.parts.armR.elbow.add(flash);
      this.parts.flash = flash;
      this.parts.lens = lens;
    }
  }

  setAnim(name) { this.anim = name; }

  update(dt) {
    this.phase += dt * (2.6 + this.speed * 2.4);
    const p = this.phase;
    const { spine, head, armL, armR, legL, legR, root } = this.parts;
    const walking = this.speed > 0.1;
    const moving = walking && (this.anim === 'walk' || this.anim === 'run');
    const swing = moving ? Math.min(1, this.speed / 3.2) : 0;
    const t = this.anim;
    let rootY = 0, rootRotX = 0, spineRotX = 0.04, headRotX = 0;
    let armLx = 0.06, armRx = 0.06, armLz = 0.1, armRz = -0.1;
    let legLx = 0, legRx = 0;
    let elbowL = -0.18, elbowR = -0.18;

    if (t === 'sleep') {
      rootRotX = -Math.PI / 2;
      rootY = 0.62;
      armLx = 0.3; armRx = 0.5; armLz = 0.5; armRz = -0.35;
      legLx = 0.05; legRx = -0.05;
      spineRotX = 0.02;
    } else if (t === 'dead') {
      this.deadT = Math.min(1, this.deadT + dt * 2.2);
      rootRotX = -Math.PI / 2 * this.deadT;
      rootY = 0.18 * this.deadT;
      armLz = 0.9; armRz = -1.1;
    } else if (t === 'hide') {
      rootY = -0.62;
      spineRotX = 0.5; headRotX = -0.3;
      armLx = -0.4; armRx = -0.4; elbowL = -1.4; elbowR = -1.4;
      legLx = 1.1; legRx = 1.1;
    } else if (t === 'attack') {
      this.attackT = Math.min(1, this.attackT + dt * 4.2);
      const a = Math.sin(this.attackT * Math.PI);
      armRx = -2.3 * a; elbowR = -0.4 - 0.5 * a;
      armLx = 0.5 * a; armLz = 0.5;
      spineRotX = 0.12 + 0.2 * a;
      rootY = -0.03 * a;
      if (this.attackT >= 1) { this.attackT = 0; this.anim = 'idle'; }
    } else if (t === 'build' || t === 'repair') {
      const a = Math.sin(this.phase * 2.2) * 0.5 + 0.5;
      armRx = -1.6 - a * 0.5; armRz = -0.3;
      elbowR = -1.0 + a * 0.5;
      armLx = -1.1 - a * 0.3; elbowL = -0.9;
      spineRotX = 0.2 + a * 0.1;
      rootY = -0.02 * a;
    } else if (t === 'collect') {
      const a = Math.sin(this.phase * 3.4) * 0.5 + 0.5;
      armRx = -1.3 - a * 0.4; armLx = -1.2 - a * 0.4;
      elbowR = -0.9; elbowL = -0.9;
      spineRotX = 0.42;
      rootY = -0.16;
    } else if (t === 'injured') {
      spineRotX = 0.26; headRotX = 0.15;
      armLx = 0.2; armRx = 1.0; elbowR = -0.6;
      rootY = -0.06;
    } else if (moving) {
      armLx = Math.sin(p) * 0.85 * swing;
      armRx = -Math.sin(p) * 0.85 * swing;
      legLx = -Math.sin(p) * 1.05 * swing;
      legRx = Math.sin(p) * 1.05 * swing;
      spineRotX = 0.05 + 0.12 * swing;
      rootY = Math.abs(Math.sin(p)) * 0.055 * swing;
      elbowL = -0.25 - 0.2 * swing;
      elbowR = -0.25 - 0.2 * swing;
      if (this.anim === 'run') { spineRotX += 0.14; armLx *= 1.2; armRx *= 1.2; }
    } else {
      // idle breathing
      const b = Math.sin(this.phase * 0.6) * 0.5 + 0.5;
      rootY = b * 0.012;
      armLx = 0.08 + b * 0.04; armRx = 0.08 + b * 0.04;
      spineRotX = 0.03 + b * 0.02;
      headRotX = Math.sin(this.phase * 0.35) * 0.08;
    }

    const k = damp(14, dt);
    root.position.y = lerp(root.position.y, rootY, k);
    root.rotation.x = lerp(root.rotation.x, rootRotX, damp(8, dt));
    spine.rotation.x = lerp(spine.rotation.x, spineRotX, k);
    head.rotation.x = lerp(head.rotation.x, headRotX, k);
    armL.shoulder.rotation.x = lerp(armL.shoulder.rotation.x, armLx, k);
    armR.shoulder.rotation.x = lerp(armR.shoulder.rotation.x, armRx, k);
    armL.shoulder.rotation.z = lerp(armL.shoulder.rotation.z, armLz, k);
    armR.shoulder.rotation.z = lerp(armR.shoulder.rotation.z, armRz, k);
    armL.elbow.rotation.x = lerp(armL.elbow.rotation.x, elbowL, k);
    armR.elbow.rotation.x = lerp(armR.elbow.rotation.x, elbowR, k);
    legL.hip.rotation.x = lerp(legL.hip.rotation.x, legLx, k);
    legR.hip.rotation.x = lerp(legR.hip.rotation.x, legRx, k);
    legL.knee.rotation.x = lerp(legL.knee.rotation.x, Math.max(0, -legLx) * 0.9, k);
    legR.knee.rotation.x = lerp(legR.knee.rotation.x, Math.max(0, -legRx) * 0.9, k);

    if (this.parts.lens) {
      this.parts.lens.material.emissiveIntensity = 2 + Math.sin(performance.now() * 0.004) * 0.4;
    }
  }

  dispose() {
    this.group.removeFromParent();
  }
}

/* =========================================================================
 * Survivor and monster factories
 * ========================================================================= */
export function buildSurvivor(def, opts = {}) {
  for (const table of [SURVIVOR_MODEL, SURVIVOR_MODEL_FALLBACK]) {
    const spec = table[def.id];
    if (!spec) continue;
    const model = ModelLibrary.get(spec.key, { lod: true });
    if (!model) continue;
    if (spec.tint) applyColorShift(model, spec.tint);
    const ch = new GLBCharacter(def, model, spec.key, opts);
    if (spec.size) ch.group.scale.set(spec.size[0], spec.size[1], spec.size[2]);
    ch.group.userData.kind = 'survivor';
    ch.modelKey = spec.key;
    return ch;
  }
  const ch = new Character({
    skin: def.skin, hair: def.hair, shirt: def.shirt, pants: def.pants,
    accent: def.accent, role: def.role, flashlight: opts.flashlight,
    beard: def.role === 'Builder' || def.role === 'Leader' || def.role === 'Scavenger',
    accentGlow: Boolean(opts.flashlight)
  });
  ch.group.userData.kind = 'survivor';
  return ch;
}

export class MonsterRig {
  constructor(def) {
    this.def = def;
    this.group = new THREE.Group();
    this.parts = {};
    this.phase = Math.random() * 6;
    this.anim = 'idle';
    this.speed = 0;
    this.attackT = 0;
    this.hitFlash = 0;
    this.deadT = 0;
    this._build();
    this.group.scale.setScalar(def.stats.scale || 1);
  }

  _build() {
    const c = this.def.colors;
    const body = mat(c.body, { emissive: c.dark, emissiveIntensity: 0.55 });
    const dark = mat(c.dark);
    const bone = mat('#cfc3a8', { emissive: '#2a2418', emissiveIntensity: 0.4 });
    const cloth = mat('#17131b');
    const eyeMat = mat(c.eyes, { emissive: c.eyes, emissiveIntensity: 3.2 });
    const glowMat = mat(c.glow, { emissive: c.glow, emissiveIntensity: 2.0, opacity: 0.9 });
    this.eyeMat = eyeMat;
    this.bodyMat = body;

    const root = new THREE.Group();
    this.group.add(root);
    this.parts.root = root;

    const spine = new THREE.Group();
    spine.position.y = 1.05;
    spine.rotation.x = 0.32;
    root.add(spine);
    this.parts.spine = spine;

    const torso = mesh(CYL(0.26, 0.36, 0.86, 6), body, 0, 0.28, 0);
    torso.scale.z = 0.72;
    spine.add(torso);
    const ribs = mesh(CYL(0.3, 0.32, 0.12, 6), dark, 0, 0.5, 0);
    ribs.scale.z = 0.75;
    spine.add(ribs);
    const hips = mesh(BOX(0.4, 0.24, 0.3), dark, 0, -0.16, 0);
    spine.add(hips);
    // Tattered dark mantle and rags.
    const mantle = mesh(CYL(0.3, 0.41, 0.2, 7), cloth, 0, 0.58, 0);
    mantle.scale.z = 0.78;
    spine.add(mantle);
    const ragL = mesh(BOX(0.16, 0.36, 0.04), cloth, -0.15, -0.34, 0.15);
    ragL.rotation.z = 0.14;
    const ragR = mesh(BOX(0.16, 0.3, 0.04), cloth, 0.14, -0.32, -0.15);
    ragR.rotation.z = -0.16;
    spine.add(ragL, ragR);
    // Bone shoulder spikes.
    for (const side of [-1, 1]) {
      const spike = mesh(CONE(0.055, 0.24, 4), bone, side * 0.34, 0.66, -0.02);
      spike.rotation.z = -side * 0.55;
      spine.add(spike);
    }

    // head: dark socketed eyes, angry brows, jagged teeth and horns
    const headPivot = new THREE.Group();
    headPivot.position.y = 0.78;
    spine.add(headPivot);
    this.parts.head = headPivot;
    const head = mesh(SPH(0.23, 6, 5), body, 0, 0.06, 0.05);
    head.scale.set(0.85, 1.15, 0.95);
    headPivot.add(head);
    const jaw = mesh(BOX(0.2, 0.09, 0.16), dark, 0, -0.08, 0.12);
    headPivot.add(jaw);
    for (const side of [-1, 1]) {
      const brow = mesh(BOX(0.12, 0.045, 0.06), dark, side * 0.08, 0.14, 0.185);
      brow.rotation.z = side * 0.3;
      headPivot.add(brow);
      const socket = mesh(SPH(0.085, 5, 3), cloth, side * 0.075, 0.075, 0.165);
      socket.scale.set(1.1, 0.8, 0.5);
      headPivot.add(socket);
    }
    const eyeL = mesh(SPH(0.042, 4, 3), eyeMat, -0.075, 0.078, 0.2);
    const eyeR = mesh(SPH(0.042, 4, 3), eyeMat, 0.075, 0.078, 0.2);
    headPivot.add(eyeL, eyeR);
    for (const tx of [-0.085, -0.03, 0.03, 0.085]) {
      const tooth = mesh(CONE(0.022, 0.09, 4), bone, tx, 0.005, 0.19);
      tooth.rotation.x = Math.PI;
      headPivot.add(tooth);
    }
    if (this.def.id !== 'phantom' && this.def.id !== 'nightmare') {
      for (const side of [-1, 1]) {
        const horn = mesh(CONE(0.05, this.def.id === 'butcher' ? 0.34 : 0.24, 4), bone, side * 0.15, 0.23, 0.02);
        horn.rotation.z = -side * 0.62;
        horn.rotation.x = -0.12;
        headPivot.add(horn);
      }
    }
    this.parts.jaw = jaw;

    // arms: long, with bone claws
    const makeArm = (side, length = 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.3, 0.5, 0);
      spine.add(shoulder);
      const upper = mesh(CYL(0.065, 0.085, 0.5 * length, 5), body, 0, -0.25 * length, 0);
      shoulder.add(upper);
      const elbow = new THREE.Group();
      elbow.position.y = -0.5 * length;
      shoulder.add(elbow);
      const fore = mesh(CYL(0.05, 0.07, 0.55 * length, 5), body, 0, -0.27 * length, 0);
      elbow.add(fore);
      const cuff = mesh(CYL(0.075, 0.06, 0.08, 5), dark, 0, -0.53 * length, 0);
      elbow.add(cuff);
      const hand = new THREE.Group();
      hand.position.y = -0.58 * length;
      elbow.add(hand);
      const palm = mesh(BOX(0.09, 0.14, 0.06), dark, 0, 0, 0);
      hand.add(palm);
      for (let i = 0; i < 3; i++) {
        const claw = mesh(CONE(0.024, 0.2, 4), bone, (i - 1) * 0.04, -0.15, 0.02);
        claw.rotation.x = Math.PI;
        hand.add(claw);
      }
      return { shoulder, elbow, hand };
    };
    this.parts.armL = makeArm(-1);
    this.parts.armR = makeArm(1);

    // legs
    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.14, 0.92, 0);
      root.add(hip);
      const thigh = mesh(CYL(0.09, 0.12, 0.5, 5), body, 0, -0.25, 0);
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.y = -0.5;
      hip.add(knee);
      const shin = mesh(CYL(0.06, 0.09, 0.42, 5), dark, 0, -0.21, 0.03);
      knee.add(shin);
      const foot = mesh(BOX(0.14, 0.07, 0.28), dark, 0, -0.42, 0.08);
      knee.add(foot);
      return { hip, knee };
    };
    this.parts.legL = makeLeg(-1);
    this.parts.legR = makeLeg(1);

    // type extras
    const id = this.def.id;
    if (id === 'brute' || id === 'nightmare') {
      const plateL = mesh(BOX(0.2, 0.22, 0.3), dark, -0.32, 0.6, 0);
      const plateR = mesh(BOX(0.2, 0.22, 0.3), dark, 0.32, 0.6, 0);
      spine.add(plateL, plateR);
      for (const side of [-1, 1]) {
        const stud = mesh(CONE(0.05, 0.2, 4), bone, side * 0.36, 0.76, 0);
        stud.rotation.z = -side * 0.4;
        spine.add(stud);
      }
      const fistL = mesh(SPH(0.15, 5, 4), body, 0, -0.62, 0);
      const fistR = mesh(SPH(0.15, 5, 4), body, 0, -0.62, 0);
      this.parts.armL.hand.add(fistL);
      this.parts.armR.hand.add(fistR);
    }
    if (id === 'phantom') {
      body.transparent = true; body.opacity = 0.62; body.depthWrite = false;
      const cloak = mesh(CONE(0.45, 1.3, 6), mat(c.dark, { opacity: 0.5 }), 0, -0.15, 0);
      cloak.rotation.x = Math.PI;
      spine.add(cloak);
      const hood = mesh(CONE(0.32, 0.5, 6), cloth, 0, 0.14, -0.03);
      hood.rotation.x = -0.18;
      headPivot.add(hood);
      this.parts.cloak = cloak;
    }
    if (id === 'screamer') {
      const mouth = mesh(BOX(0.16, 0.2, 0.06), mat('#2b0c0c', { emissive: '#c81a1a', emissiveIntensity: 1.6 }), 0, -0.02, 0.19);
      headPivot.add(mouth);
      for (const tx of [-0.05, 0, 0.05]) {
        const fang = mesh(CONE(0.02, 0.08, 4), bone, tx, 0.05, 0.21);
        fang.rotation.x = Math.PI;
        headPivot.add(fang);
      }
      const neck = mesh(CYL(0.06, 0.1, 0.25, 5), body, 0, -0.12, 0);
      headPivot.add(neck);
      headPivot.position.y = 0.86;
    }
    if (id === 'butcher') {
      // The Hunter: black hood, bone necklace, blood-black apron and glowing cleaver.
      const hood = mesh(SPH(0.285, 6, 5), cloth, 0, 0.1, -0.09);
      hood.scale.set(1.05, 1.12, 0.86);
      headPivot.add(hood);
      const peak = mesh(CONE(0.16, 0.34, 5), cloth, 0, 0.34, -0.13);
      peak.rotation.x = -0.5;
      headPivot.add(peak);
      const apron = mesh(BOX(0.46, 0.8, 0.06), mat('#211012'), 0, 0.12, 0.27);
      spine.add(apron);
      const smear = mesh(BOX(0.34, 0.32, 0.02), mat('#5e1111', { emissive: '#3a0808', emissiveIntensity: 0.7 }), 0, -0.02, 0.305);
      spine.add(smear);
      for (let i = -1; i <= 1; i++) {
        const fang = mesh(CONE(0.03, 0.11, 4), bone, i * 0.09, 0.6 - Math.abs(i) * 0.02, 0.255);
        fang.rotation.x = Math.PI;
        spine.add(fang);
      }
      const cleaver = new THREE.Group();
      cleaver.position.set(0.05, -0.6, 0.36);
      cleaver.rotation.z = -0.18;
      const blade = mesh(BOX(0.34, 0.3, 0.03), mat('#474c55', { emissive: '#15171c', emissiveIntensity: 0.5 }), 0, 0, 0);
      cleaver.add(blade);
      const edge = mesh(BOX(0.35, 0.05, 0.045), mat(c.glow, { emissive: c.glow, emissiveIntensity: 2.4 }), 0, -0.16, 0);
      cleaver.add(edge);
      const handle = mesh(BOX(0.06, 0.22, 0.06), mat('#261812'), 0, -0.22, 0);
      cleaver.add(handle);
      this.parts.armR.hand.add(cleaver);
    }
    if (id === 'stalker') {
      const spineSpike = mesh(CONE(0.06, 0.32, 4), bone, 0, 0.52, -0.22);
      spineSpike.rotation.x = -0.7;
      spine.add(spineSpike);
      const spineSpike2 = mesh(CONE(0.045, 0.26, 4), bone, 0, 0.28, -0.24);
      spineSpike2.rotation.x = -0.8;
      spine.add(spineSpike2);
    }
    if (id === 'nightmare') {
      for (let i = 0; i < 4; i++) {
        const spike = mesh(CONE(0.07, 0.42 + i * 0.06, 4), bone, 0, 0.5 + i * 0.04, -0.22 - i * 0.02);
        spike.rotation.x = -0.5 - i * 0.1;
        spine.add(spike);
      }
      const crown = new THREE.Group();
      crown.position.y = 0.2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const horn = mesh(CONE(0.035, 0.3, 4), bone, Math.cos(a) * 0.17, 0.06, Math.sin(a) * 0.17);
        horn.rotation.z = Math.cos(a) * 0.35;
        horn.rotation.x = -Math.sin(a) * 0.35;
        crown.add(horn);
      }
      headPivot.add(crown);
      const core = mesh(SPH(0.12, 5, 4), glowMat, 0, 0.36, 0.19);
      spine.add(core);
      const extraArmL = makeArm(-1, 0.8);
      const extraArmR = makeArm(1, 0.8);
      extraArmL.shoulder.position.y = 0.22;
      extraArmR.shoulder.position.y = 0.22;
      extraArmL.shoulder.position.x = -0.4;
      extraArmR.shoulder.position.x = 0.4;
      this.parts.extraArms = [extraArmL, extraArmR];
    }

    // ambient glow under the creature
    const glow = new THREE.PointLight(c.glow, 1.5, 6.5, 2);
    glow.position.y = 1.4;
    this.group.add(glow);
    this.parts.glow = glow;
    const ring = mesh(TORUS(0.55, 0.06, 14), mat(c.glow, { emissive: c.glow, emissiveIntensity: 2.6, opacity: 0.8 }), 0, 0.06, 0);
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);
    this.parts.ring = ring;
  }

  setAnim(name) { this.anim = name; }

  update(dt) {
    this.phase += dt * (2.2 + this.speed * 1.9);
    const p = this.phase;
    const { root, spine, head, armL, armR, legL, legR } = this.parts;
    const moving = this.speed > 0.1 && (this.anim === 'walk' || this.anim === 'run');
    const swing = moving ? clamp(this.speed / 2.6, 0.35, 1.35) : 0;
    let spineX = 0.3, armLx = 0.25, armRx = 0.25, legLx = 0, legRx = 0;
    let elbowL = -0.35, elbowR = -0.35, rootY = 0, jawOpen = 0;
    let torsoTwist = 0;

    if (this.anim === 'attack') {
      this.attackT = Math.min(1, this.attackT + dt * 3.4);
      const a = Math.sin(this.attackT * Math.PI);
      armRx = -2.0 * a; armLx = -0.6 * a;
      spineX = 0.3 + 0.4 * a;
      jawOpen = a;
      if (this.attackT >= 1) { this.attackT = 0; this.anim = 'walk'; }
    } else if (this.anim === 'dead') {
      this.deadT = Math.min(1, this.deadT + dt * 1.8);
      root.rotation.z = this.deadT * 1.4;
      root.position.y = -0.1 * this.deadT;
      spineX = 0.6;
    } else if (this.anim === 'roar') {
      jawOpen = 1;
      spineX = 0.05;
      armLx = -0.9; armRx = -0.9;
      head.rotation.x = -0.4;
    } else if (moving) {
      armLx = Math.sin(p) * 0.5 * swing + 0.15;
      armRx = -Math.sin(p) * 0.5 * swing + 0.15;
      legLx = -Math.sin(p) * 0.8 * swing;
      legRx = Math.sin(p) * 0.8 * swing;
      spineX = 0.32 + Math.abs(Math.sin(p)) * 0.05;
      rootY = Math.abs(Math.sin(p)) * 0.04;
      torsoTwist = Math.sin(p) * 0.06;
    } else {
      const b = Math.sin(this.phase * 0.55);
      rootY = b * 0.015;
      spineX = 0.3 + b * 0.03;
      head.rotation.y = b * 0.2;
    }

    const k = damp(10, dt);
    root.position.y = lerp(root.position.y, rootY, k);
    spine.rotation.x = lerp(spine.rotation.x, spineX, k);
    spine.rotation.z = lerp(spine.rotation.z, torsoTwist, k);
    armL.shoulder.rotation.x = lerp(armL.shoulder.rotation.x, armLx, k);
    armR.shoulder.rotation.x = lerp(armR.shoulder.rotation.x, armRx, k);
    armL.shoulder.rotation.z = lerp(armL.shoulder.rotation.z, 0.28, k);
    armR.shoulder.rotation.z = lerp(armR.shoulder.rotation.z, -0.28, k);
    armL.elbow.rotation.x = lerp(armL.elbow.rotation.x, elbowL, k);
    armR.elbow.rotation.x = lerp(armR.elbow.rotation.x, elbowR, k);
    legL.hip.rotation.x = lerp(legL.hip.rotation.x, legLx, k);
    legR.hip.rotation.x = lerp(legR.hip.rotation.x, legRx, k);
    legL.knee.rotation.x = lerp(legL.knee.rotation.x, Math.max(0, -legLx) * 1.2, k);
    legR.knee.rotation.x = lerp(legR.knee.rotation.x, Math.max(0, -legRx) * 1.2, k);
    this.parts.jaw.position.y = lerp(this.parts.jaw.position.y, -0.08 - jawOpen * 0.12, k);
    this.parts.jaw.rotation.x = lerp(this.parts.jaw.rotation.x, jawOpen * 0.5, k);
    if (this.parts.extraArms) {
      this.parts.extraArms[0].shoulder.rotation.x = lerp(this.parts.extraArms[0].shoulder.rotation.x, -armRx * 0.8, k);
      this.parts.extraArms[1].shoulder.rotation.x = lerp(this.parts.extraArms[1].shoulder.rotation.x, -armLx * 0.8, k);
    }
  }

  dispose() { this.group.removeFromParent(); }
}

export function buildMonster(def) {
  const spec = MONSTER_MODEL[def.id];
  if (spec) {
    const model = ModelLibrary.get(spec.key, { lod: false });
    if (model) {
      ModelLibrary.tint(model, (m) => {
        const n = (m.name || '').toLowerCase();
        if (spec.ghost) {
          if (/iron|eye/.test(n)) {
            m.color.set(def.colors.eyes);
            m.emissive.set(def.colors.glow);
            m.emissiveIntensity = 2.2;
          } else {
            m.color.lerp(new THREE.Color('#8f7fc0'), 0.6);
            m.emissive.set(def.colors.glow);
            m.emissiveIntensity = 0.35;
            m.transparent = true;
            m.opacity = 0.8;
            m.depthWrite = false;
            m.needsUpdate = true;
          }
          return;
        }
        tintMonsterMaterial(m, def);
      });
      if (spec.size) ModelLibrary.fit(model, { w: spec.size[0], h: spec.size[1], d: spec.size[2] });
      if (!spec.ghost) mottleMonster(model);
      const rig = new GLBMonsterRig(def, model, spec.key, spec);
      rig.group.userData.kind = 'monster';
      return rig;
    }
  }
  const rig = new MonsterRig(def);
  rig.group.userData.kind = 'monster';
  return rig;
}

/* =========================================================================
 * Structure models
 * ========================================================================= */
const LEVEL_TINT = ['#9b958a', '#c2b49a', '#a9bcc4', '#e8cf8d', '#b8a0ff'];

export function buildStructure(kind, level = 1) {
  const g = new THREE.Group();
  // Models have five visual tiers. Higher levels keep the top-tier look.
  const visualLevel = clamp(level, 1, 5);
  const tint = LEVEL_TINT[visualLevel - 1];
  const KIND_GLOW = {
    electricTrap: '#8fe8ff', slowTrap: '#5ad6a8', generator: '#7fd0e8',
    medStation: '#8fd6b8', researchStation: '#b8a0ff', alarm: '#e86b5f',
    camera: '#ff8a7a', turret: '#e8cf8d', missile: '#ff9a4a', impaler: '#8fe8ff', bed: '#ffd9a0',
    barricade: '#e8cf8d', repairStation: '#e8a743', expand: '#8fd6ff',
    copperOre: '#d9864a', silverOre: '#cfd8e3', goldOre: '#ffd76a', crystalOre: '#b8a0ff'
  };
  const glowColor = KIND_GLOW[kind] || tint;
  const wood = mat('#5a4432');
  const metal = mat('#6a7178');
  const dark = mat('#26262c');
  const glow = mat(glowColor, { emissive: glowColor, emissiveIntensity: 0.7 + visualLevel * 0.12 });
  const extras = { level, tint, animated: [] };

  // Real GLB models replace the code-built bed, turret, generator and ores.
  if (buildModelStructure(kind, visualLevel, g, extras, { glowColor, glow, wood, metal, dark, tint })) {
    g.userData.extras = extras;
    return g;
  }

  switch (kind) {
    case 'bed': {
      // Rustic low-poly villager bed: timber frame, straw mattress, patchwork quilt.
      const bedWood = mat(['#6a4a2c', '#5e4126', '#6f5230', '#54391f', '#7a5a34'][visualLevel - 1]);
      const bedWoodDark = mat('#3f2b18');
      const strawMat = mat(['#d6c283', '#dccb92', '#cfba78', '#e2d29c', '#d8c58a'][visualLevel - 1]);
      g.add(mesh(BOX(1.12, 0.22, 1.9), bedWoodDark, 0, 0.14, 0));
      g.add(mesh(BOX(1.02, 0.2, 1.72), strawMat, 0, 0.4, 0));
      for (const z of [-0.78, -0.26, 0.26, 0.78]) {
        g.add(mesh(BOX(1.04, 0.035, 0.05), mat('#b59f60'), 0, 0.512, z));
      }
      for (const [x, z] of [[-0.54, -0.92], [0.54, -0.92], [-0.54, 0.92], [0.54, 0.92]]) {
        g.add(mesh(CYL(0.06, 0.07, 0.74, 5), bedWoodDark, x, 0.37, z));
        g.add(mesh(SPH(0.075, 5, 4), bedWood, x, 0.78, z));
      }
      g.add(mesh(BOX(1.14, 0.52, 0.08), bedWood, 0, 0.66, -0.95));
      g.add(mesh(BOX(1.2, 0.08, 0.11), bedWoodDark, 0, 0.94, -0.95));
      g.add(mesh(BOX(1.14, 0.3, 0.08), bedWood, 0, 0.54, 0.95));
      g.add(mesh(BOX(1.2, 0.07, 0.11), bedWoodDark, 0, 0.72, 0.95));
      // Patchwork quilt.
      const quiltBase = mat(['#7d4a3a', '#8a5530', '#3f5a5c', '#8a6a30', '#553f70'][visualLevel - 1]);
      g.add(mesh(BOX(1.04, 0.1, 1.02), quiltBase, 0, 0.55, 0.35));
      const patchCols = ['#c9a45c', '#8a4f3a', '#5b6f5a', '#e0d2b0', '#7a5a80'];
      for (let i = 0; i < 6; i++) {
        const px = i % 2 === 0 ? -0.25 : 0.25;
        const pz = -0.06 + (i % 3) * 0.33;
        g.add(mesh(BOX(0.46, 0.02, 0.28), mat(patchCols[(i + visualLevel) % patchCols.length]), px, 0.61, pz));
      }
      g.add(mesh(BOX(1.06, 0.04, 0.1), mat(patchCols[visualLevel % patchCols.length]), 0, 0.6, -0.16));
      // Straw pillow.
      g.add(mesh(BOX(0.72, 0.15, 0.36), mat('#e4dcc8'), 0, 0.56, -0.66));
      g.add(mesh(BOX(0.78, 0.03, 0.42), mat('#c9bfa6'), 0, 0.505, -0.66));
      if (visualLevel >= 3) {
        g.add(mesh(CYL(0.035, 0.04, 0.14, 5), mat('#e4dcc8'), 0.46, 1.02, -0.95));
        const flame = mesh(SPH(0.05, 5, 4), mat('#ffcf7a', { emissive: '#ffb347', emissiveIntensity: 2.2 }), 0.46, 1.13, -0.95);
        g.add(flame);
        extras.animated.push(flame);
      }
      if (visualLevel >= 4) {
        g.add(mesh(BOX(1.06, 0.04, 0.24), mat(['#e8a743', '#d8c27a', '#b8a0ff'][visualLevel - 4]), 0, 0.62, 0.76));
      }
      if (visualLevel >= 5) {
        g.add(mesh(CONE(0.09, 0.16, 4), mat('#e8cf8d', { emissive: '#6a4f14', emissiveIntensity: 0.5 }), 0, 1.06, -0.95));
        g.add(mesh(BOX(1.03, 0.03, 0.08), glow, 0, 0.69, 0.66));
      }
      extras.bedTop = { x: 0, y: 0.55, z: 0 };
      break;
    }
    case 'barricade': {
      for (let i = 0; i < 3; i++) {
        const plank = mesh(BOX(1.5, 0.22, 0.1), wood, 0, 0.35 + i * 0.28, 0);
        plank.rotation.z = (i - 1) * 0.04;
        g.add(plank);
      }
      if (level >= 2) g.add(mesh(BOX(1.62, 0.1, 0.12), metal, 0, 0.5, 0.03));
      if (level >= 3) g.add(mesh(BOX(1.64, 0.1, 0.12), metal, 0, 0.82, 0.03));
      if (level >= 4) g.add(mesh(BOX(1.2, 0.03, 0.02), glow, 0, 0.66, 0.09));
      break;
    }
    case 'turret': {
      // Villager watchtower: stone footing, timber post and a heavy ballista.
      const stone = mat(['#6b665e', '#716b62', '#666058', '#777168', '#6e6860'][visualLevel - 1]);
      const timber = mat('#6a4a2e');
      const timberDark = mat('#432c1a');
      const rope = mat('#b59a6a');
      const iron = mat(['#4a5058', '#5b626a', '#4c535b', '#606871', '#525a64'][visualLevel - 1]);
      const accentColor = ['#7fae6a', '#e8a743', '#8fd6b8', '#e8cf8d', '#b8a0ff'][visualLevel - 1];
      const accentMat = mat(accentColor, { emissive: accentColor, emissiveIntensity: 0.35 });
      const runeMat = mat(glowColor, { emissive: glowColor, emissiveIntensity: 2.2 });
      g.add(mesh(CYL(0.42, 0.56, 0.26, 7), stone, 0, 0.13, 0));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        g.add(mesh(BOX(0.24, 0.2, 0.22), mat('#5a554e'), Math.cos(a) * 0.42, 0.1, Math.sin(a) * 0.42));
      }
      g.add(mesh(CYL(0.13, 0.19, 0.72, 6), timber, 0, 0.62, 0));
      for (const [y, r] of [[0.42, 0.178], [0.56, 0.168]]) {
        const lash = mesh(TORUS(r, 0.028, 8), rope, 0, y, 0);
        lash.rotation.x = Math.PI / 2;
        g.add(lash);
      }
      if (visualLevel >= 2) {
        const brace = mesh(TORUS(0.165, 0.035, 8), iron, 0, 0.88, 0);
        brace.rotation.x = Math.PI / 2;
        g.add(brace);
      }
      if (visualLevel >= 3) {
        const pole = mesh(CYL(0.022, 0.022, 0.5, 5), timberDark, 0.22, 0.72, -0.06);
        g.add(pole);
        g.add(mesh(BOX(0.04, 0.4, 0.24), accentMat, 0.22, 0.64, 0.09));
      }
      const head = new THREE.Group();
      head.position.y = 1.0;
      g.add(head);
      head.add(mesh(CYL(0.36, 0.3, 0.1, 7), timber, 0, 0.03, 0.02));
      head.add(mesh(BOX(0.16, 0.14, 0.78), timberDark, 0, 0.13, 0.12));
      for (const side of [-1, 1]) {
        const limb = mesh(BOX(0.54, 0.07, 0.09), timber, side * 0.29, 0.16, 0.38);
        limb.rotation.y = side * 0.34;
        head.add(limb);
        head.add(mesh(BOX(0.07, 0.08, 0.1), iron, side * 0.54, 0.16, 0.3));
      }
      const stringL = mesh(BOX(0.36, 0.016, 0.016), rope, -0.25, 0.17, 0.26);
      stringL.rotation.y = -0.22;
      const stringR = mesh(BOX(0.36, 0.016, 0.016), rope, 0.25, 0.17, 0.26);
      stringR.rotation.y = 0.22;
      head.add(stringL, stringR);
      const shaft = mesh(CYL(0.035, 0.045, 0.78, 5), mat('#2e2620'), 0, 0.21, 0.44);
      shaft.rotation.x = Math.PI / 2;
      head.add(shaft);
      const boltHead = mesh(CONE(0.075, 0.2, 4), iron, 0, 0.21, 0.93);
      boltHead.rotation.x = Math.PI / 2;
      head.add(boltHead);
      head.add(mesh(BOX(0.14, 0.12, 0.14), accentMat, 0, 0.21, 0.06));
      // Glowing rune crystal powers the ballista.
      const core = mesh(SPH(0.085, 6, 4), runeMat, 0, 0.3, 0.0);
      head.add(core);
      extras.animated.push(core);
      if (visualLevel >= 4) {
        head.add(mesh(BOX(0.2, 0.03, 0.62), runeMat, 0, 0.205, 0.22));
        head.add(mesh(BOX(0.24, 0.035, 0.56), runeMat, 0, 0.085, 0.16));
      }
      if (visualLevel >= 5) {
        const ring = mesh(TORUS(0.38, 0.035, 12), runeMat, 0, 0.085, 0.02);
        ring.rotation.x = Math.PI / 2;
        head.add(ring);
        extras.animated.push(ring);
      }
      extras.head = head;
      extras.muzzle = new THREE.Vector3(0, 1.22, 0.96);
      break;
    }
    case 'impaler': {
      // Wayne's Impaler: a harpoon ballista with an ice-blue diamond core.
      const ice = mat('#8fe8ff', { emissive: '#4fc8e8', emissiveIntensity: 1.4 });
      const gemMat = mat('#dff8ff', { emissive: '#8fe8ff', emissiveIntensity: 2.0 });
      const steel = mat('#7c8894');
      const timber = mat('#3e4a52');
      g.add(mesh(CYL(0.42, 0.58, 0.28, 7), mat('#56646e'), 0, 0.14, 0));
      g.add(mesh(CYL(0.3, 0.38, 0.22, 7), timber, 0, 0.38, 0));
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3 + 0.5;
        const leg = mesh(BOX(0.1, 0.62, 0.12), steel, Math.cos(a) * 0.3, 0.34, Math.sin(a) * 0.3);
        leg.rotation.y = -a;
        leg.rotation.z = Math.cos(a) * 0.3;
        leg.rotation.x = -Math.sin(a) * 0.3;
        g.add(leg);
      }
      const ring = mesh(TORUS(0.46, 0.035, 16), ice, 0, 0.16, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      extras.animated.push(ring);
      const head = new THREE.Group();
      head.position.y = 0.84;
      g.add(head);
      head.add(mesh(BOX(0.16, 0.14, 0.9), timber, 0, 0.08, 0.16));
      for (const side of [-1, 1]) {
        const arm = mesh(BOX(0.58, 0.07, 0.08), steel, side * 0.27, 0.16, 0.44);
        arm.rotation.y = side * 0.3;
        head.add(arm);
        head.add(mesh(SPH(0.06, 5, 4), ice, side * 0.5, 0.16, 0.52));
      }
      const shaft = mesh(CYL(0.032, 0.042, 1.0, 5), mat('#a9bcc8'), 0, 0.18, 0.56);
      shaft.rotation.x = Math.PI / 2;
      head.add(shaft);
      const tip = mesh(CONE(0.09, 0.28, 4), gemMat, 0, 0.18, 1.17);
      tip.rotation.x = Math.PI / 2;
      head.add(tip);
      const spool = mesh(CYL(0.12, 0.12, 0.09, 8), ice, -0.24, 0.14, 0.02);
      spool.rotation.z = Math.PI / 2;
      head.add(spool);
      const core = mesh(BOX(0.17, 0.17, 0.17), gemMat, 0, 0.34, 0.0);
      core.rotation.set(Math.PI / 4, 0, Math.PI / 4);
      head.add(core);
      extras.animated.push(core);
      extras.head = head;
      extras.muzzle = new THREE.Vector3(0, 1.15, 1.1);
      break;
    }
    case 'electricTrap': {
      const plate = mesh(CYL(1.05, 1.05, 0.05, 8), dark, 0, 0.03, 0);
      g.add(plate);
      const ring = mesh(TORUS(1.0, 0.04, 12), glow, 0, 0.07, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      for (let i = 0; i < 4; i++) {
        const bolt = mesh(BOX(0.06, 0.02, 0.64), glow, 0, 0.08, 0);
        bolt.rotation.y = (i / 4) * Math.PI;
        g.add(bolt);
        extras.animated.push(bolt);
      }
      extras.animated.push(ring);
      break;
    }
    case 'slowTrap': {
      const pool = mesh(CYL(1.05, 1.05, 0.03, 10), mat('#2d3b3a', { opacity: 0.86 }), 0, 0.02, 0);
      g.add(pool);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const bubble = mesh(SPH(0.1 + i * 0.015, 5, 3), mat('#4a6a63', { emissive: '#31554e', emissiveIntensity: 0.5 }), Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5);
        g.add(bubble);
        extras.animated.push(bubble);
      }
      break;
    }
    case 'generator': {
      const body = mesh(BOX(0.9, 0.72, 1.3), mat('#4a4f4a'), 0, 0.4, 0);
      g.add(body);
      const top = mesh(BOX(0.96, 0.1, 1.36), metal, 0, 0.8, 0);
      g.add(top);
      for (let i = 0; i < 4; i++) {
        g.add(mesh(BOX(0.94, 0.04, 0.06), dark, 0, 0.2 + i * 0.12, 0.66));
      }
      const fan = mesh(CYL(0.2, 0.2, 0.06, 6), dark, 0.28, 0.46, -0.67);
      fan.rotation.x = Math.PI / 2;
      g.add(fan);
      extras.animated.push(fan);
      const pipe = mesh(CYL(0.07, 0.08, 0.55, 6), metal, -0.32, 1.0, -0.42);
      g.add(pipe);
      const light = mesh(SPH(0.055, 5, 3), mat('#7fd0e8', { emissive: '#7fd0e8', emissiveIntensity: 2 }), 0.3, 0.66, 0.66);
      g.add(light);
      extras.animated.push(light);
      extras.fan = fan;
      break;
    }
    case 'camera': {
      const bracket = mesh(BOX(0.1, 0.1, 0.34), dark, 0, 0.2, 0);
      g.add(bracket);
      const mount = mesh(BOX(0.12, 0.34, 0.12), metal, 0, 0.02, 0);
      g.add(mount);
      const camBody = mesh(BOX(0.24, 0.2, 0.4), mat('#3c4048'), 0, 0.22, 0.2);
      g.add(camBody);
      const lens = mesh(CYL(0.07, 0.08, 0.07, 6), mat('#c8382f', { emissive: '#c8382f', emissiveIntensity: 1.6 }), 0, 0.22, 0.42);
      lens.rotation.x = Math.PI / 2;
      g.add(lens);
      const led = mesh(SPH(0.022, 4, 3), mat('#7fffc8', { emissive: '#7fffc8', emissiveIntensity: 2 }), 0.08, 0.3, 0.36);
      g.add(led);
      extras.animated.push(led);
      break;
    }
    case 'repairStation': {
      const bench = mesh(BOX(1.3, 0.1, 0.6), wood, 0, 0.62, 0);
      g.add(bench);
      for (const [x, z] of [[-0.55, -0.2], [0.55, -0.2], [-0.55, 0.2], [0.55, 0.2]]) {
        g.add(mesh(BOX(0.08, 0.62, 0.08), metal, x, 0.31, z));
      }
      const box = mesh(BOX(0.4, 0.2, 0.24), mat('#a8352c'), 0, 0.77, 0);
      g.add(box);
      const wrench = mesh(BOX(0.06, 0.04, 0.34), metal, 0.4, 0.7, 0.1);
      g.add(wrench);
      const lamp = mesh(SPH(0.06, 5, 3), mat('#e8a743', { emissive: '#e8a743', emissiveIntensity: 1.6 }), 0, 1.0, 0);
      g.add(lamp);
      extras.animated.push(lamp);
      break;
    }
    case 'medStation': {
      const cabinet = mesh(BOX(0.9, 1.35, 0.34), mat('#d6d2c8'), 0, 0.7, 0);
      g.add(cabinet);
      const doorLine = mesh(BOX(0.86, 0.88, 0.02), mat('#c2bdb2'), 0, 0.75, 0.18);
      g.add(doorLine);
      const crossV = mesh(BOX(0.1, 0.4, 0.03), mat('#3f9a7a', { emissive: '#2f8a6a', emissiveIntensity: 0.8 }), 0, 0.82, 0.2);
      const crossH = mesh(BOX(0.34, 0.1, 0.03), mat('#3f9a7a', { emissive: '#2f8a6a', emissiveIntensity: 0.8 }), 0, 0.82, 0.2);
      g.add(crossV, crossH);
      const light = mesh(SPH(0.05, 5, 3), mat('#8fd6b8', { emissive: '#8fd6b8', emissiveIntensity: 2 }), 0.32, 1.25, 0.2);
      g.add(light);
      extras.animated.push(light);
      break;
    }
    case 'researchStation': {
      const desk = mesh(BOX(1.3, 0.1, 0.7), wood, 0, 0.72, 0);
      g.add(desk);
      for (const [x, z] of [[-0.58, -0.28], [0.58, -0.28], [-0.58, 0.28], [0.58, 0.28]]) {
        g.add(mesh(BOX(0.07, 0.72, 0.07), metal, x, 0.36, z));
      }
      const monitor = mesh(BOX(0.62, 0.4, 0.05), dark, 0, 1.0, -0.14);
      g.add(monitor);
      const screen = mesh(BOX(0.52, 0.3, 0.02), mat('#7fd0e8', { emissive: '#5fa8c8', emissiveIntensity: 1.1 }), 0, 1.0, -0.11);
      g.add(screen);
      const stand = mesh(BOX(0.1, 0.2, 0.08), metal, 0, 0.87, -0.14);
      g.add(stand);
      for (let i = 0; i < 3; i++) g.add(mesh(BOX(0.22, 0.02, 0.3), mat('#d8d2c4'), -0.4 + i * 0.4, 0.79, 0.24));
      extras.animated.push(screen);
      break;
    }
    case 'alarm': {
      const box = mesh(BOX(0.26, 0.3, 0.14), mat('#8a2f26'), 0, 0.22, 0);
      g.add(box);
      const dome = mesh(SPH(0.13, 7, 5), mat('#e86b5f', { emissive: '#e8423a', emissiveIntensity: 1.6 }), 0, 0.42, 0);
      g.add(dome);
      extras.animated.push(dome);
      extras.dome = dome;
      break;
    }
    case 'copperOre':
    case 'silverOre':
    case 'goldOre':
    case 'crystalOre': {
      const style = {
        copperOre: { color: '#d9864a', tier: 1, rocks: 3, shards: 3 },
        silverOre: { color: '#cfd8e3', tier: 2, rocks: 3, shards: 4 },
        goldOre: { color: '#ffd76a', tier: 3, rocks: 4, shards: 5 },
        crystalOre: { color: '#b8a0ff', tier: 4, rocks: 4, shards: 6 }
      }[kind];
      g.add(mesh(CYL(0.58, 0.7, 0.2, 7), mat('#2a2624'), 0, 0.1, 0));
      const rockMat = mat('#403a34');
      for (let i = 0; i < style.rocks; i++) {
        const a = (i / style.rocks) * Math.PI * 2 + 0.4;
        const rock = mesh(ICO(0.3 + (i % 2) * 0.05), rockMat, Math.cos(a) * 0.36, 0.3 + (i % 2) * 0.07, Math.sin(a) * 0.36);
        rock.rotation.set(i * 1.1, i * 1.7, i * 0.5);
        rock.scale.set(1, 0.8, 1);
        g.add(rock);
      }
      const crystalMat = mat(style.color, { emissive: style.color, emissiveIntensity: 0.55 + style.tier * 0.15 });
      for (let i = 0; i < style.shards; i++) {
        const a = (i / style.shards) * Math.PI * 2 + (i % 2) * 0.3;
        const r = i === 0 ? 0 : 0.18 + (i % 3) * 0.11;
        const h = 0.42 + style.tier * 0.08 + (i % 2) * 0.16;
        const shard = mesh(CONE(0.1 + (i % 2) * 0.035, h, 4), crystalMat, Math.cos(a) * r, 0.32 + h * 0.45, Math.sin(a) * r);
        shard.rotation.z = i === 0 ? 0 : Math.cos(a) * 0.32;
        shard.rotation.x = i === 0 ? 0 : Math.sin(a) * 0.32;
        g.add(shard);
      }
      extras.oreTier = style.tier;
      break;
    }
    case 'expand': {
      // Expansion Gear: a field projector with four pylons and a floating core.
      g.add(mesh(CYL(0.72, 0.84, 0.12, 8), mat('#3d434b'), 0, 0.06, 0));
      const ringMat = mat(glowColor, { emissive: glowColor, emissiveIntensity: 1.8 });
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const px = Math.cos(a) * 0.62, pz = Math.sin(a) * 0.62;
        g.add(mesh(BOX(0.12, 0.85, 0.12), metal, px, 0.48, pz));
        const cap = mesh(SPH(0.09, 6, 4), ringMat, px, 0.95, pz);
        g.add(cap);
        extras.animated.push(cap);
      }
      const r1 = mesh(TORUS(0.5, 0.035, 18), ringMat, 0, 0.62, 0);
      r1.rotation.x = Math.PI / 2;
      const r2 = mesh(TORUS(0.32, 0.03, 16), mat(glowColor), 0, 0.62, 0);
      r2.rotation.x = Math.PI / 2;
      g.add(r1, r2);
      extras.animated.push(r1, r2);
      const core = mesh(BOX(0.34, 0.34, 0.34), mat(glowColor, { emissive: glowColor, emissiveIntensity: 1.4, transparent: true, opacity: 0.85 }), 0, 1.05, 0);
      core.rotation.set(Math.PI / 4, Math.PI / 4, 0);
      g.add(core);
      extras.animated.push(core);
      break;
    }
    default:
      g.add(mesh(BOX(0.8, 0.8, 0.8), metal, 0, 0.4, 0));
  }
  g.userData.extras = extras;
  return g;
}

/* =========================================================================
 * Props
 * ========================================================================= */
export function buildProp(kind, palette = {}) {
  const g = new THREE.Group();
  if (buildModelProp(kind, g, palette)) return g;
  const wood = mat('#4b3a2c');
  const metal = mat('#5c6268');
  const dark = mat('#212126');
  switch (kind) {
    case 'table':
      g.add(mesh(BOX(1.9, 0.1, 0.9), wood, 0, 0.76, 0));
      g.add(mesh(BOX(1.7, 0.06, 0.16), metal, 0, 0.3, 0));
      for (const [x, z] of [[-0.85, -0.36], [0.85, -0.36], [-0.85, 0.36], [0.85, 0.36]]) {
        g.add(mesh(BOX(0.09, 0.75, 0.09), metal, x, 0.38, z));
      }
      break;
    case 'chair':
      g.add(mesh(BOX(0.46, 0.08, 0.46), wood, 0, 0.44, 0));
      g.add(mesh(BOX(0.46, 0.5, 0.07), wood, 0, 0.7, -0.2));
      for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
        g.add(mesh(BOX(0.06, 0.44, 0.06), dark, x, 0.22, z));
      }
      break;
    case 'locker':
      g.add(mesh(BOX(0.9, 1.9, 0.5), mat('#3e4a4a'), 0, 0.95, 0));
      g.add(mesh(BOX(0.86, 0.03, 0.52), dark, 0, 1.38, 0));
      for (let i = 0; i < 3; i++) g.add(mesh(BOX(0.5, 0.02, 0.02), dark, 0, 0.6 + i * 0.2, 0.26));
      g.add(mesh(BOX(0.05, 0.2, 0.06), metal, 0.35, 0.95, 0.27));
      break;
    case 'barrel':
      g.add(mesh(CYL(0.32, 0.36, 0.95, 8), mat('#5d4a32'), 0, 0.48, 0));
      g.add(mesh(TORUS(0.34, 0.03, 10), dark, 0, 0.7, 0));
      g.add(mesh(TORUS(0.34, 0.03, 10), dark, 0, 0.28, 0));
      break;
    case 'crate':
      g.add(mesh(BOX(0.8, 0.8, 0.8), wood, 0, 0.4, 0));
      g.add(mesh(BOX(0.84, 0.06, 0.84), dark, 0, 0.77, 0));
      g.add(mesh(BOX(0.84, 0.06, 0.84), dark, 0, 0.03, 0));
      break;
    case 'plant':
      g.add(mesh(CYL(0.18, 0.24, 0.34, 7), mat('#6a4a38'), 0, 0.17, 0));
      for (let i = 0; i < 5; i++) {
        const leaf = mesh(CONE(0.1, 0.7, 4), mat('#3c5a3a'), Math.sin(i * 2.1) * 0.12, 0.62, Math.cos(i * 2.1) * 0.12);
        leaf.rotation.z = Math.sin(i * 2.1) * 0.5;
        leaf.rotation.x = Math.cos(i * 2.1) * 0.4;
        g.add(leaf);
      }
      break;
    case 'poster': {
      const tex = posterTexture(palette.variant || 'map');
      const m = new THREE.MeshLambertMaterial({ map: tex });
      const p = new THREE.Mesh(PLANE(0.9, 1.1), m);
      p.position.y = 1.7;
      g.add(p);
      break;
    }
    case 'lamp': {
      const box = mesh(BOX(0.5, 0.08, 0.16), dark, 0, 2.55, 0);
      g.add(box);
      const panel = mesh(BOX(0.44, 0.04, 0.13), mat(palette.light || '#ffe1a8', { emissive: palette.light || '#ffe1a8', emissiveIntensity: 1.6 }), 0, 2.5, 0);
      g.add(panel);
      g.userData.lightPanel = panel;
      break;
    }
    case 'sink':
      g.add(mesh(BOX(0.9, 0.18, 0.6), mat('#b9bdb8'), 0, 0.88, 0));
      g.add(mesh(BOX(0.1, 0.5, 0.1), metal, 0, 1.1, -0.22));
      g.add(mesh(CYL(0.24, 0.2, 0.9, 7), mat('#b9bdb8'), 0, 0.45, 0.08));
      break;
    case 'vending':
      g.add(mesh(BOX(1.0, 1.95, 0.6), mat('#3a4450'), 0, 0.98, 0));
      g.add(mesh(BOX(0.78, 1.2, 0.04), mat('#7fd0e8', { emissive: '#4a90a8', emissiveIntensity: 0.7 }), 0, 1.4, 0.32));
      for (let i = 0; i < 3; i++) g.add(mesh(BOX(0.7, 0.04, 0.02), dark, 0, 1.0 + i * 0.22, 0.35));
      break;
    case 'stairs': {
      for (let i = 0; i < 5; i++) {
        g.add(mesh(BOX(2.0, 0.16, 0.4), mat('#4a4640'), 0, 0.08 + i * 0.16, i * 0.4));
      }
      g.add(mesh(BOX(0.08, 0.9, 2.1), metal, -0.96, 0.6, 0.8));
      g.add(mesh(BOX(0.08, 0.9, 2.1), metal, 0.96, 0.6, 0.8));
      break;
    }
    case 'window': {
      const frame = mesh(BOX(1.6, 1.5, 0.12), dark, 0, 1.7, 0);
      g.add(frame);
      const glass = mesh(PLANE(1.36, 1.26), mat(palette.light || '#4a6a8a', { emissive: '#1e3348', emissiveIntensity: 0.6 }), 0, 1.7, 0.08);
      g.add(glass);
      g.add(mesh(BOX(0.06, 1.3, 0.05), dark, 0, 1.7, 0.1));
      break;
    }
    case 'scrap': {
      for (let i = 0; i < 4; i++) {
        const bit = mesh(BOX(0.3 - i * 0.04, 0.05, 0.22), metal, Math.sin(i * 2.3) * 0.18, 0.06 + i * 0.05, Math.cos(i * 1.7) * 0.18);
        bit.rotation.y = i * 1.2;
        bit.rotation.z = 0.2 * (i % 2 ? 1 : -1);
        g.add(bit);
      }
      const glint = mesh(SPH(0.05, 4, 3), mat('#e8d9a0', { emissive: '#e8c46a', emissiveIntensity: 1.4 }), 0.1, 0.28, 0.06);
      g.add(glint);
      g.userData.glint = glint;
      break;
    }
    case 'blood': {
      const p = new THREE.Mesh(new THREE.CircleGeometry(0.7, 7), new THREE.MeshBasicMaterial({ color: '#3d0f0c', transparent: true, opacity: 0.75, depthWrite: false }));
      p.rotation.x = -Math.PI / 2;
      p.position.y = 0.012;
      g.add(p);
      break;
    }
    case 'counter':
      g.add(mesh(BOX(2.4, 0.9, 0.7), mat('#4a4038'), 0, 0.45, 0));
      g.add(mesh(BOX(2.5, 0.08, 0.8), mat('#8a8378'), 0, 0.94, 0));
      break;
    default:
      g.add(mesh(BOX(0.5, 0.5, 0.5), wood, 0, 0.25, 0));
  }
  return g;
}

/* =========================================================================
 * Imported high-detail models (GLB)
 * These wrappers keep the same interface as Character / MonsterRig so the
 * player, survivor AI and monster AI code stays unchanged. Every builder
 * above only uses these when the matching model has loaded.
 * ========================================================================= */
// One real figure per role: Grab3D humans (CC0, rigged walk/run, decimated +
// painted scars/tattoos) plus the Gorgehold Scout for Ellis. `size` shapes the
// body: [width, height, depth] — fit, lean or hulking.
const SURVIVOR_MODEL = {
  mara: { key: 'char:mara', size: [0.97, 0.98, 0.97] },      // knit sweater, jeans, 1.62 m
  ellis: { key: 'char:ellis', size: [1.03, 1.0, 1.03] },      // hard hat, hi-vis vest, builder 1.82 m
  ivo: { key: 'char:ivo', size: [0.94, 1.0, 0.94] },          // long dark hair, leather, lean 1.80 m
  sable: { key: 'char:sable', size: [1.0, 1.0, 1.0] },        // combat medic, fit 1.70 m
  juno: { key: 'char:juno', size: [1.03, 1.0, 1.03] },        // black tank, tool belt, fit 1.70 m
  theo: { key: 'char:theo', size: [1.13, 1.03, 1.13] },       // grey moustache, overalls, hulking 1.85 m
  vera: { key: 'char:vera', size: [0.95, 1.0, 0.95] },        // flight jacket, lean 1.72 m
  bram: { key: 'char:bram', size: [1.09, 1.01, 1.09] },       // white beard, rain jacket, stocky 1.78 m
  nia: { key: 'char:nia', size: [0.94, 0.95, 0.94] },         // athlete, light 1.63 m
  kestrel: { key: 'char:kestrel', size: [0.96, 1.01, 0.96] }, // shaved head, techwear, tall lean 1.84 m
  // Original skinned models built for Haunte Hall (CC0): unique mesh, rig and
  // idle/walk/run/grasp clips per survivor, authored by scripts/build-survivor-models.mjs.
  shawn: { key: 'char:shawn', size: [0.92, 0.92, 0.92] },   // broker: slate coat, gold trim, wide-brim hat
  tiff: { key: 'char:tiff', size: [0.96, 0.96, 0.96] },     // bruiser: broad shoulders, wraps, ponytail
  jess: { key: 'char:jess', size: [0.95, 0.95, 0.95] },     // guardian: pauldrons, helm, tower shield
  wayne: { key: 'char:wayne', size: [0.94, 0.94, 0.94] }    // cursed: gaunt hooded cloak, cyan shards
};

// Fallback for the four newer survivors: the earlier tinted/scaled reuse of
// core CC0 figures, used only if the new GLB is missing or fails to load.
const SURVIVOR_MODEL_FALLBACK = {
  shawn: { key: 'char:ivo', size: [0.96, 1.0, 0.96], tint: { hue: 0.09, sat: 0.55, light: 0.0 } },
  tiff: { key: 'char:juno', size: [1.03, 1.0, 1.03], tint: { hue: -0.02, sat: 0.55, light: 0.0 } },
  jess: { key: 'char:sable', size: [1.0, 1.0, 1.0], tint: { hue: 0.47, sat: 0.45, light: 0.02 } },
  wayne: { key: 'char:kestrel', size: [0.97, 1.01, 0.97], tint: { hue: 0.53, sat: 0.42, light: 0.03 } }
};

const MONSTER_MODEL = {
  stalker: { key: 'mon:stalker' },
  brute: { key: 'mon:brute' },
  phantom: { key: 'mon:phantom', ghost: true },
  screamer: { key: 'mon:screamer' },
  butcher: { key: 'mon:butcher' },
  nightmare: { key: 'mon:nightmare', size: [1.6, 2.7, 1.6] }
};

function applyColorShift(root, tint) {
  const hue = ((Number(tint?.hue) || 0) % 1 + 1) % 1;
  const sat = Math.min(0.5, Math.abs(Number(tint?.sat) || 0) * 0.7);
  const light = Math.max(0.6, Math.min(0.85, 0.75 + (Number(tint?.light) || 0)));
  ModelLibrary.tint(root, (m) => {
    const n = (m.name || '').toLowerCase();
    if (/lamp|warn|ember|glow|eye/.test(n)) return;
    if (!m.color) return;
    if (m.map) {
      // Textured GLB figures have a white base colour. Multiply it with a
      // restrained HSL tint so the shared atlas takes the survivor's hue
      // without washing out the painted detail.
      m.color.multiply(new THREE.Color().setHSL(hue, sat, light));
    } else {
      m.color.offsetHSL(tint.hue || 0, tint.sat || 0, tint.light || 0);
    }
    m.needsUpdate = true;
  });
}

const mottledGeo = new WeakSet();

/** Add cheap per-vertex mottling so untextured monster skins are not flat. */
function mottleMonster(root) {
  root.traverse((o) => {
    if (!o.isMesh && !o.isSkinnedMesh) return;
    const geo = o.geometry;
    if (!geo || mottledGeo.has(geo)) return;
    mottledGeo.add(geo);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => m && m.map)) return; // textured skins keep their atlas
    const pos = geo.getAttribute('position');
    if (!pos) return;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
      const grain = h - Math.floor(h);
      const patch = Math.sin(x * 2.1 + 0.7) * Math.sin(y * 1.7 + 1.3) * Math.sin(z * 2.3 + 2.1);
      const v = 0.78 + grain * 0.3 + patch * 0.12;
      colors[i * 3] = v;
      colors[i * 3 + 1] = v * (0.93 + grain * 0.09);
      colors[i * 3 + 2] = v * (0.88 + grain * 0.12);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    for (const m of mats) if (m) { m.vertexColors = true; m.needsUpdate = true; }
  });
}

function tintMonsterMaterial(m, def) {
  // Textured models keep their own atlas colours and emissive map.
  if (m.map) return;
  const n = (m.name || '').toLowerCase();
  const glow = new THREE.Color(def.colors.glow);
  const eyes = new THREE.Color(def.colors.eyes);
  const body = new THREE.Color(def.colors.body);
  if (/lamp|warn|ember|glow|eye|bio/.test(n)) {
    if (m.color) m.color.copy(eyes);
    if (m.emissive) { m.emissive.copy(glow); m.emissiveIntensity = 2.0; }
    return;
  }
  if (m.color) {
    m.color.lerp(body, 0.6);
    if (/rubber|black|dark|sole/.test(n)) m.color.multiplyScalar(0.45);
  }
  if (m.emissive) { m.emissive.copy(new THREE.Color(def.colors.dark)); m.emissiveIntensity = 0.3; }
}

/** Survivor driven by a GLB model (one-shot clips, walk/run, sleep and death). */
class GLBCharacter {
  constructor(def, model, key, opts = {}) {
    this.group = new THREE.Group();
    this.parts = {};
    this.anim = 'idle';
    this.speed = 0;
    this.attackT = 0;
    this.deadT = 0;
    this.phase = Math.random() * 6;
    this.opts = opts;
    this.rig = new THREE.Group();
    this.rig.add(model);
    this.group.add(this.rig);
    // Body length along the lying axis, so sleepers fit on a bed.
    const bodyBox = new THREE.Box3().setFromObject(model);
    const bodyH = bodyBox.isEmpty() ? 1.7 : bodyBox.getSize(new THREE.Vector3()).y;
    this.sleepZ = clamp(bodyH, 1.4, 2.0) * 0.5;
    const entry = ModelLibrary.entry(key);
    this.clips = entry?.clips || [];
    // A model with LOD levels needs one mixer per level so the simplified
    // mesh keeps animating when the camera is far away.
    this.lod = null;
    model.traverse((o) => { if (!this.lod && o.isLOD) this.lod = o; });
    this.tracks = [];
    this._mode = null;
    if (this.lod) for (const lvl of this.lod.levels) this._addTrack(lvl.object);
    else this._addTrack(model);
    this.mixer = this.tracks[0]?.mixer || null;
    this.actions = this.tracks[0]?.actions || {};
    this.hero = Boolean(this.actions.walk || this.actions.run);
    this._loop('idle', 1);
  }

  _addTrack(root) {
    if (!root || !this.clips.length) return null;
    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of this.clips) actions[clip.name] = mixer.clipAction(clip);
    const track = { root, mixer, actions, current: null };
    this.tracks.push(track);
    return track;
  }

  _startOn(track, name, timeScale, once, fade = 0.18) {
    const a = track.actions[name];
    if (!a) return false;
    a.timeScale = timeScale;
    if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    else { a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; }
    if (track.current === a && !once) return true;
    a.reset().play();
    if (track.current && track.current !== a) a.crossFadeFrom(track.current, fade, false);
    track.current = a;
    return true;
  }

  _loop(name, timeScale = 1) {
    if (!this.tracks.some((t) => t.actions[name])) return false;
    this._mode = { name, timeScale, once: false };
    for (const track of this.tracks) this._startOn(track, name, timeScale, false);
    return true;
  }

  _once(names, timeScale = 1) {
    let played = null;
    for (const track of this.tracks) {
      for (const name of names) {
        if (!track.actions[name]) continue;
        if (!played) played = name;
        this._startOn(track, name, timeScale, true, 0.1);
        break;
      }
    }
    if (played) this._mode = { name: played, timeScale, once: true };
    return Boolean(played);
  }

  _loopFor(state) {
    if (state === 'run') return this.hero ? this._loop('run', 1.1) : this._loop('arm-swing', 1.65);
    if (state === 'walk') return this.hero ? this._loop('walk', 1.05) : this._loop('arm-swing', 1.15);
    if (state === 'build' || state === 'repair' || state === 'collect') {
      return this.hero ? this._loop('grasp', 1.3) : this._loop('arm-swing', 1.35);
    }
    return this._loop('idle', 1);
  }

  setAnim(name) {
    if (name === 'attack' && this.anim !== 'attack') {
      this.attackT = 0;
      this._once(this.hero ? ['grasp'] : ['weapon-raise', 'arm-swing'], this.hero ? 2.2 : 3.0);
    }
    this.anim = name;
  }

  update(dt) {
    const t = this.anim;
    const moving = this.speed > 0.12 && (t === 'walk' || t === 'run');
    this.phase += dt * (3.0 + this.speed * 2.2);
    // A lazily loaded LOD1 arrives later: give it a mixer that copies the
    // clip that is playing now.
    if (this.clips.length && this.lod && this.lod.levels.length > this.tracks.length) {
      for (let i = this.tracks.length; i < this.lod.levels.length; i++) {
        const track = this._addTrack(this.lod.levels[i].object);
        if (track && this._mode) this._startOn(track, this._mode.name, this._mode.timeScale, this._mode.once, 0);
      }
    }
    for (const track of this.tracks) track.mixer.update(dt);
    let rigX = 0, rigY = 0, rigZ = 0, rigPosZ = 0;
    if (t === 'sleep') {
      // Lie on the back, head toward the headboard, body centred on the mattress.
      rigX = -Math.PI / 2; rigY = 0.7; rigPosZ = this.sleepZ;
      this._loop('idle', 0.4);
    } else if (t === 'dead') {
      this.deadT = Math.min(1, this.deadT + dt * 2.2);
      rigX = -Math.PI / 2 * this.deadT; rigY = 0.2 * this.deadT;
    } else if (t === 'hide') {
      rigY = -0.6; rigX = 0.45;
      this._loop('idle', 0.5);
    } else if (t === 'attack') {
      this.attackT += dt;
      rigX = 0.08;
    } else if (t === 'build' || t === 'repair' || t === 'collect') {
      this._loopFor(t);
      const a = Math.sin(this.phase * 2.2) * 0.5 + 0.5;
      rigX = 0.14 + a * 0.1; rigY = -0.03 * a;
    } else if (t === 'injured') {
      this._loop('idle', 0.8);
      rigX = 0.22; rigY = -0.05;
    } else if (moving) {
      this._loopFor(t);
      const swing = clamp(this.speed / 3.2, 0.3, 1.2);
      rigX = t === 'run' ? 0.13 : 0.05;
      rigZ = Math.sin(this.phase) * 0.035 * swing;
      rigY = this.hero ? 0 : Math.abs(Math.sin(this.phase)) * 0.045 * swing;
    } else {
      this._loop('idle', 1);
      const b = Math.sin(this.phase * 0.5) * 0.5 + 0.5;
      rigY = this.hero ? 0 : b * 0.012;
    }
    const k = damp(12, dt);
    this.rig.position.y = lerp(this.rig.position.y, rigY, t === 'dead' ? damp(8, dt) : k);
    this.rig.position.z = lerp(this.rig.position.z, rigPosZ, k);
    this.rig.rotation.x = lerp(this.rig.rotation.x, rigX, damp(9, dt));
    this.rig.rotation.z = lerp(this.rig.rotation.z, rigZ, k);
  }

  dispose() { this.group.removeFromParent(); }
}

/** Monster driven by a GLB model (attack, roar, death, ghost float, glow ring). */
class GLBMonsterRig {
  constructor(def, model, key, spec = {}) {
    this.def = def;
    this.spec = spec;
    this.group = new THREE.Group();
    this.parts = {};
    this.anim = 'idle';
    this.speed = 0;
    this.attackT = 0;
    this.deadT = 0;
    this.phase = Math.random() * 6;
    this._lastAnim = 'idle';
    this.group.scale.setScalar(def.stats.scale || 1);
    const c = def.colors;
    this.rig = new THREE.Group();
    this.rig.add(model);
    this.group.add(this.rig);
    const ring = mesh(TORUS(0.55, 0.055, 14), mat(c.glow, { emissive: c.glow, emissiveIntensity: 2.2, opacity: 0.8 }), 0, 0.06, 0);
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);
    this.parts.ring = ring;
    const core = mesh(SPH(0.12, 6, 4), mat(c.glow, { emissive: c.glow, emissiveIntensity: 1.7, opacity: 0.4 }), 0, 1.05, 0);
    this.rig.add(core);
    this.parts.core = core;
    const entry = ModelLibrary.entry(key);
    const clips = entry?.clips || [];
    this.mixer = clips.length ? new THREE.AnimationMixer(model) : null;
    this.actions = {};
    this.current = null;
    if (this.mixer) for (const clip of clips) this.actions[clip.name] = this.mixer.clipAction(clip);
    this._loop('idle', 1);
  }

  _loop(name, timeScale = 1) {
    const a = this.actions[name];
    if (!a) return false;
    a.timeScale = timeScale;
    if (this.current === a) return true;
    a.setLoop(THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = false;
    a.reset().play();
    if (this.current) a.crossFadeFrom(this.current, 0.18, false);
    this.current = a;
    return true;
  }

  _once(names, timeScale = 1) {
    for (const name of names) {
      const a = this.actions[name];
      if (!a) continue;
      a.timeScale = timeScale;
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      a.reset().play();
      if (this.current && this.current !== a) a.crossFadeFrom(this.current, 0.1, false);
      this.current = a;
      return true;
    }
    return false;
  }

  _animChanged(t) {
    if (t === 'attack') this._once(['weapon-raise', 'arm-swing', 'grasp'], 2.4);
    else if (t === 'roar') this._once(['weapon-raise', 'arm-swing', 'head-turn'], 1.2);
    else if (t === 'walk' || t === 'run') { /* set in update */ }
    else if (this.actions[t]) this._loop(t, 1);
  }

  setAnim(name) {
    if (name === 'attack' && this.anim !== 'attack') this.attackT = 0.001;
    this.anim = name;
  }

  update(dt) {
    const t = this.anim;
    if (t !== this._lastAnim) { this._lastAnim = t; this._animChanged(t); }
    this.phase += dt * (2.2 + this.speed * 2.0);
    if (this.mixer) this.mixer.update(dt);
    const moving = this.speed > 0.1 && (t === 'walk' || t === 'run');
    const p = this.phase;
    let rigX = 0, rigY = 0, rigZ = 0;
    if (t === 'dead') {
      this.deadT = Math.min(1, this.deadT + dt * 1.8);
      rigZ = this.deadT * 1.4; rigY = -0.1 * this.deadT; rigX = 0.3 * this.deadT;
      this._loop('idle', 0.4);
    } else if (t === 'attack') {
      this.attackT = Math.min(1, this.attackT + dt * 3.4);
      const a = Math.sin(this.attackT * Math.PI);
      rigX = 0.16 + 0.22 * a; rigY = 0.04 * a;
    } else if (t === 'roar') {
      rigX = -0.16; rigY = 0.05 * Math.abs(Math.sin(p * 5)); rigZ = Math.sin(p * 8) * 0.03;
    } else if (moving) {
      if (this.actions.run || this.actions.walk) this._loop(t === 'run' ? 'run' : 'walk', 1.05);
      else this._loop('arm-swing', t === 'run' ? 1.75 : 1.2);
      rigX = t === 'run' ? 0.18 : 0.11;
      rigZ = Math.sin(p) * 0.045;
      rigY = Math.abs(Math.sin(p)) * 0.055;
    } else {
      this._loop('idle', 1);
      rigX = 0.03; rigY = Math.sin(p * 0.55) * 0.015;
    }
    if (this.spec.ghost) {
      rigY += 0.25 + Math.sin(p * 0.9) * 0.12;
      rigX = Math.sin(p * 0.6) * 0.06;
      rigZ = Math.sin(p * 0.8) * 0.05;
    }
    const k = damp(10, dt);
    this.rig.position.y = lerp(this.rig.position.y, rigY, k);
    this.rig.rotation.x = lerp(this.rig.rotation.x, rigX, k);
    this.rig.rotation.z = lerp(this.rig.rotation.z, rigZ, k);
    if (this.parts.ring) this.parts.ring.scale.setScalar(1 + Math.sin(p * 1.4) * 0.06);
    if (this.parts.core) this.parts.core.material.emissiveIntensity = 1.4 + Math.sin(p * 2.4) * 0.5;
  }

  dispose() { this.group.removeFromParent(); }
}

/* --------------------- GLB-backed structures --------------------- */
const TIER_ACCENT = ['#7fae6a', '#e8a743', '#8fd6b8', '#e8cf8d', '#b8a0ff'];

function buildModelStructure(kind, v, g, extras, h) {
  const accent = TIER_ACCENT[v - 1];
  const accentMat = mat(accent, { emissive: accent, emissiveIntensity: 0.55 });
  const glowMat = mat(h.glowColor, { emissive: h.glowColor, emissiveIntensity: 2.0 });

  if (kind === 'bed') {
    const m = ModelLibrary.get('struct:bed', { lod: true });
    if (!m) return false;
    const info = ModelLibrary.fit(m, { w: 1.42, h: 1.5, d: 2.02 });
    if (!info) return false;
    g.add(m);
    const W = info.size.x, H = info.size.y, D = info.size.z;
    extras.bedTop = { x: 0, y: Math.min(0.72, H * 0.52), z: 0 };
    // Tier lanterns on the headboard posts (the pillow end, local +Z).
    for (const side of [-1, 1]) {
      g.add(mesh(BOX(0.07, 0.1, 0.07), accentMat, side * W * 0.44, H * 0.64, D * 0.465));
    }
    if (v >= 3) {
      const flame = mesh(SPH(0.055, 5, 4), mat('#ffcf7a', { emissive: '#ffb347', emissiveIntensity: 2.3 }), -W * 0.44, H * 0.72, D * 0.465);
      g.add(flame);
      extras.animated.push(flame);
    }
    if (v >= 4) g.add(mesh(BOX(W * 0.7, 0.06, 0.05), glowMat, 0, H * 0.3, D * 0.485));
    if (v >= 5) {
      const ring = mesh(TORUS(0.64, 0.035, 16), glowMat, 0, 0.035, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      extras.animated.push(ring);
    }
    return true;
  }

  if (kind === 'missile') {
    const gun = ModelLibrary.get('struct:missile', { lod: false });
    if (!gun) return false;
    const info = ModelLibrary.fit(gun, { w: 1.5, h: 1.35, d: 1.55 });
    if (!info) return false;
    // Steel base with a glowing ring; the real missile turret sits on top and turns.
    g.add(mesh(CYL(0.42, 0.56, 0.26, 12), mat(['#4a5058', '#5b626a', '#4c535b', '#606871', '#525a64'][v - 1]), 0, 0.13, 0));
    g.add(mesh(CYL(0.56, 0.64, 0.12, 12), mat('#34383e'), 0, 0.05, 0));
    const ring = mesh(TORUS(0.63, 0.035, 20), glowMat, 0, 0.12, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    extras.animated.push(ring);
    const head = new THREE.Group();
    head.position.y = 0.3;
    head.add(gun);
    g.add(head);
    extras.head = head;
    extras.muzzle = new THREE.Vector3(0, 1.45, 1.2);
    return true;
  }

  if (kind === 'turret') {
    const gun = ModelLibrary.get('struct:turret', { lod: false });
    if (!gun) return false;
    const info = ModelLibrary.fit(gun, { w: 1.35, h: 1.0, d: 1.55 });
    if (!info) return false;
    // Static steel emplacement base; the real heavy machine gun sits on top and turns.
    g.add(mesh(CYL(0.34, 0.46, 0.3, 10), mat(['#4a5058', '#5b626a', '#4c535b', '#606871', '#525a64'][v - 1]), 0, 0.15, 0));
    g.add(mesh(CYL(0.46, 0.54, 0.12, 10), mat('#34383e'), 0, 0.06, 0));
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      g.add(mesh(BOX(0.16, 0.18, 0.16), mat('#33373d'), Math.cos(a) * 0.42, 0.1, Math.sin(a) * 0.42));
    }
    const ring = mesh(TORUS(0.5, 0.035, 18), glowMat, 0, 0.125, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    extras.animated.push(ring);
    g.add(mesh(BOX(0.28, 0.08, 0.04), accentMat, 0, 0.2, 0.45));
    // The Turel model is centred on its bbox with the barrel pointing +Z. Its
    // base pivot sits 0.15 m behind that centre after fitting, so shift the
    // model forward to put the base pivot on the pedestal.
    const head = new THREE.Group();
    head.position.y = 0.3;
    gun.position.set(0, 0.02, 0.15);
    head.add(gun);
    g.add(head);
    extras.head = head;
    extras.muzzle = new THREE.Vector3(0, 0.9, 1.2);
    return true;
  }

  if (kind === 'generator') {
    const m = ModelLibrary.get('struct:generator', { lod: true });
    if (!m) return false;
    const info = ModelLibrary.fit(m, { w: 1.15, h: 0.95, d: 1.35 });
    if (!info) return false;
    g.add(m);
    const W = info.size.x, H = info.size.y, D = info.size.z;
    const lamp = mesh(SPH(0.06, 6, 4), mat(h.glowColor, { emissive: h.glowColor, emissiveIntensity: 2.2 }), W * 0.28, H * 0.72, D * 0.36);
    g.add(lamp);
    extras.animated.push(lamp);
    g.add(mesh(BOX(Math.max(0.2, W * 0.5), 0.05, 0.06), accentMat, 0, H + 0.025, D * 0.32));
    if (v >= 3) {
      const coil = mesh(TORUS(0.16, 0.03, 12), glowMat, -W * 0.22, H * 0.74, -D * 0.3);
      coil.rotation.x = Math.PI / 2;
      g.add(coil);
      extras.animated.push(coil);
    }
    if (v >= 5) g.add(mesh(CYL(0.05, 0.06, 0.34, 6), mat('#5a6068'), -W * 0.32, H + 0.12, -D * 0.32));
    return true;
  }

  if (kind === 'copperOre' || kind === 'silverOre' || kind === 'goldOre' || kind === 'crystalOre') {
    const style = {
      copperOre: { color: '#d9864a', tier: 1 },
      silverOre: { color: '#cfd8e3', tier: 2 },
      goldOre: { color: '#ffd76a', tier: 3 },
      crystalOre: { color: '#b8a0ff', tier: 4 }
    }[kind];
    const size = 0.86 + style.tier * 0.09;
    // Real ore models from the library when loaded (copper pile, gold bars,
    // crystal cluster); the shared ore chunk is the core fallback.
    const libKey = { copperOre: 'lib:ore_stone_pile', goldOre: 'lib:gold_bar', crystalOre: 'lib:crystal_cluster' }[kind];
    if (libKey && ModelLibrary.has(libKey)) {
      const lm = ModelLibrary.get(libKey);
      if (lm && ModelLibrary.fit(lm, { w: size, h: size * 0.9, d: size })) {
        g.add(lm);
        g.add(mesh(CYL(0.58, 0.7, 0.1, 8), mat('#2a2624'), 0, 0.05, 0));
        const ring = mesh(TORUS(0.6 + style.tier * 0.03, 0.035, 14), mat(style.color, { emissive: style.color, emissiveIntensity: 1.2 + style.tier * 0.2 }), 0, 0.1, 0);
        ring.rotation.x = Math.PI / 2;
        g.add(ring);
        extras.animated.push(ring);
        extras.oreTier = style.tier;
        return true;
      }
    }
    const m = ModelLibrary.get('struct:ore');
    if (!m) return false;
    ModelLibrary.tint(m, (mt) => {
      const n = (mt.name || '').toLowerCase();
      if (n === 'gem' || n === 'gold') {
        mt.color.set(style.color);
        if (mt.emissive) mt.emissive.set(style.color);
        mt.emissiveIntensity = 0.7 + style.tier * 0.25;
      } else if (mt.color) {
        mt.color.multiplyScalar(0.75);
      }
    });
    const info = ModelLibrary.fit(m, { w: size, h: size * 0.9, d: size });
    if (!info) return false;
    g.add(m);
    g.add(mesh(CYL(0.58, 0.7, 0.1, 8), mat('#2a2624'), 0, 0.05, 0));
    const ring = mesh(TORUS(0.6 + style.tier * 0.03, 0.035, 14), mat(style.color, { emissive: style.color, emissiveIntensity: 1.2 + style.tier * 0.2 }), 0, 0.1, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    extras.animated.push(ring);
    extras.oreTier = style.tier;
    return true;
  }

  if (kind === 'medStation' && ModelLibrary.has('lib:medical_box')) {
    const m = ModelLibrary.get('lib:medical_box');
    if (m) {
      const info = ModelLibrary.fit(m, { w: 0.95, h: 1.0, d: 0.62 });
      if (info) {
        g.add(m);
        const light = mesh(SPH(0.055, 5, 3), mat('#8fd6b8', { emissive: '#8fd6b8', emissiveIntensity: 2 }), 0.34, info.size.y + 0.06, 0.1);
        g.add(light);
        extras.animated.push(light);
        return true;
      }
    }
  }

  if (kind === 'repairStation' && ModelLibrary.has('lib:repair_bench')) {
    const m = ModelLibrary.get('lib:repair_bench');
    if (m) {
      const info = ModelLibrary.fit(m, { w: 1.4, h: 0.98, d: 0.7 });
      if (info) {
        g.add(m);
        const lamp = mesh(SPH(0.06, 5, 3), mat('#e8a743', { emissive: '#e8a743', emissiveIntensity: 1.8 }), 0.36, info.size.y + 0.08, 0.1);
        g.add(lamp);
        extras.animated.push(lamp);
        return true;
      }
    }
  }
  return false;
}

/* --------------------- GLB-backed props --------------------- */
function buildModelProp(kind, g, palette) {
  if (kind === 'table') {
    // Three real wooden tables in a row make a long refectory table.
    let any = false;
    for (const dx of [-0.6, 0, 0.6]) {
      const m = ModelLibrary.get('prop:table', { lod: true });
      if (!m) break;
      ModelLibrary.fit(m, { h: 0.76, d: 0.62 });
      m.position.x = dx;
      g.add(m);
      any = true;
    }
    if (any) return true;
  }
  const spec = {
    chair: ['prop:chair', { h: 0.95, w: 0.62, d: 0.68 }],
    locker: ['prop:locker', { w: 0.9, h: 1.9, d: 0.52 }],
    barrel: ['prop:barrel', { h: 0.95 }],
    crate: ['prop:crate', { w: 0.85, h: 0.8, d: 0.85 }, { nonUniform: true }],
    plant: ['prop:plant', { h: 0.85, w: 0.6, d: 0.6 }]
  }[kind];
  if (spec) {
    const m = ModelLibrary.get(spec[0], { lod: true });
    if (!m) return false;
    if (!ModelLibrary.fit(m, spec[1], spec[2])) return false;
    g.add(m);
    return true;
  }
  if (kind === 'scrap') {
    const m = ModelLibrary.get('prop:scrap');
    if (!m) return false;
    if (!ModelLibrary.fit(m, { w: 0.62, h: 0.36, d: 0.62 })) return false;
    g.add(m);
    const glint = mesh(SPH(0.055, 4, 3), mat('#e8d9a0', { emissive: '#e8c46a', emissiveIntensity: 1.4 }), 0.08, 0.28, 0.04);
    g.add(glint);
    g.userData.glint = glint;
    return true;
  }
  return false;
}
