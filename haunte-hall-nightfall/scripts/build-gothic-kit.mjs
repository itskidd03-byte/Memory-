/**
 * Build the original modular gothic architecture kit:
 * public/assets/models/gothic/gothic_kit.glb
 * Nodes: arch, pillar, pillar_broken, sconce, candelabra, chandelier, chains,
 * banner, skull_pile, gargoyle, rubble, coffin, altar, railing, runner,
 * window_gothic, pew, wainscot, brazier.
 * Run: node scripts/build-gothic-kit.mjs
 */
import * as THREE from 'three';
import { M, add, box, cyl, zc, xc, cone, ball, torus, poly, shapeGeo, skull, rep, exportGlb } from './gothic-build-utils.mjs';

const scene = new THREE.Scene();
scene.name = 'gothic_kit';
const piece = (name, fn) => {
  const g = new THREE.Group();
  g.name = name;
  fn(g);
  scene.add(g);
  return g;
};

let seed = 771;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

/* ---------------------------------------------------------------- arch */
piece('arch', (g) => {
  for (const s of [-1, 1]) {
    box(g, M.stoneDark, 0.66, 0.2, 0.58, s * 2.55, 0.1, 0);
    box(g, M.stone, 0.52, 1.48, 0.46, s * 2.55, 0.94, 0);
    box(g, M.stoneDark, 0.64, 0.12, 0.54, s * 2.55, 1.73, 0);
    box(g, M.gold, 0.54, 0.045, 0.475, s * 2.55, 0.56, 0);
    box(g, M.gold, 0.54, 0.045, 0.475, s * 2.55, 1.28, 0);
    box(g, M.stoneDark, 0.08, 1.22, 0.475, s * 2.55, 0.94, 0);
    for (const f of [-1, 1]) box(g, M.stoneDark, 0.3, 0.1, 0.03, s * 2.55, 0.34, f * 0.24);
  }
  const s = new THREE.Shape();
  s.moveTo(-2.82, 1.55);
  s.quadraticCurveTo(-2.62, 2.4, 0, 2.76);
  s.quadraticCurveTo(2.62, 2.4, 2.82, 1.55);
  s.lineTo(2.3, 1.55);
  s.quadraticCurveTo(2.3, 2.12, 0, 2.18);
  s.quadraticCurveTo(-2.3, 2.12, -2.3, 1.55);
  s.closePath();
  add(g, shapeGeo(s, 0.46), M.stone);
  // carved inner lip and keystones
  const lip = new THREE.Shape();
  lip.moveTo(-2.36, 1.55);
  lip.quadraticCurveTo(-2.34, 2.1, 0, 2.22);
  lip.quadraticCurveTo(2.34, 2.1, 2.36, 1.55);
  lip.lineTo(2.27, 1.55);
  lip.quadraticCurveTo(2.25, 2.0, 0, 2.08);
  lip.quadraticCurveTo(-2.25, 2.0, -2.27, 1.55);
  lip.closePath();
  add(g, shapeGeo(lip, 0.5), M.stoneDark);
  for (const f of [-1, 1]) {
    box(g, M.stoneDark, 0.36, 0.6, 0.08, 0, 2.48, f * 0.27, 0, 0, 0.02);
    add(g, new THREE.OctahedronGeometry(0.11, 0), M.gold, 0, 2.48, f * 0.33, 0, 0, 0, 1, 1.5, 0.5);
    for (const [x, y, r] of [[-1.65, 2.25, -0.85], [1.65, 2.25, 0.85], [-0.86, 2.53, -0.42], [0.86, 2.53, 0.42]]) {
      box(g, M.gold, 0.2, 0.055, 0.04, x, y, f * 0.245, 0, 0, r);
    }
  }
});

/* -------------------------------------------------------------- pillar */
piece('pillar', (g) => {
  cyl(g, M.stoneDark, 0.44, 0.48, 0.18, 0, 0.09, 0, 8);
  box(g, M.stoneDark, 0.82, 0.12, 0.82, 0, 0.2, 0);
  cyl(g, M.stone, 0.26, 0.31, 1.92, 0, 1.24, 0, 10);
  for (const y of [0.34, 1.14, 2.1]) cyl(g, M.gold, 0.325, 0.33, 0.055, 0, y, 0, 10);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    box(g, M.stoneDark, 0.07, 1.6, 0.05, Math.cos(a) * 0.285, 1.26, Math.sin(a) * 0.285, 0, -a + Math.PI / 2, 0);
  }
  cyl(g, M.stoneDark, 0.44, 0.3, 0.24, 0, 2.28, 0, 8);
  box(g, M.stoneDark, 0.92, 0.13, 0.92, 0, 2.47, 0);
  box(g, M.gold, 0.7, 0.045, 0.7, 0, 2.56, 0);
});

