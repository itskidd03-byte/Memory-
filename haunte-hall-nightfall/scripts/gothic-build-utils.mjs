/**
 * Shared Node-side helpers for generating original Haunte Hall GLB assets.
 * Uses Three.js geometry + GLTFExporter with a minimal FileReader polyfill.
 */
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import fs from 'node:fs/promises';
import path from 'node:path';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => { this.result = buf; this.onloadend?.(); }, (err) => this.onerror?.(err));
    }
  };
}

export const std = (name, color, o = {}) => new THREE.MeshStandardMaterial({
  name,
  color: new THREE.Color(color),
  metalness: o.metalness ?? 0,
  roughness: o.roughness ?? 0.8,
  emissive: new THREE.Color(o.emissive || '#000000'),
  emissiveIntensity: o.emissiveIntensity ?? 1,
  side: o.side ?? THREE.FrontSide,
  transparent: o.transparent ?? false,
  opacity: o.opacity ?? 1,
  flatShading: o.flat ?? false
});

/** Shared PBR material palette. Names are used at runtime for surface maps. */
export const M = {
  // architecture and props
  stone: std('KitStone', '#7b7772', { roughness: 0.94 }),
  stoneDark: std('KitStoneDark', '#44413f', { roughness: 0.96 }),
  rubble: std('KitRubble', '#5d5955', { roughness: 0.98 }),
  brick: std('KitBrick', '#54413a', { roughness: 0.95 }),
  iron: std('KitIron', '#676b70', { metalness: 0.32, roughness: 0.62 }),
  ironDark: std('KitIronDark', '#2c2e33', { metalness: 0.3, roughness: 0.68 }),
  wood: std('KitWood', '#69492f', { roughness: 0.86 }),
  woodDark: std('KitWoodDark', '#352419', { roughness: 0.9 }),
  crimson: std('KitCrimson', '#6d1820', { roughness: 0.88, side: THREE.DoubleSide }),
  carpet: std('KitCarpet', '#66161f', { roughness: 0.96 }),
  carpetTrim: std('KitCarpetTrim', '#b38a41', { metalness: 0.25, roughness: 0.6 }),
  gold: std('KitGold', '#b99147', { metalness: 0.34, roughness: 0.56 }),
  bone: std('KitBone', '#cfc3a6', { roughness: 0.82 }),
  wax: std('KitWax', '#d8c9a5', { roughness: 0.7 }),
  flame: std('KitFlame', '#ffd08a', { emissive: '#ff9d3c', emissiveIntensity: 2.1, roughness: 1 }),
  glassBlue: std('KitGlassBlue', '#1e4d66', { emissive: '#2d8fb5', emissiveIntensity: 0.75, roughness: 0.35, side: THREE.DoubleSide }),
  glassCrimson: std('KitGlassCrimson', '#6e1825', { emissive: '#c22538', emissiveIntensity: 0.8, roughness: 0.35, side: THREE.DoubleSide }),
  glassGold: std('KitGlassGold', '#7a6122', { emissive: '#e3ac45', emissiveIntensity: 0.8, roughness: 0.35, side: THREE.DoubleSide }),
  windowDark: std('KitWindowDark', '#0d1420', { roughness: 0.4 }),
  ember: std('KitEmber', '#ff7a2e', { emissive: '#ff4d12', emissiveIntensity: 2.2, roughness: 1 }),
  // weapons
  blackSteel: std('W_BlackenedSteel', '#292d35', { metalness: 0.34, roughness: 0.58 }),
  steel: std('W_WeatheredSteel', '#9aa1a9', { metalness: 0.35, roughness: 0.52 }),
  silver: std('W_AgedSilver', '#c8ccce', { metalness: 0.35, roughness: 0.5 }),
  goldW: std('W_AntiqueGold', '#b48a3e', { metalness: 0.35, roughness: 0.56 }),
  copper: std('W_Copper', '#a8663a', { metalness: 0.35, roughness: 0.55 }),
  rust: std('W_RustySteel', '#7c563c', { metalness: 0.22, roughness: 0.82 }),
  crimsonW: std('W_CrimsonMetal', '#7b1d26', { metalness: 0.3, roughness: 0.55 }),
  woodW: std('W_DarkWood', '#4a2f1e', { roughness: 0.84 }),
  leather: std('W_Leather', '#2c211b', { roughness: 0.92 }),
  boneW: std('W_Bone', '#d3c8ad', { roughness: 0.83 }),
  rubber: std('W_Rubber', '#18191c', { roughness: 0.95 }),
  rune: std('W_RuneGlow', '#8fe9ff', { emissive: '#38bdf0', emissiveIntensity: 1.8, roughness: 0.6 }),
  emberW: std('W_EmberGlow', '#ffac4f', { emissive: '#ff5a18', emissiveIntensity: 2.0, roughness: 0.7 }),
  crimsonGlow: std('W_CrimsonGlow', '#ff5363', { emissive: '#d91633', emissiveIntensity: 2.0, roughness: 0.7 }),
  goldGlow: std('W_GoldGlow', '#ffe3a0', { emissive: '#ffc552', emissiveIntensity: 1.8, roughness: 0.7 }),
  frostGlow: std('W_FrostGlow', '#b8ecff', { emissive: '#6bcdf5', emissiveIntensity: 1.6, roughness: 0.6 }),
  lens: std('W_LensGlass', '#2c6f7d', { emissive: '#49b6c9', emissiveIntensity: 0.6, metalness: 0.1, roughness: 0.2 })
};

