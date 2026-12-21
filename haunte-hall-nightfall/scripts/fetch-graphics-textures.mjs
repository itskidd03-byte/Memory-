/**
 * Fetch CC0 PBR texture sets from Poly Haven for the graphics expansion.
 * Each set is saved as 512 px JPGs: color.jpg, normal.jpg, roughness.jpg.
 * Also builds BloodStone from the existing packed stone set.
 * Run: node scripts/fetch-graphics-textures.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT = path.resolve('public/assets/models/materials');
const SETS = [
  ['MarbleBlack', 'marble_01'],
  ['TilesGothic', 'marble_mosaic_tiles'],
  ['StoneCarved', 'stone_wall_05'],
  ['DungeonBrick', 'medieval_blocks_06'],
  ['WoodRotted', 'dark_wooden_planks'],
  ['WoodPanel', 'dark_wood'],
  ['CarpetVelvet', 'velour_velvet'],
  ['MetalGrate', 'metal_grate_rusty'],
  ['PlasterCracked', 'damaged_plaster'],
  ['WallpaperPeeling', 'decrepit_wallpaper']
];

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'HaunteHall-asset-fetch/1.0' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function getJpg(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'HaunteHall-asset-fetch/1.0' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function save512(buf, file, quality = 78) {
  await sharp(buf).resize(512, 512, { fit: 'cover' }).jpeg({ quality, mozjpeg: true }).toFile(file);
}

for (const [id, ph] of SETS) {
  const dir = path.join(OUT, id);
  await fs.mkdir(dir, { recursive: true });
  const files = await getJson(`https://api.polyhaven.com/files/${ph}`);
  const pick = (key) => files?.[key]?.['1k']?.jpg?.url;
  const colorUrl = pick('Diffuse');
  const normalUrl = pick('nor_gl');
  const roughUrl = pick('Rough');
  if (!colorUrl || !normalUrl) throw new Error(`Poly Haven set incomplete: ${ph}`);
  const jobs = [
    [colorUrl, 'color.jpg', 80],
    [normalUrl, 'normal.jpg', 84],
    [roughUrl || pick('arm'), 'roughness.jpg', 74]
  ];
  for (const [url, name, q] of jobs) {
    if (!url) continue;
    await save512(await getJpg(url), path.join(dir, name), q);
  }
  console.log('saved', id, '<-', ph);
}

// BloodStone: packed stone colour with baked crimson stains and spatter.
{
  const src = path.join(OUT, 'PavingStones070');
  const dst = path.join(OUT, 'BloodStone');
  await fs.mkdir(dst, { recursive: true });
  const base = await sharp(path.join(src, 'color.jpg')).resize(512, 512).toBuffer();
  let seed = 1837;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const blobs = [];
  for (let i = 0; i < 26; i++) {
    const x = Math.round(rnd() * 512), y = Math.round(rnd() * 512);
    const rx = 18 + rnd() * 70, ry = 12 + rnd() * 54;
    const op = 0.16 + rnd() * 0.34;
    const rot = Math.round(rnd() * 180);
    blobs.push(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#4a080d" opacity="${op.toFixed(2)}" transform="rotate(${rot} ${x} ${y})"/>`);
    for (let j = 0; j < 5; j++) {
      const dx = x + (rnd() - 0.5) * rx * 3, dy = y + (rnd() - 0.5) * ry * 3, rr = 1 + rnd() * 5;
      blobs.push(`<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="${rr.toFixed(1)}" fill="#5e0d12" opacity="${(0.25 + rnd() * 0.35).toFixed(2)}"/>`);
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = Math.round(rnd() * 512), y = 20 + Math.round(rnd() * 420);
    blobs.push(`<rect x="${x}" y="${y}" width="${(1.4 + rnd() * 3).toFixed(1)}" height="${(30 + rnd() * 95).toFixed(0)}" rx="2" fill="#3d060b" opacity="${(0.2 + rnd() * 0.25).toFixed(2)}"/>`);
  }
  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><defs><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5"/></filter></defs><g filter="url(#b)">${blobs.join('')}</g></svg>`);
  await sharp(base).composite([{ input: overlay }]).modulate({ brightness: 0.9, saturation: 1.04 }).jpeg({ quality: 80, mozjpeg: true }).toFile(path.join(dst, 'color.jpg'));
  await fs.copyFile(path.join(src, 'normal.jpg'), path.join(dst, 'normal.jpg'));
  await fs.copyFile(path.join(src, 'roughness.jpg'), path.join(dst, 'roughness.jpg'));
  console.log('saved BloodStone <- PavingStones070 + baked crimson overlay');
}