piece('pillar_broken', (g) => {
  cyl(g, M.stoneDark, 0.44, 0.48, 0.18, 0, 0.09, 0, 8);
  box(g, M.stoneDark, 0.82, 0.12, 0.82, 0, 0.2, 0);
  cyl(g, M.stone, 0.29, 0.33, 0.72, 0, 0.62, 0, 9);
  for (const [x, y, z, r] of [[-0.12, 1.03, 0.05, 0.3], [0.14, 0.98, -0.08, -0.4], [0.02, 1.12, 0.12, 0.1]]) {
    cone(g, M.stone, 0.16, 0.34, x, y, z, 5, r, 0, r * 0.5);
  }
  box(g, M.stoneDark, 0.7, 0.07, 0.7, 0, 0.34, 0);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    add(g, new THREE.DodecahedronGeometry(0.11 + rnd() * 0.08, 0), M.rubble, Math.cos(a) * (0.55 + rnd() * 0.25), 0.1, Math.sin(a) * (0.55 + rnd() * 0.25), rnd(), rnd() * 3, 0, 1.2, 0.7, 1);
  }
});

/* -------------------------------------------------------------- sconce */
piece('sconce', (g) => {
  box(g, M.ironDark, 0.22, 0.5, 0.045, 0, 0, 0.025);
  add(g, new THREE.OctahedronGeometry(0.075, 0), M.iron, 0, 0.06, 0.055, 0, 0, 0, 1, 1.5, 0.6);
  for (const y of [-0.18, 0.18]) box(g, M.iron, 0.16, 0.035, 0.055, 0, y, 0.045);
  // curved arm from the plate out to the cup
  box(g, M.iron, 0.045, 0.045, 0.36, 0, -0.15, 0.2);
  box(g, M.iron, 0.045, 0.17, 0.045, 0, -0.075, 0.36);
  torus(g, M.iron, 0.11, 0.024, 0.1, -0.13, 0.2, Math.PI / 2, 0, 0, Math.PI * 1.2, 8, 4);
  cyl(g, M.ironDark, 0.115, 0.07, 0.16, 0, 0.02, 0.37, 8);
  cyl(g, M.gold, 0.12, 0.12, 0.03, 0, 0.08, 0.37, 8);
  // side cups
  for (const s of [-1, 1]) {
    box(g, M.iron, 0.22, 0.035, 0.035, s * 0.12, -0.06, 0.34, 0, 0, s * 0.35);
    cyl(g, M.ironDark, 0.065, 0.04, 0.1, s * 0.23, -0.005, 0.34, 7);
    cyl(g, M.wax, 0.028, 0.032, 0.16, s * 0.23, 0.11, 0.34, 6);
    cone(g, M.flame, 0.036, 0.12, s * 0.23, 0.24, 0.34, 5);
    ball(g, M.ember, 0.028, s * 0.23, 0.2, 0.34);
  }
  cyl(g, M.wax, 0.035, 0.042, 0.24, 0, 0.2, 0.37, 7);
  for (const s of [-1, 1]) box(g, M.wax, 0.035, 0.12, 0.035, s * 0.036, 0.26, 0.37, 0, 0, s * 0.35);
  cone(g, M.flame, 0.052, 0.17, 0, 0.43, 0.37, 6);
  ball(g, M.ember, 0.036, 0, 0.37, 0.37);
});

/* ---------------------------------------------------------- candelabra */
piece('candelabra', (g) => {
  cyl(g, M.ironDark, 0.3, 0.36, 0.1, 0, 0.05, 0, 8);
  cyl(g, M.stoneDark, 0.2, 0.26, 0.07, 0, 0.135, 0, 8);
  cyl(g, M.iron, 0.045, 0.07, 1.08, 0, 0.7, 0, 8);
  for (const y of [0.38, 0.78, 1.12]) ball(g, M.gold, 0.075, 0, y, 0, 1, 0.7, 1, 7, 5);
  for (const s of [-1, 1]) {
    torus(g, M.iron, 0.17, 0.03, s * 0.17, 1.24, 0, Math.PI / 2, 0, s > 0 ? 0 : Math.PI, Math.PI * 0.95, 8, 4);
    cyl(g, M.ironDark, 0.085, 0.05, 0.12, s * 0.34, 1.3, 0, 7);
    cyl(g, M.gold, 0.09, 0.09, 0.025, s * 0.34, 1.36, 0, 7);
    cyl(g, M.wax, 0.03, 0.035, 0.22, s * 0.34, 1.48, 0, 6);
    cone(g, M.flame, 0.042, 0.14, s * 0.34, 1.66, 0, 5);
    ball(g, M.ember, 0.03, s * 0.34, 1.6, 0);
  }
  cyl(g, M.ironDark, 0.1, 0.055, 0.13, 0, 1.3, 0, 8);
  cyl(g, M.gold, 0.105, 0.105, 0.03, 0, 1.37, 0, 8);
  cyl(g, M.wax, 0.036, 0.042, 0.28, 0, 1.52, 0, 7);
  cone(g, M.flame, 0.05, 0.17, 0, 1.75, 0, 6);
  ball(g, M.ember, 0.036, 0, 1.68, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    box(g, M.iron, 0.05, 0.32, 0.04, Math.cos(a) * 0.22, 0.18, Math.sin(a) * 0.22, 0, -a, 0.35);
  }
});

