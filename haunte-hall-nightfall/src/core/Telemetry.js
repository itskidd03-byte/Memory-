/**
 * Telemetry — opt-in anonymous usage events.
 * Off by default (`save.settings.usageStats`). No name, key or error log is sent.
 * Allowed events: open, run_start, run_end, error.
 */
const EVENTS = new Set(['open', 'run_start', 'run_end', 'error']);
const MAX_QUEUE = 40;
const MAX_BATCH = 20;
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

function cleanDetail(detail) {
  const out = {};
  if (!detail || typeof detail !== 'object' || Array.isArray(detail)) return out;
  let fields = 0;
  for (const [key, value] of Object.entries(detail)) {
    if (fields >= 10) break;
    if (!/^[A-Za-z0-9_]{1,24}$/.test(key)) continue;
    if (typeof value === 'string') { out[key] = value.slice(0, 60); fields++; }
    else if (typeof value === 'number' && Number.isFinite(value)) { out[key] = value; fields++; }
    else if (typeof value === 'boolean') { out[key] = value; fields++; }
  }
  return out;
}

function platform() {
  try {
    return window.Capacitor?.isNativePlatform?.() ? 'android' : 'web';
  } catch { return 'web'; }
}

export class Telemetry {
  constructor(game) {
    this.game = game;
    this.queue = [];
    this._timer = 0;
    this._busy = false;
  }

  track(name, detail = {}) {
    if (!EVENTS.has(name)) return;
    if (!this.game?.save?.settings?.usageStats) return;
    this.queue.push({ name, detail: cleanDetail(detail) });
    if (this.queue.length > MAX_QUEUE) this.queue = this.queue.slice(-MAX_QUEUE);
    this._schedule();
  }

  _schedule() {
    if (this._timer) return;
    this._timer = setTimeout(() => {
      this._timer = 0;
      this.flush().catch(() => {});
    }, 1500);
    this._timer?.unref?.();
  }

  async flush() {
    if (this._busy) return;
    if (!this.game?.save?.settings?.usageStats) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const online = this.game?.online;
    if (!online?.sendStats || !this.queue.length) return;
    this._busy = true;
    try {
      while (this.queue.length && this.game?.save?.settings?.usageStats) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
        const batch = this.queue.slice(0, MAX_BATCH);
        try {
          await online.sendStats(batch, { appVersion: APP_VERSION, platform: platform() });
          const sent = new Set(batch);
          this.queue = this.queue.filter((ev) => !sent.has(ev));
        } catch {
          // Keep the events for the next attempt; trim to the queue cap.
          if (this.queue.length > MAX_QUEUE) this.queue = this.queue.slice(-MAX_QUEUE);
          break;
        }
      }
    } finally {
      this._busy = false;
    }
  }
}
