import * as THREE from 'three';
import { COLORS, GAME_CONFIG } from '../config/constants.js';
import { CYBERWARE_CATALOG } from '../config/cyberware.js';
import { getSectorById, generateEndlessSector } from '../config/levels.js';
import { SoundEngine } from '../audio/SoundEngine.js';
import { SceneManager } from './SceneManager.js';
import { WireSystem } from '../systems/WireSystem.js';
import { EchoSystem } from '../systems/EchoSystem.js';
import { ReplaySystem } from '../systems/ReplaySystem.js';
import {
  clamp,
  dist2D,
  pointInPolygon,
  raycastAABBs,
  resolveCircleAABB
} from '../systems/Collision.js';
import {
  getFloorTexture,
  createPlayerMesh,
  createEnemyMesh,
  createWallMesh,
  createPropMesh,
  createExtractionPad,
  spawnBisectedHalves
} from '../entities/MeshFactory.js';
import { createEnemyState, updateEnemyAI, resolveWallCollisions } from '../entities/EnemyAI.js';
import { getSectorTheme } from '../config/sectorThemes.js';
import { spawnSectorDressings } from '../entities/setDressing.js';
import {
  getCharacterModelsStatus,
  tickCharacterAnimations,
  triggerCharacterHit
} from '../entities/CharacterModels.js';
import { HUD } from '../ui/HUD.js';
import { Minimap } from '../ui/Minimap.js';
import { Overlays } from '../ui/Overlays.js';
import { WorldFxLayer } from '../ui/WorldFxLayer.js';

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/** Keeps dash travel distance close to constant-speed dash after ease-out scaling. */
const DASH_EASE_INTEGRAL_NORM = 1 / (0.35 + 0.95 / 3);

const MAX_KILL_FX_PARTS = 96;

let KILL_FX_SHARED = null;
function getKillFxShared() {
  if (KILL_FX_SHARED) return KILL_FX_SHARED;
  const ringGeo = new THREE.RingGeometry(0.55, 0.88, 32);
  ringGeo.rotateX(-Math.PI * 0.5);
  KILL_FX_SHARED = {
    flashGeo: new THREE.SphereGeometry(1, 10, 10),
    ringGeo,
    shardBoxGeo: new THREE.BoxGeometry(0.2, 0.2, 0.2),
    shardTetGeo: new THREE.TetrahedronGeometry(0.24, 0)
  };
  return KILL_FX_SHARED;
}