/* ----------------------------------------------------------- chandelier */
piece('chandelier', (g) => {
  const R = 0.62;
  torus(g, M.ironDark, R, 0.05, 0, 0, 0, Math.PI / 2, 0, 0, Math.PI * 2, 18, 6);
  torus(g, M.iron, R * 0.55, 0.035, 0, -0.16, 0, Math.PI / 2, 0, 0, Math.PI * 2, 14, 5);
  cyl(g, M.ironDark, 0.045, 0.06, 0.95, 0, 0.48, 0, 8);
  for (const y of [0.3, 0.55, 0.8]) cyl(g, M.gold, 0.065, 0.065, 0.04, 0, y, 0, 8);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    box(g, M.iron, 0.035, 0.035, R * 0.95, 0, -0.04, 0, 0, a, 0.2);
  }
  cone(g, M.ironDark, 0.11, 0.42, 0, -0.42, 0, 6, Math.PI);
  ball(g, M.gold, 0.07, 0, -0.66, 0);
  rep(8, (i) => {
    const a = i / 8 * Math.PI * 2;
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    cyl(g, M.ironDark, 0.075, 0.05, 0.08, x, 0.07, z, 6);
    cyl(g, M.wax, 0.03, 0.034, 0.2, x, 0.22, z, 6);
    cone(g, M.flame, 0.04, 0.13, x, 0.39, z, 5);
    ball(g, M.ember, 0.027, x, 0.34, z);
  });
  rep(4, (i) => {
    const a = (i + 0.5) / 4 * Math.PI * 2;
    const x = Math.cos(a) * R * 0.55, z = Math.sin(a) * R * 0.55;
    cyl(g, M.wax, 0.026, 0.03, 0.15, x, -0.06, z, 6);
    cone(g, M.flame, 0.034, 0.11, x, 0.08, z, 5);
  });
});

/* --------------------------------------------------------------- chains */
piece('chains', (g) => {
  box(g, M.ironDark, 0.3, 0.08, 0.1, 0, 0.02, 0);
  ball(g, M.gold, 0.055, 0, -0.04, 0);
  rep(11, (i) => {
    const y = -0.14 - i * 0.105;
    torus(g, i % 2 ? M.iron : M.ironDark, 0.055, 0.015, 0, y, 0, 0, i % 2 ? Math.PI / 2 : 0, 0, Math.PI * 2, 8, 4).scale.set(0.72, 1.25, 1);
  });
  // hook and shackle
  torus(g, M.ironDark, 0.1, 0.025, 0, -1.38, 0.02, 0.35, 0, 0.25, Math.PI * 1.45, 10, 5);
  cone(g, M.iron, 0.035, 0.16, 0.12, -1.38, 0.03, 6, 0, 0, -1.1);
  box(g, M.iron, 0.2, 0.06, 0.06, 0, -1.3, 0);
});

/* --------------------------------------------------------------- banner */
piece('banner', (g) => {
  box(g, M.ironDark, 1.02, 0.065, 0.07, 0, 0, 0);
  for (const s of [-1, 1]) ball(g, M.gold, 0.065, s * 0.53, 0, 0, 1, 1, 1, 7, 5);
  const cloth = new THREE.Shape();
  cloth.moveTo(-0.43, -0.04);
  cloth.lineTo(0.43, -0.04);
  cloth.lineTo(0.43, -1.2);
  cloth.lineTo(0.3, -1.34);
  cloth.lineTo(0.2, -1.22);
  cloth.lineTo(0.08, -1.42);
  cloth.lineTo(-0.02, -1.25);
  cloth.lineTo(-0.14, -1.44);
  cloth.lineTo(-0.24, -1.24);
  cloth.lineTo(-0.34, -1.36);
  cloth.lineTo(-0.43, -1.18);
  cloth.closePath();
  add(g, shapeGeo(cloth, 0.018), M.crimson, 0, 0, 0.02);
  // gold border strips and tattered-cut lines
  box(g, M.carpetTrim, 0.035, 1.15, 0.01, -0.39, -0.63, 0.032);
  box(g, M.carpetTrim, 0.035, 1.15, 0.01, 0.39, -0.63, 0.032);
  box(g, M.carpetTrim, 0.78, 0.035, 0.01, 0, -0.12, 0.032);
  // sigil: ring, cross and diamond
  torus(g, M.gold, 0.17, 0.024, 0, -0.62, 0.035, 0, 0, 0, Math.PI * 2, 12, 4);
  box(g, M.gold, 0.045, 0.42, 0.02, 0, -0.62, 0.038);
  box(g, M.gold, 0.3, 0.045, 0.02, 0, -0.56, 0.038);
  add(g, new THREE.OctahedronGeometry(0.07, 0), M.ember, 0, -0.62, 0.05, 0, 0, 0, 1, 1.3, 0.35);
  // folds
  for (const x of [-0.24, 0.02, 0.25]) box(g, M.woodDark, 0.025, 1.0, 0.012, x, -0.65, 0.012);
});

