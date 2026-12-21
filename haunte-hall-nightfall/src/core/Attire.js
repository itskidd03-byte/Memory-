/**
 * Attire.js — real garments for unlockable cosmetics (character outfits and
 * turret / bed skins). No new assets: every piece is a small mesh built from
 * shared geometry with cached procedural CanvasTexture materials (cloth weave,
 * leather grain, brushed metal, mail, quilting, embroidery).
 *
 * The garments are static overlays on the character group (the same space the
 * old cosmetic cones used): feet at y = 0, facing +Z, a 1.76 m tall figure.
 * A root group is scaled to the measured model height and width so stocky and
 * short characters get a fitted outfit. Every mesh carries
 * userData.cosmeticPart = true so the caller can remove it again.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

/* ============================ procedural textures ============================ */

const TEX = new Map();
let texBuilt = false;

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function buildTextures() {
  if (texBuilt) return;
  texBuilt = true;
  if (typeof document === 'undefined' || !document.createElement) return;
  const make = (key, size, draw, rx = 1, ry = 1) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext && c.getContext('2d');
    if (!ctx) return;
    draw(ctx, size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    TEX.set(key, t);
  };

  // Cloth weave: diagonal twill with a cross thread and flecks.
  make('weave', 128, (ctx, s) => {
    ctx.fillStyle = '#e6e6e6';
    ctx.fillRect(0, 0, s, s);
    for (let i = -s; i < s * 2; i += 4) {
      ctx.strokeStyle = (i / 4) % 2 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + s, s); ctx.stroke();
    }
    for (let y = 0; y < s; y += 4) { ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(0, y, s, 1); }
    const r = rng(11);
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.035 + r() * 0.05})`;
      ctx.fillRect(r() * s, r() * s, 1, 1 + (r() > 0.7 ? 1 : 0));
    }
  }, 3, 3);

  // Leather grain: pores, creases and worn patches.
  make('leather', 128, (ctx, s) => {
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(0, 0, s, s);
    const r = rng(23);
    for (let i = 0; i < 16; i++) {
      const y = r() * s;
      ctx.strokeStyle = `rgba(0,0,0,${0.06 + r() * 0.08})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(r() * s, y);
      ctx.quadraticCurveTo(r() * s, y + (r() - 0.5) * 10, r() * s, y + (r() - 0.5) * 14);
      ctx.stroke();
    }
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.12})`;
      ctx.fillRect(r() * s, r() * s, 1, 1);
    }
    for (let i = 0; i < 5; i++) {
      const g = ctx.createRadialGradient(r() * s, r() * s, 1, r() * s, r() * s, 9);
      g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    }
  }, 2, 2);

  // Brushed metal: horizontal streaks, scratches and rivet sheen.
  make('metal', 128, (ctx, s) => {
    ctx.fillStyle = '#ededed';
    ctx.fillRect(0, 0, s, s);
    const r = rng(37);
    for (let y = 0; y < s; y++) {
      const v = 226 + Math.floor(r() * 26);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, s, 1);
    }
    for (let i = 0; i < 26; i++) {
      const y = Math.floor(r() * s);
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect(r() * s * 0.6, y, 6 + r() * 22, 1);
    }
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, 'rgba(0,0,0,0.10)'); g.addColorStop(0.35, 'rgba(255,255,255,0.10)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.06)'); g.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  }, 1, 2);

  // Chain mail: overlapping rings in offset rows.
  make('mail', 32, (ctx, s) => {
    ctx.fillStyle = '#cfcfcf';
    ctx.fillRect(0, 0, s, s);
    const step = 8;
    for (let row = 0; row < s / step + 1; row++) {
      for (let col = 0; col < s / step + 1; col++) {
        const x = col * step + (row % 2 ? step / 2 : 0);
        const y = row * step;
        ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x - 0.6, y - 0.6, 2.4, Math.PI * 0.9, Math.PI * 1.9); ctx.stroke();
      }
    }
  }, 5, 5);

  // Quilted padding: stitched squares with padded centres.
  make('quilt', 128, (ctx, s) => {
    ctx.fillStyle = '#e2e2e2';
    ctx.fillRect(0, 0, s, s);
    const cell = 16;
    for (let y = 0; y < s; y += cell) {
      for (let x = 0; x < s; x += cell) {
        const g = ctx.createRadialGradient(x + cell / 2, y + cell / 2, 1, x + cell / 2, y + cell / 2, cell * 0.62);
        g.addColorStop(0, 'rgba(255,255,255,0.30)'); g.addColorStop(0.75, 'rgba(255,255,255,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.20)');
        ctx.fillStyle = g; ctx.fillRect(x, y, cell, cell);
        ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
        ctx.fillStyle = 'rgba(0,0,0,0.30)';
        ctx.fillRect(x + cell / 2 - 1, y + 1, 2, 2);
        ctx.fillRect(x + cell / 2 - 1, y + cell - 3, 2, 2);
      }
    }
  }, 2, 2);

  // Embroidery / braid: gold thread chevrons and stitched diamonds.
  make('embroid', 128, (ctx, s) => {
    ctx.fillStyle = '#d9d9d9';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4;
    for (let x = 0; x < s; x += 8) {
      for (let y = 0; y < s; y += 8) {
        ctx.beginPath();
        ctx.moveTo(x + 4, y); ctx.lineTo(x + 8, y + 4); ctx.lineTo(x + 4, y + 8); ctx.lineTo(x, y + 4);
        ctx.closePath(); ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.34)'; ctx.lineWidth = 1;
    for (let y = 2; y < s; y += 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    for (let x = 0; x < s; x += 8) ctx.fillRect(x + 3, s - 1, 2, 2);
  }, 2, 2);

  // Fur / hide: short directional strokes for mantles and pelts.
  make('fur', 128, (ctx, s) => {
    ctx.fillStyle = '#dedede';
    ctx.fillRect(0, 0, s, s);
    const r = rng(53);
    for (let i = 0; i < 520; i++) {
      const x = r() * s, y = r() * s, len = 4 + r() * 7;
      ctx.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${0.10 + r() * 0.2})` : `rgba(0,0,0,${0.10 + r() * 0.22})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (r() - 0.5) * 4, y + len * 0.5, x + (r() - 0.5) * 3, y + len);
      ctx.stroke();
    }
  }, 2, 2);

  // Military camouflage ripstop: four-tone blotches with a fine reinforcement grid.
  make('camo', 128, (ctx, s) => {
    ctx.fillStyle = '#c9c9c9';
    ctx.fillRect(0, 0, s, s);
    const r = rng(61);
    const tones = ['rgba(70,78,58,0.55)', 'rgba(110,102,74,0.50)', 'rgba(46,52,40,0.55)', 'rgba(150,142,104,0.40)'];
    for (let i = 0; i < 46; i++) {
      const x = r() * s, y = r() * s, rx = 8 + r() * 22, ry = 5 + r() * 14, rot = r() * Math.PI;
      ctx.fillStyle = tones[i % tones.length];
      for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.13)'; ctx.lineWidth = 1;
    for (let p = 0; p < s; p += 6) {
      ctx.beginPath(); ctx.moveTo(p + 0.5, 0); ctx.lineTo(p + 0.5, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p + 0.5); ctx.lineTo(s, p + 0.5); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let p = 0; p < s; p += 6) for (let q = 0; q < s; q += 6) ctx.fillRect(p + 2, q + 2, 1, 1);
  }, 1.5, 1.5);

  // Tactical webbing: tight ribbed cordura with stitched channels.
  make('ripstop', 128, (ctx, s) => {
    ctx.fillStyle = '#d4d4d4';
    ctx.fillRect(0, 0, s, s);
    const r = rng(67);
    for (let y = 0; y < s; y += 8) {
      ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.fillRect(0, y, s, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(0, y + 2, s, 1);
    }
    for (let x = 0; x < s; x += 4) { ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(x, 0, 1, s); }
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`;
      ctx.fillRect(r() * s, r() * s, 1, 1);
    }
  }, 2.5, 2.5);

  // Demonic lamellar scales: overlapping plates with bright rims and dark roots.
  make('scale', 128, (ctx, s) => {
    ctx.fillStyle = '#8f8f8f';
    ctx.fillRect(0, 0, s, s);
    const r = rng(71);
    const w = 16, h = 14;
    for (let row = -1; row < s / h + 2; row++) {
      for (let col = -1; col < s / w + 2; col++) {
        const x = col * w + (row % 2 ? w / 2 : 0), y = row * h;
        const g = ctx.createLinearGradient(x, y, x, y + h);
        g.addColorStop(0, `rgba(${210 + Math.floor(r() * 30)},${205 + Math.floor(r() * 28)},${205 + Math.floor(r() * 28)},1)`);
        g.addColorStop(0.6, 'rgba(150,146,146,1)');
        g.addColorStop(1, 'rgba(52,48,48,1)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x + 1, y); ctx.lineTo(x + w - 1, y);
        ctx.quadraticCurveTo(x + w - 1, y + h * 0.72, x + w / 2, y + h);
        ctx.quadraticCurveTo(x + 1, y + h * 0.72, x + 1, y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(x + 3, y + 2); ctx.lineTo(x + w - 3, y + 2); ctx.stroke();
      }
    }
  }, 2, 2);

  // Cursed iron with etched runes and hot ember veins.
  make('rune', 128, (ctx, s) => {
    ctx.fillStyle = '#6f6f6f';
    ctx.fillRect(0, 0, s, s);
    const r = rng(83);
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.06 + r() * 0.14})`;
      ctx.fillRect(r() * s, r() * s, 1 + r() * 2, 1);
    }
    const glyph = (x, y, k) => {
      ctx.strokeStyle = 'rgba(255,242,224,0.92)'; ctx.lineWidth = 2.4; ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(x - 6, y - 10); ctx.lineTo(x, y); ctx.lineTo(x - 6, y + 10);
      ctx.moveTo(x, y); ctx.lineTo(x + 7, y - 8);
      if (k % 2) { ctx.moveTo(x + 2, y + 2); ctx.lineTo(x + 8, y + 10); }
      if (k % 3 === 0) { ctx.moveTo(x - 10, y); ctx.lineTo(x + 11, y); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x - 6, y - 8); ctx.lineTo(x + 7, y - 8); ctx.stroke();
    };
    for (let i = 0; i < 6; i++) glyph(14 + (i % 3) * 40 + (r() - 0.5) * 6, 28 + Math.floor(i / 3) * 64 + (r() - 0.5) * 8, i);
    for (let i = 0; i < 10; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.18 + r() * 0.22})`; ctx.lineWidth = 1;
      let x = r() * s, y = r() * s;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 18; y += (r() - 0.5) * 12; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }, 1, 1);
}

