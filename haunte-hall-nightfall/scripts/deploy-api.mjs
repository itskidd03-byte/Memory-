/**
 * Deploy the hauntehall-api Supabase Edge Function and force verify_jwt:false.
 * Usage: SUPABASE_ACCESS_TOKEN=... node scripts/deploy-api.mjs
 *
 * Requires a Supabase personal access token (never commit it). In Freebuff,
 * save it in Settings -> Project settings -> Secrets as SUPABASE_ACCESS_TOKEN.
 * In GitHub Actions, save it as the SUPABASE_ACCESS_TOKEN repository secret.
 */
import { readFileSync, existsSync } from 'node:fs';

const token = process.env.SUPABASE_ACCESS_TOKEN || '';
if (!token) {
  console.error('Missing SUPABASE_ACCESS_TOKEN.');
  console.error('Create a Supabase personal access token (https://supabase.com/dashboard/account/tokens) and save it as a secret named SUPABASE_ACCESS_TOKEN in Freebuff project secrets or GitHub Actions secrets. Never hardcode keys in files.');
  process.exit(2);
}

const ref = process.env.SUPABASE_PROJECT_REF || 'totqbxkvxczgtdafktyu';
const slug = 'hauntehall-api';
const sourcePath = 'supabase/functions/hauntehall-api/index.ts';
const healthUrl = process.env.ONLINE_API
  ? `${process.env.ONLINE_API.replace(/\/$/, '')}?action=health`
  : `https://${ref}.supabase.co/functions/v1/${slug}?action=health`;
const base = 'https://api.supabase.com/v1';

if (!existsSync(sourcePath)) {
  console.error(`Missing ${sourcePath}`);
  process.exit(1);
}
const source = readFileSync(sourcePath, 'utf8');
const auth = { Authorization: `Bearer ${token}` };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readJson(res) {
  const text = await res.text();
  try { return text ? JSON.parse(text) : null; } catch { return text; }
}

function safeError(data) {
  if (data == null) return '';
  const s = typeof data === 'string' ? data : JSON.stringify(data);
  // Never print the token if an error body happens to echo request details.
  return s.replaceAll(token, '[redacted]').slice(0, 500);
}

async function main() {
  console.log(`Deploying ${slug} to project ${ref}...`);
  const form = new FormData();
  form.append('metadata', JSON.stringify({
    name: slug,
    entrypoint_path: 'index.ts',
    verify_jwt: false,
  }));
  form.append('file', new Blob([source], { type: 'text/plain' }), 'index.ts');

  const deployRes = await fetch(`${base}/projects/${ref}/functions/deploy?slug=${encodeURIComponent(slug)}`, {
    method: 'POST',
    headers: auth,
    body: form,
  });
  const deployData = await readJson(deployRes);
  if (!deployRes.ok) {
    throw new Error(`Deploy failed (${deployRes.status}): ${safeError(deployData)}`);
  }
  const version = deployData && typeof deployData === 'object'
    ? (deployData.version ?? deployData.functions?.[0]?.version ?? 'ok')
    : 'ok';
  console.log(`Deploy request accepted (status ${deployRes.status}, version ${version}).`);

  const fnUrl = `${base}/projects/${ref}/functions/${encodeURIComponent(slug)}`;
  let verifyJwt = null;
  for (let i = 0; i < 5; i++) {
    const getRes = await fetch(fnUrl, { headers: auth });
    const data = await readJson(getRes);
    if (getRes.ok && data && typeof data === 'object') {
      verifyJwt = data.verify_jwt;
      if (verifyJwt === false) break;
      if (verifyJwt === true) {
        console.log('verify_jwt is true. Setting it to false...');
        const patchRes = await fetch(`${fnUrl}?verify_jwt=false`, {
          method: 'PATCH',
          headers: { ...auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({ verify_jwt: false }),
        });
        if (!patchRes.ok) {
          // Some API versions accept verify_jwt only as a query parameter.
          const altRes = await fetch(`${fnUrl}?verify_jwt=false`, { method: 'PATCH', headers: auth });
          if (!altRes.ok) {
            const errData = await readJson(altRes);
            throw new Error(`Could not set verify_jwt:false (${altRes.status}): ${safeError(errData)}`);
          }
        }
      }
    }
    await sleep(1500);
  }
  if (verifyJwt !== false) {
    throw new Error('Function config did not report verify_jwt:false. Check the function settings in Supabase.');
  }
  console.log('Function config: verify_jwt:false.');

  let health = null;
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(healthUrl, { headers: { Accept: 'application/json' } });
      const data = await readJson(res);
      if (res.ok && data && data.ok === true && data.version === 6) {
        health = data;
        break;
      }
      if (res.ok && data && data.version !== undefined && health === null) health = data;
    } catch { /* retry until deadline */ }
    await sleep(2000);
  }
  if (!health || health.ok !== true || health.version !== 6) {
    throw new Error(`Public health did not report version 6 within 30s${health ? ` (last: ${safeError(health)})` : ''}.`);
  }
  console.log(`Public health ok: ${JSON.stringify(health)}`);
}

main().catch((err) => {
  console.error(err?.message || String(err));
  process.exit(1);
});