/* ------------------------------------------------------------ skull_pile */
piece('skull_pile', (g) => {
  for (let i = 0; i < 7; i++) {
    const a = i * 1.7;
    const r = i === 0 ? 0 : 0.18 + rnd() * 0.2;
    skull(g, M.ironDark, M.bone, Math.cos(a) * r, 0.14 + (i % 3) * 0.09, Math.sin(a) * r, 0.95 + rnd() * 0.25, rnd() * 6 - 3, (rnd() - 0.5) * 0.7);
  }
  // long bones and a rusty blade
  for (const [x, z, ry] of [[-0.24, 0.2, 0.5], [0.28, -0.18, -0.7], [0.05, 0.3, 1.5]]) {
    cyl(g, M.bone, 0.032, 0.032, 0.44, x, 0.045, z, 6, Math.PI / 2, 0).rotation.y = ry;
    for (const s of [-1, 1]) ball(g, M.bone, 0.055, x + Math.sin(ry) * 0.22 * s, 0.045, z + Math.cos(ry) * 0.22 * s, 1, 0.8, 0.8, 6, 4);
  }
  poly(g, M.rust, [[0, 0], [0.08, 0.04], [0.12, 0.34], [0.05, 0.28], [0, 0.36], [-0.04, 0.2]], 0.025, 0.22, 0.08, 0.04, -0.18, 0.5, -1.15, 0.3);
});

/* -------------------------------------------------------------- gargoyle */
piece('gargoyle', (g) => {
  box(g, M.stoneDark, 0.72, 0.16, 0.82, 0, 0.08, 0);
  box(g, M.stone, 0.58, 0.12, 0.68, 0, 0.22, 0);
  // crouched body, haunches and chest
  ball(g, M.stone, 0.28, 0, 0.6, -0.04, 1, 0.95, 1.15, 7, 5);
  ball(g, M.stone, 0.2, 0, 0.86, 0.1, 1, 1, 0.95, 7, 5);
  ball(g, M.stoneDark, 0.17, 0, 0.52, 0.12, 1.1, 0.9, 0.9, 6, 4);
  for (const s of [-1, 1]) {
    ball(g, M.stone, 0.16, s * 0.2, 0.42, -0.12, 0.9, 0.9, 1.2, 6, 4);
    box(g, M.stone, 0.12, 0.4, 0.15, s * 0.22, 0.37, 0.1, 0.25);
    for (const k of [-1, 1]) cone(g, M.stoneDark, 0.035, 0.13, s * 0.22 + k * 0.04, 0.19, 0.2, 5, 1.1, 0, 0);
    // folded arms
    box(g, M.stone, 0.1, 0.12, 0.34, s * 0.23, 0.62, 0.22, 0.25);
    for (const k of [-1, 1]) cone(g, M.stoneDark, 0.028, 0.09, s * 0.23 + k * 0.03, 0.7, 0.38, 5, 1.2);
  }
  // head, muzzle, horns and glowing eyes
  ball(g, M.stone, 0.155, 0, 1.02, 0.2, 1, 1, 1.05, 7, 5);
  box(g, M.stoneDark, 0.15, 0.1, 0.18, 0, 0.97, 0.34);
  box(g, M.stoneDark, 0.19, 0.045, 0.1, 0, 0.92, 0.37);
  for (const s of [-1, 1]) {
    cone(g, M.stoneDark, 0.045, 0.22, s * 0.11, 1.19, 0.14, 5, -0.25, 0, s * -0.35);
    ball(g, M.ember, 0.028, s * 0.06, 1.04, 0.335, 1, 0.75, 0.6, 6, 4);
    cone(g, M.bone, 0.018, 0.07, s * 0.045, 0.92, 0.43, 4, Math.PI);
  }
  // bat wings (extruded flat shapes, swept back)
  const wing = [[0, 0], [-0.14, 0.34], [-0.44, 0.46], [-0.36, 0.2], [-0.62, 0.12], [-0.38, -0.02], [-0.52, -0.3], [-0.22, -0.16], [-0.12, -0.42], [0.02, -0.12]];
  for (const s of [-1, 1]) {
    const pts = wing.map(([x, y]) => [x * (s < 0 ? -1 : 1), y]);
    poly(g, M.stone, pts, 0.045, s * 0.17, 0.86, -0.12, 0.1, s * -0.62, 0);
    box(g, M.stoneDark, 0.035, 0.42, 0.04, s * 0.3, 0.86, -0.12, 0.1, s * -0.62, s * 0.6);
  }
  // tail curling round the plinth
  torus(g, M.stoneDark, 0.27, 0.045, 0.18, 0.28, -0.2, Math.PI / 2, 0, 0, Math.PI * 1.2, 10, 5);
  cone(g, M.stoneDark, 0.06, 0.2, 0.42, 0.3, -0.02, 5, 0, 0.7, -0.8);
});

