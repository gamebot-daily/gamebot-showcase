import * as THREE from 'three';
import { STYLE_RANKS } from '../config/constants.js';
import { CYBERWARE_CATALOG } from '../config/cyberware.js';

export class HUD {
  constructor() {
    this.elHud = document.getElementById('hud');
    this.elSector = document.getElementById('hud-sector');
    this.elPhase = document.getElementById('hud-phase-pill');
    this.elCredits = document.getElementById('hud-credits');
    this.elHostiles = document.getElementById('hud-hostiles');
    this.elAlarmWrap = document.getElementById('alarm-bar-wrap');
    this.elAlarmFill = document.getElementById('alarm-bar-fill');
    this.elShields = document.getElementById('hud-shields');
    this.elDashes = document.getElementById('hud-dashes');
    this.elChrono = document.getElementById('hud-chrono-fill');
    this.elEchoFill = document.getElementById('hud-echo-fill');
    this.elMods = document.getElementById('hud-mods-strip');

    this.elStyleBox = document.getElementById('style-box');
    this.elStyleRank = document.getElementById('style-rank');
    this.elStyleCombo = document.getElementById('style-combo');
    this.elStyleScore = document.getElementById('style-score');

    this.elBossWrap = document.getElementById('boss-bar-wrap');
    this.elBossPhase = document.getElementById('boss-phase-tag');
    this.elBossFill = document.getElementById('boss-hp-fill');

    this.elCallout = document.getElementById('callout-feed');
    this.elBriefing = document.getElementById('briefing-banner');
    this.elBriefTitle = document.getElementById('briefing-title');
    this.elBriefSub = document.getElementById('briefing-sub');
    this.elObjective = document.getElementById('objective-banner');
    this.elObjectiveText = document.getElementById('objective-text');
    this.elHoldWrap = document.getElementById('hold-progress-wrap');
    this.elHoldFill = document.getElementById('hold-progress-fill');
    this.elEdges = document.getElementById('edge-indicators');

    this.btnCam = document.getElementById('btn-cam-mode');
    this.elZoom = document.getElementById('zoom-val');
    this.btnAudio = document.getElementById('btn-audio');
    this.btnEcho = document.getElementById('btn-echo');
    this.elEchoLabel = document.getElementById('btn-echo-label');
    this.btnParry = document.getElementById('btn-parry');
    this.elParryLabel = document.getElementById('btn-parry-label');
    this.btnEmp = document.getElementById('btn-emp');
    this.elEmpLabel = document.getElementById('btn-emp-label');
    this.elWebLabel = document.getElementById('btn-web-label');
    this.btnWebSnap = document.getElementById('btn-web-snap');
    this.elGuideBanner = document.getElementById('guide-banner');
    this.elGuideText = document.getElementById('guide-text');
    this.btnGuide = document.getElementById('btn-guide');
    this.guideVisible = true;

    this.elBriefingAnchor = document.querySelector('.hud-briefing-anchor');
    this.briefTimer = null;
    this._projVec = new THREE.Vector3();

    window.addEventListener('resize', () => this._layoutBriefingAnchor());
  }

  setVisible(v) {
    this.elHud.classList.toggle('hidden', !v);
    if (!v && this.elGuideBanner) this.elGuideBanner.classList.add('hidden');
    if (!v && this.elObjective) this.elObjective.classList.add('hidden');
  }

  syncGuideToggle(enabled) {
    if (!this.btnGuide) return;
    this.btnGuide.textContent = enabled ? 'Guide: ON' : 'Guide: OFF';
    this.btnGuide.setAttribute('aria-pressed', enabled ? 'true' : 'false');
  }

  updateGuide(text) {
    if (!this.elGuideBanner || !this.elGuideText) return;
    const game = window.__GHOSTLINE__;
    const enabled = game?.guideEnabled !== false;
    this.guideVisible = enabled;
    this.elGuideText.textContent = text;
    this.elGuideBanner.classList.toggle('hidden', !enabled);
  }

