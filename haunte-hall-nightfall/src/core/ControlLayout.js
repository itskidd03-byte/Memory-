/**
 * ControlLayout.js — saved touch-control positions.
 * Each position is the control centre as a 0..1 share of the screen width and
 * height, so the same layout works on different phone sizes.
 */
// Only the two permanent controls can be moved. Every other action lives in
// the radial wheel, which follows the ATTACK button side (left-handed aware).
export const CONTROL_IDS = {
  joystick: 'joystick',
  attack: 'btn-attack'
};

export const CONTROL_SELECTOR = Object.values(CONTROL_IDS).map((id) => `#${id}`).join(', ');

const round4 = (v) => Math.round(v * 10000) / 10000;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Keep only known controls with finite positions inside the screen. */
export function sanitizeControlLayout(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const key of Object.keys(CONTROL_IDS)) {
    const p = raw[key];
    if (!p || typeof p !== 'object') continue;
    const x = Number(p.x);
    const y = Number(p.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    out[key] = { x: round4(clamp01(x)), y: round4(clamp01(y)) };
  }
  return Object.keys(out).length ? out : null;
}

/** Move a control centre to the nearest point that keeps the whole control on screen. */
export function clampControlCenter(px, py, width, height, vw, vh) {
  const hw = Math.min(width, vw) / 2;
  const hh = Math.min(height, vh) / 2;
  return {
    x: Math.max(hw, Math.min(Math.max(hw, vw - hw), px)),
    y: Math.max(hh, Math.min(Math.max(hh, vh - hh), py))
  };
}

/** Put the saved layout on the HUD. A null layout returns the controls to the CSS default. */
export function applyControlLayout(layout) {
  const doc = globalThis.document;
  if (!doc) return;
  const clean = sanitizeControlLayout(layout);
  for (const [key, id] of Object.entries(CONTROL_IDS)) {
    const el = doc.getElementById(id);
    if (!el) continue;
    const pos = clean && clean[key];
    if (pos) {
      el.classList.add('control-custom');
      el.style.left = `${round4(pos.x * 100)}%`;
      el.style.top = `${round4(pos.y * 100)}%`;
    } else {
      el.classList.remove('control-custom');
      el.style.left = '';
      el.style.top = '';
    }
  }
}