/* ---------------------------------------------------------------- rubble */
piece('rubble', (g) => {
  const chunks = [[0, 0.14, 0, 0.3], [-0.32, 0.1, 0.12, 0.2], [0.3, 0.09, -0.18, 0.22], [0.12, 0.08, 0.28, 0.15], [-0.16, 0.07, -0.24, 0.16], [0.38, 0.06, 0.2, 0.12]];
  for (const [x, y, z, r] of chunks) {
    add(g, new THREE.DodecahedronGeometry(r, 0), rnd() > 0.45 ? M.rubble : M.stoneDark, x, y, z, rnd() * 2, rnd() * 3, rnd() * 2, 1.3, 0.62, 1);
  }
  // splintered planks and bent iron
  for (const [x, z, ry, rz] of [[-0.1, 0.05, 0.5, 0.25], [0.16, -0.05, -0.7, -0.18], [0.02, 0.24, 1.3, 0.4]]) {
    box(g, M.woodDark, 0.7, 0.045, 0.1, x, 0.18, z, 0, ry, rz);
  }
  box(g, M.ironDark, 0.5, 0.035, 0.035, -0.05, 0.27, -0.08, 0, 0.9, 0.5);
});

/* ---------------------------------------------------------------- coffin */
piece('coffin', (g) => {
  const pts = [[-0.22, -1.02], [0.22, -1.02], [0.37, 0.42], [0.31, 0.94], [0.13, 1.08], [-0.13, 1.08], [-0.31, 0.94], [-0.37, 0.42]];
  const body = poly(g, M.woodDark, pts, 0.3, 0, 0.2, 0, -Math.PI / 2, 0, 0);
  // lid: slightly larger top slab
  const lid = pts.map(([x, y]) => [x * 1.045, y * 1.02]);
  add(g, new THREE.ExtrudeGeometry(new THREE.Shape(lid.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.065, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1 }), M.wood, 0, 0.365, 0, -Math.PI / 2, 0, 0);
  for (const z of [-0.7, -0.2, 0.3, 0.78]) {
    box(g, M.ironDark, 0.78 - Math.abs(z) * 0.16, 0.035, 0.085, 0, 0.435, z);
    box(g, M.ironDark, 0.78 - Math.abs(z) * 0.16, 0.035, 0.085, 0, 0.03, z);
    for (const s of [-1, 1]) ball(g, M.gold, 0.032, s * (0.39 - Math.abs(z) * 0.08), 0.455, z);
  }
  // brass cross and corner plates
  box(g, M.gold, 0.075, 0.025, 0.58, 0, 0.462, 0.28);
  box(g, M.gold, 0.3, 0.025, 0.075, 0, 0.462, 0.2);
  for (const s of [-1, 1]) {
    torus(g, M.gold, 0.09, 0.024, s * 0.39, 0.25, -0.42, Math.PI / 2, 0, 0, Math.PI * 2, 10, 4);
    torus(g, M.gold, 0.09, 0.024, s * 0.39, 0.25, 0.42, Math.PI / 2, 0, 0, Math.PI * 2, 10, 4);
    cone(g, M.ironDark, 0.06, 0.22, s * 0.3, 0.12, 1.12, 5, Math.PI / 2);
  }
  // carved diamond and nail studs on the lid
  add(g, new THREE.OctahedronGeometry(0.12, 0), M.gold, 0, 0.43, -0.56, 0, 0, 0, 0.9, 0.25, 1.4);
  for (const [x, z] of [[-0.22, -0.86], [0.22, -0.86], [-0.27, 0.85], [0.27, 0.85], [-0.3, 0.32], [0.3, 0.32]]) ball(g, M.gold, 0.028, x, 0.445, z);
});

