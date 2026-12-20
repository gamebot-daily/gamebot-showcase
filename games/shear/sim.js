import { createRoomData, ROOM_COMMS } from './rooms.js?v=shear-ch1-6';

const SNAP_DIST = 12;
const WELD_DUR = 5.0;
const RIFT_DUR = 2.2;
const RIFT_SCALE = 0.15;
const SLIDE_SNAP = 4;
const SLIDE_DRAG_CLAMP = 28;
const SLIDE_WORLD_MAX = 5.5;
const CATWALK_ALIGN_TOL = 2.8;
const ROOM3_DROP_SLIDE = 2.0;

export function createSim(audio) {
  const state = {
    screen: 'title',
    room: 0,
    suitHp: 3,
    kael: { x: 0, z: 0, tx: 0, tz: 0, moving: false, speed: 5.5, mx: 0, mz: 0 },
    shearMode: false,
    riftActive: false,
    riftTimer: 0,
    weldScarActive: false,
    weldTimer: 0,
    timeScale: 1,
    catwalkAligned: false,
    conduitAligned: false,
    doorOpen: false,
    elevatorOpen: false,
    cleared: false,
    paused: false,
    cut: null,
    shearPreview: null,
    slide: { side: null, dist: 0, dragging: false },
    snapAnim: 0,
    hitstop: 0,
    comms: null,
    commsTimer: 0,
    roomData: null,
    missiles: [],
    turrets: [],
    mechs: [],
    lasers: [],
    slabs: [],
    missileCd: 0,
    laserPhase: 0,
    salvoFired: false,
    salvoTimer: -1,
    footCd: 0,
    hurtCd: 0,
    spawnSafe: 0,
    hudTip: null,
  };

  function resetRoom(n) {
    state.room = n;
    state.roomData = createRoomData(n);
    state.cleared = false;
    state.catwalkAligned = false;
    state.conduitAligned = false;
    state.doorOpen = n > 2;
    state.elevatorOpen = false;
    state.shearMode = false;
    state.riftActive = false;
    state.riftTimer = 0;
    state.weldScarActive = false;
    state.weldTimer = 0;
    state.timeScale = 1;
    state.cut = null;
    state.shearPreview = null;
    state.slide = { side: null, dist: 0, dragging: false };
    state.snapAnim = 0;
    state.hitstop = 0;
    state.missiles = [];
    state.turrets = state.roomData.turrets.map((t) => ({ ...t, alive: true, cd: 4.2 }));
    state.mechs = state.roomData.mechs.map((m) => ({ ...m, alive: true, falling: false, fallZ: m.z, _ox: m.x, _oz: m.z }));
    state.lasers = state.roomData.lasers.map((l) => ({ ...l, charge: n === 3 ? 1.6 : 0, firing: false, sweepT: 0 }));
    state.slabs = state.roomData.slabs.map((s) => ({
      ...s,
      ox: s.x,
      oz: s.z,
      slideOff: 0,
      half: null,
    }));
    if (n === 3 && state.roomData.elevator) {
      const up = state.slabs.find((s) => s.id === 'upper');
      if (up) {
        state.roomData.elevator.lx = state.roomData.elevator.x - up.x;
        state.roomData.elevator.lz = state.roomData.elevator.z - up.z;
      }
    }
    state.kael.path = null;
    state.missileCd = 2;
    state.laserPhase = 0;
    state.salvoFired = false;
    const k = state.roomData.kaelStart;
    state.kael.x = k.x;
    state.kael.z = k.z;
    state.kael.tx = k.x;
    state.kael.tz = k.z;
    state.kael.moving = false;
    state.kael.mx = 0;
    state.kael.mz = 0;
    if (n === 2) state.doorOpen = false;
    queueComms(ROOM_COMMS[n]);
    if (n === 3) state.salvoTimer = 0.8;
    else state.salvoTimer = -1;
    state.spawnSafe = 2.4;
    state.hurtCd = 0;
    state.hudTip = null;
  }

  function queueComms(c) {
    state.comms = c;
    state.commsTimer = 3.5;
    if (audio) audio.commsBeep();
  }

  function fireSalvo() {
    if (state.room !== 3 || state.salvoFired || state.elevatorOpen) return;
    state.salvoFired = true;
    const kx = state.kael.x;
    const kz = state.kael.z;
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 0.5 - 0.4;
      state.missiles.push({
        id: 's' + i,
        x: -4 + i * 2,
        z: 3,
        vx: Math.sin(ang) * 3,
        vz: -4 - i * 0.5,
        targetX: kx + (i - 1.5) * 0.8,
        targetZ: kz,
        alive: true,
        converge: true,
      });
      if (audio) audio.missileLaunch();
    }
  }

  function slabCenter(s) {
    const ax = s.slideAxis === 'x' ? 1 : 0;
    const az = s.slideAxis === 'z' ? 1 : 0;
    return {
      x: s.x + (s.slideOff || 0) * ax,
      z: s.z + (s.slideOff || 0) * az,
    };
  }

  const SLAB_SEAM = 0.18;

  function onSlab(x, z, s) {
    const c = slabCenter(s);
    const seam =
      SLAB_SEAM + (s.bridge && state.catwalkAligned ? 0.12 : 0);
    return (
      Math.abs(x - c.x) <= s.w / 2 + seam && Math.abs(z - c.z) <= s.d / 2 + seam
    );
  }

  function walkableAt(x, z) {
    if (!state.roomData) return false;
    for (const s of state.slabs) {
      if (!s.walk) continue;
      if (onSlab(x, z, s)) return true;
    }
    if (state.room === 3 && state.roomData.reactorShaft) {
      const rs = state.roomData.reactorShaft;
      if (Math.abs(x - rs.x) < rs.w / 2 && Math.abs(z - rs.z) < rs.d / 2) return false;
    }
    if (state.room === 2 && state.roomData.blastDoor && !state.doorOpen) {
      const d = state.roomData.blastDoor;
      if (z < d.z + d.h / 2 && z > d.z - 1 && Math.abs(x - d.x) < d.w / 2) return false;
    }
    if (state.room === 3 && state.elevatorOpen && state.roomData.elevator) {
      const e = state.roomData.elevator;
      if (Math.abs(x - e.x) < e.w / 2 + 0.35 && Math.abs(z - e.z) < e.d / 2 + 0.35) return true;
    }
    for (const ch of state.roomData.chasms || []) {
      if (Math.abs(x - ch.x) < ch.w / 2 && Math.abs(z - ch.z) < ch.d / 2) return false;
    }
    return false;
  }

  function clampSlideDist(dist) {
    return Math.max(-SLIDE_DRAG_CLAMP, Math.min(SLIDE_DRAG_CLAMP, dist || 0));
  }

  function slideWorldOffset(dist) {
    const d = clampSlideDist(dist);
    const raw = (d / SLIDE_DRAG_CLAMP) * SLIDE_WORLD_MAX;
    return Math.max(-SLIDE_WORLD_MAX, Math.min(SLIDE_WORLD_MAX, raw));
  }

  function clampSlabSlideOffset(s, axis, off) {
    let o = Math.max(-SLIDE_WORLD_MAX, Math.min(SLIDE_WORLD_MAX, off));
    const origin = axis === 'x' ? s.ox ?? s.x : s.oz ?? s.z;
    const cur = axis === 'x' ? s.x : s.z;
    let next = cur + o;
    next = Math.max(origin - SLIDE_WORLD_MAX, Math.min(origin + SLIDE_WORLD_MAX, next));
    const minB = axis === 'x' ? -11 : -10;
    const maxB = axis === 'x' ? 11 : 10;
    const half = axis === 'x' ? s.w / 2 : s.d / 2;
    next = Math.max(minB + half, Math.min(maxB - half, next));
    return next - cur;
  }

  function syncElevatorToUpper() {
    if (state.room !== 3 || !state.roomData?.elevator) return;
    const up = state.slabs.find((s) => s.id === 'upper');
    const e = state.roomData.elevator;
    if (!up) return;
    const p = slabCenter(up);
    e.x = p.x + (e.lx ?? 0);
    e.z = p.z + (e.lz ?? 0);
  }

  function lineWalkable(x0, z0, x1, z1) {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.ceil(dist / 0.28));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (!walkableAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
    }
    return true;
  }

  function buildWalkPath(x1, z1) {
    const k = state.kael;
    if (lineWalkable(k.x, k.z, x1, z1)) return [{ x: x1, z: z1 }];
    const nodes = [{ x: k.x, z: k.z }];
    for (const s of state.slabs) {
      if (!s.walk) continue;
      const c = slabCenter(s);
      nodes.push({ x: c.x, z: c.z });
      nodes.push({ x: c.x, z: Math.max(c.z - s.d / 2 + 0.4, Math.min(c.z + s.d / 2 - 0.4, z1)) });
      nodes.push({ x: Math.max(c.x - s.w / 2 + 0.4, Math.min(c.x + s.w / 2 - 0.4, x1)), z: c.z });
    }
    nodes.push({ x: x1, z: z1 });
    const walkNodes = nodes.filter((p, i) => i === 0 || walkableAt(p.x, p.z));
    const n = walkNodes.length;
    const prev = new Array(n).fill(-1);
    const seen = new Array(n).fill(false);
    const q = [0];
    seen[0] = true;
    while (q.length) {
      const i = q.shift();
      if (i === n - 1) break;
      for (let j = 1; j < n; j++) {
        if (seen[j]) continue;
        if (!lineWalkable(walkNodes[i].x, walkNodes[i].z, walkNodes[j].x, walkNodes[j].z)) continue;
        seen[j] = true;
        prev[j] = i;
        q.push(j);
      }
    }
    if (!seen[n - 1]) return [{ x: x1, z: z1 }];
    const path = [];
    for (let i = n - 1; i > 0; i = prev[i]) path.push(walkNodes[i]);
    path.reverse();
    return path;
  }

  function setMoveInput(mx, mz) {
    if (state.screen !== 'play' || state.paused || state.riftActive || state.shearMode) {
      state.kael.mx = 0;
      state.kael.mz = 0;
      return;
    }
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    state.kael.mx = mx;
    state.kael.mz = mz;
    state.kael.moving = len > 0.12;
    if (len > 0.12) {
      state.kael.tx = state.kael.x;
      state.kael.tz = state.kael.z;
      state.kael.path = null;
    }
  }

  function moveKael(x, z) {
    if (state.screen !== 'play' || state.paused || state.riftActive || state.shearMode) return;
    if (!walkableAt(x, z)) {
      const goal = findNearestWalkable(x, z);
      if (!goal) return;
      x = goal.x;
      z = goal.z;
    }
    const path = buildWalkPath(x, z);
    state.kael.path = path;
    const first = path[0] || { x, z };
    state.kael.tx = first.x;
    state.kael.tz = first.z;
    state.kael.moving = true;
  }

  function findNearestWalkable(x, z) {
    let best = null;
    let bd = 1e9;
    for (const s of state.slabs) {
      if (!s.walk) continue;
      const c = slabCenter(s);
      const px = Math.max(c.x - s.w / 2, Math.min(c.x + s.w / 2, x));
      const pz = Math.max(c.z - s.d / 2, Math.min(c.z + s.d / 2, z));
      const d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < bd && walkableAt(px, pz)) {
        bd = d;
        best = { x: px, z: pz };
      }
    }
    if (state.room === 1 && state.catwalkAligned && state.roomData.airlock) {
      const a = state.roomData.airlock;
      if (Math.abs(x - a.x) < 3 && Math.abs(z - a.z) < 3) best = { x: a.x, z: a.z };
    }
    if (state.room === 3 && state.elevatorOpen && state.roomData.elevator) {
      const e = state.roomData.elevator;
      if (Math.abs(x - e.x) < 3) best = { x: e.x, z: e.z };
    }
    return best;
  }

  function enterShearMode() {
    if (state.screen !== 'play' || state.paused || state.weldScarActive || state.riftActive || state.shearMode) return false;
    state.shearMode = true;
    state.timeScale = RIFT_SCALE;
    state.kael.mx = 0;
    state.kael.mz = 0;
    state.kael.path = null;
    state.kael.moving = false;
    if (audio) audio.riftHum();
    return true;
  }

  function cancelShearMode() {
    if (!state.shearMode && !state.riftActive) return false;
    if (state.riftActive) {
      const base = state._slideBase;
      if (base) {
        for (let i = 0; i < state.turrets.length; i++) {
          state.turrets[i].x = base.turrets[i].x;
          state.turrets[i].z = base.turrets[i].z;
        }
        for (let i = 0; i < state.mechs.length; i++) {
          state.mechs[i].x = base.mechs[i].x;
          state.mechs[i].z = base.mechs[i].z;
        }
      }
      for (const s of state.slabs) {
        s.slideOff = 0;
        s.slideAxis = null;
      }
      state._slideBase = null;
      state.cut = null;
      state.riftActive = false;
      state.riftTimer = 0;
      state.slide = { side: null, dist: 0, dragging: false };
    }
    state.shearPreview = null;
    state.shearMode = false;
    state.timeScale = 1;
    return true;
  }

  function cutSlideAxis(dx, dz) {
    return Math.abs(dx) >= Math.abs(dz) ? 'x' : 'z';
  }

  /** Align cut to swipe intent using screen-space axis; preserve diagonals when neither axis dominates. */
  function alignCutToSwipe(x1, z1, x2, z2, screenDx, screenDy) {
    if (screenDx == null || screenDy == null) return [x1, z1, x2, z2];
    const ah = Math.abs(screenDx);
    const av = Math.abs(screenDy);
  if (ah >= av * 1.15) {
      const z = (z1 + z2) / 2;
      let xMin = Math.min(x1, x2);
      let xMax = Math.max(x1, x2);
      const span = xMax - xMin;
      if (span < 3) {
        const cx = (x1 + x2) / 2;
        xMin = cx - 6;
        xMax = cx + 6;
      }
      return [xMin, z, xMax, z];
    }
    if (av > ah * 1.15) {
      const x = (x1 + x2) / 2;
      let zMin = Math.min(z1, z2);
      let zMax = Math.max(z1, z2);
      const span = zMax - zMin;
      if (span < 3) {
        const cz = (z1 + z2) / 2;
        zMin = cz - 6;
        zMax = cz + 6;
      }
      return [x, zMin, x, zMax];
    }
    return [x1, z1, x2, z2];
  }

  function resolveRoom1CutEndpoints(x1, z1, x2, z2) {
    if (state.room !== 1 || state.catwalkAligned) return [x1, z1, x2, z2];
    const tg = state.roomData?.tutorialCutGuide;
    const plane = state.roomData?.tutorialShearPlane;
    if (!tg || !plane) return [x1, z1, x2, z2];
    const horizGuide = Math.abs(tg.z1 - tg.z2) < 1;
    if (!horizGuide) return [x1, z1, x2, z2];
    const guideZ = (tg.z1 + tg.z2) / 2;
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;
    const swipeLen = Math.hypot(x2 - x1, z2 - z1);
    const swipeHoriz = Math.abs(x2 - x1) >= Math.abs(z2 - z1) * 0.65;
    const inGuideBand =
      swipeHoriz &&
      swipeLen >= 0.45 &&
      Math.abs(mz - guideZ) < 3.8 &&
      mx >= Math.min(tg.x1, tg.x2) - 2.5 &&
      mx <= Math.max(tg.x1, tg.x2) + 2.5;
    if (inGuideBand) return [plane.x1, plane.z1, plane.x2, plane.z2];
    return [x1, z1, x2, z2];
  }

  function cut(x1, z1, x2, z2, screenDx = null, screenDy = null) {
    if (state.screen !== 'play' || state.paused || state.weldScarActive || state.riftActive) return false;
    if (!state.shearMode) return false;
    [x1, z1, x2, z2] = alignCutToSwipe(x1, z1, x2, z2, screenDx, screenDy);
    [x1, z1, x2, z2] = resolveRoom1CutEndpoints(x1, z1, x2, z2);
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return false;
    const nx = -dz / len;
    const nz = dx / len;
    const slideAxis = cutSlideAxis(dx, dz);
    state.cut = {
      x1,
      z1,
      x2,
      z2,
      dx,
      dz,
      nx,
      nz,
      slideAxis,
      cx: (x1 + x2) / 2,
      cz: (z1 + z2) / 2,
    };
    state.riftActive = true;
    state.shearMode = true;
    state.riftTimer = RIFT_DUR;
    state.timeScale = RIFT_SCALE;
    state.slide = { side: 'A', dist: 0, dragging: false };
    state._slideBase = null;
    state.shearPreview = null;
    if (audio) {
      audio.shearFlash();
      audio.riftHum();
    }
    return true;
  }

  function slide(side, dist) {
    if (!state.cut || !state.riftActive) return;
    const clamped = clampSlideDist(dist);
    state.slide.side = side;
    state.slide.dist = clamped;
    state.slide.dragging = true;
    const axis = state.cut.slideAxis || cutSlideAxis(state.cut.dx, state.cut.dz);
    let off = slideWorldOffset(clamped);
    const chasmSlide =
      state.room === 1 &&
      axis === 'x' &&
      state.cut.cz >= -3.5 &&
      state.cut.cz <= 4.5;
    const kaelSlideSide = defaultSlideSide();
    for (const s of state.slabs) {
      const c = slabCenter(s);
      let onSide;
      if (chasmSlide && s.bridge) {
        onSide = side === kaelSlideSide;
      } else {
        const sd = signedSide(c.x, c.z);
        onSide = side === 'A' ? sd > 0 : sd <= 0;
      }
      if (onSide) {
        s.slideAxis = axis;
        s.slideOff = clampSlabSlideOffset(s, axis, off);
      } else {
        s.slideOff = 0;
      }
    }
    const applied = state.slabs.find((s) => s.slideOff)?.slideOff ?? off;
    shiftEntitiesWithSlabs(side, applied, axis);
    syncElevatorToUpper();
  }

  function signedSide(x, z) {
    if (!state.cut) return 0;
    return (x - state.cut.cx) * state.cut.nx + (z - state.cut.cz) * state.cut.nz;
  }

  function defaultSlideSide() {
    return signedSide(state.kael.x, state.kael.z) > 0 ? 'B' : 'A';
  }

  function entityOnSlidingSide(ex, ez, side) {
    const sd = signedSide(ex, ez);
    return side === 'A' ? sd > 0 : sd <= 0;
  }

  function shiftEntitiesWithSlabs(side, off, axis) {
    const slideSide = side;
    const base = state._slideBase || null;
    if (!base) {
      state._slideBase = {
        turrets: state.turrets.map((t) => ({ x: t.x, z: t.z })),
        mechs: state.mechs.map((m) => ({ x: m.x, z: m.z })),
      };
    }
    const b = state._slideBase;
    for (let i = 0; i < state.turrets.length; i++) {
      const t = state.turrets[i];
      if (!t.alive) continue;
      t.x = b.turrets[i].x;
      t.z = b.turrets[i].z;
      if (entityOnSlidingSide(t.x, t.z, slideSide)) {
        if (axis === 'x') t.x += off;
        else t.z += off;
      }
    }
    for (let i = 0; i < state.mechs.length; i++) {
      const m = state.mechs[i];
      if (!m.alive) continue;
      m.x = b.mechs[i].x;
      m.z = b.mechs[i].z;
      if (entityOnSlidingSide(m.x, m.z, slideSide)) {
        if (axis === 'x') m.x += off;
        else m.z += off;
      }
    }
  }

  function snap() {
    if (!state.cut || !state.riftActive) return false;
    const d = Math.abs(state.slide.dist);
    if (d < SLIDE_SNAP) return false;
    state.riftActive = false;
    state.shearMode = false;
    state.timeScale = 1;
    state.weldScarActive = true;
    state.weldTimer = WELD_DUR;
    state.snapAnim = 0.12;
    if (audio) audio.snapSlam();
    state._slideBase = null;
    resolveRoom();
    checkCombat();
    return true;
  }

  function dropHeavyIntoShaft(m) {
    m.alive = false;
    m.falling = true;
    m.fallY = 0;
    state.elevatorOpen = true;
    state.hitstop = 0.06;
    for (const ms of state.missiles) ms.alive = false;
    for (const l of state.lasers) {
      l.firing = false;
      l.charge = 0;
    }
    if (audio) {
      audio.hitstop();
      audio.subBassDrop();
    }
  }

  function checkHeavyEnforcerDrop() {
    if (state.room !== 3) return;
    const rs = state.roomData.reactorShaft;
    const up = state.slabs.find((s) => s.id === 'upper');
    if (!up || !rs) return;
    const axis = Math.abs((up.x ?? 0) - (up.ox ?? up.x)) >= Math.abs((up.z ?? 0) - (up.oz ?? up.z)) ? 'x' : 'z';
    const slid = axis === 'x' ? up.x - up.ox : up.z - up.oz;
    const towardShaft = axis === 'x' ? Math.sign(rs.x - up.ox) : Math.sign(rs.z - up.oz);
    if (Math.abs(slid) < ROOM3_DROP_SLIDE) return;
    if (towardShaft !== 0 && Math.sign(slid) !== towardShaft) return;
    for (const m of state.mechs) {
      if (!m.heavy || !m.alive) continue;
      const inShaft =
        Math.abs(m.x - rs.x) < rs.w / 2 + 0.6 && Math.abs(m.z - rs.z) < rs.d / 2 + 0.6;
      const closer =
        Math.hypot(m.x - rs.x, m.z - rs.z) + 0.8 < Math.hypot((m._ox ?? m.x) - rs.x, (m._oz ?? m.z) - rs.z);
      if (inShaft || closer || !walkableAt(m.x, m.z)) {
        dropHeavyIntoShaft(m);
      }
    }
  }

  function resolveRoom() {
    for (const s of state.slabs) {
      if (s.slideAxis === 'x') s.x += s.slideOff || 0;
      else if (s.slideAxis === 'z') s.z += s.slideOff || 0;
      s.x = Math.max(-11 + s.w / 2, Math.min(11 - s.w / 2, s.x));
      s.z = Math.max(-10 + s.d / 2, Math.min(10 - s.d / 2, s.z));
      if (state.room === 3) {
        s.x = Math.max(s.ox - SLIDE_WORLD_MAX, Math.min(s.ox + SLIDE_WORLD_MAX, s.x));
        s.z = Math.max(s.oz - SLIDE_WORLD_MAX, Math.min(s.oz + SLIDE_WORLD_MAX, s.z));
      }
      s.slideOff = 0;
      s.slideAxis = null;
    }
    syncElevatorToUpper();
    if (state.room === 1) {
      const cw = state.slabs.find((s) => s.bridge);
      const target = state.roomData.catwalkTarget;
      if (cw && target) {
        const bridgeX = target.catwalkX;
        if (Math.abs(cw.x - bridgeX) <= CATWALK_ALIGN_TOL) {
          cw.x = bridgeX;
          cw.z = 0;
        }
        const left = cw.x - cw.w / 2;
        const right = cw.x + cw.w / 2;
        const bridgesSouth = left < -1 && right > -9;
        const bridgesNorth = left < 2 && right > -8;
        state.catwalkAligned = bridgesSouth && bridgesNorth;
        cw.walk = true;
      }
      dropIntoChasm();
    }
    if (state.room === 2) {
      const west = state.slabs.find((s) => s.id === 'west');
      if (west && state.roomData.conduit) {
        if (Math.abs(west.x - state.roomData.conduit.alignedX) < state.roomData.conduit.tol) {
          state.conduitAligned = true;
          state.doorOpen = true;
          if (audio) audio.doorOpen();
        }
      }
      ventKills();
    }
    if (state.room === 3) {
      beamMissileCross();
      checkHeavyEnforcerDrop();
    }
  }

  function dropIntoChasm() {
    for (const t of state.turrets) {
      if (!t.alive) continue;
      if (!walkableAt(t.x, t.z)) {
        t.alive = false;
        if (audio) audio.explosion();
      }
    }
    for (const m of state.missiles) {
      if (m.alive && !walkableAt(m.x, m.z)) m.alive = false;
    }
  }

  function ventKills() {
    const v = state.roomData.vent;
    if (!v) return;
    for (const m of state.mechs) {
      if (!m.alive) continue;
      if (m.x > v.x - v.w / 2 && Math.abs(m.z - v.z) < v.d / 2) {
        m.alive = false;
        m.falling = true;
        if (audio) audio.explosion();
      }
    }
  }

  function beamMissileCross() {
    const laser = state.lasers[0];
    if (!laser) return;
    laser.firing = true;
    laser.sweepT = 0.5;
    for (const m of state.missiles) {
      if (!m.alive) continue;
      const distLine = Math.abs((m.z - laser.z) * Math.cos(laser.angle || 0) - (m.x - laser.x) * Math.sin(laser.angle || 0));
      if (distLine < 2.5 && m.z < 4 && m.z > -8) {
        m.alive = false;
        if (audio) audio.explosion();
      }
    }
  }

  function checkCombat() {
    for (const m of state.missiles) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - state.kael.x, m.z - state.kael.z);
      if (d < 0.6) hurt();
    }
  }

  function hurt() {
    if (state.spawnSafe > 0 || state.hurtCd > 0 || state.screen !== 'play') return;
    state.hurtCd = 0.65;
    state.suitHp = Math.max(0, state.suitHp - 1);
    if (audio) audio.downed();
    if (state.suitHp <= 0) state.screen = 'downed';
  }

  function tryExit() {
    if (state.room === 1 && state.catwalkAligned && state.roomData.airlock) {
      const a = state.roomData.airlock;
      const d = Math.hypot(state.kael.x - a.x, state.kael.z - a.z);
      if (d < 2) {
        resetRoom(2);
        return true;
      }
    }
    if (state.room === 2 && state.doorOpen) {
      const north = state.slabs.find((s) => s.id === 'north');
      const nearDoor =
        north && onSlab(state.kael.x, state.kael.z, north) && state.kael.z < north.z - 0.5;
      const atDoor = state.roomData.blastDoor && state.kael.z < state.roomData.blastDoor.z + 1;
      if (nearDoor || atDoor) {
        resetRoom(3);
        return true;
      }
    }
    if (state.room === 3 && state.elevatorOpen && state.roomData.elevator) {
      const e = state.roomData.elevator;
      if (Math.hypot(state.kael.x - e.x, state.kael.z - e.z) < 2) {
        state.cleared = true;
        state.screen = 'cleared';
        if (audio) audio.cleared();
        return true;
      }
    }
    return false;
  }

  function updateChasmHudTip() {
    const k = state.kael;
    const blocked =
      state.room === 1 &&
      !state.catwalkAligned &&
      k.mz < -0.25 &&
      k.z <= 2.35 &&
      !walkableAt(k.x, k.z - 0.35);
    state.hudTip = blocked
      ? 'Chasm ahead: tap SHEAR and slide the catwalk left to cross'
      : null;
  }

  function moveKaelAnalog(dt) {
    const k = state.kael;
    const mx = k.mx;
    const mz = k.mz;
    if (Math.hypot(mx, mz) < 0.08) {
      state.hudTip = null;
      if (!k.path || k.path.length === 0) {
        k.moving = false;
        tryExit();
      }
      return false;
    }
    const step = k.speed * dt;
    let nx = k.x + mx * step;
    let nz = k.z + mz * step;
    if (walkableAt(nx, nz)) {
      k.x = nx;
      k.z = nz;
    } else if (walkableAt(nx, k.z)) {
      k.x = nx;
    } else if (walkableAt(k.x, nz)) {
      k.z = nz;
    }
    k.tx = k.x;
    k.tz = k.z;
    k.path = null;
    k.moving = true;
    state.footCd -= dt;
    if (state.footCd <= 0) {
      state.footCd = 0.28;
      if (audio) audio.footstep();
    }
    updateChasmHudTip();
    return true;
  }

  function updateKael(dt) {
    const k = state.kael;
    if (state.shearMode || state.riftActive) return;
    if (Math.hypot(k.mx, k.mz) >= 0.08) {
      if (moveKaelAnalog(dt)) return;
    }
    if (!k.path || k.path.length === 0) {
      k.moving = false;
      return;
    }
    const dx = k.tx - k.x;
    const dz = k.tz - k.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) {
      if (k.path && k.path.length > 1) {
        k.path.shift();
        k.tx = k.path[0].x;
        k.tz = k.path[0].z;
        return;
      }
      k.path = null;
      k.moving = false;
      tryExit();
      return;
    }
    const step = k.speed * dt;
    k.x += (dx / d) * Math.min(step, d);
    k.z += (dz / d) * Math.min(step, d);
    state.footCd -= dt;
    if (state.footCd <= 0) {
      state.footCd = 0.28;
      if (audio) audio.footstep();
    }
    if (!walkableAt(k.x, k.z) && !iFrameAfterSnap()) {
      const goal = findNearestWalkable(k.x, k.z);
      if (goal && state.room === 3 && state.elevatorOpen) {
        k.x = goal.x;
        k.z = goal.z;
      } else {
        hurt();
      }
    }
  }

  function updateMissiles(dt) {
    for (const m of state.missiles) {
      if (!m.alive) continue;
      if (m.converge) {
        m.x += (m.targetX - m.x) * dt * 1.2;
        m.z += (m.targetZ - m.z) * dt * 1.5 - dt * 2;
      } else {
        const d = Math.hypot(state.kael.x - m.x, state.kael.z - m.z);
        if (d > 0.1) {
          m.x += ((state.kael.x - m.x) / d) * 4 * dt;
          m.z += ((state.kael.z - m.z) / d) * 4 * dt;
        }
      }
      if (!walkableAt(m.x, m.z) && m.z < 8) m.alive = false;
      const d = Math.hypot(m.x - state.kael.x, m.z - state.kael.z);
      if (d < 0.55) hurt();
    }
  }

  function updateTurrets(dt) {
    for (const t of state.turrets) {
      if (!t.alive) continue;
      t.cd -= dt;
      if (t.cd <= 0 && state.room !== 3) {
        t.cd = 2.8;
        const ang = Math.atan2(state.kael.x - t.x, state.kael.z - t.z);
        state.missiles.push({
          id: 'm' + Math.random(),
          x: t.x,
          z: t.z,
          vx: Math.sin(ang) * 2,
          vz: Math.cos(ang) * 2,
          alive: true,
        });
        if (audio) audio.missileLaunch();
      }
    }
  }

  function updateMechs(dt) {
    for (const m of state.mechs) {
      if (!m.alive && m.falling) {
        m.fallY = (m.fallY || 0) - dt * 10;
        m.fallZ = (m.fallZ ?? m.z) + m.fallY;
        continue;
      }
      if (!m.alive) continue;
      const d = Math.hypot(state.kael.x - m.x, state.kael.z - m.z);
      if (d < 0.75) hurt();
    }
  }

  function iFrameAfterSnap() {
    return state.snapAnim > 0 || state.hitstop > 0;
  }

  function updateLasers(dt) {
    if (state.room === 3 && state.elevatorOpen) return;
    for (const l of state.lasers) {
      l.charge += dt;
      if (l.charge > 2 && !l.firing) {
        l.firing = true;
        l.sweepT = 0;
        if (audio) audio.laserSweep();
      }
      if (l.firing) {
        l.sweepT += dt;
        if (l.sweepT > 1.2) l.firing = false;
        const lx = l.x + Math.sin(l.sweepT * 4) * 8;
        if (Math.abs(state.kael.x - lx) < 0.5 && Math.abs(state.kael.z - l.z) < 1) hurt();
      }
    }
  }

  function step(dt) {
    if (state.paused || state.screen !== 'play') return;
    let scale = state.timeScale;
    if (state.hitstop > 0) {
      state.hitstop -= dt;
      scale = 0.02;
    }
  if (state.snapAnim > 0) state.snapAnim -= dt;
    const sdt = dt * scale;
    if (state.riftActive) {
      state.riftTimer -= dt;
      if (state.riftTimer <= 0) {
        state.riftActive = false;
        state.shearMode = false;
        state.timeScale = 1;
      }
    }
    if (state.weldScarActive) {
      state.weldTimer -= dt;
      if (state.weldTimer <= 0) state.weldScarActive = false;
    }
    if (state.commsTimer > 0) state.commsTimer -= dt;
    if (state.spawnSafe > 0) state.spawnSafe -= dt;
    if (state.hurtCd > 0) state.hurtCd -= dt;
    if (state.salvoTimer >= 0 && !state.elevatorOpen) {
      state.salvoTimer -= dt;
      if (state.salvoTimer <= 0) fireSalvo();
    }
    updateKael(sdt);
    updateMissiles(sdt);
    updateTurrets(sdt);
    updateMechs(sdt);
    updateLasers(sdt);
    tryExit();
  }

  function start() {
    state.screen = 'play';
    state.suitHp = 3;
    resetRoom(1);
  }

  function loadRoom(n) {
    state.screen = 'play';
    state.suitHp = 3;
    resetRoom(Math.max(1, Math.min(3, n | 0)));
  }

  function pause() {
    state.paused = true;
  }

  function resume() {
    state.paused = false;
  }

  function publicState() {
    return {
      screen: state.screen,
      room: state.room,
      kael: { x: state.kael.x, z: state.kael.z, moving: state.kael.moving },
      suitHp: state.suitHp,
      shearMode: state.shearMode,
      riftActive: state.riftActive,
      weldScarActive: state.weldScarActive,
      catwalkAligned: state.catwalkAligned,
      conduitAligned: state.conduitAligned,
      doorOpen: state.doorOpen,
      elevatorOpen: state.elevatorOpen,
      missiles: state.missiles.filter((m) => m.alive).length,
      turrets: state.turrets.filter((t) => t.alive).length,
      mechs: state.mechs.filter((m) => m.alive).length,
      cleared: state.cleared,
      catwalkX: state.slabs.find((s) => s.bridge)?.x,
      elevatorX: state.roomData?.elevator?.x,
      elevatorZ: state.roomData?.elevator?.z,
      upperX: state.slabs.find((s) => s.id === 'upper')?.x,
      upperZ: state.slabs.find((s) => s.id === 'upper')?.z,
    };
  }

  return {
    state,
    start,
    loadRoom,
    moveKael,
    setMoveInput,
    enterShearMode,
    cancelShearMode,
    exitShearMode: cancelShearMode,
    cut,
    slide,
    defaultSlideSide,
    snap,
    step,
    pause,
    resume,
    publicState,
    walkableAt,
    resetRoom,
  };
}