/* ============================ materials + geometry ============================ */

const MATS = new Map();

const BUMP_SCALE = { weave: 0.012, quilt: 0.022, ripstop: 0.016, leather: 0.024, scale: 0.03, metal: 0.012, mail: 0.028, fur: 0.03, embroid: 0.018, rune: 0.02, camo: 0.01 };

/** Lift a dark theme colour so its texture and detail stay readable in dim rooms. */
function lift(hex, k = 1.4) {
  const c = new THREE.Color(hex || '#3a1418');
  c.multiplyScalar(k);
  return '#' + c.getHexString();
}

function lam(color, tex = 'weave', opts = {}) {
  buildTextures();
  const key = `${color}|${tex}|${opts.emissive || ''}|${opts.ei ?? ''}|${opts.opacity ?? 1}|${opts.side ?? 0}|${opts.flat ? 1 : 0}|${opts.bump ?? ''}`;
  let m = MATS.get(key);
  if (m) return m;
  m = new THREE.MeshLambertMaterial({
    color: new THREE.Color(color),
    // Smooth normals make the garments read as real cloth and plates, not faceted blocks.
    flatShading: Boolean(opts.flat),
    emissive: new THREE.Color(opts.emissive || '#000000'),
    emissiveIntensity: opts.ei ?? 1,
    transparent: (opts.opacity ?? 1) < 1,
    opacity: opts.opacity ?? 1,
    side: opts.side || THREE.FrontSide
  });
  const map = tex ? TEX.get(tex) : null;
  if (map) {
    m.map = map;
    // The same canvas doubles as a height map, so cloth, leather, mail and scales catch light.
    const bump = opts.bump ?? BUMP_SCALE[tex] ?? 0.014;
    if (bump > 0) { m.bumpMap = map; m.bumpScale = bump; }
    if (opts.emissive) m.emissiveMap = map;
  }
  MATS.set(key, m);
  return m;
}

function basic(color, opacity = 1, side = THREE.FrontSide) {
  const key = `b|${color}|${opacity}|${side}`;
  let m = MATS.get(key);
  if (m) return m;
  m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: opacity < 1, opacity, side, depthWrite: opacity >= 0.9 });
  MATS.set(key, m);
  return m;
}

