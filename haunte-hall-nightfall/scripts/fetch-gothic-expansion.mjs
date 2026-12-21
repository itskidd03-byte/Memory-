/**
 * fetch-gothic-expansion.mjs — download the free gothic/demonic asset packs
 * used by the Gothic Expansion. Every file is a direct GLB from the source CDN.
 *
 * Sources:
 *  - 3DAssets.dev packs (CC0 1.0 Universal, no credit required):
 *      Hollowwick Halloween (69), Vampire Crypt and Gothic Cathedral (127),
 *      Dungeon Room Builder (80)
 *  - Vinish.Dev character packs (CC BY 4.0, credit "vinish.dev" required):
 *      Ghosts and Demons (12), Monsters (6 of 12), Vampires and Werewolves (8 of 10)
 *
 * Output:
 *  - public/assets/models/expansion/<pack>/<id>.glb
 *  - public/assets/ui/gothic-thumbs/<id>.jpg
 *  - public/assets/models/expansion/manifest.json
 *  - src/data/gothicAssets.js  (bundled metadata for the Asset Library)
 *
 * Run: node scripts/fetch-gothic-expansion.mjs [--force]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const MODEL_OUT = path.join(ROOT, 'public/assets/models/expansion');
const THUMB_OUT = path.join(ROOT, 'public/assets/ui/gothic-thumbs');
const MANIFEST = path.join(MODEL_OUT, 'manifest.json');
const DATA_JS = path.join(ROOT, 'src/data/gothicAssets.js');
const FORCE = process.argv.includes('--force');
const UA = { 'User-Agent': 'HaunteHall-gothic-fetch/1.0' };

const PACKS_3D = [
  { slug: 'hollowwick-halloween', prefix: 'hw', name: 'Hollowwick Halloween', license: 'CC0 1.0 Universal', credit: '3DAssets.dev', creditUrl: 'https://3dassets.dev/packs/hollowwick-halloween' },
  { slug: 'vampire-crypt-and-gothic-cathedral', prefix: 'vc', name: 'Vampire Crypt & Gothic Cathedral', license: 'CC0 1.0 Universal', credit: '3DAssets.dev', creditUrl: 'https://3dassets.dev/packs/vampire-crypt-and-gothic-cathedral' },
  { slug: 'dungeon-room-builder', prefix: 'drb', name: 'Dungeon Room Builder', license: 'CC0 1.0 Universal', credit: '3DAssets.dev', creditUrl: 'https://3dassets.dev/packs/dungeon-room-builder' }
];

const CATEGORY_MAP = {
  characters: 'Characters', props: 'Props', buildings: 'Architecture', environments: 'Scenes',
  animals: 'Creatures', nature: 'Nature', food: 'Props', vehicles: 'Props', 'roads-infrastructure': 'Architecture'
};

const VINISH = [
  {
    pack: 'vd-ghosts', packName: 'Ghosts & Demons (Vinish.Dev)', folder: 'vinish-ghosts', category: 'Characters',
    urlBase: 'https://vinish-models.pages.dev/ghosts-and-demons/',
    creditUrl: 'https://vinish.dev/free-3d-models/ghosts-and-demons', animations: ['Idle', 'Walk', 'Run'],
    models: [
      ['ghost-knight', 'Ghost Knight', 22268, 1.70, 1.89, 'Rigged ghost knight in plate armour with a long beard, torn cape and glowing sword.'],
      ['ghost-lady', 'Ghost Lady', 17652, 1.10, 1.69, 'Rigged ghost lady with long white hair, ragged white gown and a candle.'],
      ['ghost-pirate-captain', 'Ghost Pirate Captain', 18356, 1.30, 1.90, 'Rigged sea-green ghost captain with wide hat, torn coat and sword.'],
      ['chained-ghost', 'Chained Ghost', 20016, 1.50, 1.77, 'Rigged pale green ghost in torn rags with iron cuffs and hanging chains.'],
      ['hooded-spectre', 'Hooded Spectre', 17228, 1.30, 2.19, 'Rigged hooded spectre in a long torn robe with violet eyes and crystal staff.'],
      ['ghost-butler', 'Ghost Butler', 15648, 0.90, 1.78, 'Rigged glowing butler in dark tailcoat with a green-flame lantern.'],
      ['crimson-demon', 'Crimson Demon', 14268, 0.80, 2.10, 'Rigged red-skinned demon with black horns, claws and pointed tail.'],
      ['shadow-demon', 'Shadow Demon', 17080, 1.00, 2.16, 'Rigged near-black demon with swept horns, violet eyes and smoky robe.'],
      ['lava-demon', 'Lava Demon', 14364, 0.80, 2.19, 'Rigged rock-skinned demon with glowing lava cracks and thick horns.'],
      ['bat-winged-fiend', 'Bat Winged Fiend', 15732, 1.00, 2.26, 'Rigged grey-purple fiend with ram horns, red eyes and large bat wings.'],
      ['demon-warlord', 'Demon Warlord', 21460, 1.50, 2.30, 'Rigged demon warlord in dark plate armour with torn crimson cape and great axe.'],
      ['fire-imp', 'Fire Imp', 15280, 1.00, 1.29, 'Rigged small orange imp with horns, wings, tail and a flame in its hand.']
    ]
  },
  {
    pack: 'vd-monsters', packName: 'Monsters (Vinish.Dev)', folder: 'vinish-monsters', category: 'Characters',
    urlBase: 'https://vinish-models.pages.dev/monsters/',
    creditUrl: 'https://vinish.dev/free-3d-models/monsters', animations: ['Idle', 'Walk', 'Run', 'Attack', 'Roar', 'Die'],
    models: [
      ['horned-demon', 'Horned Demon', 60465, 2.60, 2.37, 'Rigged horned demon with six clips: idle, walk, run, attack, roar and die.'],
      ['stone-golem', 'Stone Golem', 64092, 3.30, 2.33, 'Rigged stone golem with six clips: idle, walk, run, attack, roar and die.'],
      ['blind-stalker', 'Blind Stalker', 53172, 2.20, 1.75, 'Rigged blind stalker with six clips: idle, walk, run, attack, roar and die.'],
      ['gargoyle', 'Gargoyle', 62052, 2.70, 2.29, 'Rigged winged gargoyle with six clips: idle, walk, run, attack, roar and die.'],
      ['antler-wraith', 'Antler Wraith', 79347, 3.90, 2.65, 'Rigged antlered wraith with six clips: idle, walk, run, attack, roar and die.'],
      ['lava-brute', 'Lava Brute', 61724, 2.60, 2.12, 'Rigged lava brute with six clips: idle, walk, run, attack, roar and die.']
    ]
  },
  {
    pack: 'vd-vampires', packName: 'Vampires & Werewolves (Vinish.Dev)', folder: 'vinish-vampires', category: 'Characters',
    urlBase: 'https://vinish-models.pages.dev/vampires-and-werewolves/',
    creditUrl: 'https://vinish.dev/free-3d-models/vampires-and-werewolves', animations: ['Idle', 'Walk', 'Run'],
    models: [
      ['vampire-lord', 'Vampire Lord', 18368, 1.20, 1.86, 'Rigged vampire lord in a dark cape with idle, walk and run clips.'],
      ['vampire-countess', 'Vampire Countess', 18816, 1.30, 1.73, 'Rigged vampire countess in a long gown with idle, walk and run clips.'],
      ['vampire-knight', 'Vampire Knight', 21532, 1.50, 1.91, 'Rigged vampire knight in armour with idle, walk and run clips.'],
      ['vampire-maiden', 'Vampire Maiden', 17688, 1.10, 1.67, 'Rigged vampire maiden in a pale dress with idle, walk and run clips.'],
      ['vampire-servant', 'Vampire Servant', 18452, 1.20, 1.70, 'Rigged vampire servant in a dark waistcoat with idle, walk and run clips.'],
      ['vampire-hunter', 'Vampire Hunter', 18132, 1.30, 1.88, 'Rigged vampire hunter in a long coat with idle, walk and run clips.'],
      ['alpha-werewolf', 'Alpha Werewolf', 18452, 1.50, 2.23, 'Rigged alpha werewolf with idle, walk and run clips.'],
      ['grey-werewolf', 'Grey Werewolf', 16884, 1.30, 2.08, 'Rigged grey werewolf with idle, walk and run clips.']
    ]
  }
];

const THUMB_SKIP = new Set(['hw-hollowwick-witch-workshop', 'hw-hollowwick-harvest-display', 'hw-hollowwick-moon-cemetery', 'hw-hollowwick-familiar-parlour', 'hw-hollowwick-fenced-burial-plot']);
const SCENE_SKIP = new Set();

async function fetchBuffer(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (i === tries - 1) throw err;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  return null;
}

async function exists(file) {
  try { const st = await fs.stat(file); return st.size > 200; } catch { return false; }
}

async function saveFile(file, buf) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, buf);
}

async function saveThumb(id, url) {
  const dst = path.join(THUMB_OUT, `${id}.jpg`);
  if (!FORCE && await exists(dst)) return true;
  try {
    const buf = await fetchBuffer(url, 2);
    await sharp(buf).resize(256, 256, { fit: 'cover' }).flatten({ background: '#120a12' }).jpeg({ quality: 78, mozjpeg: true }).toFile(dst);
    return true;
  } catch (err) {
    console.warn('thumb failed', id, err.message);
    return false;
  }
}

async function runPool(items, limit, worker) {
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      await worker(items[i], i);
    }
  });
  await Promise.all(runners);
}

async function main() {
  await fs.mkdir(MODEL_OUT, { recursive: true });
  await fs.mkdir(THUMB_OUT, { recursive: true });
  const assets = [];
  const packs = [];
  const jobs = [];
  const failed = [];

  // 3DAssets.dev packs.
  for (const pack of PACKS_3D) {
    const res = await fetch(`https://3dassets.dev/api/v1/packs/${pack.slug}`, { headers: UA });
    if (!res.ok) throw new Error(`pack ${pack.slug}: ${res.status}`);
    const data = (await res.json()).data;
    packs.push({ id: pack.prefix, name: pack.name, count: data.assets.length, license: pack.license, credit: pack.credit, creditUrl: pack.creditUrl, source: data.url });
    for (const a of data.assets) {
      const base = a.slug.slice(pack.slug.length + 1).replace(/-[0-9a-f]{8}$/, '');
      const id = `${pack.prefix}-${base}`;
      if (SCENE_SKIP.has(id)) continue;
      const catSlug = a.category?.slug || a.category?.name || '';
      const name = a.title.replace(/\s*\([^)]*\)\s*$/, '');
      const entry = {
        id, key: `goth:${id}`, name, pack: pack.prefix, packName: pack.name, category: CATEGORY_MAP[catSlug] || 'Props',
        tags: (a.tags || []).map((t) => t.name || t.slug || String(t)).slice(0, 6),
        poly: a.stats?.triangles || 0, bytes: a.stats?.fileSize || 0,
        license: pack.license, credit: pack.credit, creditUrl: pack.creditUrl, source: a.url,
        animations: a.stats?.animations || [], height: 0, desc: a.summary || '',
        path: `expansion/${pack.prefix}/${base}.glb`, thumb: THUMB_SKIP.has(id) ? '' : `assets/ui/gothic-thumbs/${id}.jpg`,
        cdn: a.cdnUrl, thumbUrl: a.thumbnailUrl || a.posterUrl || ''
      };
      assets.push(entry);
      jobs.push({ kind: '3d', entry });
    }
  }

  // Vinish.Dev character packs (CC BY 4.0).
  for (const pack of VINISH) {
    packs.push({ id: pack.pack, name: pack.packName, count: pack.models.length, license: 'CC BY 4.0', credit: 'vinish.dev', creditUrl: pack.creditUrl, source: pack.creditUrl, animations: pack.animations });
    for (const [slug, name, tris, mb, height, desc] of pack.models) {
      const id = slug;
      const entry = {
        id, key: `goth:${id}`, name, pack: pack.pack, packName: pack.packName, category: pack.category,
        tags: ['rigged', 'animated'], poly: tris, bytes: Math.round(mb * 1048576),
        license: 'CC BY 4.0', credit: 'vinish.dev', creditUrl: pack.creditUrl, source: pack.creditUrl,
        animations: pack.animations, height, desc,
        path: `expansion/${pack.folder}/${slug}.glb`, thumb: `assets/ui/gothic-thumbs/${id}.jpg`,
        cdn: `${pack.urlBase}${slug}.glb`, thumbUrl: `${pack.urlBase}${slug}.webp`
      };
      assets.push(entry);
      jobs.push({ kind: 'vinish', entry });
    }
  }

  let done = 0;
  await runPool(jobs, 8, async ({ entry }) => {
    const file = path.join(MODEL_OUT, entry.path.replace(/^expansion\//, ''));
    try {
      if (FORCE || !(await exists(file))) {
        const buf = await fetchBuffer(entry.cdn);
        await saveFile(file, buf);
      }
      entry.bytes = (await fs.stat(file)).size;
      if (entry.thumb) {
        const ok = await saveThumb(entry.id, entry.thumbUrl);
        if (!ok) entry.thumb = '';
      }
    } catch (err) {
      failed.push({ id: entry.id, url: entry.cdn, error: err.message });
      entry.failed = true;
    }
    done++;
    if (done % 25 === 0 || done === jobs.length) console.log(`downloaded ${done}/${jobs.length}`);
  });

  const ok = assets.filter((a) => !a.failed);
  for (const a of ok) { delete a.cdn; delete a.thumbUrl; }
  const manifest = {
    generatedAt: new Date().toISOString(),
    packs,
    assets: ok,
    failed
  };
  await fs.writeFile(MANIFEST, JSON.stringify(manifest, null, 1));
  const js = `/**
 * gothicAssets.js — generated by scripts/fetch-gothic-expansion.mjs.
 * Metadata for the imported gothic asset packs. Do not edit by hand.
 * Licences: 3DAssets.dev packs are CC0 1.0 Universal. Vinish.Dev packs are
 * CC BY 4.0 (credit "vinish.dev" required).
 */
export const GOTHIC_PACKS = ${JSON.stringify(packs, null, 2)};

export const GOTHIC_ASSETS = ${JSON.stringify(ok, null, 1)};

export const GOTHIC_ASSET_BY_ID = Object.fromEntries(GOTHIC_ASSETS.map((a) => [a.id, a]));
`;
  await fs.writeFile(DATA_JS, js);
  console.log(`done: ${ok.length} assets, ${failed.length} failed, manifest ${path.relative(ROOT, MANIFEST)}`);
  if (failed.length) console.log('FAILED', JSON.stringify(failed, null, 1));
}

main().catch((err) => { console.error(err); process.exit(1); });
