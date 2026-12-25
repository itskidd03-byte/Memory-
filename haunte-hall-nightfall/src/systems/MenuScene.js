/**
 * MenuScene.js — a live 3D dorm corridor behind the main menu.
 * It uses its own small WebGL canvas, low pixel ratio and a few lights, so
 * the menu feels alive without touching the match renderer. The animation
 * pauses while the menu is hidden or the tab is in the background.
 */
import * as THREE from 'three';
import { MaterialLibrary } from '../core/MaterialLibrary.js';
import { createEnvTexture } from './Environment.js';

function canvasTexture(size, draw) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function glowTexture() {
  return canvasTexture(96, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,232,190,0.62)');
    g.addColorStop(0.65, 'rgba(255,200,140,0.16)');
    g.addColorStop(1, 'rgba(255,180,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
}

function rainTexture() {
  return canvasTexture(64, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(205,225,255,0.6)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 11; i++) {
      const x = 4 + i * 5.8 + (i % 3) * 1.6;
      const y = (i * 17) % s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2.2, y + 13);
      ctx.stroke();
    }
  });
}

function windowTexture() {
  return canvasTexture(128, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#cfe2ff');
    g.addColorStop(0.55, '#6d86bd');
    g.addColorStop(1, '#25314f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#080b12';
    ctx.lineWidth = 7;
    ctx.strokeRect(4, 4, s - 8, s - 8);
    ctx.beginPath();
    ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s);
    ctx.moveTo(0, s / 2); ctx.lineTo(s, s / 2);
    ctx.stroke();
  });
}

export class MenuScene {
  constructor() {
    this.failed = false;
    this.active = false;
    this.reducedMotion = false;
    this.raf = 0;
    this.time = 0;
    this.lights = [];
    this.halos = [];
    this.pools = [];
    this.dust = null;
    this.ray = null;
    this._last = 0;
    try {
      this._build();
    } catch (err) {
      this.failed = true;
      console.warn('[menu-scene] disabled', err?.message || err);
    }
  }

  _mat(set, fallback, opts = {}) {
    const { repeatX, repeatY, ...rest } = opts;
    const m = MaterialLibrary.has(set) ? MaterialLibrary.material(set, { repeatX, repeatY, ...rest }) : null;
    if (m) return m;
    // Only pass valid material options to the fallback (repeatX/repeatY are texture options).
    return new THREE.MeshStandardMaterial({ color: fallback, roughness: 0.86, metalness: 0.04, ...rest });
  }

