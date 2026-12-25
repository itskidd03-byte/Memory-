/** Check that a production build contains the files the game needs. */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const dist = join(root, process.env.BUILD_OUT_DIR || 'dist');
const base = (process.env.APP_BASE || '/').replace(/\/?$/, '/');
const problems = [];

function need(path, minBytes = 1) {
  const full = join(dist, path);
  if (!existsSync(full)) { problems.push(`missing ${path}`); return; }
  const size = statSync(full).size;
  if (size < minBytes) problems.push(`too small ${path} (${size} bytes)`);
}

need('index.html', 500);
need('sw.js', 500);
need('manifest.webmanifest', 100);
need('privacy.html', 500);
need('assets/models/military/missile_turret.glb', 100000);
need('assets/models/creatures/flayed_butcher.glb', 100000);
for (const kind of ['rotter', 'orderly', 'guard', 'crawler', 'heavy', 'feral', 'burned', 'toxic', 'ancient', 'cursed', 'brute', 'stalker', 'abomination', 'commander']) {
  // Meshopt compression brings these from about 100-250 KB down to 55-75 KB.
  need(`assets/models/creatures/zombie_${kind}.glb`, 40000);
}
for (const setName of ['Bricks105', 'DungeonBrick']) {
  // 1024 px tier for Medium and up, 512 px tier for Low.
  need(`assets/models/materials/${setName}/color.jpg`, 100000);
  need(`assets/models/materials/low/${setName}/color.jpg`, 20000);
}
need('audio/night.mp3', 10000);

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const script = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/);
if (!script) problems.push('index.html has no hashed app script');
else need(script[0], 100000);

const sw = readFileSync(join(dist, 'sw.js'), 'utf8');
if (script && !sw.includes(script[0])) problems.push('sw.js does not list the app script');
if (!sw.includes('missile_turret.glb')) problems.push('sw.js does not list the missile model');
if (!html.includes('id="offline-status"')) problems.push('index.html has no offline status line');
if (!sw.includes('fetchWithRetry') || !sw.includes("addEventListener('install'")) problems.push('sw.js is not the offline-first worker');

// Every file the worker caches must exist, and every soundtrack track must be cached.
const shellMatch = sw.match(/const SHELL = (\[.*?\]);/s);
const audioMatch = sw.match(/const AUDIO = (\[.*?\]);/s);
if (!shellMatch || !audioMatch) {
  problems.push('sw.js has no SHELL or AUDIO file list');
} else {
  const shell = JSON.parse(shellMatch[1]);
  const audio = JSON.parse(audioMatch[1]);
  for (const url of [...shell, ...audio]) {
    const rel = url.startsWith(base) ? url.slice(base.length) : url.replace(/^\/+/, '');
    if (!existsSync(join(dist, rel))) problems.push(`sw.js lists missing file ${url}`);
  }
  const audioSrc = readFileSync(join(root, 'src/systems/Audio.js'), 'utf8');
  const keys = [...audioSrc.matchAll(/\{ key: '([a-z0-9-]+)', title: (?:'|")/g)].map((m) => m[1]);
  if (keys.length < 8) problems.push('Audio.js has no soundtrack list');
  for (const track of keys) {
    if (!audio.includes(`${base}audio/${track}.mp3`)) problems.push(`sw.js does not cache ${base}audio/${track}.mp3`);
  }
  if (audio.length !== keys.length) problems.push(`sw.js caches ${audio.length} audio files, soundtrack has ${keys.length}`);
}

if (problems.length) {
  console.error('dist check failed:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log(`dist check ok: ${script[0]}, ${sw.length} byte sw.js`);
