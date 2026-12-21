/**
 * Build the original gothic arsenal:
 * public/assets/models/gothic/gothic_arsenal.glb
 * One named node per weapon: w_<meleeId> and w_gun_<gunId>.
 * Melee nodes stand upright on +Y (grip near origin, head/blade up).
 * Gun nodes point their barrel toward +Z with the grip near the origin.
 * Run: node scripts/build-gothic-arsenal.mjs
 */
import * as THREE from 'three';
import { M, add, box, cyl, zc, xc, cone, ball, torus, poly, side, skull, rep, exportGlb } from './gothic-build-utils.mjs';

const scene = new THREE.Scene();
scene.name = 'gothic_arsenal';
const piece = (name, fn) => {
  const g = new THREE.Group();
  g.name = name;
  fn(g);
  scene.add(g);
  return g;
};

/* ================================================================ MELEE */

function grip(g, y0, y1, r, mat = M.leather, wrap = M.goldW, rings = 4, pommel = M.goldW) {
  cyl(g, mat, r * 0.96, r * 1.06, y1 - y0, 0, (y0 + y1) / 2, 0, 8);
  rep(rings, (i) => cyl(g, wrap, r * 1.13, r * 1.13, 0.026, 0, y0 + (i + 0.5) * (y1 - y0) / rings, 0, 8));
  ball(g, pommel, r * 1.45, 0, y0 - 0.01, 0, 1, 0.82, 1, 7, 5);
}

function dagger(g, o) {
  const { handle = 0.27, bw = 0.12, bl = 0.62, gripMat = M.leather, wire = M.goldW, guardMat = M.goldW,
    guardW = 0.25, bladeMat = M.steel, glow = M.rune, teeth = 0, curve = 0, single = false, guardH = 0.055,
    pommelMat = M.goldW, bevel = 0.006 } = o;
  grip(g, 0, handle, 0.032, gripMat, wire, 4, pommelMat);
  const gy = handle;
  box(g, guardMat, guardW, guardH, guardH * 1.3, 0, gy + guardH / 2, 0);
  for (const s of [-1, 1]) ball(g, guardMat, 0.043, s * guardW / 2, gy + guardH / 2, 0, 1, 1, 1, 6, 4);
  const by = gy + guardH;
  const pts = single
    ? [[-bw * 0.42, 0], [bw * 0.42, 0], [bw * 0.62, bl * 0.62], [bw * 0.25 + curve, bl * 0.9], [curve, bl], [-bw * 0.28, bl * 0.8], [-bw * 0.46, bl * 0.3]]
    : [[-bw * 0.48, 0], [bw * 0.48, 0], [bw * 0.62, bl * 0.6], [curve * 1.5, bl], [-bw * 0.62, bl * 0.6]];
  poly(g, bladeMat, pts, 0.03, 0, by, 0, 0, 0, 0, bevel);
  if (glow) box(g, glow, bw * 0.15, bl * (single ? 0.62 : 0.72), 0.038, curve * 0.25, by + bl * 0.42, 0);
  if (teeth) {
    for (let i = 0; i < teeth; i++) {
      const y = by + 0.07 + i * (bl * 0.6 / teeth);
      cone(g, M.steel, 0.026, 0.075, -bw * 0.47, y, 0, 4, 0, 0, Math.PI / 2 + 0.35);
    }
  }
}

function sword(g, o) {
  const { bladeL = 0.98, bw = 0.14, guardW = 0.46, guardMat = M.goldW, gripMat = M.leather, gripL = 0.3,
    bladeMat = M.steel, glow = M.rune, tipCurve = 0, wavy = 0, jag = 0, guardStyle = 'cross',
    pommelMat = M.goldW, edgeGlow = null, backSpikes = 0, coreW = 0.15, bladeDepth = 0.045 } = o;
  grip(g, 0, gripL, 0.036, gripMat, guardMat, 4, pommelMat);
  const gy = gripL;
  const by = gy + 0.065;
  if (guardStyle === 'crescent') {
    torus(g, guardMat, guardW * 0.4, 0.04, 0, gy + 0.09, 0, 0, 0, 0, Math.PI * 1.15, 12, 5);
    box(g, guardMat, guardW * 0.95, 0.055, 0.085, 0, gy + 0.05, 0);
    for (const s of [-1, 1]) ball(g, guardMat, 0.05, s * guardW * 0.36, gy + 0.065, 0, 1, 1, 1, 6, 4);
    ball(g, glow, 0.055, 0, gy + 0.06, 0.055, 1, 1, 0.6, 7, 5);
  } else if (guardStyle === 'wings') {
    for (const s of [-1, 1]) {
      poly(g, guardMat, [[s * 0.05, 0], [s * guardW * 0.58, 0.2], [s * guardW * 0.74, 0.06], [s * guardW * 0.56, 0.02], [s * guardW * 0.68, -0.1], [s * guardW * 0.32, -0.05], [s * guardW * 0.2, -0.16], [s * 0.05, -0.06]], 0.065, 0, gy + 0.06, 0, 0, 0, 0, 0.005);
    }
    box(g, guardMat, 0.2, 0.09, 0.1, 0, gy + 0.04, 0);
    add(g, new THREE.OctahedronGeometry(0.07, 0), glow, 0, gy + 0.05, 0.06, 0, 0, 0, 1, 1, 0.5);
  } else if (guardStyle === 'star') {
    box(g, guardMat, guardW, 0.07, 0.085, 0, gy + 0.04, 0);
    add(g, new THREE.OctahedronGeometry(0.1, 0), guardMat, 0, gy + 0.05, 0, 0, 0, 0, 1.7, 1, 0.7);
    ball(g, glow, 0.048, 0, gy + 0.05, 0.06, 1, 1, 0.6, 7, 5);
    for (const s of [-1, 1]) { cone(g, guardMat, 0.035, 0.18, s * guardW * 0.46, gy + 0.08, 0, 4, 0, 0, s * -0.9); ball(g, guardMat, 0.045, s * guardW / 2, gy + 0.04, 0, 1, 1, 1, 6, 4); }
  } else {
    box(g, guardMat, guardW, 0.06, 0.08, 0, gy + 0.035, 0);
    box(g, guardMat, 0.09, 0.12, 0.1, 0, gy + 0.035, 0);
    for (const s of [-1, 1]) ball(g, guardMat, 0.05, s * guardW / 2, gy + 0.035, 0, 1, 1, 1, 6, 4);
  }
  // blade outline
  let pts;
  if (wavy) {
    const R = [], Lp = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9, off = Math.sin(t * Math.PI * 3.2) * bw * 0.28, w = bw * (0.5 - 0.33 * Math.pow(t, 2.6));
      R.push([off + w, t * bladeL]);
      Lp.push([off - w, t * bladeL]);
    }
    pts = [...R, [tipCurve, bladeL * 1.04], ...Lp.reverse()];
  } else if (jag) {
    const R = [[bw * 0.48, 0], [bw * 0.56, bladeL * 0.5], [bw * 0.5, bladeL * 0.78], [tipCurve, bladeL]];
    const Lp = [[-bw * 0.48, 0]];
    for (let i = 1; i <= 9; i++) {
      const t = i / 10;
      const out = i % 2 ? -bw * (0.82 - jag * 0.3 * t) : -bw * 0.52;
      Lp.push([out, t * bladeL]);
    }
    pts = [...R, ...Lp.reverse()];
  } else {
    pts = [[-bw * 0.48, 0], [bw * 0.48, 0], [bw * 0.57, bladeL * 0.52], [bw * 0.5, bladeL * 0.82], [tipCurve, bladeL], [-bw * 0.5, bladeL * 0.82], [-bw * 0.57, bladeL * 0.52]];
  }
  poly(g, bladeMat, pts, bladeDepth, 0, by, 0, 0, 0, 0, 0.007);
  // central fuller / core glow
  if (glow) {
    if (wavy) {
      for (let i = 0; i < 5; i++) {
        const t = (i + 0.5) / 5;
        box(g, glow, bw * coreW, bladeL * 0.14, bladeDepth + 0.012, Math.sin(t * Math.PI * 3.2) * bw * 0.28, by + t * bladeL * 0.95, 0, 0, 0, Math.sin(t * Math.PI * 3.2) * 0.2);
      }
    } else box(g, glow, bw * coreW, bladeL * 0.72, bladeDepth + 0.012, tipCurve * 0.25, by + bladeL * 0.42, 0);
  }
  if (edgeGlow) {
    if (wavy) {
      for (let i = 0; i < 6; i++) {
        const t = (i + 0.5) / 6;
        box(g, edgeGlow, 0.026, bladeL * 0.13, bladeDepth + 0.01, Math.sin(t * Math.PI * 3.2) * bw * 0.28 + bw * 0.36, by + t * bladeL * 0.93, 0, 0, 0, Math.sin(t * Math.PI * 3.2) * 0.3);
      }
    } else {
      box(g, edgeGlow, 0.03, bladeL * 0.72, bladeDepth + 0.01, tipCurve * 0.2 + bw * 0.5, by + bladeL * 0.42, 0, 0, 0, -0.02);
      box(g, edgeGlow, 0.03, bladeL * 0.72, bladeDepth + 0.01, tipCurve * 0.2 - bw * 0.5, by + bladeL * 0.42, 0, 0, 0, 0.02);
    }
  }
  for (let i = 0; i < backSpikes; i++) {
    const t = 0.16 + i * 0.2;
    cone(g, guardMat, 0.032, 0.14, -bw * 0.52 - 0.02, by + bladeL * t, 0, 4, 0, 0, Math.PI / 2 + 0.25);
  }
}

function cleaver(g, o) {
  const { handle = 0.3, bladeL = 0.62, bw = 0.34, mat = M.steel, glow = null, handleMat = M.woodW, collar = M.ironDark,
    rivets = 3, tipSlope = 0.86, narrow = 0.66, chips = 0, spineGlow = false, shape = 'cleaver', pommelMat = M.steel } = o;
  if (shape === 'machete') {
    grip(g, 0, handle, 0.034, M.leather, M.ironDark, 4, pommelMat);
    box(g, M.ironDark, 0.19, 0.05, 0.07, 0, handle + 0.02, 0);
    const pts = [[-bw * 0.42, 0], [bw * 0.42, 0], [bw * 0.56, bladeL * 0.56], [bw * 0.3, bladeL * 0.92], [bw * 0.04, bladeL], [-bw * 0.4, bladeL * 0.72], [-bw * 0.5, bladeL * 0.3]];
    poly(g, mat, pts, 0.032, 0, handle + 0.045, 0, 0, 0, 0, 0.005);
    box(g, M.silver, 0.022, bladeL * 0.7, 0.04, -bw * 0.36, handle + 0.05 + bladeL * 0.42, 0, 0, 0, 0.04);
    for (let i = 0; i < 4; i++) ball(g, M.ironDark, 0.022, 0, handle * (0.25 + i * 0.16), 0.036);
    return;
  }
  grip(g, 0, handle, 0.036, M.leather, M.ironDark, 4, pommelMat);
  const by = handle;
  // riveted wooden scales on both sides of the tang
  box(g, handleMat, 0.1, handle + 0.06, 0.07, 0, handle / 2 + 0.02, 0);
  for (let i = 0; i < rivets; i++) for (const s of [-1, 1]) ball(g, M.goldW, 0.022, s * 0.052, 0.06 + i * (handle - 0.08) / Math.max(1, rivets - 1), 0, 1, 1, 0.6, 6, 4);
  box(g, collar, 0.22, 0.065, 0.09, 0, by, 0);
  const pts = [[-bw * 0.38, 0], [bw * 0.5, 0], [bw * 0.56, bladeL], [bw * (1 - narrow) + 0.05, bladeL], [bw * (1 - narrow) - 0.03, bladeL * tipSlope], [bw * 0.1, bladeL * (tipSlope - 0.04)], [-bw * 0.26, bladeL * 0.52]];
  poly(g, mat, pts, 0.038, 0, by + 0.03, 0, 0, 0, 0, 0.005);
  if (glow) {
    box(g, glow, 0.06, bladeL * 0.84, 0.044, bw * 0.43, by + 0.03 + bladeL * 0.48, 0);
    box(g, glow, bw * 0.7, 0.05, 0.044, bw * 0.14, by + 0.03 + bladeL * 0.97, 0);
  }
  if (spineGlow) box(g, glow || M.silver, 0.026, bladeL * 0.72, 0.05, -bw * 0.353, by + 0.04 + bladeL * 0.4, 0, 0, 0, 0.045);
  // hanging hole and worn spine
  torus(g, M.ironDark, 0.047, 0.016, bw * 0.33, by + 0.03 + bladeL * 0.88, 0.022, 0, 0, 0, Math.PI * 2, 10, 4);
  for (let i = 0; i < chips; i++) {
    const t = 0.5 + i * 0.11;
    poly(g, M.ironDark, [[0, 0], [0.055, 0.03], [0.012, 0.075]], 0.045, bw * 0.53, by + 0.03 + bladeL * t, 0);
  }
}

