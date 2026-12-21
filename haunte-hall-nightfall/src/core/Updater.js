/**
 * Updater.js — checks the live site for a newer build and starts the update.
 * Android app: downloads the APK parts and opens the system installer, which
 * updates the app in place and keeps saves. Web: clears the offline cache and
 * reloads the page with the new build.
 */
export const UPDATE_MANIFEST_URL = 'https://itskidd03-byte.github.io/Memory-/update.json';

/** Split "1.6.5" into numbers. Non-numbers count as 0. */
export function parseVersion(version) {
  return String(version ?? '')
    .split(/[^0-9]+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((n) => (Number.isFinite(Number(n)) ? Number(n) : 0));
}

/** True when latest is a higher version than current. */
export function isNewerVersion(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

/** Turn the manifest's part paths into full HTTPS URLs. */
export function resolveUpdateParts(manifest, manifestUrl = UPDATE_MANIFEST_URL) {
  const parts = Array.isArray(manifest?.parts) ? manifest.parts : [];
  return parts
    .map((p) => {
      try { return new URL(String(p), manifestUrl).href; } catch { return ''; }
    })
    .filter((url) => url.startsWith('https://'));
}

/** Read update.json from the live site. Never throws. */
export async function fetchUpdateManifest({ fetchImpl = globalThis.fetch, manifestUrl = UPDATE_MANIFEST_URL, timeoutMs = 15000 } = {}) {
  if (typeof fetchImpl !== 'function') return { ok: false, error: 'No network connection.' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(manifestUrl, { cache: 'no-store', signal: ctrl?.signal });
    if (!res?.ok) return { ok: false, error: `Update check failed (HTTP ${res?.status ?? 'error'}).` };
    const manifest = await res.json();
    if (!manifest || !manifest.version || !Array.isArray(manifest.parts) || !manifest.parts.length) {
      return { ok: false, error: 'The update file is not valid.' };
    }
    return { ok: true, manifest };
  } catch (err) {
    const timeout = err?.name === 'AbortError';
    return { ok: false, error: timeout ? 'Update check timed out. Try again.' : 'Could not check for updates. Check your internet connection.' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Compare the live manifest with this build. versionCode wins on Android. */
export async function checkForUpdate({ currentVersion, currentCode = null, manifest = null, ...opts } = {}) {
  const res = manifest ? { ok: true, manifest } : await fetchUpdateManifest(opts);
  if (!res.ok) return { ok: false, error: res.error, newer: false };
  const m = res.manifest;
  let newer = false;
  const latestCode = Number(m.versionCode);
  const installedCode = Number(currentCode);
  if (currentCode != null && Number.isFinite(latestCode) && Number.isFinite(installedCode)) {
    newer = latestCode > installedCode;
  } else {
    newer = isNewerVersion(m.version, currentVersion);
  }
  return { ok: true, newer, manifest: m };
}

/** Native Android updater plugin, or null in a browser. */
export function getNativeUpdater() {
  try {
    const cap = globalThis.Capacitor;
    if (!cap?.isNativePlatform?.()) return null;
    if (cap.Plugins?.AppUpdater) return cap.Plugins.AppUpdater;
    if (cap.registerPlugin) return cap.registerPlugin('AppUpdater');
  } catch { /* not in the Android app */ }
  return null;
}

/** Browser build: drop the offline cache and reload the page. */
export async function reloadWebUpdate() {
  try {
    const reg = await globalThis.navigator?.serviceWorker?.getRegistration?.();
    if (reg) await reg.update().catch(() => {});
    const cacheStore = globalThis.caches;
    if (cacheStore?.keys) {
      const keys = await cacheStore.keys();
      await Promise.all(
        keys
          .filter((k) => String(k).startsWith('hauntehall-'))
          .map((k) => cacheStore.delete(k))
      );
    }
  } catch { /* reload anyway */ }
  globalThis.location?.reload?.();
}
