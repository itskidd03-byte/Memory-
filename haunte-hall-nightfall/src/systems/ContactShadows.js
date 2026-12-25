/**
 * ContactShadows.js — soft dark pools under characters, monsters and built
 * structures. They ground objects on the floor and give the same cheap
 * ambient-occlusion feel as baked contact shadows, without extra shadow maps.
 * A fixed pool of flat blended quads is reused each frame.
 */
import * as THREE from 'three';

let _blobTex = null;
function blobTexture() {
  if (_blobTex) return _blobTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.92)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.52)');
  g.addColorStop(0.78, 'rgba(0,0,0,0.14)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _blobTex = new THREE.CanvasTexture(c);
  return _blobTex;
}

export class ContactShadows {
  constructor(scene, max = 48) {
    this.max = max;
    this.pool = [];
    this.count = 0;
    this._used = 0;
    const map = blobTexture();
    this.geometry = new THREE.PlaneGeometry(1, 1);
    const base = new THREE.MeshBasicMaterial({
      map,
      color: '#000000',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    for (let i = 0; i < max; i++) {
      const mat = base.clone();
      const mesh = new THREE.Mesh(this.geometry, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.032;
      mesh.visible = false;
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.pool.push(mesh);
    }
    base.dispose();
  }

  begin() { this.count = 0; }

  /** Place one soft shadow pool. Radius is the object's footprint radius. */
  add(x, z, radius = 0.5, strength = 1) {
    if (this.count >= this.max) return;
    const mesh = this.pool[this.count++];
    mesh.position.set(x, 0.032 + (this.count % 9) * 0.0006, z);
    const s = Math.max(0.3, radius) * 3.1;
    mesh.scale.set(s, s, 1);
    mesh.material.opacity = 0.52 * strength;
    mesh.visible = true;
  }

  end() {
    for (let i = this.count; i < this._used; i++) {
      const m = this.pool[i];
      m.visible = false;
      m.material.opacity = 0;
    }
    this._used = this.count;
  }

  clear() {
    for (const m of this.pool) {
      m.visible = false;
      m.material.opacity = 0;
    }
    this._used = 0;
    this.count = 0;
  }
}