function hammer(g, o) {
  const { shaftL = 1.02, headAt = 0.9, headW = 0.44, headH = 0.28, headD = 0.28, headMat = M.steel, shaftMat = M.woodW,
    trim = M.goldW, glow = M.rune, style = 'block', spikes = 0, gripMat = M.leather } = o;
  grip(g, 0, 0.32, 0.042, gripMat, M.ironDark, 5, trim);
  cyl(g, shaftMat, 0.035, 0.046, shaftL, 0, shaftL / 2, 0, 8);
  for (const y of [headAt - headH * 0.62, headAt + headH * 0.62, shaftL - 0.04]) cyl(g, trim, 0.056, 0.056, 0.055, 0, y, 0, 8);
  if (style === 'drum') {
    xc(g, headMat, headH * 0.68, headW, 0, headAt, 0, 12);
    for (const s of [-1, 1]) {
      xc(g, trim, headH * 0.76, 0.055, s * headW * 0.48, headAt, 0, 12);
      xc(g, M.blackSteel, headH * 0.62, 0.035, s * (headW * 0.53), headAt, 0, 10);
    }
    for (const s of [-1, 1]) {
      box(g, trim, headW * 0.96, 0.05, 0.035, 0, headAt, s * (headH * 0.68));
      // lightning sigil on each face
      for (let i = 0; i < 4; i++) box(g, glow, 0.09, 0.045, 0.035, (i % 2 ? 0.035 : -0.035), headAt + 0.09 - i * 0.06, s * (headH * 0.69), 0, 0, (i % 2 ? 0.5 : -0.5));
      ball(g, glow, 0.04, 0, headAt, s * (headH * 0.7), 1, 1, 0.5, 6, 4);
    }
    cone(g, trim, 0.06, 0.2, 0, headAt + headH * 0.8, 0, 5);
  } else {
    box(g, headMat, headW, headH, headD, 0, headAt, 0);
    box(g, M.blackSteel, headW * 1.06, headH * 0.24, headD * 1.06, 0, headAt + headH * 0.44, 0);
    box(g, M.blackSteel, headW * 1.06, headH * 0.24, headD * 1.06, 0, headAt - headH * 0.44, 0);
    for (const s of [-1, 1]) {
      box(g, trim, 0.055, headH * 1.04, headD * 1.04, s * headW * 0.4, headAt, 0);
      box(g, headMat, 0.065, headH * 0.82, headD * 0.82, s * (headW * 0.5 + 0.035), headAt, 0);
      for (const z of [-1, 1]) ball(g, trim, 0.03, s * headW * 0.5, headAt, z * headD * 0.36);
    }
    for (const s of [-1, 1]) {
      box(g, glow, 0.07, headH * 0.52, 0.03, -headW * 0.16, headAt, s * (headD * 0.51));
      box(g, glow, 0.07, headH * 0.52, 0.03, headW * 0.16, headAt, s * (headD * 0.51));
      add(g, new THREE.OctahedronGeometry(0.06, 0), glow, 0, headAt, s * (headD * 0.52), 0, 0, 0, 1.2, 1.3, 0.4);
      if (spikes > 0) {
        cone(g, trim, 0.045, 0.16, 0, headAt, s * (headD * 0.58), 5, s * Math.PI / 2);
        for (let i = 0; i < Math.min(3, spikes); i++) cone(g, trim, 0.04, 0.16, (i - (Math.min(3, spikes) - 1) / 2) * headW * 0.24, headAt + headH * 0.56, s * headD * 0.2, 5);
      }
    }
    cone(g, trim, 0.06, 0.2, 0, headAt + headH * 0.65, 0, 5);
    cone(g, M.blackSteel, 0.055, 0.16, 0, headAt - headH * 0.58, 0, 5, Math.PI);
  }
}

function axeHead(g, ox, oy, w, h, s, mat, edgeGlow, depth = 0.075) {
  const pts = [[s * 0.02, 0.24 * h], [s * 0.34 * w, 0.44 * h], [s * 0.56 * w, 0.3 * h], [s * 0.62 * w, 0], [s * 0.55 * w, -0.28 * h], [s * 0.32 * w, -0.4 * h], [s * 0.02, -0.2 * h]];
  poly(g, mat, pts, depth, ox, oy, 0, 0, 0, 0, 0.006);
  if (edgeGlow) {
    const e = [[s * 0.47 * w, 0.32 * h], [s * 0.635 * w, 0], [s * 0.455 * w, -0.29 * h], [s * 0.5 * w, 0.28 * h], [s * 0.52 * w, 0]];
    poly(g, edgeGlow, e, depth + 0.018, ox, oy, 0, 0, 0, 0, 0.002);
  }
}

function axe(g, o) {
  const { shaftL = 1.02, headAt = 0.84, headW = 0.46, headH = 0.5, style = 'single', bladeMat = M.steel, shaftMat = M.woodW,
    edgeGlow = M.rune, trim = M.goldW, backSpike = true, crystal = false, coil = false, sun = false, wings = false, skulls = false } = o;
  grip(g, 0, 0.34, 0.042, M.leather, M.ironDark, 5, trim);
  cyl(g, shaftMat, 0.035, 0.047, shaftL, 0, shaftL / 2, 0, 8);
  for (const y of [headAt - headH * 0.34, headAt + headH * 0.32, shaftL - 0.04]) cyl(g, trim, 0.058, 0.058, 0.055, 0, y, 0, 8);
  if (style === 'scythe') {
    // long curved reaping blade sweeping forward and then back down
    poly(g, M.blackSteel, [[0.02, 0.14], [0.42, 0.3], [0.9, 0.26], [0.98, 0.06], [1.06, -0.36], [0.78, -0.06], [0.5, 0.04], [0.1, -0.04]], 0.06, 0, headAt - 0.06, 0, 0, 0, 0, 0.006);
    poly(g, edgeGlow, [[0.44, 0.21], [0.88, 0.2], [1.0, -0.1], [1.05, -0.34], [0.94, -0.04], [0.8, 0.1], [0.5, 0.13]], 0.068, 0, headAt - 0.06, 0);
    for (let i = 0; i < 3; i++) ball(g, edgeGlow, 0.04, 0.35 + i * 0.2, headAt - 0.06 + 0.16 - i * 0.05, 0.036, 1, 1, 0.6, 6, 4);
    ball(g, M.blackSteel, 0.1, 0, headAt + 0.12, 0, 1, 1, 1, 7, 5);
    torus(g, edgeGlow, 0.13, 0.028, 0, headAt + 0.12, 0, 0, 0, 0, Math.PI * 2, 12, 4);
    cone(g, trim, 0.05, 0.24, 0, shaftL + 0.1, 0, 5);
    skull(g, M.ironDark, M.bone, 0, headAt - 0.18, 0.08, 0.55, 0.1);
    return;
  }
  if (style === 'double' || style === 'great') {
    for (const s of [-1, 1]) axeHead(g, 0, headAt, headW, headH, s, bladeMat, edgeGlow, style === 'great' ? 0.095 : 0.075);
  } else {
    axeHead(g, 0, headAt, headW, headH, 1, bladeMat, edgeGlow);
    if (backSpike) cone(g, trim, 0.06, 0.26, -0.15, headAt + 0.03, 0, 5, 0, 0, Math.PI / 2);
  }
  box(g, M.blackSteel, 0.15, headH * 0.52, 0.11, 0, headAt, 0);
  box(g, trim, 0.17, 0.05, 0.12, 0, headAt + headH * 0.18, 0);
  ball(g, trim, 0.05, 0, headAt, 0.07, 1, 1, 0.7, 6, 4);
  if (backSpike) cone(g, trim, 0.05, 0.22, 0, shaftL + 0.08, 0, 5);
  if (crystal) {
    for (const [x, y, z, s] of [[-0.2, headAt + 0.08, 0, 0.09], [-0.16, headAt - 0.1, 0.05, 0.07], [-0.14, headAt + 0.22, -0.04, 0.06]]) {
      add(g, new THREE.OctahedronGeometry(s, 0), M.frostGlow, x, y, z, 0.3, 0, 0.5, 0.7, 1.8, 0.7);
    }
  }
  if (coil) {
    for (let i = 0; i < 4; i++) {
      torus(g, M.copper, 0.075, 0.022, 0, headAt - 0.22 - i * 0.075, 0, Math.PI / 2, 0, 0, Math.PI * 2, 10, 4);
    }
    for (let i = 0; i < 3; i++) box(g, M.rune, 0.1, 0.035, 0.05, 0, headAt + 0.1, 0.085, 0, 0, i % 2 ? 0.7 : -0.7);
  }
  if (sun) {
    ball(g, M.goldW, 0.13, 0, headAt, 0.085, 1, 1, 0.55, 8, 5);
    ball(g, M.emberW, 0.07, 0, headAt, 0.125, 1, 1, 0.5, 7, 5);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      box(g, M.goldW, 0.05, 0.18, 0.04, Math.cos(a) * 0.2, headAt + Math.sin(a) * 0.2, 0.07, 0, 0, -a + Math.PI / 2);
    }
  }
  if (wings) {
    for (const s of [-1, 1]) poly(g, M.goldW, [[s * 0.05, 0.1], [s * 0.26, 0.42], [s * 0.4, 0.36], [s * 0.28, 0.2], [s * 0.44, 0.16], [s * 0.22, 0.04], [s * 0.05, 0.0]], 0.055, 0, headAt + headH * 0.3, 0, 0, 0, 0, 0.004);
  }
  if (skulls) skull(g, M.ironDark, M.bone, 0, headAt - 0.05, 0.09, 0.52, 0.1);
}

