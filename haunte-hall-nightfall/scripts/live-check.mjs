/**
 * Check the live Haunte Hall API, run the self-cleaning API smoke test, and
 * verify the live web build serves the current app version.
 * Usage: node scripts/live-check.mjs
 */
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const API = (process.env.ONLINE_API || 'https://totqbxkvxczgtdafktyu.supabase.co/functions/v1/hauntehall-api').replace(/\/$/, '');
const SITE = process.env.LIVE_SITE || 'https://haunte-hall-nightfall-zgibll.freebuff.site/';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const expectedVersion = process.env.LIVE_EXPECT_VERSION || pkg.version;

async function fetchOk(url, label) {
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  } catch (err) {
    throw new Error(`${label} failed: ${err?.message || err}`);
  }
  if (!res.ok) throw new Error(`${label} failed (${res.status} ${res.statusText})`);
  return res;
}

async function main() {
  console.log(`API: ${API}`);
  const healthRes = await fetchOk(`${API}?action=health`, 'Public health');
  const health = await healthRes.json().catch(() => null);
  if (!health || health.ok !== true || health.service !== 'hauntehall-api') {
    throw new Error(`Public health is not healthy: ${JSON.stringify(health)}`);
  }
  if (health.version !== 5) {
    throw new Error(`Public health reports API version ${health.version}, expected 5.`);
  }
  console.log('ok - public health (API v5, no key needed)');

  console.log('Running online smoke test (creates and deletes its own test rows)...');
  const smoke = spawnSync(process.execPath, ['scripts/online-smoke.mjs'], { stdio: 'inherit', env: process.env });
  if (smoke.error) throw new Error(`Smoke test failed to start: ${smoke.error.message}`);
  if (smoke.status !== 0) throw new Error(`Smoke test failed (exit ${smoke.status}).`);
  console.log('ok - live API smoke test passed');

  console.log(`Site: ${SITE}`);
  const siteUrl = SITE.endsWith('/') ? SITE : `${SITE}/`;
  const htmlRes = await fetchOk(siteUrl, 'Live site');
  const html = await htmlRes.text();
  const match = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/);
  if (!match) throw new Error('Live site index.html has no assets/index-*.js script.');
  const base = new URL(siteUrl);
  const assetUrl = new URL(match[0], base);
  const assetRes = await fetchOk(assetUrl.href, 'Live app asset');
  const asset = await assetRes.text();
  if (!asset.includes(expectedVersion)) {
    throw new Error(`Live app asset ${match[0]} does not contain version ${expectedVersion}.`);
  }
  console.log(`ok - live site serves ${match[0]} with version ${expectedVersion}`);

  const privacyUrl = new URL('privacy.html', base);
  const privacyRes = await fetchOk(privacyUrl.href, 'Live privacy policy');
  const privacy = await privacyRes.text();
  if (privacy.length < 500) throw new Error('Live privacy.html is too small.');
  console.log('ok - live privacy policy is reachable');
  console.log('Live check passed.');
}

main().catch((err) => {
  console.error(`FAIL: ${err?.message || err}`);
  process.exit(1);
});
