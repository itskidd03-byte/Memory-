/**
 * PostFX.js — optional film look: bloom on bright lights, a soft vignette,
 * fine grain, damage flash, low-health drain, monster-vision tint and
 * chromatic edges. Low quality and the Screen effects setting skip it and
 * draw straight to the screen. The composer runs at half-rate bloom and can
 * step its effects down when the frame rate drops.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export const AtmosphereShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.55 },
    uGrain: { value: 0.08 },
    uChromatic: { value: 0 },
    uDamage: { value: 0 },
    uLowHealth: { value: 0 },
    uMonster: { value: 0 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uDamage;
    uniform float uLowHealth;
    uniform float uMonster;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }
    void main() {
      vec2 c = vUv - 0.5;
      float dist = length(c);
      vec2 dir = dist > 0.0001 ? c / dist : vec2(0.0);
      float chroma = uChromatic * (0.35 + dist * 2.2) + uDamage * 0.0035;
      vec2 off = dir * chroma;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;

      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      // Low health: drain color and darken the edges.
      col = mix(col, vec3(lum) * vec3(1.05, 0.82, 0.8), uLowHealth * (0.35 + dist * 0.55));

      // Monster vision: hot red tint with a slow pulse.
      float pulse = 0.5 + 0.5 * sin(uTime * 3.2);
      vec3 mon = mix(col * vec3(1.28, 0.58, 0.58) + vec3(0.045, 0.0, 0.015),
                     vec3(lum) * vec3(1.35, 0.42, 0.42), 0.25 + pulse * 0.14);
      col = mix(col, mon, uMonster);

      // Vignette focuses the view on the room.
      float v = smoothstep(0.95, 0.24, dist);
      float vig = mix(1.0, v, clamp(uVignette * (0.8 + uLowHealth * 0.55 + uMonster * 0.25), 0.0, 1.0));
      col *= vig;

      // Fine animated film grain hides flat surfaces.
      float g = hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 137.0) - 0.5;
      col += g * uGrain * (0.5 + (1.0 - v) * 0.8);

      // Damage flash: red edge bloom on hits.
      col = mix(col, vec3(0.82, 0.07, 0.05), clamp(uDamage, 0.0, 1.0) * (0.32 + dist * 0.9));

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.composer = null;
    this.bloom = null;
    this.grade = null;
    this.output = null;
    this.failed = false;
    this.enabled = false;
    this.degradeLevel = 0;
    this._w = 2;
    this._h = 2;
    this._time = 0;
    try {
      this.composer = new EffectComposer(renderer);
      this.composer.addPass(new RenderPass(scene, camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.45, 0.55, 0.78);
      this.composer.addPass(this.bloom);
      this.grade = new ShaderPass(AtmosphereShader);
      this.composer.addPass(this.grade);
      this.output = new OutputPass();
      this.composer.addPass(this.output);
    } catch (err) {
      this.failed = true;
      this.composer = null;
      console.warn('[postfx] disabled', err?.message || err);
    }
  }

  /** Apply the quality tier and the player's Screen effects choice. */
  setQuality(q, settings = {}) {
    this.quality = q || {};
    this.settings = settings || {};
    this.degradeLevel = 0;
    this.enabled = !this.failed && Boolean(this.quality.postFx) && this.settings.postFx !== false;
    this._applyTier();
  }

  _applyTier() {
    const q = this.quality || {};
    const d = this.degradeLevel;
    const bloomOn = this.enabled && (q.bloom || 0) > 0 && d < 2;
    if (this.bloom) {
      this.bloom.strength = (q.bloom || 0) * (d >= 1 ? 0.75 : 1);
      this.bloom.radius = q.bloomRadius ?? 0.55;
      this.bloom.threshold = q.bloomThreshold ?? 0.78;
      this.bloom.enabled = bloomOn;
    }
    if (this.grade) {
      const u = this.grade.uniforms;
      u.uVignette.value = q.vignette ?? 0.55;
      u.uGrain.value = d >= 1 ? 0 : (q.grain || 0) * (this.enabled ? 1 : 0);
      u.uChromatic.value = d >= 1 ? 0 : (q.chromatic || 0);
    }
  }

  resize(w, h, pixelRatio) {
    this._w = Math.max(2, Math.floor(w));
    this._h = Math.max(2, Math.floor(h));
    if (!this.composer) return;
    this.composer.setPixelRatio(pixelRatio || 1);
    this.composer.setSize(this._w, this._h);
    this.bloom?.setSize(this._w, this._h);
  }

  /** Drop the heaviest effects first when the device struggles. */
  degrade() {
    if (!this.enabled) return false;
    if (this.degradeLevel >= 2) return false;
    this.degradeLevel++;
    this._applyTier();
    return true;
  }

  canDegrade() { return this.enabled && this.degradeLevel < 2; }

  setAtmosphere({ damage = 0, lowHealth = 0, monster = 0 } = {}) {
    if (!this.grade) return;
    const u = this.grade.uniforms;
    u.uDamage.value = Math.max(0, Math.min(1, damage));
    u.uLowHealth.value = Math.max(0, Math.min(1, lowHealth));
    u.uMonster.value = Math.max(0, Math.min(1, monster));
  }

  render(dt = 0) {
    if (!this.enabled || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this._time += dt;
    if (this.grade) this.grade.uniforms.uTime.value = this._time;
    this.composer.render(dt);
  }
}