export class GameEngine {
  constructor() {
    this.canvas = document.getElementById('webgl-canvas');
    this.sceneMgr = new SceneManager(this.canvas);
    this.playerKeyLight = new THREE.PointLight(0xe8f4ff, 3.1, 36, 1.45);
    this.playerKeyLight.position.set(0, 2.8, 0);
    this.sceneMgr.scene.add(this.playerKeyLight);
    this.sound = new SoundEngine();
    this.wireSystem = new WireSystem(this.sceneMgr.scene);
    this.echoSystem = new EchoSystem(this.sceneMgr.scene);
    this.replaySystem = new ReplaySystem();
    this.hud = new HUD();
    this.minimap = new Minimap(document.getElementById('minimap-canvas'));
    this.overlays = new Overlays();
    this.worldFx = new WorldFxLayer();

    this.replayOverlay = document.getElementById('replay-overlay');
    this.replayTimerEl = document.getElementById('replay-timer');

    // Arena dynamic groups
    this.levelGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.sceneMgr.scene.add(this.levelGroup);
    this.sceneMgr.scene.add(this.fxGroup);

    // Player mesh & aim preview
    this.playerMesh = createPlayerMesh();
    this.sceneMgr.scene.add(this.playerMesh);
    this._initAimVisuals();

    // Persistent campaign run state
    this.runState = this._freshRunState();
    this.mode = 'title'; // 'title' | 'playing' | 'paused' | 'replay' | 'overlay'
    this.sector = null;
    this.walls = [];
    this.laserGates = [];
    this.props = [];
    this.enemies = [];
    this.projectiles = [];
    this.debris = [];
    this.shockwaves = [];
    this.killFx = [];
    this.slashArcs = [];
    this._sectorCompleteCtx = null;
    this.linkLines = [];
    this.sniperLasers = new Map();
    this.bossPhaseLight = null;
    this.decoy = null;
    this.extractPad = null;
    this.characterModels = getCharacterModelsStatus();
    this.extractUnlocked = false;
    this.recorderStolen = false;
    this.recorderHold = 0;
    this.recorderHoldArmed = false;
    this.helipadHunt = false;
    this.carryRecorderMesh = null;

    // Sector stats
    this.sectorScore = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.sectorSnaps = 0;
    this.sectorGravityKills = 0;
    this.isLoud = false;
    this.alarmActive = false;
    this.alarmTimer = GAME_CONFIG.alarmCountdown;
    this.hitstop = 0;
    this.empCooldown = 0;
    this.parryWindow = 0;
    this.parryCooldown = 0;
    this.dashParryGrace = 0;

    // Player physics & state
    this.player = {
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      radius: GAME_CONFIG.playerRadius,
      shields: GAME_CONFIG.baseMaxShields,
      maxShields: GAME_CONFIG.baseMaxShields,
      dashes: GAME_CONFIG.baseMaxDashes,
      maxDashes: GAME_CONFIG.baseMaxDashes,
      dashRecharge: 0,
      chrono: 1.0,
      dashTime: 0,
      dashTotalTime: 0,
      glideTime: 0,
      dashVx: 0,
      dashVz: 0,
      dashStartX: 0,
      dashStartZ: 0,
      dashElement: 'normal',
      dashBounces: 0,
      invuln: 0,
      hitIds: new Set()
    };

    // Input state
    this.keys = new Set();
    this.chronoBtnHeld = false;
    this.chronoTapToggle = false;
    this.chronoTapSurgeLeft = 0;
    this._chronoBtnDownAt = 0;
    this._chronoPointerId = null;
    this.cinematicBurstTimer = 0;
    this.cinematicBurstPeak = 1;
    this.cinematicSlowScale = 1;
    this.pointerDown = false;
    this.dragStartScreen = null;
    this.dragCurrentScreen = null;
    this.aimDir = { x: 0, z: 0 };
    this._camBasisRight = new THREE.Vector3();
    this._camBasisUp = new THREE.Vector3();
    this.aimCancelled = false;
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this._touchPointerId = null;

    const storedGuide = localStorage.getItem('ghostline_guide_enabled');
    this.guideEnabled = storedGuide === null ? true : storedGuide === 'true';
    this.sectorSlingshotDashed = false;
    this.sectorKills = 0;

    this._bindInputs();

    // Load Sector 1 live behind Title Screen!
    this.loadSector(getSectorById('skyline_helipad'), true);
    this._showTitleMenu();

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _freshRunState() {
    return {
      isCampaign: true,
      isEndless: false,
      endlessWave: 1,
      currentTier: 1,
      clearedIds: [],
      ownedMods: [],
      credits: 150,
      totalScore: 0,
      bossPylonDisabled: false
    };
  }

  hasMod(id) {
    return this.runState.ownedMods.includes(id);
  }

  _initAimVisuals() {
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.4, 0),
      new THREE.Vector3(0, 0.4, 1),
      new THREE.Vector3(0, 0.4, 2)
    ]);
    const lineMat = new THREE.LineBasicMaterial({ color: COLORS.cyan, transparent: true, opacity: 0.9 });
    this.aimLine = new THREE.Line(lineGeo, lineMat);
    this.aimLine.visible = false;
    this.sceneMgr.scene.add(this.aimLine);

    const cancelGeo = new THREE.RingGeometry(0.78, 1.02, 32);
    cancelGeo.rotateX(-Math.PI * 0.5);
    const cancelMat = new THREE.MeshBasicMaterial({
      color: COLORS.red,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide
    });
    this.cancelRing = new THREE.Mesh(cancelGeo, cancelMat);
    this.cancelRing.position.y = 0.14;
    this.cancelRing.visible = false;
    this.sceneMgr.scene.add(this.cancelRing);

    const parryGeo = new THREE.RingGeometry(0.92, 1.28, 36);
    parryGeo.rotateX(-Math.PI * 0.5);
    const parryMat = new THREE.MeshBasicMaterial({
      color: COLORS.cyan,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide
    });
    this.parryShieldRing = new THREE.Mesh(parryGeo, parryMat);
    this.parryShieldRing.visible = false;
    this.fxGroup.add(this.parryShieldRing);
  }

  _getCameraGroundBasis() {
    const cam = this.sceneMgr.camera;
    cam.updateMatrixWorld();
    const m = cam.matrixWorld.elements;
    const rx = m[0];
    const rz = m[2];
    const rLen = Math.hypot(rx, rz) || 1;
    this._camBasisRight.set(rx / rLen, 0, rz / rLen);

    const ux = m[4];
    const uz = m[6];
    const uLen = Math.hypot(ux, uz) || 1;
    this._camBasisUp.set(ux / uLen, 0, uz / uLen);
    return this._camBasisRight;
  }

  _screenSlingshotPull() {
    if (!this.dragStartScreen || !this.dragCurrentScreen) {
      return { pullPx: 0, dirX: 0, dirZ: 0, inDeadzone: true };
    }
    const screenPullX = this.dragStartScreen.x - this.dragCurrentScreen.x;
    const screenPullUp = this.dragCurrentScreen.y - this.dragStartScreen.y;
    const pullPx = Math.hypot(screenPullX, screenPullUp);
    const deadzone = GAME_CONFIG.slingshotDeadzonePx;
    if (pullPx < deadzone) {
      return { pullPx, dirX: 0, dirZ: 0, inDeadzone: true };
    }
    this._getCameraGroundBasis();
    const right = this._camBasisRight;
    const up = this._camBasisUp;
    let dirX = right.x * screenPullX + up.x * screenPullUp;
    let dirZ = right.z * screenPullX + up.z * screenPullUp;
    const dirLen = Math.hypot(dirX, dirZ);
    if (dirLen < 1e-4) {
      return { pullPx, dirX: 0, dirZ: 0, inDeadzone: true };
    }
    dirX /= dirLen;
    dirZ /= dirLen;
    return { pullPx, dirX, dirZ, inDeadzone: false };
  }

  _isParryActive() {
    return this.parryWindow > 0 || this.player.dashTime > 0 || this.dashParryGrace > 0;
  }

  triggerBladeParry() {
    if (this.mode !== 'playing') return;
    if (this.parryCooldown > 0) {
      this.hud.pushCallout('PARRY COOLING DOWN', 'gold');
      return;
    }
    if (this.parryWindow > 0) return;
    this.sound.init();
    this.parryWindow = GAME_CONFIG.parryWindow;
    this.parryCooldown = GAME_CONFIG.parryCooldown;
    this.sound.playParry();
    this.parryShieldRing.visible = true;
    this.parryShieldRing.material.opacity = 0.9;
  }

  _executeBladeParry(pr) {
    if (pr.friendly) return false;
    const p = this.player;
    pr.friendly = true;
    pr.color = COLORS.cyan;
    pr.mesh.material.color.setHex(COLORS.cyan);

    const spd = Math.hypot(pr.vx, pr.vz);
    if (pr.owner && pr.owner.alive) {
      const dx = pr.owner.x - pr.x;
      const dz = pr.owner.z - pr.z;
      const len = Math.hypot(dx, dz) || 1;
      const outSpd = Math.max(spd * 2.2, 28);
      pr.vx = (dx / len) * outSpd;
      pr.vz = (dz / len) * outSpd;
    } else {
      pr.vx = -pr.vx * 2.2;
      pr.vz = -pr.vz * 2.2;
    }

    p.dashes = Math.min(p.maxDashes, p.dashes + 1);
    p.chrono = Math.min(1, p.chrono + 0.4);
    this._triggerCinematicSlowMo(0.28, 0.22);
    this.hitstop = Math.min(this.hitstop + GAME_CONFIG.hitstopParry, GAME_CONFIG.hitstopSnap);
    this.sound.playParry();
    this.sceneMgr.kickImpact(0.65, 0.75, 0.45);
    this._addScore(250);
    this.hud.pushCallout('BLADE PARRY +1 DASH!', '');
    this.parryCooldown = 0;

    if (this.hasMod('prism_blade')) {
      const baseAng = Math.atan2(pr.vx, pr.vz);
      for (const off of [-0.28, 0.28]) {
        this._spawnProjectile(pr.x, pr.z, Math.sin(baseAng + off), Math.cos(baseAng + off), 34, COLORS.cyan, null, true);
      }
    }
    return true;
  }

  _tryParryNearbyProjectiles() {
    if (!this._isParryActive()) return;
    for (const pr of this.projectiles) {
      if (pr.friendly) continue;
      if (dist2D(this.player.x, this.player.z, pr.x, pr.z) <= GAME_CONFIG.parryRadius) {
        this._executeBladeParry(pr);
      }
    }
  }

  _bindInputs() {
    const onAimMove = (clientX, clientY) => {
      if (!this.pointerDown || this.mode !== 'playing') return;
      this.dragCurrentScreen = { x: clientX, y: clientY };
      const { dirX, dirZ, inDeadzone } = this._screenSlingshotPull();
      if (!inDeadzone) {
        this.aimDir.x = dirX;
        this.aimDir.z = dirZ;
        this.aimCancelled = false;
      } else {
        this.aimCancelled = true;
      }
    };

    const onAimEnd = (clientX, clientY) => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      this._touchPointerId = null;
      this.aimLine.visible = false;
      this.cancelRing.visible = false;
      if (this.mode !== 'playing') return;

      this.dragCurrentScreen = { x: clientX, y: clientY };
      const { pullPx, dirX, dirZ, inDeadzone } = this._screenSlingshotPull();

      if (!inDeadzone) {
        const power = clamp(pullPx / GAME_CONFIG.slingshotMaxPullPx, 0.42, 1.0);
        this.launchDash(dirX, dirZ, power);
      }
      this.dragStartScreen = null;
      this.dragCurrentScreen = null;
    };

    const beginCanvasAim = (clientX, clientY) => {
      if (this.mode !== 'playing') return;
      this.sound.init();
      this.pointerDown = true;
      this.dragStartScreen = { x: clientX, y: clientY };
      this.dragCurrentScreen = { x: clientX, y: clientY };
      this.aimCancelled = false;
    };

    const touchOpts = { passive: false };

    const onTouchStart = (e) => {
      if (e.target !== this.canvas) return;
      if (this.mode !== 'playing') return;
      if (this._touchPointerId != null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      e.preventDefault();
      this._touchPointerId = t.identifier;
      beginCanvasAim(t.clientX, t.clientY);
    };

    const onTouchMove = (e) => {
      if (this._touchPointerId == null) return;
      const t = [...e.changedTouches].find((ct) => ct.identifier === this._touchPointerId)
        ?? [...e.touches].find((ct) => ct.identifier === this._touchPointerId);
      if (!t) return;
      e.preventDefault();
      onAimMove(t.clientX, t.clientY);
    };

    const onTouchEnd = (e) => {
      if (this._touchPointerId == null) return;
      const t = [...e.changedTouches].find((ct) => ct.identifier === this._touchPointerId);
      if (!t) return;
      e.preventDefault();
      onAimEnd(t.clientX, t.clientY);
    };

    const onTouchCancel = (e) => {
      if (this._touchPointerId == null) return;
      e.preventDefault();
      this.pointerDown = false;
      this._touchPointerId = null;
      this.aimLine.visible = false;
      this.cancelRing.visible = false;
    };

    this.canvas.addEventListener('touchstart', onTouchStart, touchOpts);
    window.addEventListener('touchmove', onTouchMove, touchOpts);
    window.addEventListener('touchend', onTouchEnd, touchOpts);
    window.addEventListener('touchcancel', onTouchCancel, touchOpts);

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      if (this.mode !== 'playing') return;
      this.sound.init();
      if (e.button === 2) {
        this.triggerEMP();
        return;
      }
      beginCanvasAim(e.clientX, e.clientY);
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      onAimMove(e.clientX, e.clientY);
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      onAimEnd(e.clientX, e.clientY);
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => {
      if (this.mode !== 'playing') return;
      e.preventDefault();
      const z = this.sceneMgr.adjustZoom(e.deltaY > 0 ? 0.08 : -0.08);
      this.hud.elZoom.textContent = `${z.toFixed(1)}x`;
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      this.keys.add(k);

      if (this.mode === 'replay' && (k === ' ' || k === 'escape' || k === 'enter')) {
        e.preventDefault();
        this._finishReplay();
        return;
      }
      if (k === 'escape') {
        if (this.mode === 'playing') this._pauseGame();
        else if (this.mode === 'paused') this._resumeGame();
        return;
      }
      if (this.mode !== 'playing') return;

      this.sound.init();
      if (k === 'e') this.triggerEMP();
      if (k === 'r') this.triggerEchoOrSwap();
      if (k === 'q') this.triggerBladeParry();
      if (k === 'f') {
        if (this.wireSystem.manualMode && this.wireSystem.pendingPolygons.length > 0) {
          this._detonateManualWeb();
        } else {
          this.triggerBladeParry();
        }
      }
      if (k === 'c') {
        const name = this.sceneMgr.cycleCameraPreset();
        this.hud.btnCam.textContent = `CAM: ${name}`;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    // HUD buttons
    document.getElementById('btn-cam-mode').onclick = () => {
      const name = this.sceneMgr.cycleCameraPreset();
      this.hud.btnCam.textContent = `CAM: ${name}`;
    };
    document.getElementById('btn-zoom-in').onclick = () => {
      const z = this.sceneMgr.adjustZoom(-0.1);
      this.hud.elZoom.textContent = `${z.toFixed(1)}x`;
    };
    document.getElementById('btn-zoom-out').onclick = () => {
      const z = this.sceneMgr.adjustZoom(0.1);
      this.hud.elZoom.textContent = `${z.toFixed(1)}x`;
    };
    document.getElementById('btn-audio').onclick = () => {
      this.sound.init();
      const muted = this.sound.toggleMute();
      this.hud.btnAudio.textContent = muted ? 'SFX OFF' : 'SFX ON';
    };
    document.getElementById('btn-pause').onclick = () => {
      if (this.mode === 'playing') this._pauseGame();
    };
    document.getElementById('btn-echo').onclick = () => {
      if (this.mode === 'playing') this.triggerEchoOrSwap();
    };
    document.getElementById('btn-emp').onclick = () => {
      if (this.mode === 'playing') this.triggerEMP();
    };
    document.getElementById('btn-web-mode').onclick = () => {
      if (this.mode === 'playing') this._toggleWebMode();
    };
    document.getElementById('btn-web-snap').onclick = () => {
      if (this.mode === 'playing') this._detonateManualWeb();
    };
    const btnParry = document.getElementById('btn-parry');
    if (btnParry) {
      btnParry.onclick = () => {
        if (this.mode === 'playing') this.triggerBladeParry();
      };
    }

    const btnChrono = document.getElementById('btn-chrono');
    const releaseChronoPointer = (e) => {
      if (this._chronoPointerId !== null && e.pointerId !== this._chronoPointerId) return;
      const heldMs = performance.now() - this._chronoBtnDownAt;
      this.chronoBtnHeld = false;
      if (heldMs < 280) {
        this.chronoTapToggle = !this.chronoTapToggle;
        this.chronoTapSurgeLeft = this.chronoTapToggle ? GAME_CONFIG.chronoTapSurgeSec : 0;
      }
      this._chronoPointerId = null;
    };
    btnChrono.addEventListener('pointerdown', (e) => {
      this._chronoPointerId = e.pointerId;
      this._chronoBtnDownAt = performance.now();
      this.chronoBtnHeld = true;
      try { btnChrono.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    btnChrono.addEventListener('pointerup', releaseChronoPointer);
    btnChrono.addEventListener('pointercancel', releaseChronoPointer);
    window.addEventListener('pointerup', (e) => {
      if (this.chronoBtnHeld && this._chronoPointerId === e.pointerId) releaseChronoPointer(e);
    });

    document.getElementById('btn-skip-replay').onclick = () => this._finishReplay();

    const btnGuide = document.getElementById('btn-guide');
    if (btnGuide) {
      btnGuide.onclick = () => {
        this.guideEnabled = !this.guideEnabled;
        localStorage.setItem('ghostline_guide_enabled', String(this.guideEnabled));
        this.hud.syncGuideToggle(this.guideEnabled);
        this.hud.updateGuide(this._computeGuideText());
      };
    }
  }

  _computeGuideText() {
    const enemiesAlive = this.enemies.filter((e) => e.alive).length;
    const terminalsLeft = this.props.filter(
      (p) => !p.destroyed && (p.type === 'power_node' || p.type === 'data_vault')
    ).length;

    if (!this.sectorSlingshotDashed) {
      return 'Pull back anywhere to aim in slow-mo, release to dash. Release inside the ring to cancel.';
    }
    if (this._isHelipadHeist()) {
      if (this.recorderStolen) {
        return 'Recorder stolen. Dash to the unlocked extraction pad. Remaining guards will hunt you.';
      }
      if (this.recorderHold > 0) {
        return 'Stay near the console. Hold still to steal the flight recorder.';
      }
      return 'Steal the flight recorder: stand near the locked console. Dashing through it will not take it.';
    }
    if (this.extractUnlocked) {
      return 'Dash into the glowing green Exit Portal to clear the sector!';
    }
    if (this.sectorKills > 0 && enemiesAlive > 0) {
      const px = this.player.x;
      const pz = this.player.z;
      const nearBarrel = this.props.some(
        (p) => !p.destroyed && p.type === 'plasma_barrel' && dist2D(px, pz, p.x, p.z) < 9
      );
      const nearTurret = this.props.some(
        (p) => !p.destroyed && p.type === 'hack_turret' && !p.hacked && dist2D(px, pz, p.x, p.z) < 9
      );
      if (nearBarrel) {
        return 'Orange plasma barrels chain-detonate — dash through one for a heroic blast (you\'re safe while dashing)!';
      }
      if (nearTurret) {
        return 'Dash, EMP, or wire-loop an amber turret to hack it — it will fire cyan bolts at hostiles.';
      }
    }
    if (this.sectorKills === 0 && enemiesAlive > 0) {
      return 'Dash through a red guard to slash them, or loop your wire around enemies to snap-kill them.';
    }
    if (enemiesAlive > 0 || terminalsLeft > 0) {
      return 'Clear remaining enemies & yellow terminals to unlock the green Exit Portal.';
    }
    return 'Clear remaining enemies & yellow terminals to unlock the green Exit Portal.';
  }

  _showTitleMenu() {
    this.mode = 'title';
    this.hud.setVisible(false);
    this.overlays.showTitle({
      onStartCampaign: () => {
        this.sound.init();
        this.runState = this._freshRunState();
        this.runState.isCampaign = true;
        this.overlays.showTowerMap(this.runState, (id) => this._deploySector(getSectorById(id)));
      },
      onLaunchSector: (id) => {
        this.sound.init();
        this.runState = this._freshRunState();
        this.runState.isCampaign = false;
        this.runState.credits = 650;
        this._deploySector(getSectorById(id));
      },
      onStartEndless: () => {
        this.sound.init();
        this.runState = this._freshRunState();
        this.runState.isCampaign = false;
        this.runState.isEndless = true;
        this.runState.endlessWave = 1;
        this._deploySector(generateEndlessSector(1));
      }
    });
  }

  _deploySector(sectorData) {
    if (sectorData.isShop) {
      this.mode = 'overlay';
      this.hud.setVisible(false);
      this._openRipperdoc();
      return;
    }
    this.overlays.hide();
    this.loadSector(sectorData, false);
    this.mode = 'playing';
    this.hud.setVisible(true);
    this.hud.updateMods(this.runState.ownedMods);
    this.hud.showBriefing(`${sectorData.code} // ${sectorData.name}`, sectorData.briefing);
    this.hud.syncGuideToggle(this.guideEnabled);
    this.hud.updateGuide(this._computeGuideText());
    this.replaySystem.startRecording();
  }

  _openRipperdoc() {
    const refresh = () => {
      this.overlays.showRipperdoc(
        this.runState,
        (modId) => {
          const mod = CYBERWARE_CATALOG.find((m) => m.id === modId);
          if (!mod || this.runState.credits < mod.cost) return;
          this.runState.credits -= mod.cost;
          this._installCyberware(modId);
          refresh();
        },
        () => {
          if (this.runState.credits < 200) return;
          this.runState.credits -= 200;
          this.player.shields = this.player.maxShields;
          refresh();
        },
        () => {
          if (!this.runState.clearedIds.includes('ripperdoc_clinic')) {
            this.runState.clearedIds.push('ripperdoc_clinic');
          }
          this.runState.currentTier = Math.min(6, this.runState.currentTier + 1);
          this.overlays.showTowerMap(this.runState, (id) => this._deploySector(getSectorById(id)));
        }
      );
    };
    refresh();
  }

  _installCyberware(modId) {
    if (!this.runState.ownedMods.includes(modId)) {
      this.runState.ownedMods.push(modId);
    }
    if (modId === 'overdrive_cap') {
      this.player.maxDashes = GAME_CONFIG.baseMaxDashes + 1;
      this.player.maxShields = GAME_CONFIG.baseMaxShields + 1;
      this.player.shields = Math.min(this.player.maxShields, this.player.shields + 1);
    }
    this.hud.updateMods(this.runState.ownedMods);
  }

  _pauseGame() {
    this.mode = 'paused';
    this.overlays.showPause({
      onResume: () => this._resumeGame(),
      onRestart: () => this._deploySector(this.sector),
      onTitle: () => this._showTitleMenu()
    });
  }

  _resumeGame() {
    this.overlays.hide();
    this.mode = 'playing';
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const obj = group.children[0];
      group.remove(obj);
    }
  }

  loadSector(sectorData, isPreviewOnly = false) {
    this.sector = sectorData;
    this._clearGroup(this.levelGroup);
    this._clearGroup(this.fxGroup);
    this.wireSystem.clear();
    this.echoSystem.reset();

    this.walls = [];
    this.laserGates = [];
    this.props = [];
    this.enemies = [];
    this.projectiles = [];
    this.debris = [];
    this.shockwaves = [];
    this.killFx = [];
    this.slashArcs = [];
    this._sectorCompleteCtx = null;
    this.linkLines = [];
    this.decoy = null;
    this.extractUnlocked = false;
    this.recorderStolen = false;
    this.recorderHold = 0;
    this.recorderHoldArmed = false;
    this.helipadHunt = false;
    this._setCarryRecorderVisible(false);
    this.sectorSlingshotDashed = false;
    this.sectorKills = 0;
    this.worldFx.clear();
    for (const ln of this.sniperLasers.values()) this.fxGroup.remove(ln);
    this.sniperLasers.clear();
    if (this.bossPhaseLight) {
      this.sceneMgr.scene.remove(this.bossPhaseLight);
      this.bossPhaseLight = null;
    }
    this.sectorScore = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.sectorSnaps = 0;
    this.sectorGravityKills = 0;
    this.isLoud = !!sectorData.isBoss;
    this.alarmActive = false;
    this.alarmTimer = GAME_CONFIG.alarmCountdown;
    this.empCooldown = 0;
    this.parryWindow = 0;
    this.parryCooldown = 0;
    this.dashParryGrace = 0;
    if (this.parryShieldRing) this.parryShieldRing.visible = false;
    this.cinematicBurstTimer = 0;
    this.cinematicBurstPeak = 1;
    this.cinematicSlowScale = 1;
    this.chronoTapToggle = false;
    this.chronoTapSurgeLeft = 0;
    this._syncChronoPresentation(false);

    const theme = getSectorTheme(sectorData.id);
    this.sceneMgr.applySectorTheme(theme);
    this.dressGroup = spawnSectorDressings(this.levelGroup, sectorData, theme);

    // Floor slab
    const floorTex = getFloorTexture();
    floorTex.repeat.set(sectorData.width / 8, sectorData.depth / 8);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      color: 0x4a8490,
      emissive: 0x0c343c,
      emissiveIntensity: 0.16,
      roughness: 0.56,
      metalness: 0.22
    });
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(sectorData.width, 1.2, sectorData.depth),
      floorMat
    );
    floor.position.y = -0.6;
    floor.receiveShadow = true;
    this.levelGroup.add(floor);

    // Closed perimeter walls (skip open abyss edges!)
    const hw = sectorData.width * 0.5;
    const hd = sectorData.depth * 0.5;
    const open = sectorData.openEdges || [];
    const perim = [];
    if (!open.includes('north')) perim.push({ x: 0, z: -hd - 0.5, w: sectorData.width + 2, d: 1, type: 'wall', perimeter: true });
    if (!open.includes('south')) perim.push({ x: 0, z: hd + 0.5,  w: sectorData.width + 2, d: 1, type: 'wall', perimeter: true });
    if (!open.includes('west'))  perim.push({ x: -hw - 0.5, z: 0, w: 1, d: sectorData.depth + 2, type: 'wall', perimeter: true });
    if (!open.includes('east'))  perim.push({ x: hw + 0.5,  z: 0, w: 1, d: sectorData.depth + 2, type: 'wall', perimeter: true });

    // Glowing danger edge strips on open abyss edges
    const edgeMat = new THREE.MeshBasicMaterial({ color: theme.accent2 || COLORS.magenta });
    if (open.includes('north')) { const s = new THREE.Mesh(new THREE.BoxGeometry(sectorData.width, 0.12, 0.28), edgeMat); s.position.set(0, 0.05, -hd + 0.14); this.levelGroup.add(s); }
    if (open.includes('south')) { const s = new THREE.Mesh(new THREE.BoxGeometry(sectorData.width, 0.12, 0.28), edgeMat); s.position.set(0, 0.05, hd - 0.14); this.levelGroup.add(s); }
    if (open.includes('west'))  { const s = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, sectorData.depth), edgeMat); s.position.set(-hw + 0.14, 0.05, 0); this.levelGroup.add(s); }
    if (open.includes('east'))  { const s = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, sectorData.depth), edgeMat); s.position.set(hw - 0.14, 0.05, 0); this.levelGroup.add(s); }

    for (const w of [...perim, ...(sectorData.walls || [])]) {
      const mesh = createWallMesh(w);
      this.levelGroup.add(mesh);
      this.walls.push({ ...w, broken: false, mesh });
    }

    // Laser Gates
    for (const g of (sectorData.laserGates || [])) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(g.w, 2.2, g.d),
        new THREE.MeshBasicMaterial({
          color: COLORS.red,
          transparent: true,
          opacity: 0.65
        })
      );
      mesh.position.set(g.x, 1.1, g.z);
      this.levelGroup.add(mesh);
      this.laserGates.push({ ...g, active: true, mesh });
    }

    // Props
    for (const p of (sectorData.props || [])) {
      const mesh = createPropMesh(p);
      this.levelGroup.add(mesh);
      const entry = { ...p, destroyed: false, mesh };
      if (p.type === 'plasma_barrel') {
        entry.pendingDetonation = false;
        entry.fuseTimer = 0;
        entry.chainIndex = 1;
        entry.playerHeroImmune = false;
      } else if (p.type === 'hack_turret') {
        entry.hacked = false;
        entry.hackTimer = 0;
        entry.fireCooldown = 0.35;
      }
      this.props.push(entry);
    }

    // Extraction Lift Pad
    this.extractPad = createExtractionPad(sectorData.extract.x, sectorData.extract.z);
    this.levelGroup.add(this.extractPad);

    // Enemies
    let eid = 1;
    for (const eSpec of (sectorData.enemies || [])) {
      const mesh = createEnemyMesh(eSpec.type);
      this.levelGroup.add(mesh);
      const st = createEnemyState(eid++, eSpec, mesh, this.runState.bossPylonDisabled);
      for (const py of st.pylons) {
        this.levelGroup.add(py.mesh);
      }
      this.enemies.push(st);
    }

    // Reset player at spawn
    this.player.maxDashes = GAME_CONFIG.baseMaxDashes + (this.hasMod('overdrive_cap') ? 1 : 0);
    this.player.maxShields = GAME_CONFIG.baseMaxShields + (this.hasMod('overdrive_cap') ? 1 : 0);
    if (!isPreviewOnly) {
      this.player.shields = Math.max(this.player.shields, Math.min(this.player.maxShields, 3));
    }
    this.player.dashes = this.player.maxDashes;
    this.player.chrono = 1.0;
    this.player.x = sectorData.spawn.x;
    this.player.z = sectorData.spawn.z;
    this.player.dashTime = 0;
    this.player.invuln = 0.6;
    this.playerMesh.position.set(this.player.x, 0, this.player.z);
  }

  _getSolidBoxes(includeGlass = true) {
    const boxes = [];
    for (const w of this.walls) {
      if (w.broken) continue;
      if (!includeGlass && (w.type === 'glass' || w.type === 'railing')) continue;
      boxes.push(w);
    }
    for (const g of this.laserGates) {
      if (g.active) boxes.push(g);
    }
    return boxes;
  }

  _breakStealth() {
    if (this.isLoud || this.alarmActive) return;
    const hasAlarm = this.props.some((p) => p.type === 'alarm' && !p.destroyed);
    if (hasAlarm) {
      this.alarmActive = true;
      this.alarmTimer = GAME_CONFIG.alarmCountdown;
      this.sound.playAlarm();
      this.hud.pushCallout('ALARM RELAY TRIGGERED — DESTROY IT!', 'magenta');
    }
  }

  launchDash(dx, dz, power = 1.0) {
    if (this.player.dashes <= 0) {
      this.hud.pushCallout('NO DASH CHARGES', 'magenta');
      return;
    }

    // Spawn Phantom Decoy if owned
    if (this.hasMod('phantom_decoy')) {
      this._spawnPhantomDecoy(this.player.x, this.player.z);
    }

    this.player.dashes--;
    this.player.dashTotalTime = GAME_CONFIG.dashDuration * (0.68 + power * 0.35);
    this.player.dashTime = this.player.dashTotalTime;
    this.player.glideTime = 0;
    this.player.vx = 0;
    this.player.vz = 0;
    const spd = GAME_CONFIG.dashSpeed;
    this.player.dashVx = dx * spd;
    this.player.dashVz = dz * spd;
    this.player.yaw = Math.atan2(dx, dz);
    this.player.dashStartX = this.player.x;
    this.player.dashStartZ = this.player.z;
    this.player.dashElement = this._detectNearbyElement(this.player.x, this.player.z);
    this.player.dashBounces = 0;
    this.player.hitIds.clear();

    this.sound.playDash();
    this.sectorSlingshotDashed = true;
    this._breakStealth();
  }

  _detectNearbyElement(x, z) {
    for (const p of this.props) {
      if (p.destroyed) continue;
      if (p.type === 'cryo_conduit' && dist2D(x, z, p.x, p.z) < 4.2) return 'cryo';
      if (p.type === 'volt_server' && dist2D(x, z, p.x, p.z) < 4.2) return 'volt';
    }
    return 'normal';
  }

  _commitWireSegment(ax, az, bx, bz, element, owner = 'player') {
    const closedPolys = this.wireSystem.addSegment(ax, az, bx, bz, element, owner);
    if (owner === 'player') {
      this.echoSystem.recordDash(ax, az, bx, bz, element, this.hasMod('twin_echo'));
    }
    if (closedPolys.length > 0) {
      this._executeVectorSnaps(closedPolys);
    }
  }

  _executeVectorSnaps(polygons) {
    let anyCoop = false;
    let totalHits = 0;

    for (const item of polygons) {
      const { poly, element, isCoopEcho } = item;
      if (isCoopEcho) anyCoop = true;

      const flashColor = isCoopEcho
        ? COLORS.violet
        : element === 'cryo' ? COLORS.ice : element === 'volt' ? COLORS.gold : COLORS.magenta;
      this.wireSystem.spawnPolygonFlash(poly, flashColor, 0.72, false);

      // Affect every enemy inside the closed polygon
      for (const e of this.enemies) {
        if (!e.alive || e.falling) continue;
        if (pointInPolygon(e.x, e.z, poly)) {
          totalHits++;
          if (element === 'cryo' && e.type !== 'boss_archon') {
            e.freezeTimer = 5.0;
            this.sound.playCryo();
            this.hud.pushCallout('CRYO SNAP // FROZEN SOLID!', 'ice');
          } else {
            const dmg = e.type === 'boss_archon' ? (isCoopEcho ? 4 : 3) : 3;
            this._damageEnemy(e, dmg, true, isCoopEcho ? COLORS.violet : COLORS.magenta, 'WIRE SNAP');
          }
        }
      }

      // Destroy projectiles inside polygon
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        if (pointInPolygon(pr.x, pr.z, poly)) {
          this.fxGroup.remove(pr.mesh);
          this.projectiles.splice(i, 1);
        }
      }

      // Destroy Power Nodes / Alarms / Canisters inside polygon
      for (const p of this.props) {
        if (p.destroyed) continue;
        if (pointInPolygon(p.x, p.z, poly)) {
          if (p.type === 'plasma_barrel' || p.type === 'hack_turret') {
            this._triggerInteractiveHazard(p);
          } else if (p.type === 'flight_recorder') {
            continue;
          } else if (p.type === 'alarm' || p.type === 'power_node' || p.type === 'cryo_canister' || p.type === 'data_vault' || p.type === 'data_cache') {
            this._triggerProp(p);
          }
        }
      }
    }

    this.sectorSnaps++;
    this.hitstop = GAME_CONFIG.hitstopSnap;
    this.sceneMgr.kickImpact(1.15, 1.35, 0.85);
    this.sound.playVectorSnap(anyCoop);
    this.echoSystem.addCharge(0.55);
    this.player.dashes = Math.min(this.player.maxDashes, this.player.dashes + 1);

    if (anyCoop) {
      this._addScore(650 + totalHits * 250);
      this.hud.pushCallout('CO-OP ECHO VECTOR SNAP!!', 'violet');
    } else {
      this._addScore(350 + totalHits * 180);
      this.hud.pushCallout(totalHits > 0 ? `VECTOR SNAP x${totalHits}!` : 'VECTOR SNAP!', 'magenta');
    }

    if (!this.wireSystem.manualMode) {
      this.wireSystem.clearSegmentsOnly();
    }
  }

  triggerEchoOrSwap() {
    if (this.echoSystem.canSwap()) {
      const swap = this.echoSystem.triggerPhaseSwap(this.player.x, this.player.z);
      if (!swap) return;
      this.player.x = swap.toX;
      this.player.z = swap.toZ;
      this.player.dashTime = 0;
      this.player.invuln = 0.45;
      this.playerMesh.position.set(this.player.x, 0, this.player.z);

      this._spawnShockwave(swap.fromX, swap.fromZ, 6.5, COLORS.violet);
      this._spawnShockwave(swap.toX, swap.toZ, 5.5, COLORS.cyan);
      this.sound.playPhaseSwap();
      this.sceneMgr.kickImpact(0.55, 0.9, 0.45);
      this.hud.pushCallout('PHASE-SWAP TELEPORT!', 'violet');

      // Cyberware synergies on Phase-Swap
      if (this.hasMod('twin_echo')) {
        for (const e of this.enemies) {
          if (e.alive && dist2D(e.x, e.z, swap.toX, swap.toZ) < 7.5) {
            e.stunTimer = 2.6;
          }
        }
      }
      if (this.hasMod('singularity_swap')) {
        for (const e of this.enemies) {
          if (e.alive && e.type !== 'boss_archon' && dist2D(e.x, e.z, swap.fromX, swap.fromZ) < 11) {
            const dx = swap.fromX - e.x;
            const dz = swap.fromZ - e.z;
            e.vx += dx * 2.4;
            e.vz += dz * 2.4;
          }
        }
        this.hud.pushCallout('SINGULARITY VORTEX!', 'violet');
      }
      return;
    }

    if (this.echoSystem.deploy(this.hasMod('twin_echo'))) {
      this.sound.playEchoDeploy();
      this.hud.pushCallout('TIME-ECHO DEPLOYED — PRESS [R] TO SWAP!', 'violet');
    } else if (this.echoSystem.history.length === 0) {
      this.hud.pushCallout('DASH ONCE TO RECORD ECHO PATH', 'violet');
    }
  }

  triggerEMP() {
    if (this.empCooldown > 0) return;
    this.empCooldown = GAME_CONFIG.empCooldown;
    this.sound.playEmp();
    this.sceneMgr.kickImpact(0.75, 0.85, 0.4);
    this._spawnShockwave(this.player.x, this.player.z, GAME_CONFIG.empRadius, COLORS.cyan);

    let hits = 0;
    for (const e of this.enemies) {
      if (!e.alive || e.falling) continue;
      if (dist2D(this.player.x, this.player.z, e.x, e.z) <= GAME_CONFIG.empRadius) {
        e.stunTimer = 3.2;
        if (e.type === 'shield') {
          const sh = e.mesh.getObjectByName('frontShield');
          if (sh) sh.visible = false;
          e.hp = 1;
        }
        this._damageEnemy(e, 1, false, COLORS.violet, 'EMP');
        hits++;
      }
    }
    // Clear nearby enemy projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.friendly && dist2D(this.player.x, this.player.z, p.x, p.z) <= GAME_CONFIG.empRadius) {
        this.fxGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
    for (const p of this.props) {
      if (p.destroyed) continue;
      if (p.type !== 'plasma_barrel' && p.type !== 'hack_turret') continue;
      if (dist2D(this.player.x, this.player.z, p.x, p.z) <= GAME_CONFIG.empRadius) {
        this._triggerInteractiveHazard(p);
      }
    }
    this.hud.pushCallout(hits > 0 ? `EMP PULSE // ${hits} STUNNED` : 'EMP PULSE!', '');
  }

  _toggleWebMode() {
    const manual = this.wireSystem.toggleManualMode();
    this.hud.pushCallout(manual ? 'WEB-WEAVE: MANUAL DETONATION [F]' : 'WEB-WEAVE: AUTO-SNAP', 'gold');
  }

  _detonateManualWeb() {
    const polys = this.wireSystem.detonateManualWeb();
    if (polys.length > 0) {
      this._executeVectorSnaps(polys);
    }
  }

  _spawnPhantomDecoy(x, z) {
    if (this.decoy) {
      this.fxGroup.remove(this.decoy.mesh);
    }
    const mesh = createPlayerMesh();
    mesh.position.set(x, 0, z);
    mesh.scale.set(0.92, 0.92, 0.92);
    this.fxGroup.add(mesh);
    this.decoy = { x, z, life: 2.5, mesh };
  }

  _activeKillFxCount() {
    return this.killFx.length;
  }

  _spawnCyberExplosion(x, z, color) {
    if (this._activeKillFxCount() >= MAX_KILL_FX_PARTS) return;
    const shared = getKillFxShared();

    const flashMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 2.4,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const flashMesh = new THREE.Mesh(shared.flashGeo, flashMat);
    flashMesh.position.set(x, 1.0, z);
    flashMesh.scale.setScalar(0.35);
    this.fxGroup.add(flashMesh);
    this.killFx.push({
      kind: 'flash',
      mesh: flashMesh,
      life: 0.18,
      maxLife: 0.18
    });

    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringMesh = new THREE.Mesh(shared.ringGeo, ringMat);
    ringMesh.position.set(x, 0.2, z);
    ringMesh.scale.setScalar(0.6);
    this.fxGroup.add(ringMesh);
    this.killFx.push({
      kind: 'ring',
      mesh: ringMesh,
      life: 0.35,
      maxLife: 0.35
    });

    const shardCount = 14 + Math.floor(Math.random() * 5);
    for (let i = 0; i < shardCount; i++) {
      if (this._activeKillFxCount() >= MAX_KILL_FX_PARTS) break;
      const geo = Math.random() < 0.5 ? shared.shardBoxGeo : shared.shardTetGeo;
      const shardMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.6,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, shardMat);
      mesh.position.set(x, 1.05 + Math.random() * 0.35, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = 5 + Math.random() * 9;
      this.fxGroup.add(mesh);
      this.killFx.push({
        kind: 'shard',
        mesh,
        life: 0.55,
        maxLife: 0.55,
        vx: Math.cos(ang) * spd,
        vy: 3.5 + Math.random() * 5.5,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 12,
        rz: (Math.random() - 0.5) * 12,
        bounced: false
      });
    }
  }

  _killCalloutLabel(cause) {
    if (cause === 'WIRE SNAP') return 'WIRE SNAP!';
    if (cause === 'PARRY') return 'PARRY KILL!';
    if (cause === 'EMP') return 'EMP SHOCK!';
    if (cause === 'BARREL') return 'BARREL BLAST!';
    if (cause === 'TURRET') return 'TURRET SHRED!';
    if (cause === 'gravity') return 'GRAVITY KILL!';
    return 'SLASHED!';
  }

  _pushKillCallout(cause) {
    const base = this._killCalloutLabel(cause);
    const text = this.combo > 1 ? `${base} x${this.combo}` : base;
    const cls = cause === 'WIRE SNAP' ? 'magenta' : cause === 'PARRY' ? 'cyan' : cause === 'BARREL' ? 'gold' : '';
    this.hud.pushCallout(text, cls);
  }

  _spawnBladeSlashArc(x, z, dirX, dirZ) {
    const len = Math.max(0.08, Math.hypot(dirX, dirZ));
    const nx = dirX / len;
    const nz = dirZ / len;
    const geo = new THREE.RingGeometry(0.95, 1.45, 24, 1, -Math.PI * 0.42, Math.PI * 0.84);
    geo.rotateX(-Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color: COLORS.cyan,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 1.1, z);
    mesh.rotation.y = Math.atan2(nx, nz);
    this.fxGroup.add(mesh);
    this.slashArcs.push({ mesh, life: 0.22, maxLife: 0.22 });
  }

  _spawnArmorSpark(x, z) {
    this._spawnShockwave(x, z, 2.2, COLORS.gold);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.random() * 0.6;
      const shardMat = new THREE.MeshBasicMaterial({
        color: COLORS.gold,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending
      });
      const mesh = new THREE.Mesh(getKillFxShared().shardBoxGeo, shardMat);
      mesh.position.set(x, 1.2, z);
      mesh.scale.setScalar(0.35);
      this.fxGroup.add(mesh);
      this.killFx.push({
        kind: 'shard',
        mesh,
        life: 0.28,
        maxLife: 0.28,
        vx: Math.cos(ang) * 6,
        vy: 2.2,
        vz: Math.sin(ang) * 6,
        rx: 8,
        rz: 6,
        bounced: true
      });
    }
  }

  _spawnCombatTag(enemy, cause) {
    this.worldFx.spawnCauseTag(enemy.x, 2.1, enemy.z, cause);
  }

  _spawnShockwave(x, z, maxR, color) {
    const geo = new THREE.RingGeometry(0.4, 0.85, 32);
    geo.rotateX(-Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.16, z);
    this.fxGroup.add(mesh);
    this.shockwaves.push({ mesh, life: 0.36, maxLife: 0.36, maxR });
  }

  _triggerKillCinematic(isBisect) {
    if (this.combo > 1 || isBisect) {
      this._triggerCinematicSlowMo(0.42, 0.18);
    } else {
      this._triggerCinematicSlowMo(0.22, 0.32);
    }
  }

  _triggerCinematicSlowMo(duration, peakScale) {
    if (this.cinematicBurstTimer <= 0) {
      this.cinematicBurstPeak = peakScale;
    } else {
      this.cinematicBurstPeak = Math.min(this.cinematicBurstPeak, peakScale);
    }
    this.cinematicBurstTimer = Math.max(this.cinematicBurstTimer, duration);
  }

  _updateCinematicSlowMo(realDt) {
    if (this.cinematicBurstTimer > 0) {
      this.cinematicBurstTimer -= realDt;
      const snap = 1 - Math.exp(-22 * realDt);
      this.cinematicSlowScale += (this.cinematicBurstPeak - this.cinematicSlowScale) * snap;
      if (this.cinematicBurstTimer <= 0) {
        this.cinematicBurstPeak = 1;
      }
    } else if (this.cinematicSlowScale < 0.999) {
      const ease = 1 - Math.exp(-7 * realDt);
      this.cinematicSlowScale += (1 - this.cinematicSlowScale) * ease;
    } else {
      this.cinematicSlowScale = 1;
    }
  }

  _getGameplayTimeScale(isBulletTime) {
    const aimScale = isBulletTime ? GAME_CONFIG.chronoTimeScale : 1;
    return Math.min(aimScale, this.cinematicSlowScale);
  }

  _syncChronoPresentation(isSlowActive) {
    const root = document.getElementById('game-root');
    if (root) root.classList.toggle('chrono-slow', isSlowActive);
    const btn = document.getElementById('btn-chrono');
    if (btn) btn.classList.toggle('active', isSlowActive);
  }

  _triggerInteractiveHazard(prop, opts = {}) {
    if (!prop || prop.destroyed) return;
    if (prop.type === 'plasma_barrel') {
      this.ignitePlasmaBarrel(prop, 1, opts);
    } else if (prop.type === 'hack_turret') {
      this._hackTurret(prop);
    }
  }

  ignitePlasmaBarrel(prop, chainIndex = 1, opts = {}) {
    if (!prop || prop.destroyed || prop.type !== 'plasma_barrel') return;
    if (prop.pendingDetonation) return;
    prop.pendingDetonation = true;
    prop.chainIndex = chainIndex;
    prop.playerHeroImmune = prop.playerHeroImmune || !!opts.playerHeroDash;
    const fuse = chainIndex > 1 ? GAME_CONFIG.plasmaBarrelChainFuse : 0;
    if (fuse <= 0) {
      this._detonatePlasmaBarrel(prop);
    } else {
      prop.fuseTimer = fuse;
    }
  }

  _detonatePlasmaBarrel(prop) {
    if (!prop || prop.destroyed) return;
    prop.destroyed = true;
    prop.mesh.visible = false;

    const { x, z } = prop;
    const chainIndex = prop.chainIndex || 1;
    const blastR = GAME_CONFIG.plasmaBarrelBlastRadius;

    this.sound.playBarrelBoom();
    this._triggerCinematicSlowMo(0.38, 0.2);
    this.sceneMgr.kickImpact(1.05, 1.25, 0.55);
    this._spawnShockwave(x, z, blastR, 0xff6a22);
    this._spawnShockwave(x, z, blastR * 0.75, COLORS.cyan);
    this._spawnBarrelExplosionFx(x, z);

    if (chainIndex >= 2) {
      this.hud.pushCallout(`CHAIN BLAST x${chainIndex}!`, 'gold');
      this.player.chrono = Math.min(1, this.player.chrono + 0.4);
      this._addScore(220 * chainIndex);
    } else {
      this._addScore(120);
    }

    for (const e of this.enemies) {
      if (!e.alive || e.falling) continue;
      if (dist2D(e.x, e.z, x, z) <= blastR) {
        this._damageEnemy(e, GAME_CONFIG.plasmaBarrelDamage, false, 0xff6a22, 'emp');
      }
    }

    if (!prop.playerHeroImmune && this.player.dashTime <= 0 && this.player.invuln <= 0) {
      if (dist2D(this.player.x, this.player.z, x, z) <= blastR) {
        this._damagePlayer();
      }
    }

    for (const other of this.props) {
      if (other === prop || other.destroyed || other.type !== 'plasma_barrel') continue;
      if (other.pendingDetonation) continue;
      if (dist2D(other.x, other.z, x, z) <= blastR) {
        this.ignitePlasmaBarrel(other, chainIndex + 1);
      }
    }
  }

  _spawnBarrelExplosionFx(x, z) {
    const shared = getKillFxShared();
    const emberColors = [0xff6a22, 0xff2e18, COLORS.cyan, 0xffbe2e];
    const shardCount = 18 + Math.floor(Math.random() * 7);
    for (let i = 0; i < shardCount; i++) {
      if (this._activeKillFxCount() >= MAX_KILL_FX_PARTS) break;
      const color = emberColors[i % emberColors.length];
      const geo = Math.random() < 0.55 ? shared.shardBoxGeo : shared.shardTetGeo;
      const shardMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.9,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, shardMat);
      mesh.position.set(x, 0.85 + Math.random() * 0.55, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 12;
      this.fxGroup.add(mesh);
      this.killFx.push({
        kind: 'shard',
        mesh,
        life: 0.68,
        maxLife: 0.68,
        vx: Math.cos(ang) * spd,
        vy: 4.5 + Math.random() * 7,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        bounced: false
      });
    }
  }

  _hackTurret(prop) {
    if (!prop || prop.destroyed || prop.type !== 'hack_turret' || prop.hacked) return;
    prop.hacked = true;
    prop.hackTimer = GAME_CONFIG.hackTurretDuration;
    prop.fireCooldown = 0.25;
    const head = prop.mesh.getObjectByName('headCore');
    if (head?.material) {
      head.material.emissive.setHex(COLORS.cyan);
      head.material.emissiveIntensity = 1.65;
      head.material.color.setHex(0x0a3040);
    }
    const ring = prop.mesh.getObjectByName('friendRing');
    if (ring?.material) ring.material.opacity = 0.78;
    this.sound.playParry();
    this.hud.pushCallout('TURRET HACKED!', 'cyan');
    this._addScore(200);
    this.player.chrono = Math.min(1, this.player.chrono + 0.25);
  }

  _updatePlasmaBarrelFuses(dt) {
    for (const p of this.props) {
      if (p.destroyed || p.type !== 'plasma_barrel' || !p.pendingDetonation) continue;
      p.fuseTimer -= dt;
      if (p.fuseTimer <= 0) {
        this._detonatePlasmaBarrel(p);
      }
    }
  }

  _updateHackTurrets(dt) {
    for (const p of this.props) {
      if (p.destroyed || p.type !== 'hack_turret' || !p.hacked) continue;
      if (this.extractUnlocked) {
        p.hacked = false;
        p.hackTimer = 0;
        const head = p.mesh.getObjectByName('headCore');
        if (head?.material) {
          head.material.emissive.setHex(COLORS.gold);
          head.material.emissiveIntensity = 1.1;
          head.material.color.setHex(0x3a3018);
        }
        const ring = p.mesh.getObjectByName('friendRing');
        if (ring?.material) ring.material.opacity = 0;
        continue;
      }
      p.hackTimer -= dt;
      if (p.hackTimer <= 0) {
        p.hacked = false;
        const headOff = p.mesh.getObjectByName('headCore');
        if (headOff?.material) {
          headOff.material.emissive.setHex(COLORS.gold);
          headOff.material.emissiveIntensity = 1.1;
          headOff.material.color.setHex(0x3a3018);
        }
        const ringOff = p.mesh.getObjectByName('friendRing');
        if (ringOff?.material) ringOff.material.opacity = 0;
        continue;
      }

      let target = null;
      let bestD = GAME_CONFIG.hackTurretRange;
      for (const e of this.enemies) {
        if (!e.alive || e.falling) continue;
        const d = dist2D(e.x, e.z, p.x, p.z);
        if (d < bestD) {
          bestD = d;
          target = e;
        }
      }

      const headGroup = p.mesh.getObjectByName('turretHead');
      if (headGroup) {
        headGroup.rotation.y += dt * 0.85;
        if (target) {
          const desired = Math.atan2(target.x - p.x, target.z - p.z);
          headGroup.rotation.y = lerpAngle(headGroup.rotation.y, desired, 1 - Math.exp(-9 * dt));
        }
      }

      p.fireCooldown -= dt;
      if (target && p.fireCooldown <= 0) {
        p.fireCooldown = GAME_CONFIG.hackTurretFireInterval;
        const dx = target.x - p.x;
        const dz = target.z - p.z;
        const len = Math.hypot(dx, dz) || 1;
        this._spawnProjectile(p.x, p.z, dx / len, dz / len, 28, COLORS.cyan, null, true);
      }
    }
  }

  _spawnProjectile(x, z, dx, dz, speed, color, owner, friendly = false) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(friendly ? 0.32 : 0.28, 8, 8),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.set(x, 1.1, z);
    this.fxGroup.add(mesh);
    this.projectiles.push({ x, z, vx: dx * speed, vz: dz * speed, color, owner, friendly, life: 3.5, mesh });
    if (!friendly) this.sound.playShoot();
  }

  _triggerProp(prop) {
    if (prop.destroyed) return;
    prop.destroyed = true;
    prop.mesh.visible = false;

    if (prop.type === 'alarm') {
      const anyLeft = this.props.some((p) => p.type === 'alarm' && !p.destroyed);
      if (!anyLeft) {
        this.alarmActive = false;
        this.hud.pushCallout('ALARM RELAY SILENCED — GHOST PRESERVED!', 'gold');
        this._addScore(250);
      }
      this.sound.playGlass();
    } else if (prop.type === 'power_node') {
      this.sound.playEmp();
      this._spawnShockwave(prop.x, prop.z, 5, COLORS.magenta);
      for (const g of this.laserGates) {
        if (g.nodeId === prop.id) {
          g.active = false;
          g.mesh.visible = false;
        }
      }
      this.hud.pushCallout('POWER NODE DESTROYED // LASER GATE DOWN!', 'magenta');
    } else if (prop.type === 'cryo_canister') {
      this.sound.playCryo();
      this._spawnShockwave(prop.x, prop.z, 7.5, COLORS.ice);
      for (const e of this.enemies) {
        if (e.alive && dist2D(e.x, e.z, prop.x, prop.z) < 7.5) {
          e.freezeTimer = 5.0;
        }
      }
      this.hud.pushCallout('CRYO CANISTER RUPTURED!', 'ice');
    } else if (prop.type === 'plasma_barrel') {
      this.sound.playEmp();
      this._spawnShockwave(prop.x, prop.z, 6.2, COLORS.gold);
      for (const e of this.enemies) {
        if (e.alive && !e.falling && dist2D(e.x, e.z, prop.x, prop.z) < 6.2) {
          this._damageEnemy(e, 3, false, COLORS.gold, 'BARREL');
        }
      }
      this.hud.pushCallout('PLASMA BARREL DETONATED!', 'gold');
    } else if (prop.type === 'data_vault') {
      this.runState.credits += 650;
      this.sound.playParry();
      this._spawnShockwave(prop.x, prop.z, 6, COLORS.gold);
      this.hud.pushCallout('DATA VAULT BREACHED +₵650 // LOUD PHASE!', 'gold');
      this._triggerLoudPhase();
    } else if (prop.type === 'data_cache') {
      this.runState.credits += GAME_CONFIG.helipadCacheCredits;
      this.sound.playParry();
      this._spawnShockwave(prop.x, prop.z, 4.2, COLORS.gold);
      this.hud.pushCallout(`DATA CACHE TAKEN +₵${GAME_CONFIG.helipadCacheCredits}`, 'gold');
      this._addScore(300);
    }
  }

  _triggerLoudPhase() {
    if (this.isLoud) return;
    this.isLoud = true;
    this.alarmActive = false;
    this.sound.playAlarm();
    this.sceneMgr.kickImpact(0.7, 0.8, 0.5);
    this.hud.pushCallout('LOUD PHASE // HEAVY ENFORCER BREACH!', 'magenta');

    // Spawn 1 reinforcement Enforcer near extraction pad
    if (this.sector && !this.sector.isBoss) {
      const spec = { type: 'enforcer', x: this.sector.extract.x * 0.75, z: this.sector.extract.z * 0.75 };
      const mesh = createEnemyMesh(spec.type);
      this.levelGroup.add(mesh);
      const enf = createEnemyState(900 + this.enemies.length, spec, mesh, false);
      this.enemies.push(enf);
    }
  }

  _damageEnemy(enemy, dmg, isBisect = false, fxColor = COLORS.magenta, cause = 'SLASH') {
    if (!enemy.alive) return;

    // ARCHON-IX takes reduced damage while Shield Pylons are alive
    if (enemy.type === 'boss_archon') {
      const livePylons = enemy.pylons.filter((p) => p.alive);
      if (livePylons.length > 0 && !isBisect) {
        this.hud.pushCallout('DESTROY ORBITING SHIELD PYLONS FIRST!', 'magenta');
        return;
      }
      if (livePylons.length > 0 && isBisect) {
        dmg = Math.max(1, Math.floor(dmg * 0.5));
      }
    }

    // Frozen shatter bonus!
    const wasFrozen = enemy.freezeTimer > 0;
    if (wasFrozen) {
      dmg = 99;
      this.sound.playCryo();
      this._spawnShockwave(enemy.x, enemy.z, 6, COLORS.ice);
      if (this.hasMod('cryo_resonance')) {
        for (const other of this.enemies) {
          if (other.alive && other !== enemy && dist2D(other.x, other.z, enemy.x, enemy.z) < 6.5) {
            other.freezeTimer = 4.0;
          }
        }
      }
      this.hud.pushCallout('CRYO SHATTER!', 'ice');
    }

    enemy.hp -= dmg;
    const survived = enemy.hp > 0;
    const tagLabel =
      survived && enemy.maxHp > 1 && dmg === 1 && cause === 'SLASH'
        ? 'ARMOR -1'
        : cause;
    this._spawnCombatTag(enemy, tagLabel);

    if (survived) {
      if (enemy.maxHp > 1 && dmg === 1) this._spawnArmorSpark(enemy.x, enemy.z);
      triggerCharacterHit(enemy.mesh);
      this.sceneMgr.kickImpact(0.35, 0.4, 0.2);
      return;
    }

    // Kill enemy
    const resolvedKind = isBisect ? 'WIRE SNAP' : cause;
    enemy.alive = false;
    enemy.dying = true;
    enemy.deathTimer = 0.85;
    this.sectorKills++;
    this._spawnCyberExplosion(enemy.x, enemy.z, fxColor);
    if (isBisect || wasFrozen) {
      spawnBisectedHalves(this.fxGroup, enemy.x, enemy.z, fxColor, this.debris);
    }

    // Link-Twin reboot check
    if (enemy.type === 'link_twin' && enemy.pairId) {
      const twin = this.enemies.find((o) => o !== enemy && o.pairId === enemy.pairId && o.alive);
      if (twin) {
        enemy.rebootTimer = 2.6;
        this.hud.pushCallout('LINK-TWIN REBOOTING IN 2.6s — KILL ITS PARTNER!', 'gold');
      }
    }

    // Rewards & Refreshes
    this.combo++;
    this.comboTimer = 4.2;
    this._addScore(200 * Math.min(6, this.combo));
    this.player.dashes = Math.min(this.player.maxDashes, this.player.dashes + 1);
    this.echoSystem.addCharge(this.hasMod('chrono_leech') ? 0.28 : 0.14);
    this.player.chrono = Math.min(1, this.player.chrono + 0.25);
    if (this.hasMod('chrono_leech')) {
      this.player.chrono = Math.min(1, this.player.chrono + 0.05);
    }
    this._triggerKillCinematic(isBisect);
    this.hitstop = Math.min(Math.max(this.hitstop, GAME_CONFIG.hitstopKill), GAME_CONFIG.hitstopSnap);
    this.sceneMgr.kickImpact(0.62, 0.65, 0.38);
    this._pushKillCallout(resolvedKind);

    this._checkSectorClear();
  }

  _addScore(pts) {
    this.sectorScore += pts;
    this.runState.totalScore += pts;
  }

  _isHelipadHeist() {
    return this.sector?.id === 'skyline_helipad';
  }

  _checkSectorClear() {
    if (this._isHelipadHeist()) return;
    if (this.extractUnlocked) return;
    const anyAlive = this.enemies.some((e) => e.alive || e.rebootTimer > 0);
    if (!anyAlive) {
      this.extractUnlocked = true;
      this.alarmActive = false;
      this.replaySystem.stopRecording();
      this._completeSector();
    }
  }

  _startWatchReplay() {
    if (!this.replaySystem.hasRecording()) return;
    this.overlays.hide();
    this.mode = 'replay';
    this.hud.setVisible(false);
    this.wireSystem.clearSegmentsOnly();
    for (const e of this.enemies) {
      e.mesh.visible = false;
    }
    if (this.replaySystem.startPlayback()) {
      this.replayOverlay.classList.remove('hidden');
    } else {
      this._showSectorCompleteOverlay();
    }
  }

  _finishReplay() {
    this.replaySystem.stopPlayback();
    this.replayOverlay.classList.add('hidden');
    for (const e of this.enemies) {
      e.mesh.visible = false;
    }
    this.playerMesh.position.set(this.player.x, 0, this.player.z);
    this._showSectorCompleteOverlay();
  }

  _unlockExtractPad() {
    this.hud.pushCallout(
      this._isHelipadHeist() ? 'EXTRACTION UNLOCKED — CARRY THE RECORDER OUT!' : 'SECTOR CLEAR — REACH EXTRACTION LIFT!',
      'gold'
    );
    if (this.extractPad) {
      const ring = this.extractPad.getObjectByName('padRing');
      const beam = this.extractPad.getObjectByName('padBeam');
      if (ring) ring.material.opacity = 0.95;
      if (beam) beam.material.opacity = 0.35;
    }
  }

  _completeSector() {
    if (this._sectorCompleteCtx) {
      this._showSectorCompleteOverlay();
      return;
    }

    const ghostClear = !this.isLoud && !this.sector.isBoss;
    const earned = (this.sector.reward || 350) + (ghostClear ? 500 : 0);
    this.runState.credits += earned;

    if (this.sector.specialBonus === 'boss_pylon_disable') {
      this.runState.bossPylonDisabled = true;
    }

    if (!this.runState.clearedIds.includes(this.sector.id)) {
      this.runState.clearedIds.push(this.sector.id);
    }

    // Boss victory check
    if (this.sector.isBoss) {
      this.mode = 'overlay';
      this.hud.setVisible(false);
      this.overlays.showEndScreen(true, this.runState, {
        onStartEndless: () => {
          this.runState.isEndless = true;
          this.runState.endlessWave = 1;
          this._deploySector(generateEndlessSector(1));
        },
        onRestart: () => this._deploySector(this.sector),
        onTitle: () => this._showTitleMenu()
      });
      return;
    }

    const summary = {
      score: Math.floor(this.sectorScore),
      earnedCredits: earned,
      ghostClear,
      snaps: this.sectorSnaps,
      gravityKills: this.sectorGravityKills
    };

    const advance = () => {
      this._sectorCompleteCtx = null;
      if (this.runState.isEndless) {
        this.runState.endlessWave++;
        this._deploySector(generateEndlessSector(this.runState.endlessWave));
      } else if (this.runState.isCampaign) {
        this.runState.currentTier = Math.min(6, this.runState.currentTier + 1);
        this.overlays.showTowerMap(this.runState, (id) => this._deploySector(getSectorById(id)));
      } else {
        this._showTitleMenu();
      }
    };

    this._sectorCompleteCtx = {
      summary,
      onPickMod: (modId) => {
        this._installCyberware(modId);
        advance();
      },
      onContinue: advance
    };
    this._showSectorCompleteOverlay();
  }

  _showSectorCompleteOverlay() {
    const ctx = this._sectorCompleteCtx;
    if (!ctx) return;
    this.mode = 'overlay';
    this.hud.setVisible(false);
    this.overlays.showCyberwareDraft(
      this.runState,
      ctx.summary,
      ctx.onPickMod,
      ctx.onContinue,
      {
        hasReplay: this.replaySystem.hasRecording(),
        onWatchReplay: () => this._startWatchReplay()
      }
    );
  }

  _damagePlayer() {
    if (this.player.invuln > 0 || this.player.dashTime > 0) return;
    this.player.shields--;
    this.player.invuln = 1.1;
    triggerCharacterHit(this.playerMesh);
    this.sound.playHit();
    this.sceneMgr.kickImpact(1.0, 1.2, 0.7);
    this.hud.pushCallout('SHIELD IMPACT!', 'magenta');

    if (this.player.shields <= 0) {
      this.mode = 'overlay';
      this.hud.setVisible(false);
      this.overlays.showEndScreen(false, this.runState, {
        onStartEndless: () => this._deploySector(generateEndlessSector(1)),
        onRestart: () => {
          this.player.shields = this.player.maxShields;
          this._deploySector(this.sector);
        },
        onTitle: () => this._showTitleMenu()
      });
    }
  }

  _resolveEnemyBounds(enemy) {
    const hw = this.sector.width * 0.5;
    const hd = this.sector.depth * 0.5;
    const open = this.sector.openEdges || [];

    // Check railings & breakable glass knockback
    for (const w of this.walls) {
      if (w.broken) continue;
      if (w.type === 'railing' || w.type === 'glass') {
        const res = resolveCircleAABB(enemy.x, enemy.z, enemy.radius, w);
        if (res.hit) {
          if (Math.hypot(enemy.vx, enemy.vz) > 7.5) {
            w.broken = true;
            w.mesh.visible = false;
            this.sound.playGlass();
          } else {
            enemy.x = res.x;
            enemy.z = res.z;
          }
        }
      }
    }

    resolveWallCollisions(enemy, this._getSolidBoxes(false));

    // Check open rooftop edge fall!
    if (
      (open.includes('east')  && enemy.x > hw + 0.5) ||
      (open.includes('west')  && enemy.x < -hw - 0.5) ||
      (open.includes('north') && enemy.z < -hd - 0.5) ||
      (open.includes('south') && enemy.z > hd + 0.5)
    ) {
      enemy.falling = true;
      enemy.vy = 2.0;
      this.sound.playGravityKill();
    }
  }

  _updateAimPreview() {
    if (!this.pointerDown || this.mode !== 'playing' || !this.dragStartScreen) {
      this.aimLine.visible = false;
      this.cancelRing.visible = false;
      return;
    }

    this.cancelRing.position.set(this.player.x, 0.14, this.player.z);
    this.cancelRing.visible = true;

    if (this.aimCancelled) {
      this.aimLine.visible = false;
      return;
    }

    const solid = this._getSolidBoxes(false);
    const hit = raycastAABBs(this.player.x, this.player.z, this.aimDir.x, this.aimDir.z, 16, solid);
    const pts = [new THREE.Vector3(this.player.x, 0.55, this.player.z)];

    if (hit) {
      pts.push(new THREE.Vector3(hit.x, 0.55, hit.z));
      // Ricochet bounce preview
      const dot = this.aimDir.x * hit.nx + this.aimDir.z * hit.nz;
      const rx = this.aimDir.x - 2 * dot * hit.nx;
      const rz = this.aimDir.z - 2 * dot * hit.nz;
      pts.push(new THREE.Vector3(hit.x + rx * 6.5, 0.55, hit.z + rz * 6.5));
    } else {
      pts.push(new THREE.Vector3(this.player.x + this.aimDir.x * 13, 0.55, this.player.z + this.aimDir.z * 13));
      pts.push(new THREE.Vector3(this.player.x + this.aimDir.x * 13, 0.55, this.player.z + this.aimDir.z * 13));
    }

    this.aimLine.geometry.setFromPoints(pts);
    this.aimLine.visible = true;
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const realDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const secTime = now * 0.001;

    if (this.mode === 'title' || this.mode === 'overlay' || this.mode === 'paused') {
      this.sceneMgr.updateCamera(realDt, 0, 0, 0, 0, false, this.mode === 'title', secTime);
      this.sceneMgr.updateEffects(realDt, false);
      this.sceneMgr.render();
      return;
    }

    if (this.mode === 'replay') {
      this._stepReplay(realDt, secTime);
      return;
    }

    this._updateCinematicSlowMo(realDt);

    // Hitstop freeze frames for crisp impact feel (timers still advance)
    if (this.hitstop > 0) {
      this.hitstop -= realDt;
      if (this.chronoTapToggle) {
        this.chronoTapSurgeLeft = Math.max(0, this.chronoTapSurgeLeft - realDt);
        if (this.chronoTapSurgeLeft <= 0) this.chronoTapToggle = false;
      }
      const slowFx = this.cinematicSlowScale < 0.92;
      this._syncChronoPresentation(slowFx);
      this.sceneMgr.updateEffects(realDt, slowFx);
      this.sceneMgr.render();
      if (this.hitstop > 0) return;
    }

    const chronoTapActive = this.chronoTapToggle && this.chronoTapSurgeLeft > 0;
    // Bullet-Time logic (holding drag OR Space/Shift OR HUD Chrono button / tap toggle)
    const wantsBT = this.pointerDown || this.keys.has(' ') || this.keys.has('shift')
      || this.chronoBtnHeld || (chronoTapActive && this.player.chrono > 0.03);
    const isBulletTime = wantsBT && this.player.chrono > 0.03;
    if (isBulletTime) {
      this.player.chrono = Math.max(0, this.player.chrono - GAME_CONFIG.chronoDrainRate * realDt);
      if (chronoTapActive && this.player.chrono <= 0.03) {
        this.chronoTapToggle = false;
        this.chronoTapSurgeLeft = 0;
      }
    } else {
      this.player.chrono = Math.min(1, this.player.chrono + GAME_CONFIG.chronoRegenRate * realDt);
    }
    if (chronoTapActive) {
      this.chronoTapSurgeLeft = Math.max(0, this.chronoTapSurgeLeft - realDt);
      if (this.chronoTapSurgeLeft <= 0) this.chronoTapToggle = false;
    }

    const dt = realDt * this._getGameplayTimeScale(isBulletTime);
    this._syncChronoPresentation(isBulletTime || this.cinematicSlowScale < 0.92);

    this.sound.update(realDt, isBulletTime, this.isLoud, this.combo);
    this.sceneMgr.updateMood(this.isLoud, secTime);

    this._updatePlayer(dt, realDt);
    this._updateEcho(dt);
    this._updateEnemies(dt);
    this._updateProjectiles(dt);
    this._updatePropsAndFX(dt, secTime);
    this.wireSystem.update(dt);
    this._updateAimPreview();

    // Capture frame for 100% Speed Action Replay
    this.replaySystem.capture(dt, {
      player: this.player,
      echo: this.echoSystem.active,
      enemies: this.enemies
    });

    // Update camera, effects, HUD & Minimap
    this.sceneMgr.updateCamera(
      realDt,
      this.player.x,
      this.player.z,
      this.aimDir.x,
      this.aimDir.z,
      this.pointerDown && !this.aimCancelled,
      false,
      secTime
    );
    this.sceneMgr.updateEffects(realDt, isBulletTime);
    this._updateCharacterLights();
    this.sceneMgr.render();

    const uiState = {
      sector: this.sector,
      player: this.player,
      walls: this.walls,
      laserGates: this.laserGates,
      props: this.props,
      enemies: this.enemies,
      wireSegments: this.wireSystem.segments,
      echo: this.echoSystem.active,
      echoCharge: this.echoSystem.charge,
      echoCanDeploy: this.echoSystem.canDeploy(),
      echoCanSwap: this.echoSystem.canSwap(),
      echoHasHistory: this.echoSystem.history.length > 0,
      extract: this.sector.extract,
      extractUnlocked: this.extractUnlocked,
      recorderStolen: this.recorderStolen,
      recorderHold: this.recorderHold,
      recorderHoldMax: GAME_CONFIG.helipadHoldSec,
      helipadHeist: this._isHelipadHeist(),
      isLoud: this.isLoud,
      alarmActive: this.alarmActive,
      alarmTimer: this.alarmTimer,
      alarmMax: GAME_CONFIG.alarmCountdown,
      credits: this.runState.credits,
      score: this.sectorScore,
      combo: this.combo,
      empCooldown: this.empCooldown,
      parryWindow: this.parryWindow,
      parryCooldown: this.parryCooldown,
      manualWeb: this.wireSystem.manualMode,
      pendingPolys: this.wireSystem.pendingPolygons.length
    };
    this.hud.update(uiState, this.sceneMgr.camera);
    this.hud.updateGuide(this._computeGuideText());
    this.minimap.render(uiState);
    this.worldFx.update(realDt, this.sceneMgr.camera, this.canvas, this.enemies);
  }

  _stepReplay(realDt, secTime) {
    const frame = this.replaySystem.stepPlayback(realDt);
    if (!frame) {
      this._finishReplay();
      return;
    }
    this.replayTimerEl.textContent = `00:${frame.t.toFixed(2).padStart(5, '0')}`;
    this.playerMesh.position.set(frame.px, 0, frame.pz);
    this.playerMesh.rotation.y = frame.pyaw;

    for (const snap of frame.enemies) {
      const e = this.enemies.find((en) => en.id === snap.id);
      if (!e) continue;
      e.mesh.visible = snap.alive;
      e.mesh.position.set(snap.x, snap.y, snap.z);
    }

    this.sceneMgr.updateCamera(realDt, frame.px, frame.pz, 0, 0, false, false, secTime);
    this.sceneMgr.updateEffects(realDt, false);
    this.sceneMgr.render();
  }

  _updatePlayer(dt, realDt) {
    const p = this.player;
    if (p.invuln > 0) p.invuln -= realDt;
    if (this.empCooldown > 0) this.empCooldown = Math.max(0, this.empCooldown - realDt);
    if (this.parryCooldown > 0) this.parryCooldown = Math.max(0, this.parryCooldown - realDt);
    if (this.parryWindow > 0) {
      this.parryWindow = Math.max(0, this.parryWindow - realDt);
      if (this.parryWindow <= 0) this.parryShieldRing.visible = false;
    }
    if (this.dashParryGrace > 0) this.dashParryGrace = Math.max(0, this.dashParryGrace - realDt);

    if (this.parryShieldRing.visible) {
      this.parryShieldRing.position.set(p.x, 0.2, p.z);
      const pulse = 1 + Math.sin(performance.now() * 0.022) * 0.12;
      this.parryShieldRing.scale.setScalar(pulse);
      this.parryShieldRing.material.opacity = 0.55 + this.parryWindow * 0.9;
    }

    if (this._isParryActive() && p.dashTime <= 0) {
      this._tryParryNearbyProjectiles();
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Alarm countdown
    if (this.alarmActive && !this.isLoud) {
      this.alarmTimer -= dt;
      if (this.alarmTimer <= 0) {
        this._triggerLoudPhase();
      }
    }

    // Dash charge regen
    if (p.dashes < p.maxDashes) {
      p.dashRecharge += dt;
      if (p.dashRecharge >= GAME_CONFIG.dashRechargeTime) {
        p.dashRecharge = 0;
        p.dashes++;
      }
    }

    const wasDashing = p.dashTime > 0;
    if (p.dashTime > 0) {
      const dashDirLen = Math.hypot(p.dashVx, p.dashVz) || 1;
      const dashDirX = p.dashVx / dashDirLen;
      const dashDirZ = p.dashVz / dashDirLen;
      const totalT = Math.max(0.001, p.dashTotalTime || p.dashTime);
      const u = 1 - p.dashTime / totalT;
      const ease = 0.35 + 0.95 * (1 - u) * (1 - u);
      const stepSpeed = GAME_CONFIG.dashSpeed * ease * DASH_EASE_INTEGRAL_NORM;
      const targetYaw = Math.atan2(dashDirX, dashDirZ);
      p.yaw = lerpAngle(p.yaw, targetYaw, 1 - Math.exp(-14 * realDt));

      // Sub-step dash for zero tunneling
      const steps = 3;
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        p.x += dashDirX * stepSpeed * sdt;
        p.z += dashDirZ * stepSpeed * sdt;

        // Refresh elemental charge if passing near Cryo Conduit / Volt Server
        const nearEl = this._detectNearbyElement(p.x, p.z);
        if (nearEl !== 'normal') p.dashElement = nearEl;

        // Shatter glass walls / railings while dashing!
        for (const w of this.walls) {
          if (w.broken) continue;
          if (w.type === 'glass' || w.type === 'railing') {
            const res = resolveCircleAABB(p.x, p.z, p.radius + 0.35, w);
            if (res.hit) {
              w.broken = true;
              w.mesh.visible = false;
              this.sound.playGlass();
              p.dashes = Math.min(p.maxDashes, p.dashes + 1);
              this.hud.pushCallout('GLASS SHATTER +1 DASH!', '');
            }
          }
        }

        // Ricochet off solid walls & laser gates
        for (const box of this._getSolidBoxes(false)) {
          const res = resolveCircleAABB(p.x, p.z, p.radius, box);
          if (res.hit) {
            p.x = res.x;
            p.z = res.z;
            // Anchor wire at wall bounce point!
            this._commitWireSegment(p.dashStartX, p.dashStartZ, p.x, p.z, p.dashElement, 'player');
            p.dashStartX = p.x;
            p.dashStartZ = p.z;

            const dot = p.dashVx * res.nx + p.dashVz * res.nz;
            p.dashVx -= 2 * dot * res.nx;
            p.dashVz -= 2 * dot * res.nz;
            p.yaw = Math.atan2(p.dashVx, p.dashVz);
            p.dashBounces++;
            this.sound.playBounce(p.dashBounces);

            if (this.hasMod('ricochet_overclock')) {
              p.chrono = Math.min(1, p.chrono + 0.25);
            }
            break;
          }
        }

        // Slash enemies & ARCHON pylons + Kinetic Billiards knockback
        const slashR = GAME_CONFIG.slashRadius * (1 + (this.hasMod('ricochet_overclock') ? p.dashBounces * 0.25 : 0));
        for (const e of this.enemies) {
          if (!e.alive || e.falling) continue;

          // Boss Shield Pylons
          if (e.type === 'boss_archon') {
            for (const py of e.pylons) {
              if (!py.alive) continue;
              if (dist2D(p.x, p.z, py.mesh.position.x, py.mesh.position.z) < 1.9) {
                py.alive = false;
                py.mesh.visible = false;
                this.sound.playParry();
                this._spawnShockwave(py.mesh.position.x, py.mesh.position.z, 4, COLORS.cyan);
                this.hud.pushCallout('ARCHON SHIELD PYLON DESTROYED!', 'gold');
              }
            }
          }

          if (!p.hitIds.has(e.id) && dist2D(p.x, p.z, e.x, e.z) <= slashR + e.radius * 0.5) {
            p.hitIds.add(e.id);

            // Check front shield block on Shield Drones
            const shielded = e.type === 'shield' && e.stunTimer <= 0 && e.freezeTimer <= 0 && e.hp > 1;
            if (shielded) {
              const toPlayerX = p.x - e.x;
              const toPlayerZ = p.z - e.z;
              const frontDot = Math.sin(e.yaw) * toPlayerX + Math.cos(e.yaw) * toPlayerZ;
              if (frontDot > 0.35) {
                this.sound.playBounce(2);
                this.hud.pushCallout('SHIELD BLOCKED — FLANK, EMP, OR SNAP!', 'gold');
                continue;
              }
            }

            this.sound.playSlash(this.combo + 1);
            const kbMult = this.hasMod('gravity_gauntlets') ? 1.8 : 1.0;
            const dMag = Math.max(0.1, Math.hypot(p.dashVx, p.dashVz));
            e.vx += (p.dashVx / dMag) * 26 * kbMult;
            e.vz += (p.dashVz / dMag) * 26 * kbMult;

            this._spawnBladeSlashArc(e.x, e.z, dashDirX, dashDirZ);
            this._damageEnemy(e, 1, false, COLORS.cyan, 'SLASH');
          }
        }

        // Hit props (Alarms, Power Nodes, Cryo Canisters, Data Vaults)
        for (const prop of this.props) {
          if (prop.destroyed) continue;
          if (prop.type === 'cryo_conduit' || prop.type === 'volt_server' || prop.type === 'flight_recorder') continue;
          const hitR = prop.type === 'plasma_barrel' || prop.type === 'hack_turret' ? 1.65 : 2.1;
          if (dist2D(p.x, p.z, prop.x, prop.z) < hitR) {
            if (prop.type === 'plasma_barrel' || prop.type === 'hack_turret') {
              this._triggerInteractiveHazard(prop, { playerHeroDash: true });
            } else {
              this._triggerProp(prop);
            }
          }
        }

        this._tryParryNearbyProjectiles();
      }

      p.dashTime -= dt;
      if (p.dashTime <= 0) {
        if (wasDashing) {
          this.dashParryGrace = GAME_CONFIG.dashParryGrace;
          const endEase = 0.35;
          p.vx = dashDirX * GAME_CONFIG.dashSpeed * endEase * 0.28;
          p.vz = dashDirZ * GAME_CONFIG.dashSpeed * endEase * 0.28;
          p.glideTime = 0.14;
        }
        p.dashTime = 0;
        p.dashTotalTime = 0;
        this._commitWireSegment(p.dashStartX, p.dashStartZ, p.x, p.z, p.dashElement, 'player');
      }
    } else if (p.glideTime > 0) {
      p.glideTime = Math.max(0, p.glideTime - realDt);
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      const decay = Math.exp(-realDt / 0.055);
      p.vx *= decay;
      p.vz *= decay;
      resolveWallCollisions(p, this._getSolidBoxes(true));
      if (Math.hypot(p.vx, p.vz) > 0.4) {
        p.yaw = lerpAngle(p.yaw, Math.atan2(p.vx, p.vz), 1 - Math.exp(-10 * realDt));
      }
    } else {
      p.vx = 0;
      p.vz = 0;
      // Tactical WASD / Arrow movement
      let mx = 0;
      let mz = 0;
      if (this.keys.has('w') || this.keys.has('arrowup')) mz -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) mz += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;
      if (mx !== 0 || mz !== 0) {
        const len = Math.hypot(mx, mz);
        p.x += (mx / len) * GAME_CONFIG.playerWalkSpeed * dt;
        p.z += (mz / len) * GAME_CONFIG.playerWalkSpeed * dt;
        p.yaw = Math.atan2(mx, mz);
      }
      resolveWallCollisions(p, this._getSolidBoxes(true));
    }

    // Keep player safely on rooftop floor
    const hw = this.sector.width * 0.5 - p.radius;
    const hd = this.sector.depth * 0.5 - p.radius;
    p.x = clamp(p.x, -hw, hw);
    p.z = clamp(p.z, -hd, hd);

    this.playerMesh.position.set(p.x, 0, p.z);
    this.playerMesh.rotation.y = p.yaw;
    const tiltTarget = p.dashTime > 0 ? -0.24 : (p.glideTime > 0 ? -0.1 : 0);
    this.playerMesh.rotation.x += (tiltTarget - this.playerMesh.rotation.x) * (1 - Math.exp(-12 * realDt));

    this._updateHelipadHeist(realDt);
    this._collectNearbyCache();

    // Extraction check
    if (this.extractUnlocked && dist2D(p.x, p.z, this.sector.extract.x, this.sector.extract.z) < 2.6) {
      if (!this._isHelipadHeist() || this.recorderStolen) {
        this._completeSector();
      }
    }
  }

  _recorderProp() {
    return this.props.find((p) => p.type === 'flight_recorder' && !p.destroyed) || null;
  }

  _alertGuardsNear(x, z, radius) {
    for (const e of this.enemies) {
      if (!e.alive || e.falling) continue;
      if (dist2D(e.x, e.z, x, z) <= radius) e.alerted = true;
    }
  }

  _setCarryRecorderVisible(visible) {
    if (!visible) {
      if (this.carryRecorderMesh) this.carryRecorderMesh.visible = false;
      return;
    }
    if (!this.carryRecorderMesh) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.22, 0.3),
        new THREE.MeshStandardMaterial({
          color: 0x2a2410,
          emissive: COLORS.gold,
          emissiveIntensity: 1.15,
          metalness: 0.7,
          roughness: 0.3
        })
      );
      mesh.name = 'carryRecorder';
      mesh.position.set(0.55, 1.15, 0.15);
      this.playerMesh.add(mesh);
      this.carryRecorderMesh = mesh;
    }
    this.carryRecorderMesh.visible = true;
  }

  _stealFlightRecorder() {
    if (this.recorderStolen) return;
    this.recorderStolen = true;
    this.recorderHold = GAME_CONFIG.helipadHoldSec;
    this.recorderHoldArmed = false;
    this.helipadHunt = true;
    this.extractUnlocked = true;
    const prop = this._recorderProp();
    if (prop) {
      prop.destroyed = true;
      if (prop.mesh) prop.mesh.visible = false;
    }
    this._setCarryRecorderVisible(true);
    this._unlockExtractPad();
    this.hud.pushCallout('FLIGHT RECORDER STOLEN — REACH EXTRACTION!', 'gold');
    this.sound.playParry();
    this._addScore(400);
  }

  _updateHelipadHeist(realDt) {
    if (!this._isHelipadHeist() || this.recorderStolen) return;
    const prop = this._recorderProp();
    if (!prop) return;
    const p = this.player;
    const near = dist2D(p.x, p.z, prop.x, prop.z) <= GAME_CONFIG.helipadHoldRadius;
    const standing = p.dashTime <= 0;
    if (!near || !standing) {
      this.recorderHold = 0;
      this.recorderHoldArmed = false;
      return;
    }
    if (!this.recorderHoldArmed) {
      this.recorderHoldArmed = true;
      this._alertGuardsNear(prop.x, prop.z, GAME_CONFIG.helipadAlertRadius);
      this.hud.pushCallout('CONSOLE HOLD STARTED — GUARDS ALERTED', 'magenta');
    }
    this.recorderHold = Math.min(GAME_CONFIG.helipadHoldSec, this.recorderHold + realDt);
    if (this.recorderHold >= GAME_CONFIG.helipadHoldSec) {
      this._stealFlightRecorder();
    }
  }

  _collectNearbyCache() {
    if (!this._isHelipadHeist()) return;
    const p = this.player;
    for (const prop of this.props) {
      if (prop.destroyed || prop.type !== 'data_cache') continue;
      if (dist2D(p.x, p.z, prop.x, prop.z) < 1.7) this._triggerProp(prop);
    }
  }

  _setSniperLaser(enemy, x0, z0, x1, z1, visible) {
    let ln = this.sniperLasers.get(enemy.id);
    if (!visible) {
      if (ln) {
        ln.visible = false;
      }
      return;
    }
    if (!ln) {
      const geo = new THREE.BufferGeometry();
      const mat = new THREE.LineBasicMaterial({
        color: COLORS.gold,
        transparent: true,
        opacity: 0.85
      });
      ln = new THREE.Line(geo, mat);
      this.fxGroup.add(ln);
      this.sniperLasers.set(enemy.id, ln);
    }
    ln.visible = true;
    ln.geometry.setFromPoints([
      new THREE.Vector3(x0, 1.25, z0),
      new THREE.Vector3(x1, 0.55, z1)
    ]);
  }

  _onBossPhaseChange(boss) {
    if (boss.bossPhase === 2) {
      this.sceneMgr.kickImpact(1.2, 1.4, 0.9);
      this.hud.pushCallout('ARCHON-IX // PHASE II OVERDRIVE', 'magenta');
      if (!this.bossPhaseLight) {
        this.bossPhaseLight = new THREE.PointLight(COLORS.magenta, 4.2, 38);
        this.sceneMgr.scene.add(this.bossPhaseLight);
      }
    }
    if (this.bossPhaseLight) {
      this.bossPhaseLight.intensity = boss.bossPhase === 2 ? 5.5 : 2.0;
    }
    boss.mesh.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.emissive) m.emissiveIntensity = boss.bossPhase === 2 ? 3.2 : 1.85;
      }
    });
    this.hud.elBossWrap?.classList.toggle('phase-ii', boss.bossPhase === 2);
  }

  _updateCharacterLights() {
    const { x, z } = this.player;
    this.playerKeyLight.position.set(x, 2.85, z);
    const fill = this.sceneMgr.characterFill;
    if (fill) fill.position.set(x - 7, 18, z + 9);
    const rim = this.sceneMgr.characterRim;
    if (rim) rim.position.set(x + 9, 10, z - 8);
    const key = this.sceneMgr.characterKey;
    if (key) key.position.set(x - 3, 14, z + 8);
  }

  _tickCharacterAnimations(dt) {
    const playerSpeed = Math.hypot(this.player.vx, this.player.vz);
    const playerMoving = this.player.dashTime > 0 || playerSpeed > 0.3;
    const entries = [
      {
        mesh: this.playerMesh,
        moving: playerMoving,
        speed: Math.max(playerSpeed, this.player.dashTime > 0 ? 8 : 0)
      }
    ];

    const echo = this.echoSystem.active;
    if (echo?.mesh?.visible) {
      const echoMoving = echo.segIdx < echo.segments.length && !this.echoSystem.swapped;
      entries.push({
        mesh: echo.mesh,
        moving: echoMoving,
        speed: echoMoving ? 6.5 * echo.speedMult : 0
      });
    }

    for (const en of this.enemies) {
      if (!en.mesh?.visible) continue;
      if (!en.alive && !en.dying) continue;
      if (en.falling) continue;
      const speed = Math.hypot(en.vx, en.vz);
      entries.push({
        mesh: en.mesh,
        moving: speed > 0.12,
        speed,
        dying: !!en.dying
      });
    }

    tickCharacterAnimations(dt, entries);
  }

  _updateEcho(dt) {
    this.echoSystem.update(dt, {
      onSegmentComplete: (ax, az, bx, bz, el) => {
        this._commitWireSegment(ax, az, bx, bz, el, 'echo');
      },
      onEchoMove: (ex, ez, hitSet) => {
        for (const e of this.enemies) {
          if (!e.alive || e.falling || hitSet.has(e.id)) continue;
          if (dist2D(ex, ez, e.x, e.z) < 2.1 + e.radius * 0.5) {
            hitSet.add(e.id);
            this.sound.playSlash(2);
            this._damageEnemy(e, 1, false, COLORS.violet, 'SLASH');
          }
        }
      }
    });
  }

  _updateEnemies(dt) {
    const solidBoxes = this._getSolidBoxes(false);

    // Clear previous Link-Twin tether lines
    for (const ln of this.linkLines) this.fxGroup.remove(ln);
    this.linkLines = [];

    // Draw Link-Twin tether beams
    const pairMap = new Map();
    for (const e of this.enemies) {
      if (e.type === 'link_twin' && e.pairId) {
        if (!pairMap.has(e.pairId)) pairMap.set(e.pairId, []);
        pairMap.get(e.pairId).push(e);
      }
    }
    for (const pair of pairMap.values()) {
      if (pair.length === 2 && pair[0].alive && pair[1].alive) {
        const g = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(pair[0].x, 1.1, pair[0].z),
          new THREE.Vector3(pair[1].x, 1.1, pair[1].z)
        ]);
        const ln = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xff7b29 }));
        this.fxGroup.add(ln);
        this.linkLines.push(ln);
      }
    }

    const aiCtx = {
      player: this.player,
      decoy: this.decoy,
      isLoud: this.isLoud,
      huntPlayer: this.helipadHunt,
      solidBoxes,
      wireSystem: this.wireSystem,
      resolveEnemyBounds: (en) => this._resolveEnemyBounds(en),
      spawnProjectile: (x, z, dx, dz, spd, col, owner) => this._spawnProjectile(x, z, dx, dz, spd, col, owner, false),
      onWireSevered: (x, z) => {
        this.sound.playVolt();
        this._spawnShockwave(x, z, 2.8, COLORS.green);
        this.hud.pushCallout('WIRE-CUTTER SEVERED PLASMA WIRE!', 'magenta');
      },
      setSniperLaser: (enemy, x0, z0, x1, z1, visible) =>
        this._setSniperLaser(enemy, x0, z0, x1, z1, visible),
      onBossPhaseChange: (boss) => this._onBossPhaseChange(boss),
      onGravityKill: (en) => {
        en.alive = false;
        en.falling = false;
        en.mesh.visible = false;
        this.sectorGravityKills++;
        this._spawnCyberExplosion(en.x, en.z, COLORS.gold);
        this._addScore(450);
        this.combo++;
        this.comboTimer = 4.2;
        this.player.dashes = Math.min(this.player.maxDashes, this.player.dashes + 1);
        this.hitstop = Math.max(this.hitstop, GAME_CONFIG.hitstopKill);
        this.sceneMgr.kickImpact(0.62, 0.65, 0.38);
        this.hud.pushCallout('ROOFTOP GRAVITY KILL +450!', 'gold');
        this._checkSectorClear();
      }
    };

    for (const e of this.enemies) {
      if (e.dying) {
        e.deathTimer -= dt;
        if (e.deathTimer <= 0) {
          e.dying = false;
          e.mesh.visible = false;
        }
        continue;
      }

      // Handle Link-Twin reboot timer
      if (!e.alive && e.rebootTimer > 0) {
        const partner = this.enemies.find((o) => o !== e && o.pairId === e.pairId && o.alive);
        if (!partner) {
          e.rebootTimer = 0;
          this._checkSectorClear();
        } else {
          e.rebootTimer -= dt;
          if (e.rebootTimer <= 0) {
            e.alive = true;
            e.hp = e.maxHp;
            e.mesh.visible = true;
            this._spawnShockwave(e.x, e.z, 3.8, 0xff7b29);
            this.hud.pushCallout('LINK-TWIN REBOOTED!', 'magenta');
          }
        }
        continue;
      }

      if (!e.alive) continue;

      // Volt-charged Plasma Wire electrocution!
      const voltRadius = this.hasMod('volt_arc') ? 4.4 : 1.45;
      if (e.stunTimer <= 0 && this.wireSystem.getVoltTouch(e.x, e.z, voltRadius)) {
        e.stunTimer = 1.6;
        this.sound.playVolt();
        this._spawnShockwave(e.x, e.z, 2.4, COLORS.gold);
        this._damageEnemy(e, 1, false, COLORS.gold, 'SLASH');
        if (!e.alive) continue;
      }

      updateEnemyAI(e, dt, aiCtx);
    }

    this._tickCharacterAnimations(dt);
    if (this.bossPhaseLight) {
      const boss = this.enemies.find((e) => e.type === 'boss_archon' && e.alive);
      if (boss) this.bossPhaseLight.position.set(boss.x, 3.2, boss.z);
    }
  }

  _updateProjectiles(dt) {
    const solid = this._getSolidBoxes(true);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, 1.1, pr.z);

      let remove = pr.life <= 0;

      // Wall impact
      if (!remove) {
        for (const box of solid) {
          if (resolveCircleAABB(pr.x, pr.z, 0.25, box).hit) {
            remove = true;
            break;
          }
        }
      }

      if (!remove) {
        for (const prop of this.props) {
          if (prop.destroyed || prop.type !== 'plasma_barrel') continue;
          if (dist2D(pr.x, pr.z, prop.x, prop.z) < 1.35) {
            this.ignitePlasmaBarrel(prop, 1);
            remove = true;
            break;
          }
        }
      }

      // Entity hit
      if (!remove) {
        if (pr.friendly) {
          for (const e of this.enemies) {
            if (!e.alive || e.falling) continue;
            if (dist2D(pr.x, pr.z, e.x, e.z) < e.radius + 0.45) {
              this._damageEnemy(e, 3, false, COLORS.cyan, 'PARRY');
              remove = true;
              break;
            }
          }
        } else if (pr.owner?.type === 'turret') {
          for (const e of this.enemies) {
            if (!e.alive || e.falling || e === pr.owner) continue;
            if (dist2D(pr.x, pr.z, e.x, e.z) < e.radius + 0.35) {
              this._damageEnemy(e, 1, false, COLORS.ice, 'TURRET');
              remove = true;
              break;
            }
          }
        }
        if (!remove && this._isParryActive()
          && dist2D(pr.x, pr.z, this.player.x, this.player.z) <= GAME_CONFIG.parryRadius) {
          this._executeBladeParry(pr);
        } else if (dist2D(pr.x, pr.z, this.player.x, this.player.z) < this.player.radius + 0.25) {
          this._damagePlayer();
          remove = true;
        }
      }

      if (remove) {
        this.fxGroup.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  _updatePropsAndFX(dt, time) {
    this._updatePlasmaBarrelFuses(dt);
    this._updateHackTurrets(dt);

    // Animate props
    for (const p of this.props) {
      if (p.destroyed) continue;
      const spinner = p.mesh.getObjectByName('spinner');
      if (spinner) spinner.rotation.y += dt * 2.6;
      const beacon = p.mesh.getObjectByName('beacon');
      if (beacon) beacon.scale.setScalar(0.9 + Math.sin(time * (this.alarmActive ? 16 : 4)) * 0.22);
      const warnRing = p.mesh.getObjectByName('warnRing');
      if (warnRing) {
        const pulse = 0.92 + Math.sin(time * 7.5) * 0.14;
        warnRing.scale.setScalar(pulse);
        warnRing.material.opacity = 0.38 + (Math.sin(time * 9) + 1) * 0.22;
      }
      const friendRing = p.mesh.getObjectByName('friendRing');
      if (friendRing && p.hacked) {
        friendRing.material.opacity = 0.55 + (Math.sin(time * 5) + 1) * 0.16;
      }
    }

    // Phantom Decoy timer
    if (this.decoy) {
      this.decoy.life -= dt;
      this.decoy.mesh.rotation.y += dt * 3;
      if (this.decoy.life <= 0) {
        this.fxGroup.remove(this.decoy.mesh);
        this.decoy = null;
      }
    }

    // Cyber kill explosions (flash / ring / shards)
    for (let i = this.killFx.length - 1; i >= 0; i--) {
      const fx = this.killFx[i];
      fx.life -= dt;
      const k = 1 - fx.life / fx.maxLife;
      if (fx.kind === 'flash') {
        const s = 0.35 + k * 2.1;
        fx.mesh.scale.setScalar(s);
        fx.mesh.material.opacity = 1 - k;
      } else if (fx.kind === 'ring') {
        const s = 0.6 + k * 4.0;
        fx.mesh.scale.setScalar(s);
        fx.mesh.material.opacity = (1 - k) * 0.92;
      } else if (fx.kind === 'shard') {
        fx.vy -= 16 * dt;
        fx.mesh.position.x += fx.vx * dt;
        fx.mesh.position.y += fx.vy * dt;
        fx.mesh.position.z += fx.vz * dt;
        fx.mesh.rotation.x += fx.rx * dt;
        fx.mesh.rotation.z += fx.rz * dt;
        if (fx.mesh.position.y < 0.22 && !fx.bounced) {
          fx.mesh.position.y = 0.22;
          fx.vy = Math.abs(fx.vy) * 0.38;
          fx.vx *= 0.72;
          fx.vz *= 0.72;
          fx.bounced = true;
        }
        fx.mesh.scale.setScalar(1 - k * 0.85);
        fx.mesh.material.opacity = (1 - k) * 0.95;
      }
      if (fx.life <= 0) {
        this.fxGroup.remove(fx.mesh);
        if (fx.mesh.material) fx.mesh.material.dispose();
        this.killFx.splice(i, 1);
      }
    }

    // Dash slash arc flashes
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      const sa = this.slashArcs[i];
      sa.life -= dt;
      const k = 1 - sa.life / sa.maxLife;
      sa.mesh.material.opacity = (1 - k) * 0.95;
      sa.mesh.scale.setScalar(1 + k * 0.35);
      if (sa.life <= 0) {
        this.fxGroup.remove(sa.mesh);
        sa.mesh.geometry.dispose();
        sa.mesh.material.dispose();
        this.slashArcs.splice(i, 1);
      }
    }

    // Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.fxGroup.remove(sw.mesh);
        this.shockwaves.splice(i, 1);
      } else {
        const k = 1 - sw.life / sw.maxLife;
        const s = 0.5 + k * sw.maxR;
        sw.mesh.scale.set(s, s, 1);
        sw.mesh.material.opacity = (1 - k) * 0.85;
      }
    }

    // Tumbling bisected halves
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.vy -= 18 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y = Math.max(0.3, d.mesh.position.y + d.vy * dt);
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.z += d.rz * dt;
      if (d.life <= 0) {
        this.fxGroup.remove(d.mesh);
        this.debris.splice(i, 1);
      }
    }
  }
}
