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
  }
}