/* ----------------------------------------------------------------- altar */
piece('altar', (g) => {
  box(g, M.stoneDark, 1.86, 0.16, 0.9, 0, 0.08, 0);
  box(g, M.stoneDark, 1.72, 0.12, 0.78, 0, 0.22, 0);
  for (const s of [-1, 1]) {
    box(g, M.stone, 0.36, 0.72, 0.66, s * 0.66, 0.64, 0);
    box(g, M.gold, 0.38, 0.045, 0.68, s * 0.66, 0.34, 0);
    box(g, M.gold, 0.38, 0.045, 0.68, s * 0.66, 0.94, 0);
    box(g, M.stoneDark, 0.2, 0.52, 0.69, s * 0.66, 0.64, 0);
    box(g, M.stone, 0.38, 0.58, 0.2, s * 0.66, 0.64, 0.3);
  }
  box(g, M.stoneDark, 0.86, 0.58, 0.16, 0, 0.64, 0.32);
  // altar slab and lip
  box(g, M.stone, 2.08, 0.16, 1.02, 0, 1.08, 0);
  box(g, M.stoneDark, 2.18, 0.07, 1.12, 0, 1.17, 0);
  box(g, M.gold, 2.1, 0.025, 1.04, 0, 1.005, 0);
  // crimson cloth over the front and top
  box(g, M.carpet, 1.1, 0.022, 1.12, 0, 1.215, 0);
  box(g, M.carpet, 1.1, 0.78, 0.025, 0, 0.83, 0.535);
  box(g, M.carpetTrim, 1.1, 0.035, 0.03, 0, 1.228, 0.56);
  for (const s of [-1, 1]) box(g, M.carpetTrim, 0.035, 0.78, 0.03, s * 0.55, 0.83, 0.538);
  torus(g, M.gold, 0.15, 0.024, 0, 0.78, 0.555, 0, 0, 0, Math.PI * 2, 12, 4);
  box(g, M.gold, 0.045, 0.3, 0.02, 0, 0.78, 0.56);
  // candles, skull and grimoire
  for (const x of [-0.82, 0.82]) {
    cyl(g, M.ironDark, 0.09, 0.06, 0.09, x, 1.245, 0.14, 7);
    cyl(g, M.wax, 0.036, 0.042, 0.3, x, 1.44, 0.14, 7);
    cone(g, M.flame, 0.048, 0.15, x, 1.67, 0.14, 5);
    ball(g, M.ember, 0.034, x, 1.61, 0.14);
  }
  cyl(g, M.wax, 0.03, 0.035, 0.2, -0.45, 1.32, -0.18, 6);
  cone(g, M.flame, 0.04, 0.12, -0.45, 1.49, -0.18, 5);
  skull(g, M.ironDark, M.bone, 0.4, 1.34, -0.14, 0.72, 0.35);
  box(g, M.leather, 0.4, 0.065, 0.3, 0.02, 1.255, -0.2, 0, 0.25, 0);
  box(g, M.bone, 0.36, 0.045, 0.28, 0.02, 1.265, -0.2, 0, 0.25, 0);
  box(g, M.gold, 0.05, 0.075, 0.31, 0.02, 1.265, -0.2, 0, 0.25, 0);
  for (let i = 0; i < 3; i++) box(g, M.stoneDark, 0.7, 0.05, 0.14, 0, 0.63 + i * 0.17, 0.62);
});

/* --------------------------------------------------------------- railing */
piece('railing', (g) => {
  for (const s of [-1, 1]) {
    box(g, M.ironDark, 0.1, 1.02, 0.1, s * 0.98, 0.51, 0);
    cone(g, M.gold, 0.085, 0.2, s * 0.98, 1.12, 0, 4, 0, Math.PI / 4, 0);
    ball(g, M.ironDark, 0.07, s * 0.98, 1.03, 0);
    box(g, M.ironDark, 0.2, 0.08, 0.2, s * 0.98, 0.04, 0);
  }
  box(g, M.iron, 2.0, 0.07, 0.09, 0, 0.97, 0);
  box(g, M.ironDark, 1.92, 0.055, 0.07, 0, 0.12, 0);
  rep(9, (i) => {
    const x = -0.8 + i * 0.2;
    box(g, M.ironDark, 0.035, 0.82, 0.035, x, 0.54, 0);
    if (i < 8) torus(g, M.iron, 0.065, 0.018, x + 0.1, 0.3, 0, 0, 0, 0, Math.PI * 2, 8, 4).scale.set(0.7, 1.35, 1);
  });
  for (const x of [-0.6, 0, 0.6]) add(g, new THREE.OctahedronGeometry(0.07, 0), M.gold, x, 0.52, 0, 0, 0, 0, 1, 1.5, 0.5);
});