  showBriefing(title, sub, durationMs = 4600) {
    this.elBriefTitle.textContent = title;
    this.elBriefSub.textContent = sub;
    this.elBriefing.classList.remove('hidden');
    this._layoutBriefingAnchor();
    requestAnimationFrame(() => this._layoutBriefingAnchor());
    clearTimeout(this.briefTimer);
    this.briefTimer = setTimeout(() => {
      this.elBriefing.classList.add('hidden');
      this._clearBriefingAnchorLayout();
    }, durationMs);
  }

  _clearBriefingAnchorLayout() {
    if (!this.elBriefingAnchor) return;
    this.elBriefingAnchor.style.top = '';
    this.elBriefingAnchor.style.width = '';
    this.elBriefingAnchor.style.maxWidth = '';
    this.elBriefingAnchor.classList.remove('briefing-landscape-side');
  }

  /** Keep briefing clear of top-center boss/style HUD (especially landscape). */
  _layoutBriefingAnchor() {
    if (!this.elBriefingAnchor || this.elBriefing?.classList.contains('hidden')) {
      this._clearBriefingAnchorLayout();
      return;
    }

    const landscapePhone = window.matchMedia('(orientation: landscape) and (max-height: 500px)').matches;
    const bossBar = document.getElementById('boss-bar-wrap');
    const bossVisible = bossBar && !bossBar.classList.contains('hidden');
    this.elBriefingAnchor.classList.toggle('briefing-landscape-side', landscapePhone || bossVisible);

    let maxBottom = landscapePhone
      ? Math.max(44, Number.parseInt(getComputedStyle(document.documentElement).fontSize, 10) || 16)
      : 108;

    const topCenter = document.querySelector('.hud-top-center');
    if (topCenter) {
      const cr = topCenter.getBoundingClientRect();
      if (cr.height > 2) maxBottom = Math.max(maxBottom, cr.bottom);
    }

    for (const id of ['boss-bar-wrap', 'style-box']) {
      const el = document.getElementById(id);
      if (!el || el.classList.contains('hidden')) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) maxBottom = Math.max(maxBottom, r.bottom);
    }

    const callout = document.getElementById('callout-feed');
    if (callout) {
      for (const child of callout.children) {
        const r = child.getBoundingClientRect();
        if (r.width > 4 && r.height > 4) maxBottom = Math.max(maxBottom, r.bottom);
      }
    }

    this.elBriefingAnchor.style.top = `${maxBottom + 8}px`;