/* ------------------------------------------------------- melee assembly */
piece('w_pipe', (g) => {
  grip(g, 0, 0.24, 0.04, M.leather, M.ironDark, 4, M.steel);
  cyl(g, M.steel, 0.042, 0.048, 0.86, 0, 0.62, 0, 10);
  for (const y of [0.3, 0.72, 1.0]) cyl(g, M.ironDark, 0.06, 0.06, 0.075, 0, y, 0, 8);
  torus(g, M.steel, 0.1, 0.042, 0.09, 1.03, 0, 0, 0, 0, Math.PI * 0.9, 10, 5);
  box(g, M.rust, 0.07, 0.1, 0.06, -0.035, 0.52, 0.03, 0, 0, 0.3);
  ball(g, M.steel, 0.05, 0, 1.12, 0, 1, 0.8, 1, 6, 4);
});
piece('w_crowbar', (g) => {
  grip(g, 0, 0.24, 0.035, M.crimsonW, M.ironDark, 4, M.steel);
  cyl(g, M.rust, 0.03, 0.036, 0.94, 0, 0.6, 0, 6);
  for (const y of [0.42, 0.72]) cyl(g, M.steel, 0.039, 0.039, 0.04, 0, y, 0, 6);
  torus(g, M.steel, 0.14, 0.033, 0.08, 1.02, 0, 0, 0, 0, Math.PI * 0.92, 10, 5);
  poly(g, M.steel, [[0, 0], [0.07, 0.05], [0.21, 0.08], [0.16, 0.0], [0.05, -0.045]], 0.055, 0.02, 1.07, 0);
  box(g, M.steel, 0.17, 0.06, 0.05, 0.04, 1.15, 0);
});
piece('w_tireIron', (g) => {
  grip(g, 0, 0.25, 0.035, M.rubber, M.ironDark, 4, M.steel);
  box(g, M.ironDark, 0.075, 1.02, 0.065, 0, 0.63, 0);
  box(g, M.steel, 0.04, 0.9, 0.07, -0.02, 0.63, 0.005);
  // flattened pry end and hexagonal socket
  poly(g, M.steel, [[-0.05, 0], [0.05, 0], [0.1, 0.14], [0, 0.19], [-0.09, 0.12]], 0.07, 0, 1.12, 0);
  cyl(g, M.rust, 0.12, 0.12, 0.11, 0, 0.57, 0, 6, Math.PI / 2, 0);
  box(g, M.crimsonW, 0.08, 0.14, 0.068, 0, 0.9, 0);
});
piece('w_policeBaton', (g) => {
  grip(g, 0, 0.26, 0.038, M.rubber, M.ironDark, 4, M.steel);
  cyl(g, M.blackSteel, 0.036, 0.045, 0.92, 0, 0.62, 0, 8);
  for (const y of [0.3, 0.55, 0.85, 1.06]) cyl(g, M.steel, 0.05, 0.05, 0.045, 0, y, 0, 8);
  // side handle
  cyl(g, M.rubber, 0.04, 0.04, 0.26, 0.13, 0.24, 0, 8);
  box(g, M.steel, 0.22, 0.055, 0.06, 0.075, 0.35, 0);
  box(g, M.ironDark, 0.04, 0.06, 0.04, 0.22, 0.36, 0);
  add(g, new THREE.OctahedronGeometry(0.06, 0), M.goldW, 0, 0.68, 0.047, 0, 0, 0, 1, 1.3, 0.4);
});
piece('w_golfClub', (g) => {
  grip(g, 0, 0.3, 0.034, M.leather, M.ironDark, 5, M.silver);
  cyl(g, M.silver, 0.022, 0.034, 0.9, 0, 0.68, 0, 8);
  cyl(g, M.steel, 0.05, 0.05, 0.06, 0, 0.36, 0, 8);
  // oversized driver head for a readable silhouette
  const h = new THREE.Group();
  h.position.set(0.13, 1.12, 0);
  h.rotation.z = -0.32;
  g.add(h);
  add(h, new THREE.DodecahedronGeometry(0.15, 0), M.blackSteel, 0, 0, 0, 0, 0, 0, 0.9, 0.75, 1.45);
  box(h, M.silver, 0.23, 0.045, 0.32, -0.045, -0.085, 0, 0, 0, 0.2);
  for (let i = 0; i < 4; i++) box(h, M.goldW, 0.02, 0.012, 0.24, -0.1 + i * 0.03, 0.07 - i * 0.012, 0, 0, 0, 0.2);
});
piece('w_wrench', (g) => {
  grip(g, 0, 0.25, 0.04, M.rubber, M.ironDark, 4, M.steel);
  box(g, M.crimsonW, 0.09, 0.84, 0.065, 0, 0.66, 0);
  box(g, M.steel, 0.055, 0.8, 0.085, 0, 0.66, 0);
  // pipe-wrench jaw housing and teeth
  box(g, M.ironDark, 0.26, 0.26, 0.13, 0.03, 1.08, 0);
  box(g, M.steel, 0.1, 0.36, 0.14, 0.16, 1.16, 0);
  box(g, M.steel, 0.12, 0.3, 0.14, -0.07, 1.22, 0);
  for (let i = 0; i < 5; i++) box(g, M.ironDark, 0.03, 0.035, 0.15, 0.11 + i * 0.022, 1.04 + i * 0.055, 0);
  cyl(g, M.steel, 0.075, 0.075, 0.15, -0.02, 0.95, 0, 8, 0, Math.PI / 2);
  for (let i = 0; i < 6; i++) box(g, M.ironDark, 0.03, 0.03, 0.16, -0.28, 0.48 + i * 0.075, 0);
});
piece('w_stopSign', (g) => {
  grip(g, 0, 0.22, 0.035, M.steel, M.ironDark, 4, M.rust);
  cyl(g, M.steel, 0.032, 0.04, 1.12, 0, 0.72, 0, 7);
  // bent pole
  box(g, M.rust, 0.07, 0.2, 0.07, 0.02, 0.86, 0, 0, 0, -0.2);
  const oct = [];
  for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; oct.push([Math.cos(a) * 0.35, Math.sin(a) * 0.35]); }
  poly(g, M.crimsonW, oct, 0.04, 0, 1.14, 0.05, 0, 0, 0, 0.004);
  poly(g, M.boneW, oct.map(([x, y]) => [x * 0.9, y * 0.9]), 0.016, 0, 1.14, 0.076);
  poly(g, M.crimsonW, oct.map(([x, y]) => [x * 0.82, y * 0.82]), 0.016, 0, 1.14, 0.086);
  // block-letter bars and rust blotches
  for (const x of [-0.15, -0.05, 0.05, 0.15]) box(g, M.boneW, 0.065, 0.16, 0.015, x, 1.16, 0.1);
  box(g, M.boneW, 0.44, 0.035, 0.015, 0, 1.3, 0.1);
  for (const [x, y, r] of [[-0.24, 1.27, 0.3], [0.2, 1.01, -0.4], [0.27, 1.32, 0.2]]) ball(g, M.rust, 0.075, x, y, 0.098, 1.3, 0.7, 0.25);
  for (const s of [-1, 1]) ball(g, M.steel, 0.035, s * 0.08, 1.14, 0.09);
});
piece('w_firePoker', (g) => {
  grip(g, 0, 0.25, 0.038, M.leather, M.ironDark, 4, M.ironDark);
  cyl(g, M.ironDark, 0.028, 0.034, 1.14, 0, 0.77, 0, 8);
  for (const y of [0.3, 0.5, 0.72, 0.96]) cyl(g, M.goldW, 0.042, 0.042, 0.035, 0, y, 0, 8);
  // twisted section
  for (let i = 0; i < 5; i++) box(g, M.ironDark, 0.075, 0.06, 0.075, 0, 0.46 + i * 0.055, 0, 0.5, 0, 0.5);
  torus(g, M.iron, 0.16, 0.034, 0.1, 1.2, 0, 0, 0, 0, Math.PI * 0.95, 12, 5);
  poly(g, M.iron, [[0, 0.06], [0.16, 0.08], [0.32, 0.02], [0.25, -0.02], [0.14, 0.0], [0.02, -0.04]], 0.055, 0.06, 1.24, 0);
  ball(g, M.ironDark, 0.055, 0, 1.36, 0, 1, 1.4, 1, 6, 4);
});
piece('w_woodenClub', (g) => {
  grip(g, 0, 0.26, 0.038, M.leather, M.ironDark, 4, M.woodW);
  cyl(g, M.woodW, 0.12, 0.05, 0.86, 0, 0.7, 0, 8);
  ball(g, M.woodW, 0.12, 0, 1.14, 0, 1, 0.75, 1, 8, 5);
  for (const [x, y, z, s, r] of [[0.08, 0.7, 0.06, 0.055, 0.5], [-0.07, 0.9, -0.08, 0.04, -0.4], [0.02, 1.04, 0.1, 0.05, 1.0]]) ball(g, M.woodDark, s, x, y, z, 1, 1.5, 0.6, 6, 4).rotation.set(r, 0, 0);
  for (const y of [0.42, 0.62, 0.86, 1.04]) cyl(g, M.rust, 0.105 - (1.04 - y) * 0.06, 0.115 - (1.04 - y) * 0.06, 0.04, 0, y, 0, 8);
  for (const [x, y, r] of [[0.11, 0.92, 0.6], [-0.1, 0.78, -0.6], [0.06, 1.12, 0.2]]) cone(g, M.steel, 0.024, 0.1, x, y, 0.02, 4, 0, 0, -r);
});
piece('w_spikedClub', (g) => {
  grip(g, 0, 0.3, 0.04, M.leather, M.ironDark, 5, M.goldW);
  cyl(g, M.blackSteel, 0.115, 0.05, 0.88, 0, 0.74, 0, 8);
  cyl(g, M.ironDark, 0.125, 0.125, 0.1, 0, 1.16, 0, 8);
  ball(g, M.ironDark, 0.125, 0, 1.24, 0, 1, 0.8, 1, 7, 5);
  for (let i = 0; i < 18; i++) {
    const y = 0.46 + (i % 6) * 0.13, a = i * 2.1, r = 0.11 - (i % 6) * 0.008;
    cone(g, M.steel, 0.032, 0.15, Math.cos(a) * r, y, Math.sin(a) * r, 5, Math.sin(a) * -1.05, 0, Math.cos(a) * 1.05);
  }
  cone(g, M.steel, 0.05, 0.2, 0, 1.42, 0, 5);
  for (const y of [0.36, 0.42]) cyl(g, M.goldW, 0.055, 0.055, 0.03, 0, y, 0, 8);
});
piece('w_chainsaw', (g) => {
  // engine body and handles
  box(g, M.crimsonW, 0.26, 0.28, 0.2, 0, 0.3, 0);
  box(g, M.blackSteel, 0.2, 0.2, 0.03, 0, 0.3, 0.11);
  cyl(g, M.steel, 0.075, 0.075, 0.24, 0.18, 0.36, 0, 9, 0, Math.PI / 2);
  for (let i = 0; i < 4; i++) cyl(g, M.ironDark, 0.082, 0.082, 0.02, 0.09 + i * 0.055, 0.36, 0, 9, 0, Math.PI / 2);
  torus(g, M.ironDark, 0.14, 0.035, -0.03, 0.52, 0, 0, 0, 0, Math.PI * 1.1, 12, 5);
  torus(g, M.ironDark, 0.11, 0.032, 0.02, 0.17, 0.02, 0, Math.PI / 2, 0, Math.PI * 1.25, 10, 5);
  grip(g, 0, 0.16, 0.034, M.rubber, M.ironDark, 3, M.ironDark);
  // guide bar and chain
  poly(g, M.steel, [[-0.07, 0], [0.07, 0], [0.085, 0.62], [0, 0.76], [-0.085, 0.62]], 0.045, 0.09, 0.42, 0);
  poly(g, M.ironDark, [[-0.045, 0.06], [0.045, 0.06], [0.055, 0.6], [0, 0.68], [-0.055, 0.6]], 0.055, 0.09, 0.42, 0);
  for (let i = 0; i < 11; i++) {
    const y = 0.48 + i * 0.062;
    for (const s of [-1, 1]) box(g, M.silver, 0.05, 0.032, 0.024, 0.09 + s * 0.076, y, 0);
  }
  for (let i = 0; i < 5; i++) box(g, M.silver, 0.035, 0.05, 0.024, 0.03 + i * 0.03, 1.18 + (2 - Math.abs(i - 2)) * -0.014, 0, 0, 0, i < 2 ? -0.7 : i > 2 ? 0.7 : 0);
  ball(g, M.steel, 0.065, 0.09, 1.19, 0);
  // exhaust, pull start and warning plate
  cyl(g, M.rust, 0.032, 0.038, 0.18, -0.16, 0.2, -0.02, 7, 0, 1.0);
  cyl(g, M.ironDark, 0.085, 0.085, 0.035, 0.02, 0.31, -0.115, 9, Math.PI / 2);
  box(g, M.goldW, 0.13, 0.045, 0.02, 0, 0.38, 0.13);
  for (const s of [-1, 1]) ball(g, M.silver, 0.025, s * 0.09, 0.22, 0.115);
});
piece('w_pocketKnife', (g) => dagger(g, { handle: 0.3, bw: 0.1, bl: 0.42, gripMat: M.goldW, wire: M.ironDark, guardMat: M.steel, guardW: 0.11, guardH: 0.04, bladeMat: M.silver, glow: null, single: true, curve: 0.02, pommelMat: M.steel }));
piece('w_switchblade', (g) => dagger(g, { handle: 0.34, bw: 0.085, bl: 0.56, gripMat: M.blackSteel, wire: M.crimsonW, guardMat: M.steel, guardW: 0.2, guardH: 0.045, bladeMat: M.silver, glow: M.crimsonGlow, pommelMat: M.steel }));
piece('w_serratedBlade', (g) => {
  dagger(g, { handle: 0.26, bw: 0.13, bl: 0.76, gripMat: M.leather, wire: M.ironDark, guardMat: M.ironDark, guardW: 0.28, bladeMat: M.steel, glow: M.crimsonGlow, teeth: 6, single: true, curve: 0.05, pommelMat: M.steel });
  for (let i = 0; i < 5; i++) box(g, M.ironDark, 0.04, 0.025, 0.05, -0.05, 0.38 + i * 0.025, 0);
});
piece('w_rustyCleaver', (g) => cleaver(g, { handle: 0.3, bladeL: 0.58, bw: 0.33, mat: M.rust, glow: null, handleMat: M.woodDark, collar: M.ironDark, rivets: 3, chips: 3, tipSlope: 0.82, narrow: 0.58, pommelMat: M.rust }));
piece('w_machete', (g) => cleaver(g, { handle: 0.3, bladeL: 0.7, bw: 0.19, mat: M.steel, shape: 'machete', pommelMat: M.ironDark }));
piece('w_obsidianCleaver', (g) => {
  cleaver(g, { handle: 0.32, bladeL: 0.78, bw: 0.4, mat: M.blackSteel, glow: M.rune, handleMat: M.ironDark, collar: M.goldW, rivets: 2, tipSlope: 0.9, narrow: 0.42, pommelMat: M.goldW });
  for (let i = 0; i < 4; i++) add(g, new THREE.OctahedronGeometry(0.075, 0), M.steel, 0.32, 0.44 + i * 0.12, 0, 0, 0, 0.2, 0.75, 0.75, 1.2);
  cone(g, M.goldW, 0.05, 0.2, -0.12, 0.42, 0, 5, 0, 0, 0.7);
});
piece('w_sunFireAxe', (g) => axe(g, { shaftL: 1.08, headAt: 0.9, headW: 0.58, headH: 0.62, style: 'double', bladeMat: M.goldW, edgeGlow: M.emberW, trim: M.emberW, sun: true }));
piece('w_electricAxe', (g) => axe(g, { shaftL: 0.98, headAt: 0.82, headW: 0.46, headH: 0.5, style: 'single', bladeMat: M.blackSteel, edgeGlow: M.rune, trim: M.goldW, coil: true }));
piece('w_frostHatchet', (g) => axe(g, { shaftL: 0.66, headAt: 0.56, headW: 0.4, headH: 0.44, style: 'single', bladeMat: M.silver, edgeGlow: M.frostGlow, shaftMat: M.ironDark, trim: M.steel, crystal: true }));
piece('w_celestialAxe', (g) => axe(g, { shaftL: 1.16, headAt: 0.96, headW: 0.64, headH: 0.56, style: 'great', bladeMat: M.silver, edgeGlow: M.goldGlow, trim: M.goldW, wings: true, shaftMat: M.woodW }));
piece('w_voidReaper', (g) => axe(g, { shaftL: 1.48, headAt: 1.34, style: 'scythe', edgeGlow: M.rune, trim: M.goldW, shaftMat: M.blackSteel, skulls: true }));
piece('w_abyssReaver', (g) => {
  axe(g, { shaftL: 1.46, headAt: 1.3, style: 'scythe', edgeGlow: M.crimsonGlow, trim: M.ironDark, shaftMat: M.blackSteel, skulls: true });
  for (let i = 0; i < 4; i++) torus(g, M.ironDark, 0.07, 0.02, 0, 0.95 + i * 0.09, 0, Math.PI / 2, 0, 0, Math.PI * 2, 8, 4);
  add(g, new THREE.OctahedronGeometry(0.12, 0), M.crimsonGlow, 0, 0.76, 0.08, 0, 0, 0, 1, 1.5, 0.5);
});
piece('w_crusherMaul', (g) => hammer(g, { shaftL: 1.16, headAt: 0.96, headW: 0.48, headH: 0.36, headD: 0.34, headMat: M.blackSteel, trim: M.ironDark, glow: M.crimsonGlow, style: 'block', spikes: 3 }));
piece('w_thunderHammer', (g) => hammer(g, { shaftL: 1.12, headAt: 0.94, headW: 0.56, headH: 0.34, headMat: M.steel, shaftMat: M.ironDark, trim: M.goldW, glow: M.rune, style: 'drum' }));
piece('w_titanBreaker', (g) => hammer(g, { shaftL: 1.26, headAt: 1.04, headW: 0.64, headH: 0.44, headD: 0.4, headMat: M.goldW, trim: M.ironDark, glow: M.goldGlow, style: 'block', spikes: 3, shaftMat: M.blackSteel }));
piece('w_infernoSword', (g) => sword(g, { bladeL: 1.08, bw: 0.16, guardW: 0.52, bladeMat: M.goldW, glow: M.emberW, guardMat: M.goldW, guardStyle: 'crescent', wavy: true, edgeGlow: M.emberW, pommelMat: M.emberW }));
piece('w_eclipseBlade', (g) => sword(g, { bladeL: 1.12, bw: 0.15, guardW: 0.56, bladeMat: M.blackSteel, glow: M.rune, guardMat: M.goldW, guardStyle: 'crescent', edgeGlow: M.rune, tipCurve: 0.04 }));
piece('w_dragonSlayer', (g) => {
  sword(g, { bladeL: 1.32, bw: 0.21, bladeDepth: 0.07, guardW: 0.72, bladeMat: M.blackSteel, glow: M.crimsonGlow, edgeGlow: M.crimsonGlow, guardMat: M.goldW, guardStyle: 'cross', jag: 1, backSpikes: 4, gripL: 0.36, pommelMat: M.crimsonW });
  for (const s of [-1, 1]) {
    cone(g, M.goldW, 0.06, 0.28, s * 0.44, 0.41, 0, 5, 0, 0, s * -1.1);
    ball(g, M.crimsonGlow, 0.035, s * 0.2, 0.36, 0.06, 1, 1, 0.5, 6, 4);
  }
});
piece('w_starlightBlade', (g) => sword(g, { bladeL: 1.06, bw: 0.13, guardW: 0.5, bladeMat: M.silver, glow: M.goldGlow, edgeGlow: M.goldGlow, guardMat: M.goldW, guardStyle: 'star', pommelMat: M.goldW }));
piece('w_heavenSplitter', (g) => sword(g, { bladeL: 1.22, bw: 0.19, guardW: 0.7, bladeMat: M.silver, glow: M.goldGlow, edgeGlow: M.goldGlow, guardMat: M.goldW, guardStyle: 'wings', gripL: 0.34, pommelMat: M.goldW }));
piece('w_worldEnder', (g) => {
  sword(g, { bladeL: 1.42, bw: 0.25, bladeDepth: 0.08, guardW: 0.84, bladeMat: M.blackSteel, glow: M.crimsonGlow, edgeGlow: M.crimsonGlow, guardMat: M.ironDark, guardStyle: 'cross', jag: 1, backSpikes: 5, gripL: 0.4, pommelMat: M.goldW });
  skull(g, M.ironDark, M.bone, 0, 0.42, 0.075, 0.58, 0.1);
  for (const s of [-1, 1]) add(g, new THREE.OctahedronGeometry(0.11, 0), M.crimsonGlow, s * 0.34, 0.43, 0, 0, 0, 0, 1, 1.4, 0.5);
});

