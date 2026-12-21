/**
 * fetch-gothic-textures.mjs — fetch six additional CC0 PBR texture sets from
 * Poly Haven for the Gothic Expansion map themes (512 px JPGs: color, normal,
 * roughness) and bake the RitualSlate crimson circle overlay.
 * Run: node scripts/fetch-gothic-textures.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT = path.resolve('public/assets/models/materials');
const SETS = [
  ['Hellstone', 'volcanic_rock_tiles'],
  ['AsylumTile', 'dirty_tiles'],
  ['CathedralMosaic', 'old_mosaic_floor'],
  ['HeavenMarble', 'marble_01'],
  ['RitualSlate', 'slate_floor'],
  ['NightmareBrick', 'dark_brick_wall']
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
  await save512(await getJpg(colorUrl), path.join(dir, 'color.jpg'), 80);
  await save512(await getJpg(normalUrl), path.join(dir, 'normal.jpg'), 84);
  if (roughUrl) await save512(await getJpg(roughUrl), path.join(dir, 'roughness.jpg'), 74);
  console.log('saved', id, '<-', ph);
}

// RitualSlate: darken the slate and bake a glowing crimson ritual circle.
{
  const dir = path.join(OUT, 'RitualSlate');
  const base = await sharp(path.join(dir, 'color.jpg')).resize(512, 512).modulate({ brightness: 0.62, saturation: 0.8 }).toBuffer();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <g fill="none" stroke="#b01822" stroke-opacity="0.92">
      <circle cx="256" cy="256" r="190" stroke-width="7"/>
      <circle cx="256" cy="256" r="164" stroke-width="3"/>
      <circle cx="256" cy="256" r="112" stroke-width="5"/>
      <circle cx="256" cy="256" r="72" stroke-width="2.5"/>
      <path d="M256 66 L420 351 L92 351 Z" stroke-width="4"/>
      <path d="M256 446 L92 161 L420 161 Z" stroke-width="4"/>
      <g stroke-width="3" stroke-opacity="0.8">
        <path d="M256 42 v26 M256 444 v26 M42 256 h26 M444 256 h26"/>
        <path d="M105 105 l18 18 M389 105 l-18 18 M105 407 l18 -18 M389 407 l-18 -18"/>
      </g>
    </g>
    <circle cx="256" cy="256" r="190" fill="none" stroke="#ff5a3a" stroke-opacity="0.35" stroke-width="14"/>
  </svg>`;
  await sharp(base).composite([{ input: Buffer.from(svg), blend: 'over' }]).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(dir, 'color.jpg'));
  console.log('baked RitualSlate circle');
}
