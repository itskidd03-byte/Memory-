/**
 * Bump the app version everywhere at once.
 * Usage: node scripts/bump-version.mjs <new-version> [--code <versionCode>]
 * Updates package.json, package-lock.json, android/app/build.gradle and the
 * version labels in index.html. docs/STORE.md keeps the history of every
 * release, so it is never rewritten here.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [version, flag, codeArg] = process.argv.slice(2);
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('Usage: node scripts/bump-version.mjs <major.minor.patch> [--code <versionCode>]');
  process.exit(1);
}
if (flag && (flag !== '--code' || !/^\d+$/.test(codeArg || ''))) {
  console.error('Usage: node scripts/bump-version.mjs <major.minor.patch> [--code <versionCode>]');
  process.exit(1);
}

function edit(path, fn) {
  const before = readFileSync(path, 'utf8');
  const after = fn(before);
  if (after === before) {
    console.log(`unchanged ${path}`);
    return before;
  }
  writeFileSync(path, after);
  console.log(`updated   ${path}`);
  return before;
}

// package.json
const pkgBefore = JSON.parse(readFileSync('package.json', 'utf8'));
const oldVersion = pkgBefore.version;
edit('package.json', (text) => {
  const pkg = JSON.parse(text);
  pkg.version = version;
  return JSON.stringify(pkg, null, 2) + '\n';
});

// package-lock.json
edit('package-lock.json', (text) => {
  const lock = JSON.parse(text);
  lock.version = version;
  if (lock.packages && lock.packages['']) lock.packages[''].version = version;
  return JSON.stringify(lock, null, 2) + '\n';
});

// android/app/build.gradle
let code = null;
edit('android/app/build.gradle', (text) => {
  const codeMatch = text.match(/versionCode\s+(\d+)/);
  if (!codeMatch) throw new Error('versionCode not found in android/app/build.gradle');
  code = codeArg ? Number(codeArg) : Number(codeMatch[1]) + 1;
  if (code <= Number(codeMatch[1]) && !codeArg) throw new Error('versionCode must increase');
  return text
    .replace(/versionCode\s+\d+/, `versionCode ${code}`)
    .replace(/versionName\s+"[^"]+"/, `versionName "${version}"`);
});

// index.html: the version labels in the HUD and the main menu.
edit('index.html', (text) => text
  .replace(/(<span id="hud-version">)v[^<]*(<\/span>)/, `$1v${version}$2`)
  .replace(/(<p class="menu-version" id="menu-version">)HAUNTE HALL v[^<]*(<\/p>)/, `$1HAUNTE HALL v${version}$2`));

// docs/STORE.md holds the notes of every past release. Do not replace text
// across it: old notes keep their own version and versionCode.
console.log('docs/STORE.md is unchanged; add the new release notes by hand.');

console.log(`version ${oldVersion} -> ${version}, versionCode -> ${code}`);