  _build() {
    const host = document.querySelector('.menu-bg') || document.body;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'menu-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.canvas);
    this.canvas.style.display = 'none';

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'low-power' });
    this.renderer.setClearColor('#05050a');
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.shadows = false;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#07060c', 0.052);
    this.envTexture = createEnvTexture(this.renderer);
    if (this.envTexture) {
      this.scene.environment = this.envTexture;
      this.scene.environmentIntensity = 0.45;
    }
    this.camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 90);
    this.camera.position.set(0.3, 2.45, 13.5);
    this.camera.lookAt(0, 2.1, -8);

    const root = new THREE.Group();
    this.scene.add(root);

    // Long corridor shell: wood floor, dark wallpaper walls, ceiling beams.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 54), this._mat('wood_floor', '#2b211a', { repeatX: 3, repeatY: 18, roughness: 0.62, metalness: 0.08 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -12);
    floor.receiveShadow = true;
    root.add(floor);

    const wallMat = this._mat('wallpaper', '#231a20', { repeatX: 12, repeatY: 2, roughness: 0.95 });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(54, 5.4), wallMat);
      wall.rotation.y = side * Math.PI / 2;
      wall.position.set(side * 4.2, 2.7, -12);
      wall.receiveShadow = true;
      root.add(wall);
      // Wainscot rail and skirting.
      const railMat = new THREE.MeshStandardMaterial({ color: '#2c1c13', roughness: 0.8 });
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 54), railMat);
      rail.position.set(side * 4.12, 1.15, -12);
      rail.castShadow = true;
      rail.receiveShadow = true;
      root.add(rail);
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 54), railMat);
      skirt.position.set(side * 4.1, 0.17, -12);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      root.add(skirt);
      // Door frames and pilasters along the hall.
      for (let i = 0; i < 6; i++) {
        const z = 8 - i * 7.5;
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.26, 4.9, 0.5), railMat);
        pilaster.position.set(side * 4.08, 2.45, z);
        pilaster.castShadow = true;
        pilaster.receiveShadow = true;
        root.add(pilaster);
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.5, 1.35), this._mat('wood_panel', '#3a2316', { roughness: 0.75 }));
        door.position.set(side * 4.12, 1.27, z - 2.2);
        door.castShadow = true;
        door.receiveShadow = true;
        root.add(door);
      }
    }
    // End wall with a tall gothic window.
    const endWall = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 5.4), wallMat);
    endWall.position.set(0, 2.7, -30);
    endWall.receiveShadow = true;
    root.add(endWall);
    const winTex = windowTexture();
    const winMat = new THREE.MeshBasicMaterial({ map: winTex, transparent: true, opacity: 0.9, color: '#9fb8ff' });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.4), winMat);
    win.position.set(0, 2.9, -29.9);
    root.add(win);
    // Rain streaks running down the tall end window.
    this.rainTex = rainTexture();
    if (this.rainTex) {
      this.rainTex.wrapS = this.rainTex.wrapT = THREE.RepeatWrapping;
      this.rainTex.repeat.set(1.6, 2.2);
      const rain = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 3.4),
        new THREE.MeshBasicMaterial({ map: this.rainTex, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      rain.position.set(0, 2.9, -29.84);
      root.add(rain);
    }
    const moon = new THREE.PointLight('#8ea8ff', 1.4, 26, 2);
    moon.position.set(0, 3.4, -26);
    this.scene.add(moon);
    this.lights.push({ light: moon, base: 1.4, flicker: false, phase: 0 });

    // Side windows with pale moonlight.
    for (const side of [-1, 1]) {
      for (const z of [-4, -18]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.1), new THREE.MeshBasicMaterial({ map: winTex, transparent: true, opacity: 0.72, color: '#8fa8ea' }));
        w.rotation.y = side * Math.PI / 2;
        w.position.set(side * 4.14, 2.5, z);
        root.add(w);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#7f9cff', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.position.set(side * 3.95, 2.5, z);
        halo.scale.setScalar(3.2);
        root.add(halo);
      }
    }

    // Flickering hall lamps, light pools and additive halos.
    const glow = glowTexture();
    const lampPositions = [[0, -2.5], [0, -14], [0, -25]];
    for (let i = 0; i < lampPositions.length; i++) {
      const [x, z] = lampPositions[i];
      // The middle lamp is a wide downward spot so it can cast one soft shadow
      // map (a point-light shadow needs six and is too heavy for the menu).
      const key = i === 1;
      const light = key
        ? new THREE.SpotLight('#ffb86a', 2.2, 17, Math.PI * 0.42, 0.75, 2)
        : new THREE.PointLight('#ffb86a', 2.2, 17, 2);
      light.position.set(x, 3.3, z);
      root.add(light);
      if (key) {
        light.target.position.set(x, 0, z);
        root.add(light.target);
        this.keyLight = light;
      }
      this.lights.push({ light, base: 2.0 + i * 0.15, flicker: i !== 1, phase: i * 2.3 });

      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.5, 0.42, 8, 1, true), new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 0.7, emissive: '#ffb86a', emissiveIntensity: 1.5, side: THREE.DoubleSide }));
      lamp.position.set(x, 3.62, z);
      lamp.castShadow = true;
      root.add(lamp);
      const cage = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 12), new THREE.MeshStandardMaterial({ color: '#17120e', roughness: 0.6, metalness: 0.6 }));
      cage.rotation.x = Math.PI / 2;
      cage.position.set(x, 3.4, z);
      cage.castShadow = true;
      root.add(cage);

      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#ffb86a', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.set(x, 3.32, z);
      halo.scale.setScalar(4.4);
      root.add(halo);
      this.halos.push({ sprite: halo, base: 0.5, phase: i * 1.7 });

      const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 7.5), new THREE.MeshBasicMaterial({ map: glow, color: '#ffb269', transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, 0.025, z);
      root.add(pool);
      this.pools.push({ mesh: pool, base: 0.24, phase: i * 1.1 });
    }

    // Soft light shaft through the end window.
    const rayMat = new THREE.MeshBasicMaterial({ map: glow, color: '#9db6ff', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 9), rayMat);
    ray.position.set(0, 2.2, -17);
    ray.rotation.x = -0.5;
    root.add(ray);
    this.ray = { mesh: ray, base: 0.12 };

    // Low drifting floor mist.
    const mistMat = new THREE.MeshBasicMaterial({ map: glow, color: '#8a7f9f', transparent: true, opacity: 0.08, depthWrite: false });
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), mistMat.clone());
      m.rotation.x = -Math.PI / 2;
      m.position.set((i % 2 ? 1 : -1) * 0.8, 0.28 + i * 0.03, 5 - i * 8);
      m.userData.baseX = m.position.x;
      m.userData.phase = i * 1.9;
      root.add(m);
      this.pools.push({ mesh: m, base: 0.075, phase: i * 2.2, mist: true, baseX: m.position.x });
    }

    // Slow dust motes in the lamp light.
    const dustCount = 90;
    const pos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 7.4;
      pos[i * 3 + 1] = 0.3 + Math.random() * 4.4;
      pos[i * 3 + 2] = 10 - Math.random() * 39;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffe2b8', size: 0.045, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    this.dust.frustumCulled = false;
    root.add(this.dust);

    // A pair of candelabra silhouettes for depth.
    for (const side of [-1, 1]) {
      const table = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 1.7), this._mat('wood_panel', '#2e1d13', { roughness: 0.75 }));
      table.position.set(side * 3.35, 0.82, -9 - (side > 0 ? 4 : 0));
      table.castShadow = true;
      root.add(table);
      for (const dx of [-0.24, 0.24]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), new THREE.MeshStandardMaterial({ color: '#24160e', roughness: 0.8 }));
        leg.position.set(side * 3.35 + dx, 0.4, -9 - (side > 0 ? 4 : 0));
        leg.castShadow = true;
        root.add(leg);
      }
    }

    this._resize = () => this.resize();
    window.addEventListener('resize', this._resize);
    this.resize();
  }

  resize() {
    if (!this.renderer) return;
    const w = Math.max(2, window.innerWidth);
    const h = Math.max(2, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Match gameplay quality: soft lamp shadows on Medium and up, off on Low. */
  setQuality(q = {}) {
    if (!this.renderer) return;
    const on = Boolean(q.shadows) && !this.failed;
    this.shadows = on;
    this.renderer.shadowMap.enabled = on;
    const key = this.keyLight;
    if (key) {
      if (on) {
        key.castShadow = true;
        key.shadow.mapSize.set(512, 512);
        key.shadow.camera.near = 0.4;
        key.shadow.camera.far = 17;
        key.shadow.bias = -0.002;
        key.shadow.normalBias = 0.04;
      } else {
        key.castShadow = false;
        key.shadow.map?.dispose?.();
        key.shadow.map = null;
      }
    }
    this.scene?.traverse((o) => { if (o.isMesh && o.material) o.material.needsUpdate = true; });
  }

  setReducedMotion(value) {
    this.reducedMotion = Boolean(value);
  }

  start() {
    if (this.failed || !this.renderer) return;
    this.canvas.style.display = 'block';
    if (this.active) return;
    this.active = true;
    this._last = performance.now();
    const tick = (now) => {
      if (!this.active) return;
      this.raf = requestAnimationFrame(tick);
      const menuEl = document.getElementById('menu');
      if (document.hidden || !menuEl || menuEl.classList.contains('hidden')) return;
      const dt = Math.min(0.05, Math.max(0, (now - this._last) / 1000));
      this._last = now;
      this.time += dt;
      this._frame(dt);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    this.active = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.canvas) this.canvas.style.display = 'none';
  }

  _frame(dt) {
    const t = this.time;
    const reduce = this.reducedMotion;
    // Slow camera drift down the corridor (still when Reduce motion is on).
    const drift = reduce ? 0 : Math.sin(t * 0.16) * 1.25;
    const sway = reduce ? 0 : Math.sin(t * 0.27) * 0.28;
    this.camera.position.set(0.3 + sway, 2.45 + (reduce ? 0 : Math.sin(t * 0.21) * 0.08), 13.5 + drift);
    this.camera.lookAt(0, 2.05, -8);

    for (const l of this.lights) {
      if (!l.flicker) continue;
      const f = Math.sin(t * 8.5 + l.phase) * Math.sin(t * 2.3 + l.phase * 2);
      const on = f > -0.82 ? 1 : 0.22;
      l.light.intensity = l.base * on;
    }
    for (const h of this.halos) {
      h.sprite.material.opacity = h.base * (0.82 + 0.18 * Math.sin(t * 2.4 + h.phase));
    }
    for (const p of this.pools) {
      if (p.mist) {
        p.mesh.position.x = p.baseX + Math.sin(t * 0.12 + p.phase) * 0.7;
        p.mesh.material.opacity = p.base * (0.75 + 0.25 * Math.sin(t * 0.3 + p.phase));
      } else {
        p.mesh.material.opacity = p.base * (0.82 + 0.18 * Math.sin(t * 2.1 + p.phase));
      }
    }
    if (this.ray) this.ray.mesh.material.opacity = this.ray.base * (0.8 + 0.2 * Math.sin(t * 0.6));
    if (this.rainTex) this.rainTex.offset.y = reduce ? 0 : -(t * 0.55) % 1;
    if (this.dust) {
      const attr = this.dust.geometry.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += Math.sin(t * 0.4 + i) * 0.0008 + dt * 0.015;
        arr[i + 1] += dt * 0.045;
        if (arr[i + 1] > 4.8) arr[i + 1] = 0.3;
        if (arr[i] > 3.8) arr[i] = -3.8;
      }
      attr.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