/* ---------------------------------------------------------------- runner */
piece('runner', (g) => {
  box(g, M.carpet, 1.5, 0.024, 4.0, 0, 0.012, 0);
  for (const s of [-1, 1]) {
    box(g, M.carpetTrim, 0.075, 0.008, 3.94, s * 0.68, 0.028, 0);
    box(g, M.carpetTrim, 0.022, 0.008, 3.94, s * 0.59, 0.028, 0);
  }
  for (const z of [-1.86, 1.86]) box(g, M.carpetTrim, 1.34, 0.008, 0.06, 0, 0.028, z);
  for (let i = 0; i < 6; i++) {
    const z = -1.65 + i * 0.66;
    add(g, new THREE.OctahedronGeometry(0.16, 0), M.carpetTrim, 0, 0.03, z, 0, 0, 0, 0.72, 0.12, 1.15);
    add(g, new THREE.OctahedronGeometry(0.085, 0), M.carpet, 0, 0.036, z, 0, 0, 0, 0.65, 0.1, 1.1);
    if (i < 5) for (const s of [-1, 1]) ball(g, M.carpetTrim, 0.05, s * 0.38, 0.031, z + 0.33, 1, 0.25, 1, 6, 4);
  }
});

/* -------------------------------------------------------- window_gothic */
piece('window_gothic', (g) => {
  const outer = new THREE.Shape();
  outer.moveTo(-0.68, 0);
  outer.lineTo(-0.68, 1.45);
  outer.quadraticCurveTo(-0.62, 1.95, 0, 2.36);
  outer.quadraticCurveTo(0.62, 1.95, 0.68, 1.45);
  outer.lineTo(0.68, 0);
  outer.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-0.52, 0.1);
  hole.lineTo(-0.52, 1.4);
  hole.quadraticCurveTo(-0.48, 1.84, 0, 2.1);
  hole.quadraticCurveTo(0.48, 1.84, 0.52, 1.4);
  hole.lineTo(0.52, 0.1);
  hole.closePath();
  outer.holes.push(hole);
  add(g, shapeGeo(outer, 0.18), M.stone);
  // sill and outer stone moulding
  box(g, M.stoneDark, 1.56, 0.12, 0.34, 0, 0.06, 0);
  box(g, M.stone, 1.46, 0.07, 0.28, 0, 0.148, 0);
  box(g, M.gold, 1.34, 0.03, 0.2, 0, 0.19, 0.03);
  // dark backing and stained glass
  const glassShape = new THREE.Shape();
  glassShape.moveTo(-0.53, 0.1);
  glassShape.lineTo(-0.53, 1.4);
  glassShape.quadraticCurveTo(-0.48, 1.85, 0, 2.12);
  glassShape.quadraticCurveTo(0.48, 1.85, 0.53, 1.4);
  glassShape.lineTo(0.53, 0.1);
  glassShape.closePath();
  add(g, shapeGeo(glassShape, 0.03), M.glassBlue, 0, 0, -0.03);
  // leaded panes: crimson and gold inset shapes
  box(g, M.glassCrimson, 0.44, 0.44, 0.02, 0, 1.5, 0.012, 0, 0, Math.PI / 4);
  box(g, M.glassGold, 0.24, 0.24, 0.015, 0, 1.5, 0.025, 0, 0, Math.PI / 4);
  for (const y of [0.62, 1.04]) box(g, M.glassCrimson, 0.92, 0.12, 0.016, 0, y, 0.006);
  for (const s of [-1, 1]) {
    box(g, M.glassGold, 0.13, 0.88, 0.016, s * 0.34, 0.72, 0.006);
    torus(g, M.ironDark, 0.13, 0.022, s * 0.34, 0.72, 0.03, 0, 0, 0, Math.PI * 2, 10, 4);
  }
  // iron mullions
  box(g, M.ironDark, 0.045, 1.95, 0.06, 0, 1.08, 0.035);
  for (const y of [0.5, 0.95, 1.38]) box(g, M.ironDark, 0.98, 0.045, 0.06, 0, y, 0.035);
  torus(g, M.ironDark, 0.26, 0.028, 0, 1.55, 0.045, 0, 0, 0, Math.PI * 2, 14, 5);
  // pointed top tracery
  for (const s of [-1, 1]) box(g, M.ironDark, 0.04, 0.54, 0.055, s * 0.17, 1.82, 0.03, 0, 0, s * 0.6);
});

