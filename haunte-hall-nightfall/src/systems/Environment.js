/**
 * Environment.js — shared image-based lighting for Haunte Hall.
 * Builds a small painted gothic-hall panorama and converts it with PMREM so
 * every MeshStandardMaterial gets soft, realistic reflections and specular
 * highlights: marble floors, brass, wet puddles, polished wood and metal.
 * One texture is made per renderer and reused by the whole scene.
 */
import * as THREE from 'three';

function paintHall(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1d2234');
  g.addColorStop(0.42, '#383641');
  g.addColorStop(0.55, '#645042');
  g.addColorStop(0.72, '#271d16');
  g.addColorStop(1, '#0b0908');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const blob = (x, y, r, color, a) => {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = a;
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  };

  // Warm lamp pools around the horizon, a cool moon wash above and a faint
  // crimson / blue bounce low down. Values stay soft so nothing blows out.
  blob(w * 0.12, h * 0.51, w * 0.075, '#ffe0b0', 0.95);
  blob(w * 0.36, h * 0.5, w * 0.095, '#ffc27a', 0.78);
  blob(w * 0.62, h * 0.48, w * 0.085, '#ffb468', 0.82);
  blob(w * 0.86, h * 0.52, w * 0.1, '#ffd0a0', 0.68);
  blob(w * 0.5, h * 0.06, w * 0.24, '#9fb4ff', 0.5);
  blob(w * 0.24, h * 0.63, w * 0.13, '#7a2a2a', 0.3);
  blob(w * 0.76, h * 0.66, w * 0.13, '#2a4a6a', 0.32);
}

/** Pre-filtered environment texture for a renderer, or null when unavailable. */
export function createEnvTexture(renderer) {
  if (!renderer || typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    paintHall(ctx, 512, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(tex).texture;
    tex.dispose();
    pmrem.dispose();
    env.name = 'hall-environment';
    return env;
  } catch (err) {
    console.warn('[env] environment skipped', err?.message || err);
    return null;
  }
}
