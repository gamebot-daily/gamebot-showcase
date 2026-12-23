import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { COLORS, CAMERA_PRESETS } from '../config/constants.js';

const NoirPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uChroma: { value: 0.0 },
    uBulletTime: { value: 0.0 },
    uFlash: { value: 0.0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uChroma;
    uniform float uBulletTime;
    uniform float uFlash;
    varying vec2 vUv;

    void main() {
      vec2 dir = vUv - vec2(0.5);
      float dist = length(dir);
      vec2 off = dir * uChroma * 0.018;

      float r = texture2D(tDiffuse, vUv + off).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - off).b;
      vec3 col = vec3(r, g, b);

      // Bullet-time cool noir tint & edge shift
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 btCol = mix(col, vec3(luma * 0.72, luma * 1.05, luma * 1.24), 0.55);
      col = mix(col, btCol, uBulletTime);

      // Impact flash
      col += vec3(0.95, 0.35, 0.75) * uFlash * 0.38;

      // Subtle noir vignette
      float vig = smoothstep(0.95, 0.34, dist);
      col *= mix(0.66, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.bg);
    this.scene.fog = new THREE.Fog(COLORS.fog, 68, 210);

    this.camera = new THREE.PerspectiveCamera(47, window.innerWidth / window.innerHeight, 0.5, 320);

    const rendererOpts = { canvas, antialias: true, powerPreference: 'high-performance' };
    try {
      this.renderer = new THREE.WebGLRenderer(rendererOpts);
    } catch {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;
    try {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch {
      this.renderer.shadowMap.enabled = false;
    }

    this.composer = null;
    this.noirPass = null;
    this._initPostProcessing();

    this.camPresetIdx = 0;
    this.zoom = 1.18;
    this.shake = 0;
    this.chroma = 0;
    this.flash = 0;
    this.btBlend = 0;

    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.camPos = new THREE.Vector3(0, 24, 17);

    this._initLights();
    this._initSkylineAndRain();

    window.addEventListener('resize', () => this.onResize());
  }

  _initPostProcessing() {
    try {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.32, 0.4, 0.7);
      this.composer.addPass(bloom);

      this.noirPass = new ShaderPass(NoirPostShader);
      this.composer.addPass(this.noirPass);
    } catch {
      this.composer = null;
      this.noirPass = null;
    }
  }

  _initLights() {
    this.hemi = new THREE.HemisphereLight(0x88ccff, 0x101829, 0.95);
    this.scene.add(this.hemi);

    this.dirLight = new THREE.DirectionalLight(0xcceeff, 1.35);
    this.dirLight.position.set(18, 36, 22);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 110;
    const d = 32;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);

    this.moodLight = new THREE.PointLight(COLORS.cyan, 1.8, 70);
    this.moodLight.position.set(0, 14, 0);
    this.scene.add(this.moodLight);

    this.characterFill = new THREE.DirectionalLight(0xfff1e4, 3.15);
    this.characterFill.position.set(-10, 22, 14);
    this.scene.add(this.characterFill);

    this.characterRim = new THREE.DirectionalLight(0xe8f4ff, 1.35);
    this.characterRim.position.set(14, 8, -12);
    this.scene.add(this.characterRim);

    this.characterKey = new THREE.DirectionalLight(0xfff6ee, 1.55);
    this.characterKey.position.set(-4, 16, 10);
    this.scene.add(this.characterKey);
  }

  _initSkylineAndRain() {
    // Distant neon skyscrapers surrounding the rooftop arena
    this.skylineGroup = new THREE.Group();
    const bMat = new THREE.MeshStandardMaterial({
      color: 0x091121,
      roughness: 0.7,
      metalness: 0.5
    });
    const stripColors = [COLORS.cyan, COLORS.magenta, COLORS.violet, COLORS.gold];

    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2;
      const dist = 58 + (i % 4) * 14 + Math.random() * 10;
      const bw = 6 + Math.random() * 9;
      const bd = 6 + Math.random() * 9;
      const bh = 28 + Math.random() * 68;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;

      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
      b.position.set(x, bh * 0.5 - 46, z);
      this.skylineGroup.add(b);

      const neonColor = stripColors[i % stripColors.length];
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.2, 0.55, bd + 0.2),
        new THREE.MeshBasicMaterial({ color: neonColor })
      );
      strip.position.set(x, bh - 47.5, z);
      this.skylineGroup.add(strip);
    }
    this.scene.add(this.skylineGroup);

    // 3D Rain streaks
    const rainCount = 420;
    const positions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 32;
      const rz = (Math.random() - 0.5) * 70;
      const idx = i * 6;
      positions[idx] = rx;
      positions[idx + 1] = ry;
      positions[idx + 2] = rz;
      positions[idx + 3] = rx - 0.12;
      positions[idx + 4] = ry - 1.3;
      positions[idx + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0x77ccff,
      transparent: true,
      opacity: 0.22
    });
    this.rain = new THREE.LineSegments(rainGeo, rainMat);
    this.scene.add(this.rain);
  }

  cycleCameraPreset() {
    this.camPresetIdx = (this.camPresetIdx + 1) % CAMERA_PRESETS.length;
    return CAMERA_PRESETS[this.camPresetIdx].name;
  }

  adjustZoom(delta) {
    this.zoom = Math.max(0.7, Math.min(1.5, Number((this.zoom + delta).toFixed(2))));
    return this.zoom;
  }

  kickImpact(shake = 0.65, chroma = 1.0, flash = 0.5) {
    this.shake = Math.max(this.shake, shake);
    this.chroma = Math.max(this.chroma, chroma);
    this.flash = Math.max(this.flash, flash);
  }

  applySectorTheme(theme) {
    this._sectorTheme = theme;
    if (!theme) return;
    this.scene.background.setHex(theme.fog);
    this.scene.fog.color.setHex(theme.fog);
    this.hemi.color.setHex(theme.hemiSky || 0x88ccff);
    this.hemi.groundColor.setHex(theme.floor);
    this.moodLight.color.setHex(theme.accent);
    this.moodLight.intensity = 1.55;
  }

  updateMood(isLoud, time) {
    const accent = this._sectorTheme?.accent ?? COLORS.cyan;
    if (isLoud) {
      const pulse = 0.5 + Math.sin(time * 9) * 0.5;
      this.moodLight.color.setHex(COLORS.red);
      this.moodLight.intensity = 1.6 + pulse * 1.4;
    } else {
      this.moodLight.color.setHex(accent);
      this.moodLight.intensity = 1.55 + Math.sin(time * 0.7) * 0.12;
    }
  }

  updateCamera(realDt, targetX, targetZ, aimX, aimZ, isAiming, isTitleFlyover, time) {
    const preset = CAMERA_PRESETS[this.camPresetIdx];
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const portraitBoost = aspect < 1 ? Math.min(1.22, 1 / Math.max(0.7, aspect)) : 1.0;

    if (isTitleFlyover) {
      const ang = time * 0.18;
      this.camera.position.set(Math.cos(ang) * 28, 22, Math.sin(ang) * 24);
      this.camera.lookAt(0, 0, 0);
      return;
    }

    const aimScale = isAiming ? 1.08 : 1.0;
    const h = preset.height * this.zoom * portraitBoost * aimScale;
    const zOff = preset.zOffset * this.zoom * portraitBoost * aimScale;

    const lookX = targetX + (isAiming ? aimX * 4.2 : 0);
    const lookZ = targetZ + (isAiming ? aimZ * 4.2 : 0);

    const damp = 1 - Math.exp(-8.5 * realDt);
    this.camTarget.x += (lookX - this.camTarget.x) * damp;
    this.camTarget.z += (lookZ - this.camTarget.z) * damp;

    this.camPos.x += (this.camTarget.x - this.camPos.x) * damp;
    this.camPos.y += (h - this.camPos.y) * damp;
    this.camPos.z += (this.camTarget.z + zOff - this.camPos.z) * damp;

    const sx = (Math.random() - 0.5) * this.shake * 1.4;
    const sz = (Math.random() - 0.5) * this.shake * 1.4;
    this.shake = Math.max(0, this.shake - realDt * 3.8);

    this.camera.fov += (preset.fov - this.camera.fov) * damp;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(this.camPos.x + sx, this.camPos.y, this.camPos.z + sz);
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z);
  }

  updateEffects(realDt, isBulletTime) {
    // Rain fall
    const arr = this.rain.geometry.attributes.position.array;
    const speed = isBulletTime ? 7 : 38;
    for (let i = 0; i < arr.length; i += 6) {
      arr[i + 1] -= speed * realDt;
      arr[i + 4] -= speed * realDt;
      if (arr[i + 1] < -2) {
        const top = 28 + Math.random() * 8;
        arr[i + 1] = top;
        arr[i + 4] = top - 1.3;
      }
    }
    this.rain.geometry.attributes.position.needsUpdate = true;

    this.chroma = Math.max(0, this.chroma - realDt * 3.4);
    this.flash = Math.max(0, this.flash - realDt * 4.2);
    const targetBt = isBulletTime ? 1 : 0;
    this.btBlend += (targetBt - this.btBlend) * Math.min(1, realDt * 12);

    if (this.noirPass) {
      this.noirPass.uniforms.uChroma.value = this.chroma;
      this.noirPass.uniforms.uBulletTime.value = this.btBlend;
      this.noirPass.uniforms.uFlash.value = this.flash;
    }
  }

  render() {
    try {
      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    } catch {
      this.composer = null;
      this.noirPass = null;
      this.renderer.render(this.scene, this.camera);
    }
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
  }
}
