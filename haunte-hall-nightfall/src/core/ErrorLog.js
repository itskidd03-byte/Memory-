/**
 * ErrorLog.js — a small on-device error log for crash checks.
 * Entries stay in localStorage and are never sent over the network.
 */
const KEY = 'hauntehall.errors.v1';
const MAX = 8;

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((e) => e && typeof e === 'object') : [];
  } catch {
    return [];
  }
}

export function logError(kind, err) {
  const message = typeof err === 'string' ? err : String(err?.message || err || 'Unknown error');
  const stack = typeof err === 'object' && err?.stack ? String(err.stack) : '';
  const entry = {
    t: Date.now(),
    kind: String(kind || 'error').slice(0, 24),
    msg: message.slice(0, 240),
    stack: stack.split('\n').slice(0, 3).join('\n').slice(0, 420)
  };
  try {
    const list = read();
    list.push(entry);
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch { /* storage can be full or blocked */ }
  return entry;
}

export function getErrors() { return read(); }

export function clearErrors() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function errorCount() { return read().length; }