/* ============================================================== FIREARMS */

function gunGrip(g, mat = M.leather, x = 0, y = 0.02, z = -0.075, len = 0.2, w = 0.056, d = 0.09, rx = 0.24, trim = null) {
  const cy = y - Math.cos(rx) * len * 0.44, cz = z - Math.sin(rx) * len * 0.44;
  box(g, mat, w, len, d, x, cy, cz, rx);
  if (trim) box(g, trim, w * 1.06, 0.026, d * 1.06, x, cy - Math.cos(rx) * len * 0.42, cz - Math.sin(rx) * len * 0.42, rx);
  // stippled side panels
  for (const s of [-1, 1]) box(g, M.rubber, 0.008, len * 0.55, d * 0.62, x + s * (w / 2 + 0.002), cy, cz, rx);
}

const trigger = (g, y = 0.06, z = 0.0, mat = M.blackSteel, r = 0.033) => {
  torus(g, mat, r, 0.008, 0, y, z, 0, Math.PI / 2, 0, Math.PI * 2, 8, 4);
  box(g, M.steel, 0.014, 0.038, 0.014, 0, y + 0.01, z, 0.25);
};

const scope = (g, x, y, z, len = 0.3, r = 0.03, mat = M.blackSteel, lens = M.rune) => {
  zc(g, mat, r, len, x, y, z, 12);
  zc(g, mat, r * 1.32, 0.075, x, y, z + len * 0.52, 12);
  zc(g, mat, r * 1.14, 0.065, x, y, z - len * 0.52, 12);
  zc(g, lens, r * 0.96, 0.014, x, y, z + len * 0.56, 12);
  zc(g, lens, r * 0.82, 0.014, x, y, z - len * 0.555, 12);
  for (const dz of [-len * 0.24, len * 0.24]) box(g, mat, 0.034, 0.055, 0.045, x, y - r - 0.02, z + dz);
  zc(g, M.goldW, 0.014, 0.045, x, y + r + 0.008, z, 6);
  xc(g, M.goldW, 0.013, 0.04, x + r + 0.008, y, z, 6);
};

const rail = (g, y, z, len, x = 0, mat = M.blackSteel, teeth = 8) => {
  box(g, mat, 0.036, 0.026, len, x, y, z);
  for (let i = 0; i < teeth; i++) box(g, M.ironDark, 0.042, 0.014, len / (teeth * 2), x, y + 0.018, z - len / 2 + (i + 0.5) * (len / teeth));
};

const sling = (g, y = 0.08, z = 0.1, r = 0.035) => torus(g, M.ironDark, r, 0.01, 0, y, z, 0, 0, 0, Math.PI * 2, 8, 4);

/* --------------------------------------------------------------- pistols */
piece('w_gun_pistol', (g) => {
  box(g, M.blackSteel, 0.062, 0.078, 0.36, 0, 0.118, 0.055);
  box(g, M.steel, 0.064, 0.02, 0.3, 0, 0.164, 0.05);
  box(g, M.blackSteel, 0.054, 0.048, 0.26, 0, 0.058, 0.035);
  zc(g, M.steel, 0.017, 0.2, 0, 0.118, 0.24, 8);
  zc(g, M.blackSteel, 0.024, 0.03, 0, 0.118, 0.345, 8);
  for (let i = 0; i < 5; i++) box(g, M.ironDark, 0.066, 0.058, 0.012, 0, 0.13, -0.085 + i * 0.026);
  box(g, M.goldW, 0.066, 0.012, 0.16, 0, 0.148, 0.03);
  add(g, new THREE.OctahedronGeometry(0.04, 0), M.goldW, 0.033, 0.118, -0.06, 0, 0, 0, 0.25, 1, 1);
  gunGrip(g, M.woodW, 0, 0.025, -0.085, 0.2, 0.058, 0.095, 0.26, M.goldW);
  for (const s of [-1, 1]) add(g, new THREE.OctahedronGeometry(0.05, 0), M.crimsonW, s * 0.033, 0.0, -0.11, 0.24, 0, 0, 0.22, 1, 1);
  trigger(g, 0.06, 0.005);
  box(g, M.steel, 0.018, 0.03, 0.03, 0, 0.172, 0.245);
  box(g, M.steel, 0.032, 0.025, 0.02, 0, 0.17, -0.11);
  box(g, M.blackSteel, 0.03, 0.045, 0.04, 0, 0.155, -0.105, -0.4);
});

piece('w_gun_derringer', (g) => {
  box(g, M.goldW, 0.078, 0.065, 0.15, 0, 0.1, 0.03);
  box(g, M.silver, 0.08, 0.08, 0.04, 0, 0.1, 0.085);
  for (const s of [-1, 1]) {
    zc(g, M.blackSteel, 0.022, 0.2, s * 0.024, 0.13, 0.17, 10);
    zc(g, M.goldW, 0.027, 0.024, s * 0.024, 0.13, 0.06, 10);
    zc(g, M.goldW, 0.026, 0.02, s * 0.024, 0.13, 0.265, 10);
  }
  box(g, M.blackSteel, 0.064, 0.016, 0.18, 0, 0.156, 0.17);
  box(g, M.goldW, 0.012, 0.03, 0.04, 0, 0.17, 0.24);
  gunGrip(g, M.woodW, 0, 0.02, -0.03, 0.19, 0.06, 0.1, 0.4, M.goldW);
  for (const s of [-1, 1]) add(g, new THREE.OctahedronGeometry(0.04, 0), M.crimsonW, s * 0.034, -0.045, -0.085, 0.4, 0, 0, 0.2, 1, 1);
  box(g, M.steel, 0.02, 0.045, 0.035, 0, 0.155, -0.025, -0.45);
  trigger(g, 0.055, 0.01, M.goldW, 0.026);
});