const GEOS = new Map();
function G(key, make) {
  let g = GEOS.get(key);
  if (!g) { g = make(); GEOS.set(key, g); }
  return g;
}
const box = (w, h, d) => G(`b:${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt, rb, h, seg = 8) => G(`c:${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
const openCyl = (rt, rb, h, seg, gap) => G(`o:${rt},${rb},${h},${seg},${gap}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, true, gap / 2, Math.PI * 2 - gap));
const cone = (r, h, seg = 5) => G(`k:${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg));
const sph = (r, w = 8, h = 6) => G(`s:${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
const torus = (r, t, rad = 12, tub = 5) => G(`t:${r},${t},${rad},${tub}`, () => new THREE.TorusGeometry(r, t, tub, rad));
const octa = (r) => G(`d:${r}`, () => new THREE.OctahedronGeometry(r, 0));

/* ============================== tiny builders ============================== */

/** Add a mesh under parent; every attire mesh is flagged as a cosmetic part. */
function put(parent, geo, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = false;
  m.receiveShadow = false;
  m.userData.cosmeticPart = true;
  parent.add(m);
  return m;
}

/** Horn cone whose glowing tip sits exactly on the cone end, never floating. */
function horn(parent, mat, tipMat, x, y, z, rx, ry, rz, r, len, seg = 6, tipR = r * 0.45, tipLen = len * 0.3) {
  put(parent, cone(r, len, seg), mat, x, y, z, rx, ry, rz);
  const dir = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(rx, ry, rz));
  const base = new THREE.Vector3(x, y, z).addScaledVector(dir, (len - tipLen) / 2);
  return put(parent, cone(tipR, tipLen, seg), tipMat, base.x, base.y, base.z, rx, ry, rz);
}

/** Add the same piece on both sides (left at -x, right at +x) with mirrored tilt. */
function pair(parent, geo, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  put(parent, geo, material, -x, y, z, rx, -ry, -rz);
  put(parent, geo, material, x, y, z, rx, ry, rz);
}

/** Remove every mesh/group flagged as a cosmetic part under root. */
export function removeAttire(root) {
  if (!root) return;
  const kill = [];
  root.traverse((o) => { if (o !== root && o.userData?.cosmeticPart) kill.push(o); });
  for (const o of kill) o.parent?.remove(o);
}

/**
 * Collapse every flagged mesh under root into one mesh per material.
 * Cuts an outfit from 70-90 draw calls to about a dozen while keeping the look.
 */
function mergeParts(root) {
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m4 = new THREE.Matrix4();
  const buckets = new Map();
  const parts = [];
  root.traverse((o) => { if (o !== root && o.isMesh && o.userData.cosmeticPart) parts.push(o); });
  for (const m of parts) {
    const src = m.geometry;
    if (!src || !src.attributes || !src.attributes.position) continue;
    const g = src.index ? src.toNonIndexed() : src.clone();
    // Keep only the attributes every primitive shares so mergeGeometries accepts them.
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    if (!g.attributes.uv || !g.attributes.normal) { g.dispose(); continue; }
    m4.multiplyMatrices(inv, m.matrixWorld);
    g.applyMatrix4(m4);
    let list = buckets.get(m.material);
    if (!list) { list = []; buckets.set(m.material, list); }
    list.push(g);
  }
  // Drop the old loose parts and their helper groups; the merged meshes replace them.
  for (const m of parts) m.parent?.remove(m);
  for (const child of [...root.children]) if (child.userData?.cosmeticPart && !child.isMesh) root.remove(child);
  for (const [material, list] of buckets) {
    let geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!geo) geo = list[0];
    if (list.length > 1) for (const g of list) if (g !== geo) g.dispose();
    const m = new THREE.Mesh(geo, material);
    m.castShadow = false;
    m.receiveShadow = false;
    m.userData.cosmeticPart = true;
    root.add(m);
  }
}

/** Measure a character group's real figure in its own local space. */
function measureBody(mesh) {
  mesh.updateWorldMatrix(true, true);
  const total = new THREE.Box3();
  const tmp = new THREE.Box3();
  const inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
  const m4 = new THREE.Matrix4();
  mesh.traverse((o) => {
    if (!o.isMesh || o.userData?.cosmeticPart || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    tmp.copy(o.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
    total.union(tmp);
  });
  if (total.isEmpty()) return { h: 1.76, w: 0.66, d: 0.4 };
  const s = total.getSize(new THREE.Vector3());
  return { h: s.y, w: s.x, d: s.z };
}

/* ============================== shared garments ============================== */

function boots(root, M, opts = {}) {
  for (const side of [-1, 1]) {
    put(root, cyl(0.072, 0.085, 0.3, 8), M.boot, side * 0.115, 0.2, 0.015);
    put(root, box(0.115, 0.085, 0.25), M.boot, side * 0.115, 0.045, 0.06);
    put(root, box(0.105, 0.055, 0.08), M.boot, side * 0.115, 0.07, 0.185); // toe cap
    put(root, cyl(0.094, 0.088, 0.07, 8), opts.cuff || M.main, side * 0.115, 0.355, 0.015); // folded cuff
    put(root, torus(0.088, 0.014, 10), opts.strap || M.leather, side * 0.115, 0.28, 0.015, Math.PI / 2);
    if (opts.buckle) put(root, box(0.035, 0.035, 0.02), opts.buckle, side * 0.2, 0.28, 0.03);
  }
}

function bracers(root, M, opts = {}) {
  for (const side of [-1, 1]) {
    put(root, cyl(0.062, 0.074, 0.21, 8), opts.shell || M.leather, side * 0.305, 1.06, 0.02, 0, 0, side * 0.08);
    put(root, torus(0.068, 0.016, 10), opts.rim || M.trim, side * 0.318, 1.14, 0.02, Math.PI / 2, 0, side * 0.08);
    put(root, torus(0.076, 0.014, 10), opts.rim || M.trim, side * 0.292, 0.97, 0.02, Math.PI / 2, 0, side * 0.08);
    if (opts.plate) put(root, box(0.05, 0.16, 0.09), opts.plate, side * 0.345, 1.06, 0.03, 0, 0, side * 0.08);
  }
}

function kneePads(root, mat, strapMat, knee = 0.5) {
  for (const side of [-1, 1]) {
    put(root, sph(0.072, 7, 5), mat, side * 0.118, knee, 0.085).scale.set(1.0, 1.25, 0.72);
    put(root, torus(0.078, 0.015, 10), strapMat, side * 0.118, knee, 0.01, Math.PI / 2);
    put(root, box(0.07, 0.03, 0.03), strapMat, side * 0.118, knee + 0.03, 0.14);
  }
}

function pouch(root, mat, flapMat, studMat, x, y, z, ry = 0, s = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.userData.cosmeticPart = true;
  root.add(g);
  put(g, box(0.095 * s, 0.105 * s, 0.055 * s), mat, 0, 0, 0);
  put(g, box(0.102 * s, 0.042 * s, 0.062 * s), flapMat, 0, 0.038 * s, 0.004);
  put(g, cyl(0.012 * s, 0.012 * s, 0.016 * s, 6), studMat, 0, 0.012 * s, 0.036 * s, Math.PI / 2);
  return g;
}

/** Loose hanging coat panel: a cloth box with an optional lining edge. */
function tail(root, mat, lining, x, y, z, w, h, rx, ry, rz, liningW = 0.04) {
  put(root, box(w, h, 0.034), mat, x, y, z, rx, ry, rz);
  if (lining) put(root, box(liningW, h * 0.96, 0.04), lining, x + (x >= 0 ? -0.005 : 0.005), y - 0.004, z + 0.006, rx, ry, rz);
}

/* ============================== outfit themes ============================== */

const OUTFITS = {
  /* ---------------- Gothic: long split leather coat, steel, crimson ---------------- */
  gothic(root, c) {
    const coat = lam(c.metal || '#22222b', 'leather');
    const coatDark = lam(c.shirt || '#15151c', 'leather');
    const lining = lam(c.trim || '#b3121e', 'embroid');
    const steel = lam(c.metal || '#3a3a46', 'metal');
    const darkSteel = lam('#23232c', 'metal');
    const crimson = lam(c.trim || '#c8382f', 'weave', { emissive: c.trim || '#c8382f', ei: 0.25 });
    const glowRed = basic(c.trim || '#ff3a2a');
    const M = { boot: coatDark, main: coat, leather: coatDark, trim: steel };
    const side = [-1, 1];

    // Coat torso shell and lapels.
    put(root, cyl(0.272, 0.235, 0.5, 8), coat, 0, 1.19, 0).scale.z = 0.74;
    put(root, cyl(0.282, 0.282, 0.055, 8), lining, 0, 1.4, 0).scale.z = 0.74;
    for (const s of side) {
      put(root, box(0.115, 0.32, 0.032), coatDark, s * 0.072, 1.3, 0.168, -0.06, 0, s * 0.32);
      put(root, box(0.026, 0.32, 0.036), lining, s * 0.134, 1.3, 0.17, -0.06, 0, s * 0.32);
    }
    // Coat buttons.
    for (let i = 0; i < 5; i++) put(root, cyl(0.018, 0.018, 0.022, 6), darkSteel, 0, 1.06 + i * 0.07, 0.2, Math.PI / 2);
    // High stand collar with steel rim.
    put(root, openCyl(0.172, 0.205, 0.2, 12, 1.15), lam(c.metal || '#22222b', 'leather', { side: THREE.DoubleSide }), 0, 1.55, -0.005);
    put(root, openCyl(0.178, 0.182, 0.03, 12, 1.2), lam(c.metal || '#3a3a46', 'metal', { side: THREE.DoubleSide }), 0, 1.65, -0.005);
    // Chest harness: crossed straps and a central steel buckle.
    for (const s of side) {
      put(root, box(0.052, 0.5, 0.03), coatDark, 0, 1.28, 0.185, 0, 0, s * 0.66);
      put(root, box(0.052, 0.5, 0.03), coatDark, 0, 1.28, -0.185, 0, 0, s * 0.66);
    }
    put(root, box(0.1, 0.1, 0.045), steel, 0, 1.28, 0.205);
    put(root, box(0.055, 0.055, 0.052), glowRed, 0, 1.28, 0.215, 0, 0, Math.PI / 4);
    // Crimson crest under the buckle.
    put(root, octa(0.05), crimson, 0, 1.1, 0.2, 0, 0, Math.PI / 4);
    put(root, torus(0.075, 0.014, 12), steel, 0, 1.1, 0.192, 0, 0, 0);
    // Steel pauldrons with spikes and layered plates.
    for (const s of side) {
      const p = put(root, sph(0.125, 8, 5), steel, s * 0.3, 1.45, 0);
      p.scale.set(1.12, 0.72, 1.08);
      put(root, box(0.17, 0.085, 0.22), darkSteel, s * 0.335, 1.37, 0, 0, 0, s * -0.22);
      put(root, cone(0.05, 0.22, 5), steel, s * 0.37, 1.55, 0, 0, 0, s * -0.62);
      put(root, cone(0.036, 0.15, 5), steel, s * 0.3, 1.575, -0.07, -0.3, 0, s * -0.2);
      put(root, box(0.03, 0.03, 0.2), lining, s * 0.395, 1.375, 0, 0, 0, s * -0.22);
    }
    // Split coat tails down to mid-calf, with crimson lining at the opening.
    for (const s of side) {
      tail(root, coat, lining, s * 0.14, 0.64, 0.155, 0.155, 0.66, 0.06, s * 0.06, s * -0.05, 0.045);
      put(root, box(0.05, 0.64, 0.24), coatDark, s * 0.245, 0.65, -0.02, 0, 0, s * 0.1);
      tail(root, coatDark, lining, s * 0.115, 0.62, -0.175, 0.225, 0.7, -0.11, s * -0.1, 0);
    }
    // Short back cape with a crimson hem.
    put(root, box(0.5, 0.6, 0.034), coatDark, 0, 1.1, -0.205, 0.09, 0, 0);
    put(root, box(0.5, 0.055, 0.04), lining, 0, 0.82, -0.235, 0.09, 0, 0);
    put(root, box(0.52, 0.05, 0.06), steel, 0, 1.41, -0.185, 0.09, 0, 0);
    // Belt, big buckle, pouches and a hanging chain.
    put(root, cyl(0.25, 0.25, 0.075, 8), coatDark, 0, 0.97, 0).scale.z = 0.76;
    put(root, box(0.1, 0.1, 0.035), steel, 0, 0.97, 0.2);
    put(root, box(0.055, 0.055, 0.045), crimson, 0, 0.97, 0.205, 0, 0, Math.PI / 4);
    pouch(root, coatDark, coat, steel, -0.2, 0.93, 0.09, -0.6, 0.95);
    pouch(root, coatDark, coat, steel, 0.215, 0.93, 0.06, 0.7, 0.9);
    for (let i = 0; i < 3; i++) put(root, torus(0.032, 0.01, 8), steel, 0.155 + (i % 2 ? 0.016 : -0.01), 0.89 - i * 0.052, 0.175, 0.25, 0, i % 2 ? 0.4 : -0.3);
    // Arms and legs.
    bracers(root, M, { shell: coatDark, rim: steel, plate: steel });
    boots(root, M, { cuff: coatDark, strap: lining, buckle: steel });
    put(root, box(0.12, 0.16, 0.05), steel, 0.118, 0.49, 0.085);
    put(root, box(0.12, 0.16, 0.05), steel, -0.118, 0.49, 0.085);
  },

  /* ---------------- Tactical: plate carrier, pouches, pack, headset ---------------- */
  tactical(root, c) {
    const cloth = lam(c.shirt || '#3b4a3a', 'camo');
    const web = lam('#242b24', 'ripstop');
    const metal = lam(c.metal || '#4c5a48', 'metal');
    const trim = lam(c.trim || '#a9c46c', 'embroid', { emissive: c.trim || '#a9c46c', ei: 0.2 });
    const khaki = lam('#8f8560', 'ripstop');
    const cordura = lam('#2d352d', 'ripstop');
    const rubber = lam('#151815', 'leather');
    const accentC = c.accent || '#d1b45a';
    const accent = lam(accentC, 'embroid');
    const M = { boot: lam('#1b1d1a', 'leather'), main: cloth, leather: web, trim };

    // Plate carrier: front, back and shoulder straps. The thick front plate
    // sits clear of the body so the hero's own shirt never pokes through.
    put(root, box(0.38, 0.38, 0.095), cloth, 0, 1.26, 0.195);
    put(root, box(0.37, 0.4, 0.065), cloth, 0, 1.24, -0.165);
    for (const s of [-1, 1]) {
      put(root, box(0.075, 0.055, 0.4), web, s * 0.135, 1.43, 0, 0, 0, 0);
      put(root, box(0.085, 0.1, 0.07), metal, s * 0.18, 1.4, 0.18, 0.15, 0, s * 0.2);
    }
    // Webbing rows on the front plate and a centre admin pouch.
    for (let i = 0; i < 4; i++) put(root, box(0.3, 0.022, 0.075), web, 0, 1.13 + i * 0.062, 0.25);
    put(root, box(0.13, 0.075, 0.03), accent, 0, 1.375, 0.265);
    put(root, box(0.065, 0.04, 0.035), web, 0, 1.375, 0.28);
    // Three magazine pouches across the belly.
    for (let i = -1; i <= 1; i++) {
      pouch(root, web, khaki, metal, i * 0.105, 1.05, 0.25, 0, 0.92);
      put(root, box(0.03, 0.06, 0.03), metal, i * 0.105, 1.13, 0.295);
    }
    // Radio on the left shoulder strap with an antenna.
    put(root, box(0.075, 0.13, 0.055), web, -0.17, 1.42, 0.16);
    put(root, cyl(0.011, 0.011, 0.26, 5), metal, -0.185, 1.61, 0.15, 0, 0, 0.08);
    put(root, sph(0.018, 5, 4), accent, -0.196, 1.74, 0.15);
    put(root, box(0.028, 0.028, 0.02), trim, -0.17, 1.45, 0.19);
    // Shoulder pads and arm patches.
    for (const s of [-1, 1]) {
      put(root, box(0.16, 0.085, 0.21), cloth, s * 0.315, 1.45, 0, 0, 0, s * -0.3);
      put(root, box(0.03, 0.06, 0.21), web, s * 0.39, 1.42, 0, 0, 0, s * -0.3);
      put(root, box(0.02, 0.07, 0.065), accent, s * 0.312, 1.12, 0.055, 0, 0, s * 0.08);
    }
    // Backpack: main bag, quilted flap, side pocket, bedroll and antenna.
    put(root, box(0.32, 0.38, 0.17), cloth, 0, 1.2, -0.28);
    put(root, box(0.335, 0.1, 0.185), web, 0, 1.385, -0.285);
    put(root, box(0.34, 0.055, 0.195), khaki, 0, 1.335, -0.285);
    put(root, box(0.1, 0.22, 0.1), khaki, 0.2, 1.16, -0.28);
    put(root, box(0.06, 0.06, 0.03), metal, 0.2, 1.25, -0.33);
    put(root, cyl(0.07, 0.07, 0.4, 8), khaki, 0, 1.47, -0.285, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) put(root, torus(0.074, 0.013, 10), web, s * 0.12, 1.47, -0.285, 0, Math.PI / 2, 0);
    put(root, cyl(0.01, 0.01, 0.38, 5), metal, 0.13, 1.56, -0.345);
    put(root, sph(0.016, 5, 4), accent, 0.13, 1.76, -0.345);
    // Utility belt with side pouches and a thigh holster.
    put(root, cyl(0.235, 0.235, 0.07, 8), web, 0, 0.98, 0).scale.z = 0.78;
    put(root, box(0.075, 0.075, 0.03), metal, 0, 0.98, 0.19);
    pouch(root, khaki, web, metal, -0.215, 0.95, 0.05, -0.85, 1);
    pouch(root, khaki, web, metal, 0.22, 0.95, -0.02, 0.9, 1);
    put(root, box(0.085, 0.2, 0.07), web, 0.185, 0.76, 0.06, 0, 0, 0.05);
    put(root, box(0.06, 0.07, 0.04), metal, 0.18, 0.9, 0.07, 0, 0, 0.12);
    put(root, torus(0.098, 0.016, 10), web, 0.152, 0.8, 0.04, Math.PI / 2, 0, 0.04);
    // Knee pads, boots.
    kneePads(root, metal, web, 0.5);
    boots(root, M, { cuff: web, strap: metal });
    // Headset: ear cup, band and boom mic.
    put(root, box(0.045, 0.085, 0.085), web, -0.128, 1.63, 0.01);
    put(root, cyl(0.036, 0.036, 0.024, 8), metal, -0.155, 1.63, 0.01, 0, 0, Math.PI / 2);
    put(root, torus(0.128, 0.014, 14, 5), web, 0, 1.64, 0, 0, 0.5, 0);
    put(root, box(0.018, 0.018, 0.13), web, -0.12, 1.57, 0.1, 0.35, 0.4, 0);
    put(root, sph(0.02, 5, 4), accent, -0.095, 1.545, 0.16);
    // Padded ripstop neck guard, name tape and branch patch. The full collar
    // covers the hero's own neckline under the carrier.
    put(root, cyl(0.165, 0.235, 0.16, 10), lam(c.shirt || '#3b4a3a', 'ripstop'), 0, 1.488, 0.005).scale.z = 0.95;
    put(root, box(0.12, 0.036, 0.014), lam('#b8b09a', 'weave'), -0.075, 1.4, 0.262);
    put(root, box(0.075, 0.04, 0.016), trim, 0.115, 1.4, 0.262);
    // Chest rig magazine loops and two smoke grenades on the sides.
    for (let i = 0; i < 3; i++) put(root, box(0.028, 0.095, 0.03), metal, -0.06 + i * 0.06, 1.15, 0.275);
    for (const s of [-1, 1]) {
      put(root, cyl(0.027, 0.027, 0.12, 10), cordura, s * 0.195, 1.02, 0.165, 0, 0, s * 0.1);
      put(root, cyl(0.02, 0.02, 0.035, 8), metal, s * 0.19, 1.09, 0.165);
      put(root, box(0.05, 0.02, 0.02), trim, s * 0.19, 1.075, 0.17);
    }
    // Reinforced elbow pads, wrist straps and combat gloves.
    for (const s of [-1, 1]) {
      put(root, box(0.095, 0.105, 0.072), metal, s * 0.315, 1.2, -0.035, 0.15, 0, s * 0.08);
      put(root, box(0.075, 0.03, 0.08), rubber, s * 0.318, 1.235, -0.025, 0.15, 0, s * 0.08);
      put(root, torus(0.064, 0.014, 10), cordura, s * 0.302, 0.99, 0.02, Math.PI / 2, 0, s * 0.08);
      put(root, box(0.078, 0.1, 0.08), rubber, s * 0.3, 0.925, 0.03, 0, 0, s * 0.08);
      put(root, box(0.084, 0.028, 0.086), metal, s * 0.3, 0.955, 0.03, 0, 0, s * 0.08);
    }
    // Lower back kit: radio pouch, tourniquet, carabiner and a camo netting roll.
    pouch(root, cordura, khaki, metal, 0.0, 0.95, -0.198, Math.PI, 0.92);
    put(root, cyl(0.023, 0.023, 0.115, 8), lam('#7a2a26', 'weave'), -0.24, 0.925, -0.04, 0, 0, 0.12);
    put(root, torus(0.036, 0.012, 10), metal, 0.24, 0.9, -0.085, 0.3, 0.4, 0);
    put(root, cyl(0.055, 0.055, 0.34, 10), cloth, 0, 1.045, -0.288, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      put(root, box(0.032, 0.4, 0.018), cordura, s * 0.092, 1.2, -0.375);
      put(root, box(0.045, 0.04, 0.026), metal, s * 0.092, 1.31, -0.382);
      put(root, box(0.042, 0.024, 0.022), trim, s * 0.092, 1.1, -0.382);
    }
  },

  /* ---------------- Demonic: charred cuirass, horns, burning sigil ---------------- */
  demonic(root, c) {
    const char = lam(lift(c.metal || '#3a1418', 1.5), 'scale');
    const charDark = lam(lift(c.shirt || '#230c10', 1.45), 'leather');
    const bone = lam('#c9b89c', 'fur');
    const steel = lam('#5c4a4c', 'metal');
    const cloth = lam(lift(c.shirt || '#2a0f14', 1.4), 'weave');
    const glowC = c.trim || '#ff3b1f';
    const glow = basic(glowC);
    const ember = lam(glowC, 'weave', { emissive: glowC, ei: 0.9 });
    const rune = lam(lift(c.metal || '#3a1418', 1.4), 'rune', { emissive: glowC, ei: 0.95 });
    const ironDark = lam('#2b2023', 'metal');
    const M = { boot: charDark, main: char, leather: charDark, trim: steel, glowC };

    // Charred cuirass with segmented abdominal plates. The deeper chest keeps
    // the hero's own shirt under the armour.
    put(root, cyl(0.275, 0.235, 0.48, 8), char, 0, 1.2, 0).scale.z = 0.86;
    for (let i = 0; i < 3; i++) put(root, cyl(0.245 - i * 0.01, 0.225 - i * 0.008, 0.085, 8), steel, 0, 1.02 - i * 0.075, 0.0).scale.z = 0.8;
    // Burning cracks glowing through the chest and back.
    const cracks = [
      [0.09, 1.34, 0.225, 0.3, 0.075, 0.25], [-0.11, 1.26, 0.232, -0.2, 0.115, 0.55], [0.03, 1.17, 0.236, 0.05, 0.13, -0.2],
      [-0.06, 1.1, 0.225, 0.2, 0.085, -0.6], [0.13, 1.16, 0.222, 0.15, 0.075, 0.45]
    ];
    for (const [x, y, z, rz, h, rx] of cracks) put(root, box(0.022, h, 0.02), glow, x, y, z, rx, 0, rz);
    for (const s of [-1, 1]) put(root, box(0.022, 0.24, 0.02), glow, s * 0.08, 1.3, -0.195, 0, 0, s * 0.4);
    // Burning chest sigil.
    put(root, octa(0.05), glow, 0, 1.25, 0.245, 0, 0, Math.PI / 4);
    put(root, torus(0.088, 0.017, 12), steel, 0, 1.25, 0.24);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      put(root, cone(0.02, 0.075, 4), steel, Math.cos(a) * 0.112, 1.25 + Math.sin(a) * 0.112, 0.24, 0, 0, a + Math.PI);
    }
    // Horned bone pauldrons.
    for (const s of [-1, 1]) {
      const p = put(root, sph(0.13, 8, 5), char, s * 0.3, 1.45, 0);
      p.scale.set(1.14, 0.74, 1.1);
      put(root, cone(0.06, 0.3, 6), bone, s * 0.35, 1.6, -0.01, 0, 0, s * -0.72);
      put(root, cone(0.042, 0.2, 6), bone, s * 0.27, 1.63, -0.06, -0.25, 0, s * -0.28);
      put(root, box(0.15, 0.075, 0.2), steel, s * 0.33, 1.36, 0, 0, 0, s * -0.24);
      put(root, box(0.024, 0.06, 0.2), ember, s * 0.34, 1.375, 0, 0, 0, s * -0.24);
    }
    // Tattered mantle: layered ragged panels over the back and shoulders.
    put(root, box(0.52, 0.24, 0.04), cloth, 0, 1.36, -0.195, 0.12, 0, 0);
    tail(root, cloth, null, -0.15, 0.93, -0.225, 0.24, 0.72, -0.1, 0.16, 0.04);
    tail(root, cloth, null, 0.14, 1.0, -0.23, 0.22, 0.64, -0.1, -0.14, -0.03);
    tail(root, charDark, null, 0.01, 1.06, -0.25, 0.26, 0.48, -0.12, 0, 0);
    for (const [x, len] of [[-0.2, 0.1], [-0.08, 0.16], [0.05, 0.08], [0.19, 0.14]]) put(root, cone(0.055, len + 0.08, 4), cloth, x, 0.57 - len * 0.3, -0.245, Math.PI, 0.3, 0);
    // Waist tatters around the hips.
    for (const s of [-1, 1]) {
      tail(root, charDark, null, s * 0.13, 0.76, 0.15, 0.14, 0.42, 0.08, s * 0.05, s * -0.04);
      put(root, box(0.06, 0.48, 0.2), cloth, s * 0.235, 0.76, -0.02, 0, 0, s * 0.1);
    }
    tail(root, charDark, null, 0, 0.7, -0.17, 0.26, 0.5, -0.1, 0, 0);
    // Chain belt with a glowing clasp.
    put(root, cyl(0.252, 0.252, 0.07, 8), charDark, 0, 0.97, 0).scale.z = 0.77;
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.42;
      put(root, torus(0.038, 0.012, 8), steel, Math.sin(a) * 0.2, 0.95, Math.cos(a) * 0.175, 0.7, a, 0);
    }
    put(root, octa(0.045), glow, 0, 0.95, 0.2, 0, 0, Math.PI / 4);
    for (let i = 0; i < 3; i++) put(root, torus(0.034, 0.011, 8, 4), steel, 0.1 + (i % 2 ? 0.02 : -0.01), 0.88 - i * 0.056, 0.185, 0.2, 0, i % 2 ? 0.5 : -0.4);
    // Clawed gauntlets.
    for (const s of [-1, 1]) {
      put(root, cyl(0.066, 0.078, 0.22, 8), char, s * 0.305, 1.06, 0.02, 0, 0, s * 0.08);
      put(root, box(0.06, 0.18, 0.1), steel, s * 0.35, 1.06, 0.03, 0, 0, s * 0.08);
      put(root, cyl(0.03, 0.03, 0.05, 6), ember, s * 0.345, 1.15, 0.03, 0, 0, s * 0.08);
      for (let k = -1; k <= 1; k++) put(root, cone(0.018, 0.15, 4), bone, s * 0.3 + k * 0.025, 0.89, 0.075 + Math.abs(k) * -0.012, Math.PI * 0.92, 0, s * 0.08);
    }
    // Greaves with knee spikes and clawed boots.
    for (const s of [-1, 1]) {
      put(root, cyl(0.078, 0.09, 0.32, 8), char, s * 0.118, 0.3, 0.025);
      put(root, box(0.08, 0.3, 0.05), steel, s * 0.118, 0.3, 0.095);
      put(root, cone(0.038, 0.2, 5), steel, s * 0.132, 0.52, 0.11, 0.7, 0, s * -0.15);
      put(root, box(0.03, 0.2, 0.02), ember, s * 0.118, 0.31, 0.125);
      put(root, box(0.12, 0.085, 0.26), charDark, s * 0.118, 0.045, 0.06);
      for (let k = -1; k <= 1; k++) put(root, cone(0.02, 0.08, 4), bone, s * 0.118 + k * 0.035, 0.045, 0.21, Math.PI / 2, 0, 0);
      put(root, cyl(0.098, 0.09, 0.06, 8), steel, s * 0.118, 0.46, 0.02);
    }
    // High scaled gorget closes the neckline, with a ragged dark collar over it.
    put(root, cyl(0.145, 0.225, 0.15, 10), char, 0, 1.485, 0.008).scale.z = 0.86;
    put(root, openCyl(0.135, 0.195, 0.13, 12, 1.3), lam(lift(c.shirt || '#230c10', 1.45), 'leather', { side: THREE.DoubleSide }), 0, 1.545, 0);
    for (const s of [-1, 1]) {
      put(root, torus(0.145, 0.016, 12, 5), steel, s * 0.075, 1.5, 0.06, 0.25, s * 0.5, 0);
      put(root, cone(0.026, 0.16, 5), bone, s * 0.135, 1.59, -0.01, 0, 0, s * -0.35);
      put(root, cone(0.02, 0.11, 5), ironDark, s * 0.165, 1.55, 0.03, 0, 0, s * -0.5);
    }
    // Rib plates wrapping the sides of the cuirass.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        put(root, box(0.07, 0.045, 0.16), ironDark, s * (0.245 - i * 0.008), 1.31 - i * 0.065, 0.015, 0, 0, s * 0.12);
        put(root, box(0.018, 0.018, 0.1), ember, s * (0.272 - i * 0.008), 1.31 - i * 0.065, 0.03, 0, 0, s * 0.12);
      }
    }
    // Iron chains across the chest with a bone clasp.
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      put(root, torus(0.032, 0.01, 8, 4), steel, -0.18 + t * 0.36, 1.4 - t * 0.24, 0.245 + Math.sin(t * Math.PI) * 0.014, 0.2, t * 1.3, 0.6);
    }
    put(root, sph(0.045, 7, 5), bone, 0.19, 1.395, 0.25).scale.set(0.9, 1.1, 0.8);
    put(root, box(0.05, 0.02, 0.04), ironDark, 0.19, 1.37, 0.262);
    // Rune-etched cloth strips hanging from the mantle and loincloth.
    put(root, box(0.05, 0.56, 0.018), rune, -0.17, 0.95, -0.255, -0.1, 0.16, 0.04);
    put(root, box(0.045, 0.5, 0.018), rune, 0.15, 1.0, -0.26, -0.1, -0.16, -0.03);
    put(root, box(0.16, 0.32, 0.02), rune, 0, 0.62, 0.165, 0.06, 0, 0);
    // Spine horns running down the back.
    for (let i = 0; i < 4; i++) put(root, cone(0.036 - i * 0.004, 0.16 - i * 0.015, 5), bone, 0, 1.4 - i * 0.11, -0.245, -0.5, 0, 0);
    // Skull clasp on the belt with burning eye sockets.
    put(root, sph(0.055, 8, 6), bone, 0.105, 0.965, 0.2).scale.set(0.92, 1.05, 0.72);
    put(root, box(0.06, 0.035, 0.04), bone, 0.105, 0.93, 0.215);
    for (const s of [-1, 1]) {
      put(root, sph(0.013, 5, 4), glow, 0.105 + s * 0.02, 0.972, 0.235);
      put(root, cone(0.016, 0.09, 4), ironDark, 0.105 + s * 0.05, 1.02, 0.2, 0, 0, s * -0.6);
    }
    // Ember rivets along the belt and boots.
    for (let i = -2; i <= 2; i++) put(root, sph(0.012, 5, 4), glow, i * 0.075, 0.99, 0.188);
  },

  /* ---------------- Heavenly: white and gold plate, surcoat, sash, halo ---------------- */
  heavenly(root, c) {
    const white = lam(c.metal || '#f2ead8', 'weave');
    const gold = lam(c.trim || '#ffd76a', 'embroid', { emissive: c.trim || '#ffd76a', ei: 0.45 });
    const goldPlate = lam(c.accent || '#e6c15c', 'metal', { emissive: c.trim || '#ffd76a', ei: 0.3 });
    const cream = lam('#fff8e8', 'quilt');
    const glow = basic(c.trim || '#fff1b8');
    const M = { boot: white, main: white, leather: goldPlate, trim: gold, glowC: c.trim || '#ffd76a' };
    const side = [-1, 1];

    // Gilded breastplate over a white coat.
    put(root, cyl(0.27, 0.24, 0.46, 8), white, 0, 1.2, 0).scale.z = 0.74;
    put(root, box(0.33, 0.3, 0.06), white, 0, 1.29, 0.155);
    put(root, box(0.055, 0.3, 0.07), goldPlate, 0, 1.29, 0.165);
    put(root, cyl(0.276, 0.276, 0.05, 8), gold, 0, 1.01, 0).scale.z = 0.75;
    put(root, cyl(0.284, 0.284, 0.045, 8), gold, 0, 1.42, 0).scale.z = 0.75;
    for (const s of side) put(root, box(0.06, 0.26, 0.05), white, s * 0.15, 1.28, 0.17, -0.08, 0, s * 0.22);
    // Sun emblem on the chest.
    put(root, torus(0.07, 0.016, 14), gold, 0, 1.27, 0.195);
    put(root, cyl(0.05, 0.05, 0.03, 10), glow, 0, 1.27, 0.19, Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      put(root, box(0.018, 0.075, 0.025), gold, Math.sin(a) * 0.115, 1.27 + Math.cos(a) * 0.115, 0.192, 0, 0, -a);
    }
    // Pauldrons: gilded dome, layered plate, gold rim and a small wing.
    for (const s of side) {
      const p = put(root, sph(0.125, 8, 5), white, s * 0.3, 1.45, 0);
      p.scale.set(1.14, 0.72, 1.1);
      put(root, box(0.155, 0.085, 0.21), goldPlate, s * 0.33, 1.37, 0, 0, 0, s * -0.24);
      put(root, box(0.03, 0.035, 0.215), gold, s * 0.4, 1.36, 0, 0, 0, s * -0.24);
      put(root, box(0.035, 0.035, 0.2), glow, s * 0.305, 1.53, 0, 0, 0, s * -0.24);
      put(root, cone(0.04, 0.26, 4), gold, s * 0.35, 1.58, -0.06, -0.35, 0, s * -0.6);
      put(root, cone(0.03, 0.19, 4), gold, s * 0.29, 1.585, -0.1, -0.5, 0, s * -0.26);
    }
    // Tabard: front and back panels with gold trim and a sun on the back.
    put(root, box(0.3, 0.6, 0.032), white, 0, 0.76, 0.172, 0.035, 0, 0);
    put(root, box(0.055, 0.6, 0.04), gold, -0.135, 0.76, 0.174, 0.035, 0, 0);
    put(root, box(0.055, 0.6, 0.04), gold, 0.135, 0.76, 0.174, 0.035, 0, 0);
    put(root, box(0.3, 0.055, 0.04), gold, 0, 0.47, 0.19, 0.035, 0, 0);
    put(root, box(0.3, 0.62, 0.032), white, 0, 0.74, -0.185, -0.06, 0, 0);
    put(root, box(0.055, 0.62, 0.04), gold, -0.135, 0.74, -0.19, -0.06, 0, 0);
    put(root, box(0.055, 0.62, 0.04), gold, 0.135, 0.74, -0.19, -0.06, 0, 0);
    put(root, torus(0.085, 0.016, 14), gold, 0, 1.08, -0.215, 0, 0, 0);
    put(root, cyl(0.045, 0.045, 0.03, 10), glow, 0, 1.08, -0.21, Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      put(root, box(0.02, 0.07, 0.025), gold, Math.sin(a) * 0.128, 1.08 + Math.cos(a) * 0.128, -0.212, 0, 0, -a);
    }
    // Side coat panels.
    for (const s of side) {
      put(root, box(0.05, 0.56, 0.22), white, s * 0.235, 0.76, -0.02, 0, 0, s * 0.08);
      put(root, box(0.03, 0.56, 0.03), gold, s * 0.262, 0.76, 0.075, 0, 0, s * 0.08);
    }
    // Waist sash with hanging ends and tassels.
    put(root, cyl(0.258, 0.258, 0.085, 8), gold, 0, 0.985, 0).scale.z = 0.77;
    put(root, box(0.11, 0.62, 0.035), cream, -0.12, 0.66, 0.185, 0.1, 0.1, 0.05);
    put(root, box(0.11, 0.5, 0.035), cream, 0.13, 0.72, -0.19, -0.1, -0.12, -0.05);
    for (const s of side) {
      put(root, cone(0.028, 0.12, 5), gold, s * 0.13, 0.34, s > 0 ? -0.2 : 0.21);
      put(root, sph(0.022, 5, 4), glow, s * 0.13, 0.4, s > 0 ? -0.2 : 0.21);
    }
    put(root, box(0.11, 0.11, 0.055), goldPlate, 0, 0.985, 0.2);
    put(root, octa(0.045), glow, 0, 0.985, 0.23, 0, 0, Math.PI / 4);
    // Two long light ribbons from the shoulders.
    for (const s of side) {
      put(root, box(0.075, 0.82, 0.022), cream, s * 0.16, 0.92, -0.25, 0.1, 0, s * 0.05);
      put(root, box(0.075, 0.05, 0.026), gold, s * 0.18, 0.53, -0.295, 0.1, 0, s * 0.05);
    }
    // Halo floating above the head.
    put(root, torus(0.21, 0.028, 20), gold, 0, 1.98, 0, Math.PI / 2);
    put(root, torus(0.155, 0.012, 18), glow, 0, 1.98, 0, Math.PI / 2);
    // High collar, bracers, greaves and boots.
    put(root, openCyl(0.15, 0.19, 0.12, 12, 1.5), lam(c.trim || '#ffd76a', 'embroid', { emissive: c.trim || '#ffd76a', ei: 0.45, side: THREE.DoubleSide }), 0, 1.52, -0.01);
    bracers(root, M, { shell: goldPlate, rim: gold, plate: white });
    for (const s of side) {
      put(root, cyl(0.076, 0.086, 0.3, 8), goldPlate, s * 0.115, 0.24, 0.02);
      put(root, box(0.075, 0.28, 0.045), white, s * 0.115, 0.24, 0.095);
      put(root, box(0.03, 0.28, 0.02), gold, s * 0.115, 0.24, 0.122);
      put(root, sph(0.078, 7, 5), gold, s * 0.118, 0.5, 0.085).scale.set(1.0, 1.2, 0.72);
      put(root, torus(0.08, 0.015, 10), gold, s * 0.118, 0.5, 0.01, Math.PI / 2);
    }
    boots(root, M, { cuff: goldPlate, strap: gold });
  },

  /* ---------------- Mastery / Prestige: tailored black-gold coat ---------------- */
  mastery(root, c) {
    const accentC = c.accent || '#e8a743';
    const coat = lam(c.shirt || '#14121b', 'leather');
    const coatDark = lam('#0b0a0f', 'leather');
    const lining = lam(accentC, 'embroid', { emissive: accentC, ei: 0.35 });
    const gold = lam(c.metal || '#d8b25a', 'embroid', { emissive: c.metal || '#d8b25a', ei: 0.35 });
    const goldPlate = lam(c.metal || '#d8b25a', 'metal', { emissive: c.metal || '#d8b25a', ei: 0.25 });
    const shirt = lam('#efe7d6', 'weave');
    const glow = basic(accentC);
    const M = { boot: coatDark, main: coat, leather: coatDark, trim: gold, glowC: accentC };
    const side = [-1, 1];

    // Tailored coat torso with gold piping.
    put(root, cyl(0.272, 0.236, 0.5, 8), coat, 0, 1.19, 0).scale.z = 0.74;
    for (const s of side) {
      put(root, box(0.12, 0.34, 0.032), coatDark, s * 0.07, 1.29, 0.168, -0.06, 0, s * 0.3);
      put(root, box(0.026, 0.34, 0.036), gold, s * 0.134, 1.29, 0.172, -0.06, 0, s * 0.3);
    }
    put(root, box(0.028, 0.46, 0.04), gold, 0, 1.2, 0.2, 0, 0, 0);
    for (let i = 0; i < 5; i++) put(root, sph(0.017, 6, 4), goldPlate, 0.052, 1.06 + i * 0.075, 0.2);
    // High collar with gold rim and cravat.
    put(root, openCyl(0.165, 0.205, 0.19, 12, 1.2), lam(c.shirt || '#14121b', 'leather', { side: THREE.DoubleSide }), 0, 1.55, -0.005);
    put(root, openCyl(0.171, 0.175, 0.028, 12, 1.25), lam(c.metal || '#d8b25a', 'embroid', { emissive: c.metal || '#d8b25a', ei: 0.35, side: THREE.DoubleSide }), 0, 1.64, -0.005);
    put(root, box(0.1, 0.13, 0.04), shirt, 0, 1.43, 0.17, 0.25, 0, 0);
    put(root, box(0.07, 0.09, 0.04), shirt, 0, 1.39, 0.185, 0.3, 0, 0);
    put(root, sph(0.026, 6, 4), goldPlate, 0, 1.47, 0.19);
    // Epaulettes with tassels.
    for (const s of side) {
      put(root, box(0.17, 0.05, 0.16), goldPlate, s * 0.3, 1.475, 0, 0, 0, s * -0.16);
      put(root, torus(0.075, 0.016, 12), gold, s * 0.375, 1.46, 0, 0, Math.PI / 2, 0);
      for (let k = -1; k <= 1; k++) put(root, cone(0.018, 0.1, 5), gold, s * 0.4, 1.39, k * 0.05);
      put(root, sph(0.022, 5, 4), glow, s * 0.4, 1.45, 0);
    }
    // Medal chain and star.
    for (const s of side) put(root, torus(0.03, 0.01, 8), gold, s * 0.075, 1.33, 0.2, 0.3, 0, s * 0.5);
    put(root, octa(0.05), glow, 0, 1.31, 0.21, 0, 0, Math.PI / 4);
    put(root, torus(0.07, 0.014, 12), gold, 0, 1.31, 0.2);
    // Long coat skirt: front panels, side panels and split back tails with accent lining.
    for (const s of side) {
      tail(root, coat, lining, s * 0.145, 0.6, 0.155, 0.16, 0.74, 0.055, s * 0.06, s * -0.05, 0.05);
      put(root, box(0.028, 0.74, 0.036), gold, s * 0.215, 0.6, 0.168, 0.055, s * 0.06, s * -0.05);
      put(root, box(0.05, 0.7, 0.25), coatDark, s * 0.25, 0.62, -0.02, 0, 0, s * 0.11);
      tail(root, coat, lining, s * 0.115, 0.59, -0.185, 0.23, 0.76, -0.12, s * -0.11, 0, 0.055);
      put(root, box(0.23, 0.04, 0.04), gold, s * 0.125, 0.205, -0.268, -0.12, s * -0.11, 0);
    }
    // Half-cape over the left shoulder with gold hem and clasp.
    put(root, box(0.36, 0.66, 0.034), coatDark, -0.11, 1.09, -0.215, 0.1, 0, 0.07);
    put(root, box(0.36, 0.05, 0.04), gold, -0.14, 0.77, -0.252, 0.1, 0, 0.07);
    put(root, box(0.04, 0.66, 0.04), gold, 0.062, 1.09, -0.225, 0.1, 0, 0.07);
    put(root, torus(0.04, 0.013, 10), gold, -0.26, 1.44, -0.12, 0, 0.5, 0);
    // Belt, gold buckle with accent stone, pouches and watch chain.
    put(root, cyl(0.25, 0.25, 0.07, 8), coatDark, 0, 0.97, 0).scale.z = 0.76;
    put(root, box(0.1, 0.095, 0.035), goldPlate, 0, 0.97, 0.2);
    put(root, box(0.05, 0.05, 0.045), glow, 0, 0.97, 0.207, 0, 0, Math.PI / 4);
    pouch(root, coatDark, coat, gold, -0.205, 0.93, 0.085, -0.62, 0.9);
    pouch(root, coatDark, coat, gold, 0.215, 0.93, 0.055, 0.72, 0.85);
    for (let i = 0; i < 4; i++) put(root, torus(0.028, 0.009, 8, 4), gold, 0.14 + Math.sin(i * 1.3) * 0.03, 0.9 - i * 0.025, 0.18, 0.2, 0, i % 2 ? 0.5 : -0.5);
    // Personal sigil on the back.
    put(root, octa(0.06), glow, 0, 1.24, -0.21, 0, 0, Math.PI / 4);
    put(root, torus(0.085, 0.016, 12), gold, 0, 1.24, -0.2);
    // Cuffs, boots.
    bracers(root, M, { shell: coatDark, rim: gold, plate: goldPlate });
    boots(root, M, { cuff: goldPlate, strap: gold, buckle: gold });
  }
};

/* ============================== public API ============================== */

/**
 * Build and attach the garment layer for a character cosmetic.
 * Returns the new root group, or null when nothing was added.
 */
export function applyAttire(mesh, charId, cos, opts = {}) {
  if (!mesh || !cos) return null;
  const overlay = cos.overlay || cos.theme;
  const builder = OUTFITS[overlay] || (overlay === 'prestige' ? OUTFITS.mastery : null);
  if (!builder) return null;
  const c = cos.colors || {};
  const body = measureBody(mesh);
  const root = new THREE.Group();
  root.name = `attire:${overlay}`;
  root.userData.cosmeticPart = true;
  // Attach the clothes to the animated rig (not the outer group) so they fall,
  // crouch and lie down with the body. The floor ring stays on the outer group.
  const parent = opts.rig && opts.rig !== mesh ? opts.rig : mesh;
  root.scale.set(
    clampN(body.w / 0.66, 0.86, 1.26),
    clampN(body.h / 1.76, 0.86, 1.14),
    clampN(body.d / 0.4, 0.86, 1.3)
  );
  parent.add(root);
  try {
    builder(root, c, charId, opts);
    mergeParts(root);
  } catch (err) {
    removeAttire(root);
    root.parent?.remove(root);
    return null;
  }
  return root;
}

/* ========================= structure skins (turret / bed) ========================= */

/** Bounding box of a turret head in the head's own local space. */
function localBox(root) {
  root.updateWorldMatrix(true, true);
  const box3 = new THREE.Box3();
  const tmp = new THREE.Box3();
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m4 = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh || o.userData?.cosmeticPart || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    tmp.copy(o.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
    box3.union(tmp);
  });
  return box3;
}

/**
 * Real covring / armor pieces for turret and bed skins.
 * Turret pieces that belong to the gun are attached to the turning head.
 */
export function applyStructureAttire(struct, cos) {
  const group = struct?.group;
  if (!group || !cos) return null;
  const overlay = cos.overlay || cos.theme;
  const c = cos.colors || {};
  const metalC = c.metal || '#1b1b22';
  const trimC = c.trim || '#ffd76a';
  const glowC = c.glow || trimC;
  const isBed = struct.kind === 'bed';
  const root = new THREE.Group();
  root.name = `attire:${isBed ? 'bed' : 'turret'}:${overlay}`;
  root.userData.cosmeticPart = true;

  const cloth = lam(c.shirt || '#2a2430', 'weave');
  const padded = lam(c.shirt || '#2a2430', 'quilt');
  const plate = lam(metalC, 'metal');
  const trim = lam(trimC, 'embroid', { emissive: trimC, ei: 0.4 });
  const gold = lam(trimC, 'metal', { emissive: trimC, ei: 0.35 });
  const glowM = basic(glowC, 0.62, THREE.DoubleSide);
  const cream = lam('#efe7d6', 'weave');
  const fur = lam('#8a8580', 'fur');
  // Extra themed surfaces: camo cloth, ribstop webbing, rune iron, lamellar hide.
  const camo = lam(lift(c.shirt || '#3b4a3a', 1.15), 'camo');
  const net = lam('#3a4638', 'ripstop');
  const darkRip = lam('#2c362c', 'ripstop');
  const web = lam('#242b24', 'ripstop');
  const khaki = lam('#8f8560', 'ripstop');
  // Tactical skins use olive webbing instead of the bright theme trim on big parts.
  const softTrim = overlay === 'tactical' ? khaki : trim;
  const sideMat = overlay === 'tactical' ? darkRip : padded;
  const hide = lam('#4a2b2d', 'leather');
  const rune = lam(lift(metalC, 1.45), 'rune', { emissive: glowC, ei: 0.95 });
  const scaleM = lam(lift(metalC, 1.5), 'scale');

  if (isBed) {
    group.add(root);
    const topY = group.userData?.extras?.bedTop?.y ?? 0.62;
    const W = 1.4, D = 2.0;
    // Blanket, runner, folded blanket at the foot and a pillow on the head end (+Z).
    put(root, box(W * 0.74, 0.055, D * 0.6), padded, 0, topY + 0.025, -D * 0.12);
    put(root, box(W * 0.76, 0.062, D * 0.16), softTrim, 0, topY + 0.026, -D * 0.2);
    put(root, box(W * 0.66, 0.085, D * 0.13), cloth, 0, topY + 0.07, -D * 0.4);
    put(root, box(W * 0.68, 0.03, D * 0.02), softTrim, 0, topY + 0.08, -D * 0.335);
    const pil = put(root, box(W * 0.56, 0.1, D * 0.18), cream, 0, topY + 0.07, D * 0.32);
    pil.scale.set(1, 1, 1);
    put(root, box(W * 0.3, 0.055, D * 0.11), softTrim, 0, topY + 0.125, D * 0.31);
    // Ground ring in the skin light.
    put(root, torus(0.92, 0.035, 22), glowM, 0, 0.04, 0, Math.PI / 2);
    // Theme extras.
    if (overlay === 'gothic') {
      // Crimson drape over the footboard and iron finials on the headboard.
      put(root, box(W * 0.86, 0.3, 0.04), lam('#5a1018', 'weave'), 0, topY - 0.06, -D * 0.485);
      for (let i = -3; i <= 3; i++) put(root, cone(0.05, 0.12, 4), lam('#5a1018', 'weave'), i * 0.17, topY - 0.25, -D * 0.49, Math.PI, 0, 0);
      for (const s of [-1, 1]) {
        put(root, cone(0.055, 0.34, 5), plate, s * W * 0.44, topY + 0.42, D * 0.47);
        put(root, torus(0.05, 0.016, 10), trim, s * W * 0.44, topY + 0.2, D * 0.47, Math.PI / 2);
      }
    } else if (overlay === 'tactical') {
      // Camo blanket cover, webbing straps, buckles, ammo tins and a canteen.
      put(root, box(W * 0.66, 0.018, D * 0.5), camo, 0, topY + 0.06, -D * 0.12);
      for (const s of [-1, 1]) {
        put(root, box(0.055, 0.07, D * 0.6), darkRip, s * W * 0.18, topY + 0.03, -D * 0.12);
        put(root, box(0.08, 0.08, 0.05), gold, s * W * 0.18, topY + 0.035, -D * 0.34);
        put(root, box(0.07, 0.08, 0.05), plate, s * W * 0.18, topY + 0.045, D * 0.02);
      }
      // Olive webbing straps and a khaki bedroll replace the bright trim bands.
      put(root, box(0.34, 0.025, 0.09), khaki, 0, topY + 0.075, -D * 0.3);
      put(root, box(0.34, 0.025, 0.09), khaki, 0, topY + 0.075, D * 0.1);
      put(root, cyl(0.085, 0.085, 0.24, 10), khaki, W * 0.34, topY + 0.12, D * 0.05, Math.PI / 2);
      put(root, cyl(0.03, 0.03, 0.05, 8), plate, W * 0.34, topY + 0.12, D * 0.17, Math.PI / 2);
      put(root, box(0.36, 0.1, 0.028), plate, -W * 0.32, topY + 0.6, D * 0.49);
      // Two olive ammo tins beside the pillow and a rolled camo net at the foot.
      for (const s of [-1, 1]) {
        put(root, box(0.17, 0.13, 0.1), darkRip, s * W * 0.38, topY + 0.09, D * 0.12);
        put(root, box(0.18, 0.03, 0.11), gold, s * W * 0.38, topY + 0.16, D * 0.12);
        put(root, box(0.03, 0.05, 0.12), plate, s * W * 0.38, topY + 0.12, D * 0.12);
      }
      put(root, cyl(0.08, 0.08, W * 0.8, 10), net, 0, topY + 0.14, -D * 0.42, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) put(root, torus(0.084, 0.015, 10), darkRip, s * W * 0.22, topY + 0.14, -D * 0.42, 0, Math.PI / 2, 0);
    } else if (overlay === 'demonic') {
      // Hidden-pelt bed: scale hide, burning horns, chains, a skull and rune iron.
      put(root, box(W * 0.68, 0.02, D * 0.5), scaleM, 0, topY + 0.062, -D * 0.12);
      for (const s of [-1, 1]) {
        horn(root, hide, basic(glowC), s * W * 0.36, topY + 0.45, D * 0.47, -0.2, 0, s * -0.5, 0.075, 0.5, 6, 0.035, 0.16);
        horn(root, hide, basic(glowC), s * W * 0.26, topY + 0.36, D * 0.48, -0.15, 0, s * -0.35, 0.05, 0.3, 5, 0.028, 0.1);
      }
      // Skull trophy on the headboard with burning eyes.
      put(root, sph(0.1, 8, 6), lam('#c9b89c', 'fur'), 0, topY + 0.3, D * 0.5).scale.set(0.9, 1.05, 0.72);
      put(root, box(0.11, 0.055, 0.07), lam('#c9b89c', 'fur'), 0, topY + 0.24, D * 0.515);
      for (const s of [-1, 1]) put(root, sph(0.02, 5, 4), basic(glowC), s * 0.034, topY + 0.31, D * 0.565);
      put(root, torus(0.13, 0.02, 12), gold, 0, topY + 0.22, D * 0.49);
      // Hanging chains and rune band along the footboard.
      for (let i = -3; i <= 3; i++) put(root, torus(0.035, 0.011, 8, 4), plate, i * 0.14, topY - 0.02, -D * 0.485, 0.4, 0, 0.4);
      put(root, box(W * 0.8, 0.05, 0.07), rune, 0, topY - 0.14, -D * 0.49);
      put(root, box(W * 0.8, 0.04, 0.065), basic(glowC), 0, topY - 0.075, -D * 0.49);
      for (let i = -2; i <= 2; i++) put(root, cone(0.03, 0.1, 4), hide, i * 0.2, topY - 0.2, -D * 0.49, Math.PI, 0, 0);
    } else if (overlay === 'heavenly') {
      // Radiant disc above the headboard and gold ribbons on the footboard.
      const halo = put(root, torus(0.24, 0.032, 22), gold, 0, topY + 0.86, D * 0.42, Math.PI / 2);
      halo.userData.cosmeticPart = true;
      put(root, octa(0.075), basic(glowC), 0, topY + 0.86, D * 0.42, 0, 0, Math.PI / 4);
      for (const s of [-1, 1]) {
        put(root, box(0.07, 0.5, 0.03), cream, s * W * 0.36, topY - 0.2, -D * 0.48, 0.1, 0, s * 0.08);
        put(root, cone(0.035, 0.2, 5), gold, s * W * 0.44, topY + 0.28, D * 0.47, -0.3, 0, s * -0.5);
      }
    } else {
      // Mastery / prestige: velvet canopy edge, gold crest and tassels.
      put(root, box(W * 0.9, 0.11, 0.09), trim, 0, topY + 0.52, D * 0.48);
      put(root, octa(0.11), basic(glowC), 0, topY + 0.74, D * 0.47, 0, 0, Math.PI / 4);
      put(root, torus(0.15, 0.022, 14), gold, 0, topY + 0.74, D * 0.47);
      for (const s of [-1, 1]) {
        put(root, cone(0.035, 0.2, 5), trim, s * W * 0.4, topY + 0.42, D * 0.48);
        put(root, sph(0.03, 6, 4), basic(glowC), s * W * 0.4, topY + 0.33, D * 0.48);
      }
      for (let i = -2; i <= 2; i++) put(root, cone(0.035, 0.16, 5), trim, i * 0.26, topY - 0.02, -D * 0.49, Math.PI, 0, 0);
      put(root, box(W * 0.82, 0.04, 0.06), trim, 0, topY - 0.12, -D * 0.49);
    }
    mergeParts(root);
    return root;
  }

  /* -------- Turrets: plinth on the ground, armor and crest on the turning head -------- */
  group.add(root);
  // Ground plinth: glow ring, bolted anchors and a themed trim ring.
  put(root, torus(0.66, 0.04, 22), glowM, 0, 0.045, 0, Math.PI / 2);
  put(root, torus(0.5, 0.03, 20), trim, 0, 0.13, 0, Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    put(root, cyl(0.06, 0.075, 0.07, 6), plate, Math.cos(a) * 0.55, 0.045, Math.sin(a) * 0.55);
    put(root, cyl(0.03, 0.03, 0.03, 6), gold, Math.cos(a) * 0.55, 0.09, Math.sin(a) * 0.55);
  }
  // Side skirt plates around the pedestal.
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    put(root, box(0.3, 0.16, 0.045), sideMat, Math.sin(a) * 0.43, 0.24, Math.cos(a) * 0.43, 0, a, 0);
    put(root, box(0.3, 0.045, 0.06), softTrim, Math.sin(a) * 0.435, 0.31, Math.cos(a) * 0.435, 0, a, 0);
  }
  // Themed plinth dressing: camo netting and ammo tins for Tactical, spikes and rune bands for Demonic.
  if (overlay === 'tactical') {
    put(root, box(0.34, 0.022, 0.34), camo, 0.1, 0.3, 0.36, 0.2, 0.3, 0.05);
    put(root, box(0.3, 0.022, 0.3), net, -0.26, 0.31, -0.3, -0.18, -0.4, 0.04);
    for (const s of [-1, 1]) {
      put(root, box(0.18, 0.14, 0.11), darkRip, s * 0.42, 0.15, 0.1, 0, s * 0.5, 0);
      put(root, box(0.19, 0.03, 0.12), trim, s * 0.42, 0.225, 0.1, 0, s * 0.5, 0);
      put(root, cyl(0.024, 0.024, 0.04, 6), gold, s * 0.42, 0.17, 0.16, Math.PI / 2, s * 0.5, 0);
    }
    for (let i = -2; i <= 2; i++) put(root, box(0.05, 0.022, 0.022), web, i * 0.11, 0.335, -0.36, 0.25, 0, 0);
  } else if (overlay === 'demonic') {
    put(root, torus(0.56, 0.022, 22), rune, 0, 0.17, 0, Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8;
      put(root, cone(0.05, 0.22, 5), hide, Math.cos(a) * 0.5, 0.16, Math.sin(a) * 0.5, 0, 0, 0).rotation.set(Math.cos(a) * -0.6, 0, Math.sin(a) * 0.6);
      put(root, sph(0.02, 5, 4), basic(glowC), Math.cos(a) * 0.56, 0.1, Math.sin(a) * 0.56);
    }
    for (let i = -2; i <= 2; i++) put(root, torus(0.04, 0.012, 8, 4), plate, -0.3, 0.12, i * 0.2, 0.3, 0.4, 0.2);
  }
  // Armor on the rotating head so it turns with the gun.
  const head = group.userData?.extras?.head || struct.extras?.head || struct.head || null;
  mergeParts(root);
  const target = head || root;
  const hroot = new THREE.Group();
  hroot.userData.cosmeticPart = true;
  target.add(hroot);
  const hb = localBox(target);
  const has = !hb.isEmpty();
  const cx = has ? (hb.min.x + hb.max.x) / 2 : 0;
  const cz = has ? (hb.min.z + hb.max.z) / 2 : 0;
  const minY = has ? hb.min.y : 0.3;
  const maxY = has ? hb.max.y : 1.4;
  const w = has ? (hb.max.x - hb.min.x) : 1.1;
  const d = has ? (hb.max.z - hb.min.z) : 1.2;
  const midY = (minY + maxY) / 2;
  const addH = (geo, material, x, y, z, rx = 0, ry = 0, rz = 0) => put(hroot, geo, material, x, y, z, rx, ry, rz);

  // Shared side armor plates and bolts.
  for (const s of [-1, 1]) {
    addH(box(0.045, (maxY - minY) * 0.34, d * 0.42), sideMat, cx + s * (w / 2 + 0.02), midY, cz - d * 0.04);
    addH(box(0.06, 0.05, d * 0.44), softTrim, cx + s * (w / 2 + 0.02), midY + (maxY - minY) * 0.17, cz - d * 0.04);
    addH(box(0.06, 0.05, d * 0.44), softTrim, cx + s * (w / 2 + 0.02), midY - (maxY - minY) * 0.17, cz - d * 0.04);
    addH(cyl(0.035, 0.035, 0.03, 6), gold, cx + s * (w / 2 + 0.045), midY, cz + d * 0.1, 0, 0, Math.PI / 2);
  }
  if (overlay === 'gothic') {
    for (const s of [-1, 1]) {
      addH(cone(0.07, 0.42, 5), plate, cx + s * w * 0.28, maxY + 0.2, cz - d * 0.05, 0, 0, s * -0.38);
      addH(cone(0.035, 0.2, 5), trim, cx + s * w * 0.4, maxY + 0.12, cz - d * 0.05, 0, 0, s * -0.7);
    }
    addH(box(0.07, 0.26, d * 0.5), plate, cx, maxY + 0.1, cz - d * 0.05);
    addH(box(0.03, 0.2, d * 0.36), glowM, cx, maxY + 0.11, cz - d * 0.05);
    addH(box(0.09, 0.09, 0.04), basic(glowC), cx, maxY - 0.12, cz + d * 0.5 + 0.02);
  } else if (overlay === 'tactical') {
    // Camo netting drape over the gun, ribstop cover, range finder, ammo tins and whip antenna.
    addH(box(w * 0.78, 0.05, d * 0.58), camo, cx, maxY + 0.035, cz - d * 0.05);
    addH(box(w * 0.74, 0.03, 0.07), darkRip, cx, maxY + 0.065, cz + d * 0.16);
    for (const s of [-1, 1]) {
      addH(box(w * 0.3, 0.018, d * 0.5), net, cx + s * w * 0.22, maxY + 0.08, cz - d * 0.05);
      addH(box(0.16, 0.12, 0.1), darkRip, cx + s * w * 0.42, midY - 0.02, cz - d * 0.26);
      addH(box(0.17, 0.03, 0.11), trim, cx + s * w * 0.42, midY + 0.045, cz - d * 0.26);
      addH(cyl(0.022, 0.022, 0.04, 6), gold, cx + s * w * 0.42, midY, cz - d * 0.3, Math.PI / 2);
    }
    addH(cyl(0.012, 0.012, 0.6, 6), plate, cx + w * 0.3, maxY + 0.32, cz - d * 0.3);
    addH(sph(0.022, 5, 4), basic(glowC), cx + w * 0.3, maxY + 0.63, cz - d * 0.3);
    addH(box(0.22, 0.14, 0.1), padded, cx - w * 0.25, midY + 0.05, cz - d * 0.48);
    addH(box(0.23, 0.04, 0.11), trim, cx - w * 0.25, midY + 0.09, cz - d * 0.48);
    addH(box(0.15, 0.06, 0.05), plate, cx - w * 0.25, midY - 0.03, cz - d * 0.48);
    addH(box(0.12, 0.012, 0.012), lam('#b8b09a', 'weave'), cx, midY + 0.06, cz + d * 0.47);
  } else if (overlay === 'demonic') {
    // Scale-plate cowl, layered horns, a skull on the gun face, chains and rune iron bands.
    addH(box(w * 0.7, 0.06, d * 0.56), scaleM, cx, maxY + 0.03, cz - d * 0.04);
    for (const s of [-1, 1]) {
      horn(hroot, hide, basic(glowC), cx + s * w * 0.3, maxY + 0.26, cz - d * 0.05, -0.1, 0, s * -0.52, 0.09, 0.56, 6, 0.04, 0.2);
      addH(cone(0.055, 0.32, 6), hide, cx + s * w * 0.4, maxY + 0.14, cz + d * 0.1, 0.15, 0, s * -0.78);
      for (let i = 0; i < 4; i++) addH(torus(0.036, 0.012, 8, 4), plate, cx + s * w * 0.34, midY - 0.12 + i * 0.075, cz + d * 0.42, 0.3, 0, 0.5);
      addH(cone(0.045, 0.2, 5), lam('#c9b89c', 'fur'), cx + s * w * 0.22, maxY + 0.1, cz - d * 0.42, -0.35, 0, s * -0.2);
    }
    // Skull face on the gun with burning eyes and a rune band behind it.
    const skull = lam('#c9b89c', 'fur');
    const skullM = addH(sph(0.085, 8, 6), skull, cx, maxY - 0.11, cz + d * 0.5 + 0.04);
    skullM.scale.set(0.95, 1.05, 0.7);
    addH(box(0.085, 0.05, 0.06), skull, cx, maxY - 0.16, cz + d * 0.5 + 0.055);
    for (const s of [-1, 1]) addH(sph(0.018, 5, 4), basic(glowC), cx + s * 0.03, maxY - 0.105, cz + d * 0.5 + 0.095);
    addH(box(0.03, 0.16, 0.05), rune, cx, midY, cz + d * 0.5 + 0.025);
    addH(box(w * 0.34, 0.09, 0.025), rune, cx, midY + 0.02, cz + d * 0.5 + 0.02);
    addH(octa(0.065), basic(glowC), cx, maxY + 0.16, cz + d * 0.3, 0, 0, Math.PI / 4);
    addH(torus(0.105, 0.02, 12), gold, cx, maxY + 0.16, cz + d * 0.3);
    addH(box(0.03, 0.16, 0.05), basic(glowC), cx, midY, cz + d * 0.5 + 0.02);
  } else if (overlay === 'heavenly') {
    addH(torus(0.28, 0.032, 22), gold, cx, maxY + 0.3, cz, Math.PI / 2);
    addH(octa(0.08), basic(glowC), cx, maxY + 0.3, cz, 0, 0, Math.PI / 4);
    for (const s of [-1, 1]) {
      addH(cone(0.05, 0.32, 4), gold, cx + s * w * 0.36, maxY + 0.16, cz - d * 0.12, -0.35, 0, s * -0.55);
      addH(cone(0.04, 0.24, 4), cream, cx + s * w * 0.3, maxY + 0.16, cz - d * 0.2, -0.45, 0, s * -0.25);
    }
    addH(box(w * 0.6, 0.045, d * 0.06), trim, cx, maxY + 0.025, cz + d * 0.12);
  } else {
    // Mastery / prestige: gold crest, star core and laurel rails.
    addH(octa(0.13), basic(glowC), cx, maxY + 0.3, cz, 0, 0, Math.PI / 4);
    addH(torus(0.18, 0.024, 16), gold, cx, maxY + 0.3, cz, Math.PI / 2);
    for (const s of [-1, 1]) {
      addH(cone(0.05, 0.26, 5), gold, cx + s * w * 0.34, maxY + 0.12, cz - d * 0.06, 0, 0, s * -0.5);
      addH(box(0.05, 0.04, d * 0.56), gold, cx + s * w * 0.36, maxY - 0.02, cz - d * 0.04);
      addH(sph(0.045, 6, 4), basic(glowC), cx + s * w * 0.36, maxY + 0.03, cz + d * 0.22);
    }
    addH(box(0.09, 0.09, 0.04), basic(glowC), cx, maxY - 0.12, cz + d * 0.5 + 0.02);
  }
  mergeParts(hroot);
  return root;
}
