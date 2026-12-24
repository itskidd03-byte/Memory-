/**
 * main.js — boot the game, hide the loader, show the menu.
 */
import './styles.css';
import './leaderboard.css';
import { Game } from './core/Game.js';
import { ModelLibrary } from './core/ModelLibrary.js';
import { MaterialLibrary } from './core/MaterialLibrary.js';
import { logError, getErrors } from './core/ErrorLog.js';
import { BASE, appUrl } from './core/paths.js';

const canvas = document.getElementById('scene');
const loading = document.getElementById('loading');
const loadingText = document.getElementById('loading-text');
const loadFill = document.getElementById('load-fill');

function fail(err) {
  console.error(err);
  logError('boot', err);
  loading?.classList.add('hidden');
  const menu = document.getElementById('menu');
  menu?.classList.remove('hidden');
  const line = document.getElementById('menu-profile-line');
  if (line) line.textContent = 'The game could not start. Reload the page.';
}

try {
  loadFill.style.width = '10%';
  const game = new Game(canvas);
  window.__game = game;
  // Open an invite link or return to a saved guest room at once, without waiting for the model preload.
  setTimeout(() => game.resumeOnlineSession?.(), 0);
  window.__models = ModelLibrary;
  window.__materials = MaterialLibrary;
  // Load the imported high-detail models and PBR surface sets behind the
  // loading screen. A slow or missing file never blocks the menu: every
  // builder falls back to the procedural art.
  let modelFrac = 0;
  let matFrac = 0;
  const paintProgress = () => {
    const frac = 0.75 * modelFrac + 0.25 * matFrac;
    loadFill.style.width = `${Math.round(10 + 88 * frac)}%`;
    if (loadingText) loadingText.textContent = `Dressing the dorm… ${Math.round(frac * 100)}%`;
  };
  const ready = Promise.all([
    ModelLibrary.preload((f) => { modelFrac = f; paintProgress(); }),
    MaterialLibrary.preload((f) => { matFrac = f; paintProgress(); })
  ]);
  window.__modelsReady = ready;
  let shown = false;
  const finish = () => {
    if (shown) return;
    shown = true;
    loadFill.style.width = '100%';
    if (loadingText) loadingText.textContent = 'Unlocking the dorm…';
    setTimeout(() => {
      loading?.classList.add('hidden');
      // A slow preload must never pull a player out of a match that already started.
      if (game.state === 'menu' && !game.world) {
        if (game.ui.currentScreen !== 'online-screen' && game.ui.currentScreen !== 'info-screen') game.ui.showMenu();
        game.resumeOnlineSession?.();
      }
    }, 260);
  };
  Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 25000))]).then(finish).catch(finish);
} catch (err) {
  fail(err);
}

window.addEventListener('error', (e) => {
  logError('script', e.error || e.message);
  if (window.__game) window.__game.errorCount = getErrors().length;
  if (import.meta.env.DEV) console.warn('Runtime error', e.error || e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  logError('promise', e.reason || 'Unhandled rejection');
  if (window.__game) window.__game.errorCount = getErrors().length;
});
window.__errors = getErrors;

// Offline play: show the menu line that tells the player if the game is saved.
const offlineEl = document.getElementById('offline-status');
const setOffline = (text, state) => {
  if (!offlineEl) return;
  offlineEl.textContent = text;
  offlineEl.dataset.state = state;
};
const isNative = !!window.Capacitor?.isNativePlatform?.();

// Inside the Android app all files are bundled, so no worker is needed.
// In the browser the service worker caches the app, models and music for offline play.
if (isNative) {
  setOffline('Offline ready · all files are in the app', 'ready');
} else if ('serviceWorker' in navigator && import.meta.env.PROD) {
  setOffline('Saving files for offline play…', 'saving');
  const showOfflineStatus = (st) => {
    if (!offlineEl || !st || st.type !== 'offline-status') return;
    const done = st.shell + st.audio;
    const total = st.shellTotal + st.audioTotal;
    if (total > 0 && done >= total) {
      setOffline('Offline ready · play without internet', 'ready');
    } else {
      const pct = total ? Math.min(99, Math.floor((done / total) * 100)) : 0;
      setOffline(`Saving files for offline play… ${pct}%`, 'saving');
    }
  };
  navigator.serviceWorker.addEventListener('message', (e) => showOfflineStatus(e.data));
  const warmOffline = () => {
    navigator.serviceWorker.ready
      .then((reg) => {
        reg.active?.postMessage({ type: 'cache-audio' });
        navigator.storage?.persist?.().catch(() => {});
      })
      .catch(() => {});
  };
  // A new service worker takes over after a deploy. Reload once so the open
  // page shows the new build from the page cache, not the old one.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloadingForUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloadingForUpdate) return;
    reloadingForUpdate = true;
    window.location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(appUrl('sw.js'), { scope: BASE, updateViaCache: 'none' })
      .then(warmOffline)
      .catch(() => setOffline('Offline play needs one online visit', 'error'));
  });
  window.addEventListener('online', warmOffline);
} else if (offlineEl) {
  offlineEl.classList.add('hidden');
}