piece('w_gun_revolver', (g) => {
  box(g, M.steel, 0.052, 0.08, 0.18, 0, 0.1, 0.015);
  box(g, M.goldW, 0.056, 0.02, 0.16, 0, 0.14, 0.015);
  zc(g, M.blackSteel, 0.022, 0.38, 0, 0.118, 0.28, 8);
  box(g, M.steel, 0.026, 0.022, 0.36, 0, 0.146, 0.27);
  box(g, M.goldW, 0.03, 0.012, 0.06, 0, 0.162, 0.43);
  // fluted cylinder
  zc(g, M.steel, 0.06, 0.125, 0, 0.095, 0.025, 12);
  for (const z of [-0.04, 0.09]) zc(g, M.goldW, 0.064, 0.024, 0, 0.095, z, 12);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    box(g, M.blackSteel, 0.022, 0.022, 0.115, Math.cos(a) * 0.056, 0.095 + Math.sin(a) * 0.056, 0.025, 0, 0, a);
  }
  zc(g, M.blackSteel, 0.012, 0.26, 0, 0.072, 0.22, 6);
  box(g, M.steel, 0.014, 0.04, 0.05, 0, 0.074, 0.36);
  gunGrip(g, M.woodW, 0, 0.03, -0.075, 0.21, 0.06, 0.105, 0.34, M.goldW);
  for (const s of [-1, 1]) add(g, new THREE.OctahedronGeometry(0.05, 0), M.goldW, s * 0.034, -0.04, -0.125, 0.34, 0, 0, 0.22, 1, 1);
  trigger(g, 0.055, 0.0, M.goldW);
  box(g, M.blackSteel, 0.028, 0.055, 0.04, 0, 0.162, -0.075, 0.35);
  box(g, M.steel, 0.018, 0.035, 0.045, 0, 0.186, -0.095, 0.55);
});

/* --------------------------------------------------------------- shotguns */
piece('w_gun_shotgun', (g) => {
  zc(g, M.blackSteel, 0.023, 0.58, 0, 0.14, 0.33, 10);
  zc(g, M.steel, 0.021, 0.46, 0, 0.093, 0.27, 10);
  zc(g, M.blackSteel, 0.028, 0.035, 0, 0.14, 0.625, 10);
  box(g, M.steel, 0.062, 0.012, 0.5, 0, 0.168, 0.32);
  box(g, M.steel, 0.064, 0.098, 0.24, 0, 0.108, -0.035);
  box(g, M.goldW, 0.068, 0.014, 0.2, 0, 0.158, -0.035);
  // ejection port, bolt and trigger group
  box(g, M.ironDark, 0.02, 0.045, 0.11, 0.034, 0.125, -0.02);
  box(g, M.steel, 0.03, 0.025, 0.08, 0.04, 0.135, -0.03);
  box(g, M.goldW, 0.052, 0.034, 0.16, 0, 0.06, -0.035);
  // wooden stock and pump forend
  side(g, M.woodW, [[-0.07, 0.155], [-0.07, 0.02], [-0.42, -0.065], [-0.46, 0.0], [-0.42, 0.085], [-0.18, 0.1]], 0.058, 0, 0, 0);
  box(g, M.rubber, 0.064, 0.15, 0.03, 0, -0.01, -0.45, -0.12);
  box(g, M.goldW, 0.064, 0.012, 0.12, 0, 0.095, -0.2);
  box(g, M.woodW, 0.08, 0.062, 0.17, 0, 0.077, 0.27);
  for (let i = 0; i < 6; i++) box(g, M.woodDark, 0.084, 0.01, 0.02, 0, 0.045, 0.21 + i * 0.025);
  zc(g, M.ironDark, 0.032, 0.028, 0, 0.11, 0.465, 10);
  for (const z of [-0.14, 0.32]) sling(g, 0.04, z);
  trigger(g, 0.06, 0.0, M.blackSteel, 0.038);
  ball(g, M.goldW, 0.022, 0, 0.179, 0.6, 1, 1, 1, 6, 4);
});

piece('w_gun_doubleBarrel', (g) => {
  for (const s of [-1, 1]) {
    zc(g, M.blackSteel, 0.023, 0.5, s * 0.026, 0.142, 0.31, 10);
    zc(g, M.goldW, 0.027, 0.028, s * 0.026, 0.142, 0.56, 10);
    zc(g, M.goldW, 0.026, 0.025, s * 0.026, 0.142, 0.07, 10);
    box(g, M.steel, 0.032, 0.03, 0.04, s * 0.03, 0.172, -0.095, 0.4);
  }
  box(g, M.steel, 0.018, 0.022, 0.47, 0, 0.165, 0.31);
  zc(g, M.blackSteel, 0.024, 0.03, 0, 0.142, 0.57, 10);
  box(g, M.silver, 0.09, 0.085, 0.18, 0, 0.115, -0.02);
  box(g, M.goldW, 0.094, 0.015, 0.15, 0, 0.16, -0.02);
  add(g, new THREE.OctahedronGeometry(0.045, 0), M.goldW, 0, 0.118, 0.078, 0, 0, Math.PI / 4, 1, 1, 0.3);
  // engraved receiver panels
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) ball(g, M.goldW, 0.012, s * 0.047, 0.1 + i * 0.022, 0.01 + (i % 2) * 0.04);
  // twin exposed hammers and top lever
  for (const s of [-1, 1]) box(g, M.steel, 0.022, 0.055, 0.028, s * 0.03, 0.18, -0.115, 0.5);
  box(g, M.goldW, 0.05, 0.022, 0.07, 0.03, 0.168, -0.08, 0, 0.4, 0);
  // wooden forend and straight English stock
  box(g, M.woodW, 0.092, 0.062, 0.24, 0, 0.085, 0.23);
  for (let i = 0; i < 7; i++) box(g, M.woodDark, 0.096, 0.012, 0.016, 0, 0.053, 0.14 + i * 0.03);
  side(g, M.woodW, [[-0.09, 0.15], [-0.09, 0.03], [-0.44, -0.07], [-0.48, -0.01], [-0.44, 0.075], [-0.2, 0.1]], 0.062, 0, 0, 0);
  box(g, M.rubber, 0.068, 0.14, 0.03, 0, -0.014, -0.47, -0.12);
  box(g, M.woodDark, 0.068, 0.1, 0.2, 0, 0.05, -0.26, 0.12);
  trigger(g, 0.06, 0.0, M.goldW, 0.038);
  ball(g, M.goldW, 0.024, 0, 0.18, 0.6, 1, 1, 1, 6, 4);
});

piece('w_gun_tacticalShotgun', (g) => {
  box(g, M.blackSteel, 0.072, 0.108, 0.3, 0, 0.11, -0.01);
  box(g, M.steel, 0.074, 0.03, 0.2, 0, 0.165, -0.01);
  zc(g, M.blackSteel, 0.023, 0.44, 0, 0.135, 0.34, 10);
  zc(g, M.ironDark, 0.038, 0.3, 0, 0.135, 0.3, 10);
  for (let i = 0; i < 5; i++) zc(g, M.steel, 0.043, 0.02, 0, 0.135, 0.19 + i * 0.055, 10);
  // ported muzzle brake
  zc(g, M.blackSteel, 0.042, 0.09, 0, 0.135, 0.585, 8);
  for (const z of [0.565, 0.59, 0.615]) for (const s of [-1, 1]) box(g, M.ironDark, 0.075, 0.022, 0.014, 0, 0.135, z, 0, 0, s * 0);
  for (const z of [0.565, 0.59, 0.615]) { zc(g, M.ironDark, 0.045, 0.01, 0, 0.135, z, 8); }
  zc(g, M.steel, 0.02, 0.38, 0, 0.09, 0.25, 10);
  // shell holder with red shells
  for (let i = 0; i < 5; i++) {
    zc(g, M.crimsonW, 0.02, 0.11, 0.056, 0.09 + i * 0.012 - 0.01, 0.03 + i * 0.038, 10);
    zc(g, M.goldW, 0.022, 0.03, 0.056, 0.083 + i * 0.012 - 0.01, 0.085 + i * 0.038, 10);
  }
  // railed top, red-dot optic and angled foregrip
  rail(g, 0.18, 0.02, 0.26, 0, M.blackSteel, 6);
  box(g, M.blackSteel, 0.06, 0.055, 0.11, 0, 0.232, 0.0);
  zc(g, M.blackSteel, 0.048, 0.09, 0, 0.255, 0.0, 10);
  zc(g, M.crimsonGlow, 0.038, 0.012, 0, 0.255, 0.05, 10);
  zc(g, M.lens, 0.035, 0.012, 0, 0.255, -0.05, 10);
  // folding/skeleton stock and rubber butt
  for (const s of [-1, 1]) box(g, M.blackSteel, 0.028, 0.035, 0.27, s * 0.034, 0.17, -0.28);
  box(g, M.blackSteel, 0.085, 0.035, 0.04, 0, 0.12, -0.4);
  box(g, M.rubber, 0.085, 0.15, 0.035, 0, 0.08, -0.43);
  gunGrip(g, M.rubber, 0, 0.02, -0.085, 0.2, 0.06, 0.1, 0.28, M.blackSteel);
  box(g, M.rubber, 0.07, 0.18, 0.085, 0, 0.02, 0.27, 0.1);
  for (let i = 0; i < 4; i++) box(g, M.ironDark, 0.078, 0.018, 0.09, 0, -0.04 + i * 0.045, 0.27, 0.1);
  trigger(g, 0.06, 0.0, M.blackSteel, 0.036);
});

/* ----------------------------------------------------------- rifles / SMG */
piece('w_gun_smg', (g) => {
  box(g, M.blackSteel, 0.064, 0.088, 0.34, 0, 0.108, 0.02);
  box(g, M.steel, 0.068, 0.022, 0.3, 0, 0.16, 0.02);
  zc(g, M.blackSteel, 0.024, 0.12, 0, 0.128, 0.24, 8);
  zc(g, M.ironDark, 0.038, 0.28, 0, 0.128, 0.36, 12);
  for (let i = 0; i < 4; i++) zc(g, M.steel, 0.042, 0.018, 0, 0.128, 0.25 + i * 0.07, 12);
  zc(g, M.rubber, 0.02, 0.02, 0, 0.128, 0.505, 10);
  // vertical magazine and mag well
  box(g, M.blackSteel, 0.044, 0.09, 0.085, 0, 0.045, 0.085);
  box(g, M.steel, 0.038, 0.26, 0.072, 0, -0.085, 0.1, 0.12);
  for (let i = 0; i < 4; i++) box(g, M.ironDark, 0.042, 0.018, 0.076, 0, -0.17 + i * 0.055, 0.088 + i * 0.007, 0.12);
  // wire stock, butt plate and charging handle
  for (const s of [-1, 1]) {
    box(g, M.steel, 0.022, 0.026, 0.3, s * 0.036, 0.15, -0.27);
    box(g, M.steel, 0.022, 0.026, 0.3, s * 0.036, 0.095, -0.27);
    box(g, M.steel, 0.022, 0.075, 0.025, s * 0.036, 0.122, -0.4);
  }
  box(g, M.rubber, 0.095, 0.12, 0.03, 0, 0.122, -0.425);
  box(g, M.steel, 0.035, 0.03, 0.06, 0.045, 0.145, 0.1);
  ball(g, M.steel, 0.024, 0.075, 0.145, 0.1);
  rail(g, 0.18, 0.02, 0.24, 0, M.blackSteel, 6);
  box(g, M.blackSteel, 0.052, 0.05, 0.095, 0, 0.22, 0.02);
  zc(g, M.crimsonGlow, 0.028, 0.012, 0, 0.24, 0.07, 10);
  zc(g, M.lens, 0.028, 0.012, 0, 0.24, -0.03, 10);
  gunGrip(g, M.leather, 0, 0.02, -0.09, 0.19, 0.056, 0.09, 0.24, M.blackSteel);
  box(g, M.rubber, 0.06, 0.16, 0.075, 0, 0.025, 0.27, 0.08);
  trigger(g, 0.06, 0.0, M.blackSteel, 0.038);
  for (const s of [-1, 1]) box(g, M.goldW, 0.068, 0.008, 0.12, 0, 0.128, 0.02, 0, 0, 0);
});