export function add(g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  g.add(m);
  return m;
}

export const box = (g, mat, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  add(g, new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);

/** Cylinder along Y. */
export const cyl = (g, mat, rt, rb, h, x = 0, y = 0, z = 0, seg = 8, rx = 0, rz = 0) =>
  add(g, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, rx, 0, rz);

/** Cylinder along +Z (centred at z). */
export const zc = (g, mat, r, len, x = 0, y = 0, z = 0, seg = 10, r2 = null) =>
  add(g, new THREE.CylinderGeometry(r2 ?? r, r, len, seg), mat, x, y, z, Math.PI / 2, 0, 0);

/** Cylinder along X. */
export const xc = (g, mat, r, len, x = 0, y = 0, z = 0, seg = 10) =>
  add(g, new THREE.CylinderGeometry(r, r, len, seg), mat, x, y, z, 0, 0, Math.PI / 2);

export const cone = (g, mat, r, h, x = 0, y = 0, z = 0, seg = 6, rx = 0, ry = 0, rz = 0) =>
  add(g, new THREE.ConeGeometry(r, h, seg), mat, x, y, z, rx, ry, rz);

export const ball = (g, mat, r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, wid = 8, hei = 6) =>
  add(g, new THREE.SphereGeometry(r, wid, hei), mat, x, y, z, 0, 0, 0, sx, sy, sz);

export const torus = (g, mat, r, t, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2, seg = 10, tube = 5) =>
  add(g, new THREE.TorusGeometry(r, t, tube, seg, arc), mat, x, y, z, rx, ry, rz);

/** Extrude a 2D polygon given as [x, y] points, centred on Z. */
export function polyGeo(points, depth = 0.04, bevel = 0) {
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth, steps: 1, curveSegments: 6,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

export const poly = (g, mat, points, depth, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, bevel = 0) =>
  add(g, polyGeo(points, depth, bevel), mat, x, y, z, rx, ry, rz);

/** Extrude a shape drawn in the XY plane across Z. */
export function shapeGeo(shape, depth) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, steps: 1, curveSegments: 10, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Extrude a ZY profile (points are [z, y]) to a width along X. */
export function sideGeo(points, width, bevel = 0) {
  const geo = polyGeo(points, width, bevel);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

export const side = (g, mat, points, width, x = 0, y = 0, z = 0, bevel = 0) =>
  add(g, sideGeo(points, width, bevel), mat, x, y, z);

/** Repeat a function n times. */
export const rep = (n, fn) => { for (let i = 0; i < n; i++) fn(i); };

/** Low-poly skull centred at (x, y, z), facing +Z. */
export function skull(g, mat, bone, x, y, z, s = 1, ry = 0, rx = 0) {
  const k = new THREE.Group();
  k.position.set(x, y, z);
  k.rotation.set(rx, ry, 0);
  k.scale.setScalar(s);
  g.add(k);
  ball(k, bone, 0.13, 0, 0, 0, 1, 1.05, 1.15, 7, 5);
  box(k, bone, 0.15, 0.075, 0.14, 0, -0.105, 0.035);
  ball(k, mat, 0.042, -0.052, 0.005, 0.115, 1, 0.9, 0.7, 6, 4);
  ball(k, mat, 0.042, 0.052, 0.005, 0.115, 1, 0.9, 0.7, 6, 4);
  poly(k, mat, [[-0.025, 0], [0.025, 0], [0, -0.055]], 0.02, 0, -0.045, 0.142);
  for (let i = -1; i <= 1; i++) box(k, mat, 0.008, 0.045, 0.012, i * 0.038, -0.11, 0.112);
  return k;
}

export async function exportGlb(scene, outPath) {
  scene.updateMatrixWorld(true);
  const buf = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: true });
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, Buffer.from(buf));
  return buf.byteLength;
}
