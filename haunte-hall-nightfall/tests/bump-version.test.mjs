import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function copyProject() {
  const dir = mkdtempSync(join(tmpdir(), 'hh-bump-'));
  for (const file of ['package.json', 'package-lock.json', 'index.html', 'android/app/build.gradle', 'docs/STORE.md']) {
    const dest = join(dir, file);
    mkdirSync(join(dest, '..'), { recursive: true });
    cpSync(join(ROOT, file), dest);
  }
  return dir;
}

test('bump-version updates app files without rewriting historical release notes', () => {
  const dir = copyProject();
  try {
    const storeBefore = readFileSync(join(dir, 'docs/STORE.md'), 'utf8');
    const gradleBefore = readFileSync(join(dir, 'android/app/build.gradle'), 'utf8');
    const startCode = Number(gradleBefore.match(/versionCode\s+(\d+)/)[1]);

    const run = spawnSync(process.execPath, [join(ROOT, 'scripts/bump-version.mjs'), '9.9.9'], { cwd: dir, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);

    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    assert.equal(pkg.version, '9.9.9');
    const lock = JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8'));
    assert.equal(lock.version, '9.9.9');
    assert.equal(lock.packages[''].version, '9.9.9');
    const gradle = readFileSync(join(dir, 'android/app/build.gradle'), 'utf8');
    assert.match(gradle, new RegExp(`versionCode ${startCode + 1}\\b`));
    assert.match(gradle, /versionName "9\.9\.9"/);
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    assert.ok(html.includes('id="hud-version">v9.9.9</span>'));
    assert.ok(html.includes('id="menu-version">HAUNTE HALL v9.9.9</p>'));
    // Past release notes keep their own version names and versionCode values.
    assert.equal(readFileSync(join(dir, 'docs/STORE.md'), 'utf8'), storeBefore);

    const runCode = spawnSync(process.execPath, [join(ROOT, 'scripts/bump-version.mjs'), '9.9.10', '--code', '777'], { cwd: dir, encoding: 'utf8' });
    assert.equal(runCode.status, 0, runCode.stderr);
    const gradle2 = readFileSync(join(dir, 'android/app/build.gradle'), 'utf8');
    assert.match(gradle2, /versionCode 777\b/);
    assert.match(gradle2, /versionName "9\.9\.10"/);
    assert.equal(readFileSync(join(dir, 'docs/STORE.md'), 'utf8'), storeBefore);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