piece('w_gun_assaultRifle', (g) => {
  box(g, M.blackSteel, 0.068, 0.105, 0.34, 0, 0.108, 0.0);
  box(g, M.steel, 0.07, 0.026, 0.3, 0, 0.168, 0.0);
  zc(g, M.blackSteel, 0.018, 0.38, 0, 0.14, 0.34, 10);
  zc(g, M.ironDark, 0.03, 0.07, 0, 0.14, 0.53, 8);
  box(g, M.blackSteel, 0.072, 0.085, 0.25, 0, 0.135, 0.27);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) box(g, M.ironDark, 0.008, 0.022, 0.032, s * 0.037, 0.14, 0.19 + i * 0.04);
  box(g, M.steel, 0.05, 0.075, 0.045, 0, 0.14, 0.38);
  // curved magazine
  side(g, M.blackSteel, [[0.045, 0.05], [0.12, 0.05], [0.175, -0.14], [0.085, -0.175], [0.06, -0.05]], 0.048, 0, 0, 0);
  for (let i = 0; i < 4; i++) box(g, M.steel, 0.052, 0.014, 0.08, 0, -0.005 - i * 0.038, 0.1 + i * 0.019, 0, 0, 0.18);
  // skeleton stock
  for (const y of [0.155, 0.09]) box(g, M.blackSteel, 0.042, 0.035, 0.28, 0, y, -0.3, y > 0.12 ? -0.1 : 0.08);
  box(g, M.blackSteel, 0.066, 0.145, 0.04, 0, 0.11, -0.44);
  box(g, M.rubber, 0.07, 0.15, 0.025, 0, 0.11, -0.465);
  box(g, M.blackSteel, 0.05, 0.09, 0.1, 0, 0.19, -0.32);
  gunGrip(g, M.leather, 0, 0.022, -0.085, 0.2, 0.058, 0.092, 0.28, M.blackSteel);
  // carry handle + optic rail
  rail(g, 0.19, 0.02, 0.26, 0, M.blackSteel, 7);
  box(g, M.blackSteel, 0.028, 0.05, 0.035, 0, 0.215, 0.1);
  box(g, M.blackSteel, 0.028, 0.05, 0.035, 0, 0.215, -0.06);
  box(g, M.blackSteel, 0.035, 0.028, 0.2, 0, 0.245, 0.02);
  box(g, M.blackSteel, 0.056, 0.055, 0.105, 0, 0.225, 0.02);
  zc(g, M.crimsonGlow, 0.03, 0.014, 0, 0.25, 0.075, 10);
  zc(g, M.lens, 0.03, 0.014, 0, 0.25, -0.035, 10);
  ball(g, M.steel, 0.022, 0.045, 0.13, -0.1);
  box(g, M.blackSteel, 0.022, 0.04, 0.055, 0.05, 0.13, -0.1);
  trigger(g, 0.062, 0.0, M.blackSteel, 0.04);
  for (const s of [-1, 1]) box(g, M.goldW, 0.07, 0.01, 0.1, 0, 0.12, 0.0);
  // front sight post
  box(g, M.blackSteel, 0.045, 0.055, 0.03, 0, 0.185, 0.38);
  box(g, M.steel, 0.012, 0.04, 0.018, 0, 0.215, 0.38);
});

piece('w_gun_carbine', (g) => {
  // wooden stock and handguard
  side(g, M.woodW, [[0.3, 0.13], [0.3, 0.085], [0.16, 0.07], [-0.06, 0.05], [-0.12, 0.11], [-0.38, 0.13], [-0.43, 0.04], [-0.43, -0.04], [-0.25, -0.04], [-0.1, 0.0], [0.02, 0.045], [0.16, 0.055], [0.3, 0.075]], 0.058, 0, 0, 0);
  zc(g, M.blackSteel, 0.02, 0.42, 0, 0.136, 0.31, 10);
  zc(g, M.ironDark, 0.028, 0.05, 0, 0.136, 0.515, 8);
  box(g, M.steel, 0.06, 0.075, 0.25, 0, 0.118, 0.0);
  box(g, M.blackSteel, 0.064, 0.03, 0.2, 0, 0.165, -0.02);
  side(g, M.blackSteel, [[0.04, 0.05], [0.105, 0.05], [0.15, -0.12], [0.075, -0.15]], 0.045, 0, 0, 0);
  for (let i = 0; i < 4; i++) box(g, M.steel, 0.05, 0.015, 0.075, 0, -0.01 - i * 0.035, 0.095 + i * 0.018, 0, 0, 0.2);
  gunGrip(g, M.woodW, 0, 0.012, -0.075, 0.2, 0.058, 0.09, 0.34, M.steel);
  trigger(g, 0.06, 0.0, M.blackSteel, 0.038);
  // leaf sight, bolt and barrel bands
  box(g, M.steel, 0.028, 0.06, 0.035, 0, 0.2, -0.08);
  box(g, M.blackSteel, 0.06, 0.02, 0.1, 0, 0.215, 0.02);
  box(g, M.steel, 0.036, 0.03, 0.05, 0.035, 0.15, 0.0);
  ball(g, M.steel, 0.03, 0.065, 0.15, 0.0);
  for (const z of [0.3, 0.42]) { zc(g, M.steel, 0.035, 0.028, 0, 0.13, z, 8); box(g, M.goldW, 0.07, 0.014, 0.035, 0, 0.085, z); }
  box(g, M.steel, 0.03, 0.05, 0.03, 0, 0.175, 0.49);
  sling(g, 0.09, -0.28);
});

piece('w_gun_huntingRifle', (g) => {
  side(g, M.woodW, [[-0.42, 0.135], [-0.42, 0.03], [-0.24, 0.02], [-0.06, 0.06], [0.3, 0.085], [0.36, 0.13], [0.3, 0.15], [0.06, 0.135], [-0.06, 0.17], [-0.24, 0.16], [-0.36, 0.2]], 0.054, 0, 0, 0);
  box(g, M.woodDark, 0.062, 0.05, 0.75, 0, 0.142, 0.21);
  zc(g, M.blackSteel, 0.019, 0.68, 0, 0.146, 0.42, 10);
  zc(g, M.steel, 0.025, 0.035, 0, 0.146, 0.77, 10);
  box(g, M.steel, 0.052, 0.07, 0.2, 0, 0.142, -0.02);
  box(g, M.goldW, 0.056, 0.015, 0.16, 0, 0.18, -0.02);
  // bolt and turned-down handle
  zc(g, M.steel, 0.016, 0.14, 0.032, 0.155, 0.0, 8);
  box(g, M.steel, 0.09, 0.022, 0.024, 0.065, 0.132, -0.02, 0, 0, -0.45);
  ball(g, M.steel, 0.026, 0.11, 0.1, -0.02);
  // iron sights and scope rail
  box(g, M.steel, 0.04, 0.05, 0.025, 0, 0.2, 0.72);
  box(g, M.blackSteel, 0.036, 0.055, 0.03, 0, 0.2, -0.07);
  ball(g, M.goldW, 0.03, 0, 0.205, -0.075);
  // brass barrel band, trigger and sling
  zc(g, M.goldW, 0.03, 0.035, 0, 0.142, 0.36, 10);
  trigger(g, 0.075, -0.02, M.blackSteel, 0.04);
  for (const z of [-0.36, 0.3]) sling(g, 0.04, z, 0.04);
  box(g, M.rubber, 0.058, 0.16, 0.028, 0, 0.085, -0.435, -0.1);
  // leather cheek pad
  box(g, M.leather, 0.062, 0.07, 0.2, 0, 0.19, -0.27);
});

piece('w_gun_marksmanRifle', (g) => {
  box(g, M.blackSteel, 0.062, 0.095, 0.38, 0, 0.12, -0.02);
  box(g, M.steel, 0.066, 0.025, 0.34, 0, 0.18, -0.02);
  // cut-out lightening slots in the chassis
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(g, M.ironDark, 0.008, 0.036, 0.07, s * 0.032, 0.115, -0.1 + i * 0.09);
  zc(g, M.blackSteel, 0.017, 0.66, 0, 0.14, 0.47, 10);
  zc(g, M.ironDark, 0.034, 0.1, 0, 0.14, 0.765, 8);
  for (let i = 0; i < 3; i++) { zc(g, M.ironDark, 0.04, 0.018, 0, 0.14, 0.735 + i * 0.032, 8); box(g, M.ironDark, 0.09, 0.018, 0.014, 0, 0.14, 0.735 + i * 0.032); }
  box(g, M.blackSteel, 0.07, 0.07, 0.24, 0, 0.14, 0.22);
  // large scope with glowing lenses
  scope(g, 0, 0.265, 0.03, 0.34, 0.036, M.blackSteel, M.rune);
  box(g, M.rune, 0.045, 0.035, 0.06, 0, 0.205, 0.13);
  // magazine
  box(g, M.blackSteel, 0.05, 0.15, 0.095, 0, 0.015, 0.06);
  for (let i = 0; i < 3; i++) box(g, M.steel, 0.054, 0.014, 0.1, 0, -0.03 + i * 0.045, 0.06);
  // adjustable skeleton stock and cheek rest
  for (const y of [0.16, 0.09]) box(g, M.blackSteel, 0.04, 0.032, 0.3, 0, y, -0.34);
  box(g, M.blackSteel, 0.064, 0.17, 0.04, 0, 0.115, -0.5);
  box(g, M.rubber, 0.07, 0.18, 0.028, 0, 0.115, -0.53);
  box(g, M.leather, 0.06, 0.055, 0.19, 0, 0.2, -0.35);
  gunGrip(g, M.leather, 0, 0.02, -0.1, 0.2, 0.058, 0.092, 0.3, M.blackSteel);
  // folded bipod and carry handle
  for (const s of [-1, 1]) {
    zc(g, M.steel, 0.014, 0.3, s * 0.04, 0.075, 0.42, 6);
    zc(g, M.rubber, 0.022, 0.04, s * 0.04, 0.075, 0.58, 6);
  }
  trigger(g, 0.065, 0.0, M.blackSteel, 0.038);
  for (const s of [-1, 1]) box(g, M.goldW, 0.064, 0.01, 0.14, 0, 0.17, 0.14);
});

piece('w_gun_sniper', (g) => {
  // angular rail chassis
  side(g, M.blackSteel, [[-0.2, 0.16], [0.22, 0.16], [0.3, 0.115], [0.18, 0.07], [-0.12, 0.07], [-0.26, 0.1]], 0.072, 0, 0, 0);
  box(g, M.steel, 0.052, 0.05, 0.6, 0, 0.14, 0.45);
  box(g, M.blackSteel, 0.06, 0.035, 0.52, 0, 0.172, 0.44);
  for (let i = 0; i < 12; i++) box(g, M.ironDark, 0.062, 0.018, 0.02, 0, 0.195, 0.2 + i * 0.04);
  // long muzzle brake with side slots
  box(g, M.blackSteel, 0.085, 0.08, 0.14, 0, 0.14, 0.8);
  for (const z of [0.76, 0.8, 0.84]) for (const s of [-1, 1]) box(g, M.ironDark, 0.012, 0.04, 0.025, s * 0.043, 0.14, z);
  zc(g, M.rune, 0.02, 0.02, 0, 0.14, 0.875, 8);
  // glow coils along the rails
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) box(g, M.rune, 0.012, 0.024, 0.075, s * 0.038, 0.132, 0.22 + i * 0.085);
  // low-profile angular scope
  scope(g, 0, 0.26, 0.06, 0.34, 0.036, M.blackSteel, M.rune);
  box(g, M.rune, 0.042, 0.028, 0.06, 0, 0.198, 0.16);
  // box magazine and skeleton stock
  box(g, M.blackSteel, 0.046, 0.16, 0.1, 0, 0.01, 0.08, 0.1);
  box(g, M.steel, 0.05, 0.02, 0.1, 0, -0.06, 0.115);
  for (const y of [0.162, 0.1]) box(g, M.blackSteel, 0.036, 0.032, 0.24, 0, y, -0.3);
  box(g, M.blackSteel, 0.07, 0.18, 0.04, 0, 0.13, -0.42);
  box(g, M.rubber, 0.076, 0.19, 0.028, 0, 0.13, -0.445);
  box(g, M.blackSteel, 0.036, 0.06, 0.2, 0, 0.2, -0.29);
  gunGrip(g, M.leather, 0, 0.02, -0.085, 0.19, 0.058, 0.09, 0.32, M.blackSteel);
  // folded bipod and cable
  for (const s of [-1, 1]) { zc(g, M.steel, 0.014, 0.32, s * 0.042, 0.07, 0.46, 6); zc(g, M.rubber, 0.022, 0.04, s * 0.042, 0.07, 0.63, 6); }
  torus(g, M.copper, 0.09, 0.012, 0.045, 0.08, -0.02, Math.PI / 2, 0, 0, Math.PI * 1.1, 10, 4);
  trigger(g, 0.065, 0.0, M.blackSteel, 0.038);
});

