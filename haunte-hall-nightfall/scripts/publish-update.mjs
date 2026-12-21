/**
 * Publish the signed release APK for the in-app updater.
 * Splits the APK into parts under dist/updates/ (Sites allows 25 MiB per file)
 * and writes dist/update.json with the version, size and SHA-256.
 * Run after `npm run build` and after the Android build. Do not run before
 * `npx cap sync android`, or the parts are copied into the next APK.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PART_SIZE = 24 * 1000 * 1000;
const dist = process.env.BUILD_OUT_DIR || 'dist';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const version = pkg.version;
const gradle = readFileSync('android/app/build.gradle', 'utf8');
const code = Number((gradle.match(/versionCode\s+(\d+)/) || [])[1]);
if (!code) throw new Error('versionCode not found in android/app/build.gradle');

const apk = process.argv[2] || join('builds/android', `HaunteHall-${version}-release.apk`);
if (!existsSync(apk)) throw new Error(`APK not found: ${apk}`);
const data = readFileSync(apk);
const sha256 = createHash('sha256').update(data).digest('hex');
const updatesDir = join(dist, 'updates');
rmSync(updatesDir, { recursive: true, force: true });
mkdirSync(updatesDir, { recursive: true });
const baseName = `HaunteHall-${version}.apk`;
const parts = [];
for (let i = 0, n = 0; i < data.length; i += PART_SIZE, n++) {
  const name = `${baseName}.part${String(n).padStart(2, '0')}`;
  writeFileSync(join(updatesDir, name), data.subarray(i, i + PART_SIZE));
  parts.push(`updates/${name}`);
}
const manifest = {
  version,
  versionCode: code,
  size: data.length,
  sha256,
  partSize: PART_SIZE,
  parts,
  page: 'https://itskidd03-byte.github.io/Memory-/'
};
writeFileSync(join(dist, 'update.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`published update ${version} (versionCode ${code}): ${parts.length} parts, ${data.length} bytes, sha256 ${sha256}`);