    if (landscapePhone || bossVisible) {
      const cam = document.getElementById('btn-cam-mode');
      if (cam) {
        const cr = cam.getBoundingClientRect();
        const leftInset = 14;
        const maxW = Math.floor(cr.left - leftInset - 10);
        if (maxW > 148) {
          this.elBriefingAnchor.style.width = `${maxW}px`;
          this.elBriefingAnchor.style.maxWidth = `${maxW}px`;
        }
      }
    } else {
      this.elBriefingAnchor.style.width = '';
      this.elBriefingAnchor.style.maxWidth = '';
    }
  }

  pushCallout(text, cls = '') {
    const div = document.createElement('div');
    div.className = `callout-item ${cls}`;
    div.textContent = text;
    this.elCallout.appendChild(div);
    while (this.elCallout.children.length > 4) {
      this.elCallout.removeChild(this.elCallout.firstChild);
    }
    setTimeout(() => {
      if (div.parentNode) div.parentNode.removeChild(div);
    }, 1500);
  }

  updateMods(ownedIds) {
    this.elMods.innerHTML = '';
    for (const id of ownedIds) {
      const m = CYBERWARE_CATALOG.find((c) => c.id === id);
      if (!m) continue;
      const chip = document.createElement('span');
      chip.className = 'mod-chip';
      chip.textContent = m.name;
      this.elMods.appendChild(chip);
    }
  }

  _updateHelipadObjective(state) {
    if (!this.elObjective || !this.elObjectiveText) return;
    if (!state.helipadHeist) {
      this.elObjective.classList.add('hidden');
      return;
    }
    this.elObjective.classList.remove('hidden');
    if (state.recorderStolen) {
      this.elObjectiveText.textContent = 'CARRY THE RECORDER TO EXTRACTION';
    } else {
      this.elObjectiveText.textContent = 'STEAL THE FLIGHT RECORDER';
    }
    const holding = !state.recorderStolen && state.recorderHold > 0;
    if (this.elHoldWrap) this.elHoldWrap.classList.toggle('hidden', !holding);
    if (holding && this.elHoldFill) {
      const pct = Math.max(0, Math.min(100, (state.recorderHold / (state.recorderHoldMax || 1)) * 100));
      this.elHoldFill.style.width = `${pct}%`;
    }
  }

  update(state, camera) {
    if (!state.sector) return;

    if (!this.elBriefing.classList.contains('hidden')) {
      this._layoutBriefingAnchor();
    }

    this.elSector.textContent = `${state.sector.code} // ${state.sector.name}`;
    this.elCredits.textContent = `₵ ${state.credits}`;

    const aliveCount = state.enemies.filter((e) => e.alive).length;
    if (state.helipadHeist) {
      this.elHostiles.textContent = state.recorderStolen
        ? 'EXTRACT READY'
        : state.recorderHold > 0
          ? 'STEALING RECORDER'
          : 'STEAL RECORDER';
    } else {
      this.elHostiles.textContent = state.extractUnlocked ? 'EXTRACT READY' : `HOSTILES: ${aliveCount}`;
    }
    this._updateHelipadObjective(state);

    if (state.isLoud) {
      this.elPhase.textContent = 'LOUD PHASE';
      this.elPhase.classList.add('loud');
    } else {
      this.elPhase.textContent = 'GHOST PHASE';
      this.elPhase.classList.remove('loud');
    }

    // Alarm countdown bar
    if (state.alarmActive && !state.isLoud) {
      this.elAlarmWrap.classList.remove('hidden');
      const pct = Math.max(0, (state.alarmTimer / state.alarmMax) * 100);
      this.elAlarmFill.style.width = `${pct}%`;
    } else {
      this.elAlarmWrap.classList.add('hidden');
    }

    // Shields & Dash pips
    this._renderPips(this.elShields, state.player.shields, state.player.maxShields, 'shield-on');
    this._renderPips(this.elDashes, state.player.dashes, state.player.maxDashes, 'dash-on');

    this.elChrono.style.width = `${Math.round(state.player.chrono * 100)}%`;
    this.elEchoFill.style.width = `${Math.round(state.echoCharge * 100)}%`;

    // Echo button dynamic state (DEPLOY vs PHASE-SWAP)
    if (state.echoCanSwap) {
      this.btnEcho.classList.remove('disabled');
      this.btnEcho.classList.add('active');
      this.elEchoLabel.textContent = 'PHASE-SWAP!';
    } else if (state.echoCanDeploy) {
      this.btnEcho.classList.remove('disabled', 'active');
      this.elEchoLabel.textContent = 'TIME-ECHO';
    } else {
      this.btnEcho.classList.add('disabled');
      this.btnEcho.classList.remove('active');
      this.elEchoLabel.textContent = state.echoHasHistory ? `ECHO ${Math.round(state.echoCharge * 100)}%` : 'DASH FIRST';
    }

    // Blade Parry button
    if (this.btnParry) {
      const parryActive = state.parryWindow > 0;
      this.btnParry.classList.toggle('active', parryActive);
      if (parryActive) {
        this.btnParry.classList.remove('disabled');
        this.elParryLabel.textContent = 'PARRY!';
      } else if (state.parryCooldown <= 0) {
        this.btnParry.classList.remove('disabled');
        this.elParryLabel.textContent = 'BLADE PARRY';
      } else {
        this.btnParry.classList.add('disabled');
        this.elParryLabel.textContent = `PARRY ${state.parryCooldown.toFixed(1)}s`;
      }
    }

    // EMP button
    if (state.empCooldown <= 0) {
      this.btnEmp.classList.remove('disabled');
      this.elEmpLabel.textContent = 'EMP PULSE';
    } else {
      this.btnEmp.classList.add('disabled');
      this.elEmpLabel.textContent = `EMP ${state.empCooldown.toFixed(1)}s`;
    }

    // Manual web controls
    this.elWebLabel.textContent = state.manualWeb ? 'WEB: MANUAL' : 'WEB: AUTO';
    this.btnWebSnap.classList.toggle('hidden', !state.manualWeb || state.pendingPolys === 0);

    // Style rank
    if (state.score > 0 || state.combo > 1) {
      this.elStyleBox.classList.remove('hidden');
      let rank = STYLE_RANKS[0];
      for (const r of STYLE_RANKS) {
        if (state.score >= r.min) rank = r;
      }
      this.elStyleRank.textContent = rank.label;
      this.elStyleRank.className = rank.cls;
      this.elStyleCombo.textContent = `x${Math.max(1, state.combo)} CHAIN`;
      this.elStyleScore.textContent = String(Math.floor(state.score)).padStart(6, '0');
    } else {
      this.elStyleBox.classList.add('hidden');
    }

    // Boss bar
    const boss = state.enemies.find((e) => e.type === 'boss_archon' && e.alive);
    if (boss) {
      this.elBossWrap.classList.remove('hidden');
      this.elBossPhase.textContent = boss.bossPhase === 2 ? 'PHASE II // OVERDRIVE' : 'PHASE I';
      this.elBossWrap.classList.toggle('phase-ii', boss.bossPhase === 2);
      this.elBossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else {
      this.elBossWrap.classList.add('hidden');
    }

    // Off-screen Threat & Extraction Chevrons
    this._updateEdgeIndicators(state, camera);
  }

  _renderPips(container, cur, max, onClass) {
    if (container.childElementCount !== max) {
      container.innerHTML = '';
      for (let i = 0; i < max; i++) {
        const d = document.createElement('div');
        d.className = 'pip';
        container.appendChild(d);
      }
    }
    for (let i = 0; i < max; i++) {
      container.children[i].className = i < cur ? `pip ${onClass}` : 'pip';
    }
  }

  _updateEdgeIndicators(state, camera) {
    this.elEdges.innerHTML = '';
    const w = window.innerWidth;
    const h = window.innerHeight;
    const margin = 34;

    const targets = [];
    if (state.extractUnlocked && state.extract) {
      targets.push({ x: state.extract.x, z: state.extract.z, cls: 'extract' });
    } else {
      for (const e of state.enemies) {
        if (e.alive) targets.push({ x: e.x, z: e.z, cls: '' });
      }
    }

    for (const t of targets) {
      this._projVec.set(t.x, 1.0, t.z).project(camera);
      const behind = this._projVec.z > 1;
      let sx = (this._projVec.x * 0.5 + 0.5) * w;
      let sy = (-this._projVec.y * 0.5 + 0.5) * h;
      if (behind) {
        sx = w - sx;
        sy = h - sy;
      }
      if (!behind && sx > 24 && sx < w - 24 && sy > 24 && sy < h - 24) continue;

      const cx = w * 0.5;
      const cy = h * 0.5;
      const ang = Math.atan2(sy - cy, sx - cx);
      const rx = Math.max(margin, Math.min(w - margin, cx + Math.cos(ang) * (w * 0.46)));
      const ry = Math.max(margin, Math.min(h - margin, cy + Math.sin(ang) * (h * 0.44)));

      const chev = document.createElement('div');
      chev.className = `edge-chevron ${t.cls}`;
      chev.style.left = `${rx}px`;
      chev.style.top = `${ry}px`;
      chev.style.transform = `rotate(${ang + Math.PI * 0.25}rad)`;
      this.elEdges.appendChild(chev);
    }
  }
}
