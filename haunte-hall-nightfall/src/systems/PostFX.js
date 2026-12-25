/**
 * PostFX.js — clean cinematic look: mild bloom on bright lights, a soft
 * vignette, a light clarity (unsharp) pass and a gentle natural colour grade.
 * Film grain and chromatic fringing are off so the image stays clean, sharp
 * and true to its colours. Special effects (damage flash, low-health drain,
 * monster-vision tint) stay. Low quality and the Screen effects setting skip
 * the composer and draw straight to the screen. The composer runs with 4x
 * MSAA so edges stay crisp, and it can step its effects down when the frame
 * rate drops.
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
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uVignette: { value: 0.24 },
    uGrain: { value: 0 },
    uChromatic: { value: 0 },
    uSaturation: { value: 0.94 },
    uSharpen: { value: 0.34 },
    uShadowTint: { value: new THREE.Vector3(1, 1, 1) },
    uHighlightTint: { value: new THREE.Vector3(1, 1, 1) },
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
    uniform float uSaturation;
    uniform float uSharpen;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uDamage;
    uniform float uLowHealth;
    uniform float uMonster;
    uniform vec2 uTexel;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }
    void main() {
      vec2 c = vUv - 0.5;
      float dist = length(c);
      vec2 dir = dist > 0.0001 ? c / dist : vec2(0.0);
      float chroma = uChromatic * (0.35 + dist * 2.2) + uDamage * 0.0018;
      vec3 col;
      if (uChromatic > 0.00001 || uDamage > 0.001) {
        vec2 off = dir * chroma;
        col.r = texture2D(tDiffuse, vUv + off).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - off).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Light clarity pass: brings back micro-detail without ringing.
      if (uSharpen > 0.001) {
        vec3 n = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
        vec3 blur = (n + s + e + w) * 0.25;
        float mask = 0.35 + 0.65 * smoothstep(0.0, 0.35, dot(col, vec3(0.2126, 0.7152, 0.0722)));
        col += (col - blur) * uSharpen * mask;
      }
      col = max(col, vec3(0.0));

      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // Natural colour: trim oversaturation a little, keep hues true.
      col = mix(vec3(lum), col, uSaturation);
      // Soft floor lift so deep shadows keep their shape instead of crushing.
      col += vec3(0.010) * (1.0 - smoothstep(0.0, 0.22, lum));

      // Gentle per-theme split tone: shadows and highlights drift by a few percent.
      vec3 skin = mix(uShadowTint, uHighlightTint, smoothstep(0.03, 0.5, lum));
      col *= skin;

      // Low health: drain color and darken the edges.
      col = mix(col, vec3(lum) * vec3(1.05, 0.82, 0.8), uLowHealth * (0.35 + dist * 0.55));

      // Monster vision: hot red tint with a slow pulse.
      float pulse = 0.5 + 0.5 * sin(uTime * 3.2);
      vec3 mon = mix(col * vec3(1.28, 0.58, 0.58) + vec3(0.045, 0.0, 0.015),
                     vec3(lum) * vec3(1.35, 0.42, 0.42), 0.25 + pulse * 0.14);
      col = mix(col, mon, uMonster);

      // Wide, gentle vignette; the room stays readable from edge to edge.
      float v = smoothstep(1.15, 0.32, dist);
      float vig = mix(1.0, v, clamp(uVignette * (0.8 + uLowHealth * 0.55 + uMonster * 0.25), 0.0, 1.0));
      col *= vig;

      // Optional fine grain (off by default so the image stays clean).
      if (uGrain > 0.0001) {
        float g = hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 137.0) - 0.5;
        col += g * uGrain * (0.5 + (1.0 - v) * 0.8);
      }

      // Damage flash: red edge bloom on hits.
      col = mix(col, vec3(0.82, 0.07, 0.05), clamp(uDamage, 0.0, 1.0) * (0.32 + dist * 0.9));

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

/** Subtle per-theme split tone. Values sit near 1.0 so colours stay true. */
export const THEME_GRADES = {
  classic:           { shadow: [0.98, 0.99, 1.03], highlight: [1.03, 1.00, 0.96] },
  'black-gothic':    { shadow: [0.99, 0.98, 1.03], highlight: [1.04, 1.00, 0.94] },
  'blood-victorian': { shadow: [1.00, 0.97, 0.98], highlight: [1.05, 0.99, 0.95] },
  'demonic-hellstone': { shadow: [1.04, 0.95, 0.92], highlight: [1.07, 0.98, 0.92] },
  'haunted-decay':   { shadow: [0.97, 1.00, 0.97], highlight: [1.01, 1.03, 0.95] },
  'abandoned-asylum': { shadow: [0.96, 1.00, 1.02], highlight: [0.99, 1.03, 1.02] },
  'possessed-mansion': { shadow: [1.00, 0.98, 0.98], highlight: [1.04, 1.01, 0.95] },
  'cursed-cathedral': { shadow: [0.96, 0.98, 1.05], highlight: [1.04, 1.01, 0.94] },
  'dark-ritual':     { shadow: [1.01, 0.95, 1.00], highlight: [1.06, 0.98, 0.98] },
  'corrupted-heaven': { shadow: [1.01, 1.00, 0.97], highlight: [1.06, 1.03, 0.94] },
  'nightmare-realm': { shadow: [0.99, 0.96, 1.05], highlight: [1.04, 0.99, 1.04] }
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
      // Multisampled HDR target: the composer would otherwise bypass the
      // canvas MSAA and leave jagged edges, so ask for 4x samples here.
      const maxSamples = renderer.capabilities?.maxSamples || 0;
      const samples = Math.max(1, Math.min(4, maxSamples || 4));
      const target = new THREE.WebGLRenderTarget(2, 2, {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        samples,
        depthBuffer: true,
        stencilBuffer: false
      });
      this.composer = new EffectComposer(renderer, target);
      this.composer.addPass(new RenderPass(scene, camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.2, 0.4, 0.86);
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
      this.bloom.strength = (q.bloom || 0) * (d >= 1 ? 0.6 : 1);
      this.bloom.radius = q.bloomRadius ?? 0.4;
      this.bloom.threshold = q.bloomThreshold ?? 0.86;
      this.bloom.enabled = bloomOn;
    }
    if (this.grade) {
      const u = this.grade.uniforms;
      u.uVignette.value = d >= 2 ? (q.vignette ?? 0.24) * 0.5 : (q.vignette ?? 0.24);
      // Grain and chromatic fringing stay off for a clean, crisp image.
      u.uGrain.value = 0;
      u.uChromatic.value = 0;
      u.uSaturation.value = d >= 1 ? 0.98 : 0.94;
      u.uSharpen.value = d >= 2 ? 0 : (q.sharpen ?? 0.34);
    }
  }

  resize(w, h, pixelRatio) {
    this._w = Math.max(2, Math.floor(w));
    this._h = Math.max(2, Math.floor(h));
    if (this.grade) this.grade.uniforms.uTexel.value.set(1 / this._w, 1 / this._h);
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

  /** Set the gentle per-theme colour grade. Unknown ids fall back to classic. */
  setThemeGrade(themeId) {
    if (!this.grade) return;
    const g = THEME_GRADES[themeId] || THEME_GRADES.classic;
    this.grade.uniforms.uShadowTint.value.fromArray(g.shadow);
    this.grade.uniforms.uHighlightTint.value.fromArray(g.highlight);
  }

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
