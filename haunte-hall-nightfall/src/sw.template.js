/* HAUNTE HALL offline cache. The build fills in VERSION, SHELL and AUDIO. */
const VERSION = '__VERSION__';
const CACHE = `hauntehall-${VERSION}`;
const SHELL = __SHELL__;
const AUDIO = __AUDIO__;
const BASE = __BASE__;
const INDEX = `${BASE}index.html`;

async function fetchWithRetry(url, attempts = 3) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (res && res.status === 200) return res;
      lastError = new Error(`HTTP ${res ? res.status : 'error'} for ${url}`);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const queue = [...SHELL];
    const failed = [];
    const worker = async () => {
      while (queue.length) {
        const url = queue.shift();
        try {
          if (await cache.match(url)) continue;
          const res = await fetchWithRetry(url);
          await cache.put(url, res);
        } catch {
          failed.push(url);
        }
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    // The app shell must be complete before this worker can work offline.
    if (failed.length) throw new Error(`offline install failed for: ${failed.join(', ')}`);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('hauntehall-') && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

async function offlineStatus() {
  const cache = await caches.open(CACHE);
  let shell = 0;
  let audio = 0;
  for (const url of SHELL) if (await cache.match(url)) shell++;
  for (const url of AUDIO) if (await cache.match(url)) audio++;
  return {
    type: 'offline-status',
    version: VERSION,
    shell,
    shellTotal: SHELL.length,
    audio,
    audioTotal: AUDIO.length
  };
}

async function broadcast(message) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  await Promise.all(clients.map((client) => {
    try { client.postMessage(message); } catch { /* client is gone */ }
  }));
}

/* Music is about 61 MB, so it loads after the shell and never blocks activation. */
let audioJob = null;

async function cacheAudio() {
  if (audioJob) return audioJob;
  audioJob = (async () => {
    const cache = await caches.open(CACHE);
    await broadcast(await offlineStatus());
    for (const url of AUDIO) {
      if (await cache.match(url)) continue;
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res && res.status === 200) await cache.put(url, res);
      } catch { /* not online now: try again on the next visit */ }
      await broadcast(await offlineStatus());
    }
  })().finally(() => { audioJob = null; });
  return audioJob;
}

self.addEventListener('message', (event) => {
  const type = event.data?.type;
  if (type === 'cache-audio') event.waitUntil(cacheAudio());
  else if (type === 'offline-status') event.waitUntil(offlineStatus().then(broadcast));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Update files always come from the network and are never cached.
  if (url.pathname.endsWith('/update.json') || url.pathname.includes('/updates/')) return;

  if (req.mode === 'navigate') {
    // Online: use the fresh page from the host. Offline: use the cached page.
    // The cache copy is only replaced by a new worker, so the page and its
    // hashed script always match.
    event.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-cache' });
        if (res && res.ok) return res;
      } catch { /* offline: use the cached page */ }
      const cache = await caches.open(CACHE);
      const cached = (await cache.match(INDEX, { ignoreVary: true })) || (await caches.match(BASE));
      return cached || Response.error();
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        cache.put(req, copy).catch(() => {});
      }
      return res;
    } catch {
      return Response.error();
    }
  })());
});
