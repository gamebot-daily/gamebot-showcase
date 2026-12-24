const SEGMENTS = 72;
const BASE_RADIUS = 150;
const PRESSURE_RATE = 7;
const CRACK_AT = 65;
const CRACK_MIN_VISIBLE = 3;
const BLEED_DROP = 40;
const SESSION_SEC = 300;
const TAP_MAX_MS = 300;
const TAP_MAX_MOVE = 12;
const ISLAND_RADIUS = 150;

export function createSim() {
  const state = {
    screen: 'play',
    timeLeft: SESSION_SEC,
    pressure: 0,
    landPct: 100,
    rotation: 0,
    rotationAnim: 0,
    aiming: false,
    aimAngle: 0,
    aimPressureSnap: 0,
    crack: null,
    crackShownCrackHint: false,
    eruptions: 0,
    hintHidden: false,
    villages: [
      { id: 'west', angle: Math.PI * 1.12, dist: 95, buried: false },
      { id: 'se', angle: Math.PI * 0.35, dist: 100, buried: false },
    ],
    coast: new Float32Array(SEGMENTS),
    coastThin: new Uint8Array(SEGMENTS),
    ridges: [],
    flows: [],
    steams: [],
    ended: false,
    result: null,
    bestKey: 'cinderisle_best_v1',
    timeScale: 1,
    paused: false,
  };

  for (let i = 0; i < SEGMENTS; i++) state.coast[i] = BASE_RADIUS;

  function segIndex(angle) {
    const a = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return Math.floor((a / (Math.PI * 2)) * SEGMENTS) % SEGMENTS;
  }

  function computeLandPct() {
    let sum = 0;
    for (let i = 0; i < SEGMENTS; i++) sum += state.coast[i];
    const avg = sum / SEGMENTS;
    const fromCoast = (avg / BASE_RADIUS) * 100;
    state.landPct = Math.max(0, Math.min(100, Math.min(state.landPct, fromCoast)));
  }

  function coastAt(angle) {
    const i = segIndex(angle);
    return state.coast[i];
  }

  function flowReach(p) {
    if (p < 30) return 70;
    if (p < 65) return 120;
    if (p < 90) return 180;
    return 220;
  }

  function flowWidth(p) {
    return p >= 65 ? 10 : 22;
  }

  function pickCrackFlank() {
    const candidates = [
      state.villages[0].angle + 0.25,
      state.villages[1].angle - 0.2,
      Math.PI * 0.85,
      Math.PI * 1.55,
    ];
    return candidates[(Math.random() * candidates.length) | 0];
  }

  function openCrack() {
    if (state.crack) return;
    state.crack = {
      angle: pickCrackFlank(),
      age: 0,
      highlight: false,
      burst: false,
    };
    if (!state.crackShownCrackHint) state.crackShownCrackHint = true;
  }

  function closeCrack() {
    state.crack = null;
  }

  function buryVillageIfHit(wx, wy, radius) {
    for (const v of state.villages) {
      if (v.buried) continue;
      const vx = Math.cos(v.angle) * v.dist;
      const vy = Math.sin(v.angle) * v.dist;
      const d = Math.hypot(wx - vx, wy - vy);
      if (d < radius + 18) v.buried = true;
    }
  }

  function addLandAt(angle, amount, thin) {
    const spread = thin ? 2 : 4;
    const i0 = segIndex(angle);
    for (let d = -spread; d <= spread; d++) {
      const i = (i0 + d + SEGMENTS) % SEGMENTS;
      const falloff = 1 - Math.abs(d) / (spread + 1);
      state.coast[i] = Math.min(BASE_RADIUS * 1.35, state.coast[i] + amount * falloff);
      if (thin) state.coastThin[i] = Math.min(3, state.coastThin[i] + 1);
    }
    state.landPct = Math.min(100, state.landPct + (thin ? 2.2 : 3.2));
  }

  function erodeCoast(dt) {
    const pctStepPerSec = 0.25 / 3;
    const thinActive = state.coastThin.some((v) => v > 0);
    const landRate = thinActive ? pctStepPerSec * 2 : pctStepPerSec;
    state.landPct = Math.max(35, state.landPct - landRate * dt);
    const target = (state.landPct / 100) * BASE_RADIUS;
    for (let i = 0; i < SEGMENTS; i++) {
      const shrink = state.coastThin[i] > 0 ? 0.35 * dt : 0.18 * dt;
      state.coast[i] = Math.max(target * 0.92, state.coast[i] - shrink);
      if (state.coast[i] > target) state.coast[i] = target;
      if (state.coastThin[i] > 0 && state.coast[i] <= target + 1) state.coastThin[i]--;
    }
  }

  function ridgeBlocks(angle) {
    for (const r of state.ridges) {
      let da = Math.abs(Math.atan2(Math.sin(angle - r.angle), Math.cos(angle - r.angle)));
      if (da < r.width && Math.random() < 0.55) return r.angle;
    }
    return null;
  }

  function runFlow(originAngle, length, width, pressure, fromCrack) {
    let angle = originAngle;
    let traveled = 0;
    let hitSea = false;
    const parts = [];
    const step = 8;
    let deflects = 0;

    while (traveled < length && deflects < 3) {
      const block = ridgeBlocks(angle);
      if (block !== null) {
        angle = block + (Math.random() > 0.5 ? 0.35 : -0.35);
        deflects++;
      }
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      const wx = nx * traveled;
      const wy = ny * traveled;
      buryVillageIfHit(wx, wy, width);

      const distFromCenter = Math.hypot(wx, wy);
      const coastR = coastAt(Math.atan2(wy, wx));
      if (distFromCenter >= coastR - 4) {
        hitSea = true;
        addLandAt(Math.atan2(wy, wx), pressure >= 65 ? 2.5 : 1.2, pressure >= 65);
        state.steams.push({ x: wx, y: wy, t: 0, life: 2 });
        break;
      }

      parts.push({ x: wx, y: wy, w: width });
      traveled += step;
    }

    if (!hitSea && pressure < 30 && traveled >= length * 0.85) {
      state.ridges.push({ angle, width: 0.22, radius: traveled });
    }

    const duration = pressure >= 65 ? 1.8 : 2.4;
    state.flows.push({
      parts,
      fromCrack,
      pressure,
      t: 0,
      duration,
      angle,
      length: traveled,
      hitSea,
    });

    if (fromCrack) {
      state.pressure = Math.max(0, state.pressure - BLEED_DROP);
      closeCrack();
    } else {
      state.pressure = Math.max(0, state.pressure * 0.15);
      state.eruptions += 1;
      state.hintHidden = true;
    }
  }

  function eruptFromCrater(angle, pressure) {
    runFlow(angle, flowReach(pressure), flowWidth(pressure), pressure, false);
  }

  function bleedCrack() {
    if (!state.crack) return;
    const down = state.crack.angle + Math.PI / 2;
    runFlow(down, 90, 14, state.pressure, true);
  }

  function burstCrack() {
    if (!state.crack) return;
    state.crack.burst = true;
    const down = state.crack.angle + Math.PI / 2;
    runFlow(down, 140, 16, 95, true);
  }

  function overflowRandom() {
    const a = Math.random() * Math.PI * 2;
    eruptFromCrater(a, 100);
  }

  function checkEnd() {
    const standing = state.villages.filter((v) => !v.buried).length;
    if (standing === 0) {
      state.ended = true;
      state.result = 'lose';
      state.screen = 'end';
      return;
    }
    if (state.landPct < 40) {
      state.ended = true;
      state.result = 'lose';
      state.screen = 'end';
      return;
    }
    if (state.timeLeft <= 0) {
      state.ended = true;
      state.result = standing >= 1 ? 'win' : 'lose';
      state.screen = 'end';
    }
  }

  function tick(dt, layout) {
    if (state.screen !== 'play' || state.paused) return;
    const scale = state.timeScale;
    const d = dt * scale;

    state.timeLeft = Math.max(0, state.timeLeft - d);

    if (!state.aiming && !state.ended) {
      state.pressure = Math.min(100, state.pressure + PRESSURE_RATE * d);
    }
    if (state.aiming) {
      state.pressure = Math.min(100, state.pressure + PRESSURE_RATE * d * 0.5);
    }

    if (state.pressure >= CRACK_AT && !state.crack) openCrack();

    if (state.crack) {
      state.crack.age += d;
      if (state.pressure >= 100 && state.crack.age >= CRACK_MIN_VISIBLE) {
        burstCrack();
      }
    } else if (state.pressure >= 100) {
      overflowRandom();
      state.pressure = 0;
    }

    erodeCoast(d);

    for (const f of state.flows) f.t += d;
    state.flows = state.flows.filter((f) => f.t < f.duration);
    for (const s of state.steams) s.t += d;
    state.steams = state.steams.filter((s) => s.t < s.life);

    if (state.rotationAnim > 0) {
      state.rotationAnim = Math.max(0, state.rotationAnim - d * 4);
    }

    checkEnd();
    void layout;
  }

  function startAim(angle) {
    state.aiming = true;
    state.aimAngle = angle;
    state.aimPressureSnap = state.pressure;
  }

  function updateAim(angle) {
    if (!state.aiming) return;
    state.aimAngle = angle;
  }

  function releaseAim(onCrack) {
    if (!state.aiming) return;
    state.aiming = false;
    if (onCrack && state.crack) {
      bleedCrack();
      return;
    }
    eruptFromCrater(state.aimAngle, state.pressure);
  }

  function tapCrack() {
    if (state.crack) bleedCrack();
  }

  function rotateView() {
    state.rotation = (state.rotation + 90) % 360;
    state.rotationAnim = 1;
  }

  function resetRun() {
    state.screen = 'play';
    state.timeLeft = SESSION_SEC;
    state.pressure = 0;
    state.landPct = 100;
    state.rotation = 0;
    state.aiming = false;
    state.crack = null;
    state.crackShownCrackHint = false;
    state.eruptions = 0;
    state.hintHidden = false;
    state.villages.forEach((v) => {
      v.buried = false;
    });
    state.coast.fill(BASE_RADIUS);
    state.coastThin.fill(0);
    state.ridges = [];
    state.flows = [];
    state.steams = [];
    state.ended = false;
    state.result = null;
    state.paused = false;
  }

  function saveBest() {
    try {
      const standing = state.villages.filter((v) => !v.buried).length;
      const cur = { land: state.landPct, villages: standing };
      const raw = localStorage.getItem(state.bestKey);
      const prev = raw ? JSON.parse(raw) : null;
      if (!prev || cur.land > prev.land || (cur.land === prev.land && cur.villages > prev.villages)) {
        localStorage.setItem(state.bestKey, JSON.stringify(cur));
      }
    } catch {
      /* ignore */
    }
  }

  function loadBest() {
    try {
      const raw = localStorage.getItem(state.bestKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function worldToIsland(angle, dist) {
    return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist };
  }

  function publicState() {
    return {
      screen: state.screen,
      timeLeft: state.timeLeft,
      pressure: state.pressure,
      landPct: state.landPct,
      rotation: state.rotation,
      aiming: state.aiming,
      aimAngle: state.aimAngle,
      crack: state.crack ? { ...state.crack } : null,
      eruptions: state.eruptions,
      hintHidden: state.hintHidden,
      crackHint: state.crackShownCrackHint && state.crack,
      villages: state.villages.map((v) => ({ ...v })),
      ended: state.ended,
      result: state.result,
      flows: state.flows.length,
      ridgeCount: state.ridges.length,
      thinSegments: [...state.coastThin].filter((x) => x > 0).length,
    };
  }

  return {
    state,
    ISLAND_RADIUS,
    BASE_RADIUS,
    SEGMENTS,
    CRACK_AT,
    BLEED_DROP,
    TAP_MAX_MS,
    TAP_MAX_MOVE,
    segIndex,
    coastAt,
    computeLandPct,
    tick,
    startAim,
    updateAim,
    releaseAim,
    tapCrack,
    rotateView,
    resetRun,
    saveBest,
    loadBest,
    publicState,
    flowReach,
    eruptFromCrater,
    bleedCrack,
    openCrack,
    worldToIsland,
    exportDebug: () => ({
      tick: (dt, layout) => tick(dt, layout),
      setPressure: (p) => {
        state.pressure = p;
      },
      setTimeLeft: (t) => {
        state.timeLeft = t;
      },
      setTimeScale: (s) => {
        state.timeScale = s;
      },
      forceCrack: () => openCrack(),
      state,
    }),
  };
}