/**
 * paths.js — base-path helpers.
 * Vite sets BASE_URL from its `base` option (for example '/' or '/Memory-/'),
 * so the same build works at the domain root, in an Android app and on GitHub Pages.
 */
export const BASE = (import.meta.env?.BASE_URL || '/').replace(/\/?$/, '/');

/** Join the app base with a path that has no leading slash. Keeps a trailing slash. */
export const appUrl = (path) => `${BASE.replace(/\/+$/, '')}/${String(path ?? '').replace(/^\/+/, '')}`;