/* ------------------------------------------------------- energy / heavy */
piece('w_gun_plasmaRifle', (g) => {
  side(g, M.steel, [[-0.22, 0.18], [0.18, 0.18], [0.32, 0.135], [0.24, 0.075], [0.06, 0.07], [-0.14, 0.06], [-0.28, 0.1]], 0.07, 0, 0, 0);
  box(g, M.blackSteel, 0.05, 0.06, 0.3, 0, 0.105, 0.05);
  zc(g, M.rune, 0.028, 0.32, 0, 0.13, 0.16, 10);
  for (let i = 0; i < 4; i++) { zc(g, M.copper, 0.055, 0.026, 0, 0.13, 0.03 + i * 0.085, 12); zc(g, M.ironDark, 0.044, 0.042, 0, 0.13, 0.03 + i * 0.085, 12); }
  for (const s of [-1, 1]) {
    box(g, M.steel, 0.036, 0.05, 0.28, s * 0.055, 0.13, 0.3, 0, s * 0.06, 0);
    cone(g, M.steel, 0.03, 0.24, s * 0.072, 0.13, 0.58, 5, Math.PI / 2);
    box(g, M.rune, 0.012, 0.022, 0.3, s * 0.042, 0.115, 0.06);
  }
  // magnetic hoops and glass energy cell
  add(g, new THREE.OctahedronGeometry(0.055, 0), M.rune, 0, 0.13, 0.47, 0, 0, 0, 1, 1, 2.2);
  zc(g, M.glassBlue || M.lens, 0.048, 0.17, 0, 0.0, 0.0, 12);
  for (const z of [-0.095, 0.095]) zc(g, M.goldW, 0.057, 0.03, 0, 0.0, z, 12);
  box(g, M.copper, 0.11, 0.05, 0.3, 0, 0.17, 0.02);
  // stock frame and pistol grip
  for (const y of [0.155, 0.085]) box(g, M.blackSteel, 0.04, 0.035, 0.26, 0, y, -0.33, y > 0.12 ? -0.1 : 0.08);
  box(g, M.blackSteel, 0.064, 0.145, 0.04, 0, 0.115, -0.47);
  box(g, M.rubber, 0.07, 0.155, 0.028, 0, 0.115, -0.495);
  gunGrip(g, M.leather, 0, 0.02, -0.085, 0.2, 0.058, 0.092, 0.3, M.goldW);
  trigger(g, 0.06, 0.0, M.blackSteel, 0.04);
  // holographic sight
  box(g, M.blackSteel, 0.036, 0.035, 0.12, 0.0, 0.22, 0.02);
  torus(g, M.goldW, 0.045, 0.014, 0, 0.265, 0.06, 0, 0, 0, Math.PI * 2, 12, 4);
  ball(g, M.rune, 0.025, 0, 0.265, 0.06);
});

piece('w_gun_teslaGun', (g) => {
  box(g, M.blackSteel, 0.068, 0.092, 0.3, 0, 0.1, 0.0);
  side(g, M.woodW, [[-0.04, 0.15], [-0.04, 0.02], [-0.38, -0.055], [-0.42, 0.0], [-0.38, 0.08], [-0.16, 0.095]], 0.058, 0, 0, 0);
  box(g, M.copper, 0.085, 0.045, 0.22, 0, 0.155, 0.02);
  // central rod and copper coil stack
  zc(g, M.steel, 0.018, 0.44, 0, 0.13, 0.36, 8);
  for (let i = 0; i < 6; i++) {
    const z = 0.17 + i * 0.067;
    zc(g, M.copper, 0.058, 0.032, 0, 0.13, z, 12);
    zc(g, M.ironDark, 0.066, 0.01, 0, 0.13, z, 12);
  }
  for (const s of [-1, 1]) {
    zc(g, M.rune, 0.024, 0.24, s * 0.052, 0.125, 0.3, 8);
    for (const z of [0.19, 0.3, 0.41]) zc(g, M.ironDark, 0.034, 0.022, s * 0.052, 0.125, z, 8);
    box(g, M.steel, 0.022, 0.022, 0.2, s * 0.04, 0.18, 0.44, 0, s * 0.08, 0);
    cone(g, M.steel, 0.028, 0.24, s * 0.06, 0.13, 0.625, 5, Math.PI / 2);
  }
  // brass capacitor spheres and pressure gauge
  ball(g, M.goldW, 0.05, -0.055, 0.2, 0.04);
  ball(g, M.goldW, 0.05, 0.055, 0.2, 0.04);
  zc(g, M.goldW, 0.045, 0.02, 0, 0.1, 0.085, 10);
  zc(g, M.lens, 0.036, 0.014, 0, 0.1, 0.097, 10);
  // cables, grip, trigger and stock
  torus(g, M.rubber, 0.1, 0.015, 0.052, 0.09, -0.03, 0, Math.PI / 2, 0, Math.PI * 1.1, 12, 4);
  box(g, M.ironDark, 0.052, 0.05, 0.16, 0, 0.055, -0.02);
  gunGrip(g, M.leather, 0, 0.018, -0.085, 0.2, 0.058, 0.092, 0.3, M.goldW);
  trigger(g, 0.06, 0.0, M.goldW, 0.038);
  box(g, M.rubber, 0.062, 0.145, 0.026, 0, 0.03, -0.43, -0.1);
});

piece('w_gun_voidRifle', (g) => {
  // twisted dark body with horns
  side(g, M.blackSteel, [[-0.2, 0.18], [0.18, 0.18], [0.3, 0.12], [0.2, 0.06], [-0.08, 0.05], [-0.24, 0.09]], 0.078, 0, 0, 0);
  box(g, M.ironDark, 0.09, 0.06, 0.3, 0, 0.13, 0.04);
  zc(g, M.blackSteel, 0.024, 0.62, 0, 0.14, 0.45, 8);
  zc(g, M.rune, 0.014, 0.56, 0, 0.14, 0.44, 8);
  // thorn shroud segments
  for (let i = 0; i < 5; i++) {
    const z = 0.26 + i * 0.085;
    torus(g, M.blackSteel, 0.048, 0.02, 0, 0.14, z, 0, 0, 0, Math.PI * 2, 8, 4).rotation.set(0.3 * (i % 2 ? 1 : -1), 0, 0.4 * (i % 2 ? -1 : 1));
    cone(g, M.blackSteel, 0.022, 0.12, (i % 2 ? 1 : -1) * 0.055, 0.175, z, 4, 0, 0, (i % 2 ? 1 : -1) * -0.8);
  }
  // crescent ornament around the orb sight
  torus(g, M.goldW, 0.075, 0.02, 0, 0.255, 0.02, 0, 0, 0, Math.PI * 1.35, 12, 5);
  ball(g, M.rune, 0.042, 0, 0.26, 0.045);
  torus(g, M.rune, 0.058, 0.012, 0, 0.26, 0.02, 0, 0, 0, Math.PI * 2, 12, 4);
  // jagged magazine and hooked stock
  side(g, M.blackSteel, [[0.045, 0.05], [0.115, 0.05], [0.155, -0.13], [0.11, -0.19], [0.07, -0.1]], 0.05, 0, 0, 0);
  box(g, M.rune, 0.018, 0.13, 0.054, 0, -0.06, 0.105, 0, 0, 0.28);
  for (const y of [0.16, 0.1]) box(g, M.blackSteel, 0.036, 0.032, 0.25, 0, y, -0.32);
  box(g, M.blackSteel, 0.07, 0.16, 0.04, 0, 0.12, -0.45);
  cone(g, M.blackSteel, 0.05, 0.22, 0, 0.24, -0.41, 4, -0.5);
  gunGrip(g, M.leather, 0, 0.02, -0.085, 0.2, 0.058, 0.09, 0.32, M.goldW);
  trigger(g, 0.06, 0.0, M.goldW, 0.038);
  for (const s of [-1, 1]) { box(g, M.rune, 0.012, 0.022, 0.2, s * 0.04, 0.1, 0.02); cone(g, M.goldW, 0.03, 0.18, s * 0.055, 0.215, -0.16, 4, -0.7, 0, s * -0.25); }
});

piece('w_gun_dragonCannon', (g) => {
  // heavy receiver and drum
  box(g, M.blackSteel, 0.09, 0.13, 0.34, 0, 0.11, -0.02);
  box(g, M.goldW, 0.094, 0.022, 0.3, 0, 0.168, -0.02);
  zc(g, M.ironDark, 0.075, 0.18, 0, 0.095, 0.02, 12);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    zc(g, M.steel, 0.022, 0.2, Math.cos(a) * 0.05, 0.095 + Math.sin(a) * 0.05, 0.02, 8);
  }
  for (const z of [-0.07, 0.11]) zc(g, M.goldW, 0.082, 0.03, 0, 0.095, z, 12);
  // thick barrel with gold bands and dragon-head muzzle
  zc(g, M.steel, 0.038, 0.44, 0, 0.145, 0.32, 12);
  for (const z of [0.15, 0.3, 0.45]) zc(g, M.goldW, 0.052, 0.04, 0, 0.145, z, 12);
  zc(g, M.blackSteel, 0.03, 0.38, 0, 0.085, 0.28, 10);
  side(g, M.goldW, [[0.5, 0.23], [0.68, 0.2], [0.78, 0.12], [0.7, 0.05], [0.52, 0.06]], 0.12, 0, 0, 0, 0.008);
  box(g, M.blackSteel, 0.11, 0.06, 0.16, 0, 0.185, 0.64, 0.12);
  for (const s of [-1, 1]) {
    cone(g, M.goldW, 0.036, 0.2, s * 0.07, 0.265, 0.57, 5, -0.5, 0, s * -0.55);
    ball(g, M.emberW, 0.026, s * 0.043, 0.2, 0.69, 1, 0.8, 0.7, 6, 4);
    ball(g, M.goldW, 0.038, s * 0.06, 0.155, 0.55, 1, 1, 1, 6, 4);
  }
  for (let i = 0; i < 4; i++) cone(g, M.boneW, 0.015, 0.06, -0.036 + i * 0.024, 0.15, 0.73, 4, Math.PI);
  ball(g, M.emberW, 0.036, 0, 0.175, 0.57, 1, 1, 1.4, 7, 5);
  // heat vents, spikes and robust stock
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(g, M.emberW, 0.012, 0.022, 0.07, s * 0.047, 0.12, 0.19 + i * 0.065);
  for (const s of [-1, 1]) box(g, M.goldW, 0.02, 0.06, 0.18, s * 0.05, 0.06, -0.07);
  side(g, M.woodW, [[-0.16, 0.165], [-0.16, 0.03], [-0.46, -0.06], [-0.5, 0.02], [-0.46, 0.1], [-0.26, 0.12]], 0.075, 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    const z = -0.25 - i * 0.06;
    box(g, M.goldW, 0.082, 0.065 - i * 0.008, 0.035, 0, 0.13 - i * 0.012, z, 0, 0, 0);
    cone(g, M.goldW, 0.03, 0.13, 0, 0.18 - i * 0.012, z, 4, -0.3, 0, 0);
  }
  box(g, M.rubber, 0.082, 0.17, 0.03, 0, 0.0, -0.5, -0.12);
  gunGrip(g, M.leather, 0, 0.02, -0.085, 0.2, 0.06, 0.095, 0.3, M.goldW);
  trigger(g, 0.06, 0.0, M.goldW, 0.04);
  rail(g, 0.19, 0.0, 0.2, 0, M.blackSteel, 5);
  box(g, M.blackSteel, 0.055, 0.045, 0.08, 0, 0.225, 0.02);
  zc(g, M.crimsonGlow, 0.025, 0.014, 0, 0.242, 0.07, 10);
});