/* ------------------------------------------------------------------- pew */
piece('pew', (g) => {
  for (const s of [-1, 1]) {
    box(g, M.woodDark, 0.1, 1.08, 0.62, s * 0.84, 0.54, -0.02);
    box(g, M.gold, 0.115, 0.06, 0.64, s * 0.84, 1.04, -0.02);
    box(g, M.wood, 0.16, 0.1, 0.68, s * 0.84, 0.05, -0.02);
    cone(g, M.woodDark, 0.07, 0.16, s * 0.84, 1.16, -0.2, 4, 0, Math.PI / 4, 0);
  }
  box(g, M.wood, 1.8, 0.095, 0.5, 0, 0.49, 0.03);
  box(g, M.carpet, 1.68, 0.055, 0.42, 0, 0.56, 0.05);
  box(g, M.carpetTrim, 1.68, 0.012, 0.035, 0, 0.595, 0.25);
  box(g, M.woodDark, 1.8, 0.68, 0.085, 0, 0.86, -0.26, -0.14);
  box(g, M.wood, 1.86, 0.09, 0.14, 0, 1.19, -0.31);
  for (const x of [-0.55, 0, 0.55]) box(g, M.wood, 0.07, 0.6, 0.06, x, 0.84, -0.21, -0.14);
  add(g, new THREE.OctahedronGeometry(0.09, 0), M.gold, 0, 1.0, -0.185, 0, 0, 0, 1, 1.3, 0.35);
  box(g, M.woodDark, 1.7, 0.1, 0.18, 0, 0.1, -0.44);
});

/* -------------------------------------------------------------- wainscot */
piece('wainscot', (g) => {
  box(g, M.woodDark, 2.0, 1.08, 0.07, 0, 0.58, 0);
  box(g, M.wood, 2.04, 0.12, 0.13, 0, 1.15, 0.025);
  box(g, M.gold, 2.04, 0.035, 0.14, 0, 1.095, 0.03);
  box(g, M.woodDark, 2.02, 0.16, 0.14, 0, 0.09, 0.025);
  for (const s of [-1, 1]) box(g, M.wood, 0.09, 0.92, 0.1, s * 0.93, 0.65, 0.035);
  for (const x of [-0.48, 0, 0.48]) {
    box(g, M.wood, 0.4, 0.76, 0.035, x, 0.64, 0.052);
    box(g, M.woodDark, 0.3, 0.64, 0.045, x, 0.64, 0.06);
    box(g, M.wood, 0.22, 0.54, 0.05, x, 0.64, 0.065);
    add(g, new THREE.ConeGeometry(0.06, 0.16, 4), M.gold, x, 1.0, 0.1, 0, 0, 0, 0.5, 0.8, 0.35);
  }
  for (const x of [-0.72, -0.24, 0.24, 0.72]) ball(g, M.gold, 0.025, x, 0.9, 0.085);
});

/* --------------------------------------------------------------- brazier */
piece('brazier', (g) => {
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    box(g, M.ironDark, 0.06, 0.95, 0.06, Math.cos(a) * 0.24, 0.44, Math.sin(a) * 0.24, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
    ball(g, M.ironDark, 0.065, Math.cos(a) * 0.36, 0.03, Math.sin(a) * 0.36, 1, 0.55, 1, 6, 4);
  }
  torus(g, M.iron, 0.22, 0.03, 0, 0.36, 0, Math.PI / 2, 0, 0, Math.PI * 2, 12, 4);
  cyl(g, M.iron, 0.4, 0.22, 0.28, 0, 0.96, 0, 10);
  torus(g, M.ironDark, 0.4, 0.04, 0, 1.1, 0, Math.PI / 2, 0, 0, Math.PI * 2, 14, 5);
  torus(g, M.gold, 0.34, 0.022, 0, 1.075, 0, Math.PI / 2, 0, 0, Math.PI * 2, 14, 4);
  // coals and flames
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, r = i === 0 ? 0 : 0.14 + (i % 3) * 0.05;
    add(g, new THREE.DodecahedronGeometry(0.085, 0), M.ember, Math.cos(a) * r, 1.13 + (i % 2) * 0.03, Math.sin(a) * r, rnd(), rnd() * 3, 0, 1, 0.6, 1);
  }
  for (const [x, z, h] of [[0, 0, 0.5], [-0.15, 0.08, 0.34], [0.16, -0.04, 0.38], [0.04, 0.17, 0.28]]) {
    cone(g, M.ember, 0.11, h, x, 1.18 + h / 2, z, 5, 0, rnd(), rnd() * 0.2);
    cone(g, M.flame, 0.065, h * 0.7, x, 1.22 + h / 2, z, 5, 0, rnd(), 0);
  }
});

const bytes = await exportGlb(scene, 'public/assets/models/gothic/gothic_kit.glb');
let tris = 0, meshes = 0;
scene.traverse((o) => { if (o.isMesh) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
console.log(`gothic_kit.glb: ${(bytes / 1024).toFixed(1)} KB, ${scene.children.length} nodes, ${meshes} meshes, ~${Math.round(tris)} tris`);
console.log('nodes:', scene.children.map((c) => c.name).join(', '));
