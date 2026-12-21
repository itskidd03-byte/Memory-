/**
 * Effects.js — pooled particles and tracers. One particle draw call,
 * capped by the quality setting, so combat stays cheap on mobile.
 */
import * as THREE from 'three';

export class Effects {
  constructor(scene, quality) {
    this.scene = scene;
    this.max = quality.particles;
    this.count = 0;
    this.cursor = 0;

    const pos = new Float32Array(this.max * 3);
    const col = new Float32Array(this.max * 3);
    const size = new Float32Array(this.max);
    for (let i = 0; i < this.max; i++) pos[i * 3 + 1] = -100;
    this.vel = new Float32Array(this.max * 3);
    this.life = new Float32Array(this.max);
    this.maxLife = new Float32Array(this.max);
    this.grav = new Float32Array(this.max);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));

    const material = new THREE.PointsMaterial({
      size: 0.14, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, sizeAttenuation: true, blending: THREE.AdditiveBlending
    });
    this.points = new THREE.Points(this.geometry, material);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this._color = new THREE.Color();

    // tracer pool
    this.tracers = [];
    const tracerMat = new THREE.LineBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.85 });
    for (let i = 0; i < 6; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, tracerMat.clone());
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      this.tracers.push({ line, life: 0 });
    }
    this.tracerCursor = 0;

    // Blood splats on the floor fade over several seconds.
    this.splats = [];
    const splatGeo = new THREE.CircleGeometry(0.42, 10);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#7a1414', transparent: true, opacity: 0, depthWrite: false });
      const m = new THREE.Mesh(splatGeo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.035;
      m.visible = false;
      m.renderOrder = 2;
      scene.add(m);
      this.splats.push({ mesh: m, life: 0, maxLife: 1, delay: 0, baseScale: 1 });
    }
    this.splatCursor = 0;
    this._bloodColors = ['#b81c1c', '#8a1212', '#5e0d0d'];
  }

  /** Red blood spray plus a floor splat. dir is an optional push direction. */
  blood(x, y, z, amount = 8, dir = null) {
    const posAttr = this.geometry.attributes.position;
    const colAttr = this.geometry.attributes.color;
    const n = Math.min(Math.max(2, Math.round(amount)), Math.floor(this.max * 0.2));
    const len = dir ? Math.hypot(dir.x || 0, dir.z || 0) : 0;
    const dx = len > 0.001 ? (dir.x || 0) / len : 0;
    const dz = len > 0.001 ? (dir.z || 0) / len : 0;
    const power = Math.min(2.6, 1.2 + amount * 0.07);
    for (let i = 0; i < n; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      posAttr.array[idx * 3] = x;
      posAttr.array[idx * 3 + 1] = y;
      posAttr.array[idx * 3 + 2] = z;
      const sp = power * (0.35 + Math.random() * 0.85);
      const a = Math.random() * Math.PI * 2;
      this.vel[idx * 3] = (dx * 1.6 + Math.cos(a) * 0.7) * sp;
      this.vel[idx * 3 + 1] = (0.4 + Math.random() * 1.4) * power * 0.55;
      this.vel[idx * 3 + 2] = (dz * 1.6 + Math.sin(a) * 0.7) * sp;
      this.life[idx] = this.maxLife[idx] = 0.4 + Math.random() * 0.55;
      this.grav[idx] = -7;
      this._color.set(this._bloodColors[Math.floor(Math.random() * this._bloodColors.length)]);
      colAttr.array[idx * 3] = this._color.r;
      colAttr.array[idx * 3 + 1] = this._color.g;
      colAttr.array[idx * 3 + 2] = this._color.b;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;

    const slot = this.splats[this.splatCursor];
    this.splatCursor = (this.splatCursor + 1) % this.splats.length;
    slot.mesh.position.set(x, 0.035, z);
    slot.baseScale = Math.max(0.75, Math.min(2.1, 0.7 + amount * 0.06));
    slot.mesh.scale.setScalar(slot.baseScale * 0.25);
    slot.mesh.material.opacity = 0;
    slot.mesh.material.color.set(this._bloodColors[this.splatCursor % this._bloodColors.length]);
    slot.mesh.rotation.z = Math.random() * Math.PI * 2;
    slot.mesh.visible = true;
    slot.life = 0;
    slot.delay = 0.12;
    slot.maxLife = 10;
  }

  spawnBurst(x, y, z, color, amount = 8, power = 2) {
    const c = this._color.set(color);
    const posAttr = this.geometry.attributes.position;
    const colAttr = this.geometry.attributes.color;
    const n = Math.min(amount, Math.floor(this.max * 0.25));
    for (let i = 0; i < n; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      posAttr.array[idx * 3] = x;
      posAttr.array[idx * 3 + 1] = y;
      posAttr.array[idx * 3 + 2] = z;
      const sp = power * (0.5 + Math.random());
      const a = Math.random() * Math.PI * 2;
      const up = 0.4 + Math.random() * 1.6;
      this.vel[idx * 3] = Math.cos(a) * sp * 0.5;
      this.vel[idx * 3 + 1] = up * power * 0.5;
      this.vel[idx * 3 + 2] = Math.sin(a) * sp * 0.5;
      this.life[idx] = this.maxLife[idx] = 0.35 + Math.random() * 0.6;
      this.grav[idx] = -3.5;
      colAttr.array[idx * 3] = c.r;
      colAttr.array[idx * 3 + 1] = c.g;
      colAttr.array[idx * 3 + 2] = c.b;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  tracer(x1, y1, z1, x2, y2, z2, color = '#ffd27a') {
    const t = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % this.tracers.length;
    const arr = t.line.geometry.attributes.position.array;
    arr[0] = x1; arr[1] = y1; arr[2] = z1;
    arr[3] = x2; arr[4] = y2; arr[5] = z2;
    t.line.geometry.attributes.position.needsUpdate = true;
    t.line.material.color.set(color);
    t.line.material.opacity = 0.9;
    t.line.visible = true;
    t.life = 0.08;
  }

  update(dt) {
    const posAttr = this.geometry.attributes.position;
    const arr = posAttr.array;
    let any = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        arr[i * 3 + 1] = -100;
        continue;
      }
      this.vel[i * 3 + 1] += this.grav[i] * dt;
      arr[i * 3] += this.vel[i * 3] * dt;
      arr[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      arr[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (arr[i * 3 + 1] < 0.05) {
        arr[i * 3 + 1] = 0.05;
        this.vel[i * 3 + 1] *= -0.25;
        this.vel[i * 3] *= 0.6;
        this.vel[i * 3 + 2] *= 0.6;
      }
    }
    if (any) posAttr.needsUpdate = true;
    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        t.line.material.opacity = Math.max(0, t.life / 0.08) * 0.9;
        if (t.life <= 0) t.line.visible = false;
      }
    }
    for (const s of this.splats) {
      if (!s.mesh.visible) continue;
      if (s.delay > 0) { s.delay -= dt; continue; }
      s.life += dt;
      const grow = Math.min(1, s.life / 0.25);
      s.mesh.scale.setScalar(s.baseScale * (0.25 + 0.75 * grow));
      s.mesh.material.opacity = Math.min(0.55, s.life * 4) * Math.max(0, 1 - s.life / s.maxLife);
      if (s.life >= s.maxLife) {
        s.mesh.visible = false;
        s.mesh.material.opacity = 0;
      }
    }
  }
}