piece('w_gun_godslayer', (g) => {
  // heavy box receiver and gold-etched plates
  box(g, M.blackSteel, 0.09, 0.135, 0.4, 0, 0.11, -0.02);
  box(g, M.steel, 0.094, 0.03, 0.36, 0, 0.175, -0.02);
  for (const s of [-1, 1]) {
    box(g, M.goldW, 0.008, 0.08, 0.26, s * 0.048, 0.11, -0.03);
    for (let i = 0; i < 3; i++) add(g, new THREE.OctahedronGeometry(0.035, 0), M.goldW, s * 0.054, 0.11, -0.12 + i * 0.09, 0, 0, 0, 0.25, 1.2, 1);
  }
  // long barrel, vented shroud and muzzle brake
  zc(g, M.blackSteel, 0.023, 0.62, 0, 0.14, 0.47, 10);
  zc(g, M.ironDark, 0.044, 0.32, 0, 0.14, 0.34, 10);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) box(g, M.steel, 0.01, 0.022, 0.032, s * 0.043, 0.14, 0.21 + i * 0.05);
  zc(g, M.blackSteel, 0.036, 0.1, 0, 0.14, 0.8, 8);
  for (const z of [0.77, 0.8, 0.83]) { zc(g, M.ironDark, 0.042, 0.012, 0, 0.14, z, 8); for (const s of [-1, 1]) box(g, M.goldW, 0.09, 0.014, 0.02, 0, 0.14, z); }
  // side-mounted belt box and brass cartridge belt
  box(g, M.ironDark, 0.075, 0.19, 0.19, 0.095, 0.055, -0.02);
  box(g, M.goldW, 0.015, 0.045, 0.16, 0.136, 0.055, -0.02);
  for (let i = 0; i < 6; i++) {
    const t = i / 5, z = -0.02 + t * 0.13, x = 0.095 - t * 0.02, y = 0.15 + Math.sin(t * Math.PI) * 0.035;
    zc(g, M.goldW, 0.022, 0.055, x, y, z, 8);
    zc(g, M.copper, 0.018, 0.04, x, y, z + 0.045, 8);
  }
  // scope, carry handle, bipod and stock
  scope(g, 0, 0.275, 0.05, 0.32, 0.038, M.blackSteel, M.rune);
  rail(g, 0.198, 0.04, 0.32, 0, M.blackSteel, 8);
  for (const z of [-0.06, 0.16]) box(g, M.blackSteel, 0.06, 0.06, 0.04, 0, 0.23, z);
  box(g, M.blackSteel, 0.05, 0.04, 0.32, 0, 0.275, 0.05);
  for (const s of [-1, 1]) {
    zc(g, M.steel, 0.016, 0.36, s * 0.05, 0.065, 0.48, 6);
    zc(g, M.rubber, 0.025, 0.045, s * 0.05, 0.065, 0.67, 6);
  }
  side(g, M.blackSteel, [[-0.18, 0.17], [-0.18, 0.04], [-0.46, -0.055], [-0.5, 0.015], [-0.46, 0.1], [-0.28, 0.12]], 0.08, 0, 0, 0);
  box(g, M.leather, 0.084, 0.07, 0.22, 0, 0.14, -0.3);
  box(g, M.rubber, 0.088, 0.17, 0.03, 0, 0.015, -0.5, -0.12);
  skull(g, M.ironDark, M.goldW, 0, 0.12, -0.23, 0.42, 0.1);
  gunGrip(g, M.leather, 0, 0.02, -0.085, 0.2, 0.06, 0.095, 0.3, M.goldW);
  trigger(g, 0.06, 0.0, M.goldW, 0.042);
});

piece('w_gun_apocalypse', (g) => {
  // bulky rotary receiver
  box(g, M.blackSteel, 0.115, 0.16, 0.36, 0, 0.115, -0.03);
  box(g, M.ironDark, 0.12, 0.03, 0.3, 0, 0.198, -0.03);
  for (const s of [-1, 1]) {
    box(g, M.crimsonGlow, 0.012, 0.03, 0.24, s * 0.061, 0.13, -0.02);
    box(g, M.goldW, 0.015, 0.08, 0.12, s * 0.062, 0.06, -0.08);
  }
  // six-barrel cluster
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    zc(g, M.steel, 0.012, 0.52, Math.cos(a) * 0.043, 0.13 + Math.sin(a) * 0.043, 0.42, 8);
  }
  zc(g, M.blackSteel, 0.07, 0.09, 0, 0.13, 0.19, 12);
  for (const z of [0.36, 0.56, 0.68]) zc(g, M.ironDark, 0.068, 0.035, 0, 0.13, z, 12);
  zc(g, M.crimsonGlow, 0.022, 0.08, 0, 0.13, 0.42, 8);
  torus(g, M.crimsonGlow, 0.06, 0.018, 0, 0.13, 0.7, 0, 0, 0, Math.PI * 2, 12, 4);
  // drum magazine under the receiver
  cyl(g, M.ironDark, 0.12, 0.12, 0.1, 0.0, -0.02, 0.05, 14, Math.PI / 2, 0);
  zc(g, M.steel, 0.075, 0.12, 0, -0.02, 0.05, 12);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    ball(g, M.goldW, 0.022, Math.cos(a) * 0.09, -0.02 + Math.sin(a) * 0.09, 0.108, 1, 1, 0.5, 6, 4);
  }
  // top handle, scope, ammo chute and stock
  box(g, M.blackSteel, 0.16, 0.035, 0.05, 0, 0.26, 0.04);
  for (const s of [-1, 1]) box(g, M.blackSteel, 0.03, 0.07, 0.04, s * 0.07, 0.225, 0.04);
  box(g, M.blackSteel, 0.06, 0.055, 0.13, 0.07, 0.235, -0.12);
  zc(g, M.crimsonGlow, 0.03, 0.014, 0.07, 0.26, -0.07, 10);
  side(g, M.blackSteel, [[-0.16, 0.18], [-0.16, 0.03], [-0.46, -0.055], [-0.5, 0.02], [-0.46, 0.1], [-0.28, 0.125]], 0.09, 0, 0, 0);
  for (let i = 0; i < 4; i++) box(g, M.steel, 0.094, 0.045, 0.04, 0, 0.13 - i * 0.028, -0.25 - i * 0.055, 0, 0, 0);
  for (const s of [-1, 1]) cone(g, M.steel, 0.035, 0.16, s * 0.07, 0.2, -0.16, 4, -0.4, 0, s * -0.4);
  box(g, M.rubber, 0.098, 0.18, 0.03, 0, 0.0, -0.5, -0.12);
  gunGrip(g, M.leather, 0, 0.02, -0.09, 0.2, 0.06, 0.095, 0.3, M.crimsonW);
  trigger(g, 0.06, 0.0, M.blackSteel, 0.042);
  torus(g, M.copper, 0.11, 0.018, -0.065, 0.08, -0.04, 0.4, 0, 0, Math.PI * 1.0, 10, 4);
});

piece('w_gun_starCannon', (g) => {
  // elegant silver/gold long cannon
  side(g, M.silver, [[-0.2, 0.18], [0.2, 0.18], [0.32, 0.13], [0.22, 0.075], [-0.1, 0.065], [-0.26, 0.1]], 0.07, 0, 0, 0);
  box(g, M.goldW, 0.076, 0.026, 0.32, 0, 0.135, 0.06);
  zc(g, M.silver, 0.036, 0.58, 0, 0.13, 0.44, 12);
  for (const z of [0.22, 0.4, 0.58]) zc(g, M.goldW, 0.052, 0.034, 0, 0.13, z, 12);
  zc(g, M.rune, 0.018, 0.5, 0, 0.13, 0.42, 8);
  // focusing lens and star prongs at the muzzle
  torus(g, M.goldW, 0.072, 0.022, 0, 0.13, 0.74, 0, 0, 0, Math.PI * 2, 14, 5);
  zc(g, M.rune, 0.052, 0.03, 0, 0.13, 0.74, 12);
  zc(g, M.silver, 0.022, 0.03, 0, 0.13, 0.76, 10);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    cone(g, M.goldW, 0.032, 0.24, Math.cos(a) * 0.082, 0.13 + Math.sin(a) * 0.082, 0.69, 4, Math.PI / 2);
  }
  // twin glowing power cells
  for (const s of [-1, 1]) {
    zc(g, M.rune, 0.032, 0.18, s * 0.05, 0.015, 0.01, 10);
    for (const z of [-0.08, 0.1]) zc(g, M.goldW, 0.04, 0.028, s * 0.05, 0.015, z, 10);
  }
  // wings and stock
  for (const s of [-1, 1]) {
    poly(g, M.goldW, [[s * 0.04, 0.09], [s * 0.18, 0.18], [s * 0.26, 0.1], [s * 0.12, 0.06]], 0.045, 0, 0.14, -0.05, 0, 0, 0, 0.003);
    box(g, M.silver, 0.036, 0.034, 0.28, 0, 0.165, -0.33, -0.06 * s * 0);
    box(g, M.silver, 0.036, 0.03, 0.26, 0, 0.09, -0.33);
  }
  box(g, M.goldW, 0.07, 0.14, 0.04, 0, 0.125, -0.47);
  box(g, M.rune, 0.03, 0.05, 0.045, 0, 0.125, -0.475);
  gunGrip(g, M.leather, 0, 0.02, -0.09, 0.2, 0.056, 0.09, 0.32, M.goldW);
  trigger(g, 0.06, 0.0, M.goldW, 0.038);
  // halo sight
  torus(g, M.goldW, 0.05, 0.014, 0, 0.255, 0.06, 0, 0, 0, Math.PI * 2, 14, 4);
  ball(g, M.rune, 0.028, 0, 0.255, 0.06);
  box(g, M.blackSteel, 0.03, 0.045, 0.03, 0, 0.21, 0.06);
});

piece('w_gun_worldBreaker', (g) => {
  // massive twin-bore breaker cannon
  box(g, M.blackSteel, 0.16, 0.18, 0.44, 0, 0.12, 0.0);
  side(g, M.ironDark, [[-0.22, 0.21], [0.2, 0.21], [0.3, 0.15], [0.22, 0.07], [-0.14, 0.05], [-0.3, 0.1]], 0.17, 0, 0, 0);
  for (const s of [-1, 1]) {
    zc(g, M.steel, 0.043, 0.52, s * 0.047, 0.16, 0.4, 12);
    zc(g, M.blackSteel, 0.06, 0.11, s * 0.047, 0.16, 0.63, 10);
    zc(g, M.crimsonGlow, 0.035, 0.02, s * 0.047, 0.16, 0.69, 10);
    zc(g, M.goldW, 0.052, 0.045, s * 0.047, 0.16, 0.22, 12);
    for (let i = 0; i < 3; i++) box(g, M.ironDark, 0.05, 0.022, 0.018, s * 0.047, 0.16, 0.58 + i * 0.035);
    box(g, M.goldW, 0.02, 0.115, 0.26, s * 0.085, 0.13, 0.02);
    // hydraulic pistons and crimson vents
    zc(g, M.copper, 0.02, 0.26, s * 0.07, 0.035, 0.25, 8);
    zc(g, M.steel, 0.012, 0.2, s * 0.07, 0.035, 0.25, 8);
    for (let i = 0; i < 3; i++) box(g, M.crimsonGlow, 0.012, 0.03, 0.075, s * 0.086, 0.13, -0.06 - i * 0.06);
  }
  // exposed glowing core in an iron cage
  zc(g, M.crimsonGlow, 0.042, 0.26, 0, 0.12, 0.22, 10);
  for (const z of [0.12, 0.22, 0.32]) zc(g, M.ironDark, 0.055, 0.02, 0, 0.12, z, 8);
  for (let i = 0; i < 4; i++) box(g, M.ironDark, 0.02, 0.02, 0.24, i < 2 ? -0.05 : 0.05, 0.12 + (i % 2 ? 0.05 : -0.05), 0.22);
  // shoulder stock, spikes, carry handle and top sight
  side(g, M.blackSteel, [[-0.18, 0.205], [-0.18, 0.04], [-0.5, -0.07], [-0.56, 0.025], [-0.5, 0.12], [-0.3, 0.145]], 0.11, 0, 0, 0);
  for (let i = 0; i < 4; i++) box(g, M.steel, 0.115, 0.05, 0.04, 0, 0.15 - i * 0.03, -0.27 - i * 0.06, 0, 0, 0);
  for (const s of [-1, 1]) cone(g, M.steel, 0.04, 0.18, s * 0.08, 0.22, -0.16, 4, -0.4, 0, s * -0.5);
  box(g, M.rubber, 0.12, 0.21, 0.035, 0, 0.01, -0.56, -0.12);
  box(g, M.blackSteel, 0.07, 0.045, 0.3, 0, 0.26, 0.02);
  for (const z of [-0.1, 0.14]) box(g, M.blackSteel, 0.05, 0.09, 0.045, 0, 0.215, z);
  box(g, M.blackSteel, 0.085, 0.06, 0.14, 0, 0.245, 0.02);
  zc(g, M.crimsonGlow, 0.038, 0.016, 0, 0.245, 0.095, 10);
  zc(g, M.lens, 0.038, 0.016, 0, 0.245, -0.055, 10);
  gunGrip(g, M.leather, 0, 0.015, -0.1, 0.21, 0.065, 0.1, 0.28, M.blackSteel);
  trigger(g, 0.055, 0.0, M.blackSteel, 0.045);
  torus(g, M.iron, 0.11, 0.025, 0.095, 0.06, -0.1, Math.PI / 2, 0, 0, Math.PI * 1.2, 10, 4);
});

const bytes = await exportGlb(scene, 'public/assets/models/gothic/gothic_arsenal.glb');
let tris = 0, meshes = 0;
scene.traverse((o) => { if (o.isMesh) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
console.log(`gothic_arsenal.glb: ${(bytes / 1024).toFixed(1)} KB, ${scene.children.length} nodes, ${meshes} meshes, ~${Math.round(tris)} tris`);
console.log('nodes:', scene.children.map((c) => c.name).join(', '));
