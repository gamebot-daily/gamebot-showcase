import { createRoomData, ROOM_COMMS } from './rooms.js?v=shear-ch1';

const SNAP_DIST = 12;
const WELD_DUR = 5.0;
const RIFT_DUR = 2.2;
const RIFT_SCALE = 0.15;
const SLIDE_SNAP = 12;
const SLIDE_DRAG_CLAMP = 28;
const SLIDE_WORLD_MAX = 5.5;
const CATWALK_ALIGN_TOL = 2.2;

export function createSim(audio) {
  const state = {
    screen: 'title',
    room: 0,
    suitHp: 3,
    kael: { x: 0, z: 0, tx: 0, tz: 0, moving: false, speed: 5.5 },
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
  };

  function resetRoom(n) {
    state.room = n;
    state.roomData = createRoomData(n);
    state.cleared = false;
    state.catwalkAligned = false;
    state.conduitAligned = false;
    state.doorOpen = n > 2;
    state.elevatorOpen = false;
    state.riftActive = false;
    state.riftTimer = 0;
    state.weldScarActive = false;
    state.weldTimer = 0;
    state.timeScale = 1;
    state.cut = null;
    state.slide = { side: null, dist: 0, dragging: false };
    state.snapAnim = 0;
    state.hitstop = 0;
    state.missiles = [];
    state.turrets = state.roomData.turrets.map((t) => ({ ...t, alive: true, cd: 1.5 }));
    state.mechs = state.roomData.mechs.map((m) => ({ ...m, alive: true, falling: false, fallZ: m.z }));
    state.lasers = state.roomData.lasers.map((l) => ({ ...l, charge: 0, firing: false, sweepT: 0 }));
    state.slabs = state.roomData.slabs.map((s) => ({
      ...s,
      ox: s.x,
      oz: s.z,
      slideOff: 0,
      half: null,
    }));
    state.missileCd = 2;
    state.laserPhase = 0;
    state.salvoFired = false;
    const k = state.roomData.kaelStart;
    state.kael.x = k.x;
    state.kael.z = k.z;
    state.kael.tx = k.x;
    state.kael.tz = k.z;
    state.kael.moving = false;
    if (n === 2) state.doorOpen = false;
    queueComms(ROOM_COMMS[n]);
    if (n === 3) state.salvoTimer = 0.8;
    else state.salvoTimer = -1;
    state.spawnSafe = 1.25;
    state.hurtCd = 0;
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

  function onSlab(x, z, s) {
    const c = slabCenter(s);
    return Math.abs(x - c.x) < s.w / 2 && Math.abs(z - c.z) < s.d / 2;
  }

  function walkableAt(x, z) {
    if (!state.roomData) return false;
    for (const s of state.slabs) {
      if (!s.walk) continue;
      if (onSlab(x, z, s)) return true;
    }
    if (state.room === 2 && state.roomData.blastDoor && !state.doorOpen) {
      const d = state.roomData.blastDoor;
      if (z < d.z + d.h / 2 && z > d.z - 1 && Math.abs(x - d.x) < d.w / 2) return false;
    }
    for (const ch of state.roomData.chasms || []) {
      if (Math.abs(x - ch.x) < ch.w / 2 && Math.abs(z - ch.z) < ch.d / 2) return false;
    }
    if (state.room === 3 && state.elevatorOpen && state.roomData.elevator) {
      const e = state.roomData.elevator;
      if (Math.abs(x - e.x) < e.w / 2 + 0.2 && Math.abs(z - e.z) < e.d / 2 + 0.2) return true;
    }
    if (state.room === 3 && state.roomData.reactorShaft) {
      const rs = state.roomData.reactorShaft;
      if (Math.abs(x - rs.x) < rs.w / 2 && Math.abs(z - rs.z) < rs.d / 2) return false;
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
    const base = axis === 'x' ? s.ox ?? s.x : s.oz ?? s.z;
    const cur = axis === 'x' ? s.x : s.z;
    const minB = -11;
    const maxB = 11;
    const half = axis === 'x' ? s.w / 2 : s.d / 2;
    if (cur + o - half < minB) o = minB + half - cur;
    if (cur + o + half > maxB) o = maxB - half - cur;
    if (state.room === 3 && s.id === 'upper' && axis === 'x') {
      const e = state.roomData.elevator;
      const minCx = e.x - s.w / 2 + 0.6;
      if (s.x + o < minCx) o = minCx - s.x;
    }
    return Math.max(-SLIDE_WORLD_MAX, Math.min(SLIDE_WORLD_MAX, o));
  }

  function moveKael(x, z) {
    if (state.screen !== 'play' || state.paused || state.riftActive) return;
    if (!walkableAt(x, z)) {
      const goal = findNearestWalkable(x, z);
      if (!goal) return;
      x = goal.x;
      z = goal.z;
    }
    state.kael.tx = x;
    state.kael.tz = z;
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

  function cut(x1, z1, x2, z2) {
    if (state.screen !== 'play' || state.paused || state.weldScarActive || state.riftActive) return false;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return false;
    const nx = -dz / len;
    const nz = dx / len;
    state.cut = {
      x1,
      z1,
      x2,
      z2,
      nx,
      nz,
      cx: (x1 + x2) / 2,
      cz: (z1 + z2) / 2,
    };
    state.riftActive = true;
    state.riftTimer = RIFT_DUR;
    state.timeScale = RIFT_SCALE;
    state.slide = { side: 'A', dist: 0, dragging: false };
    state._slideBase = null;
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
    const axis = Math.abs(state.cut.nx) > Math.abs(state.cut.nz) ? 'x' : 'z';
    let off = (side === 'A' ? -1 : 1) * slideWorldOffset(clamped);
    for (const s of state.slabs) {
      const c = slabCenter(s);
      const sd = signedSide(c.x, c.z);
      const onSide = side === 'A' ? sd > 0 : sd <= 0;
      if (onSide) {
        s.slideAxis = axis;
        s.slideOff = clampSlabSlideOffset(s, axis, off);
      } else {
        s.slideOff = 0;
      }
    }
    const applied = state.slabs.find((s) => s.slideOff)?.slideOff ?? off;
    shiftEntitiesWithSlabs(side, applied, axis);
  }

  function signedSide(x, z) {
    if (!state.cut) return 0;
    return (x - state.cut.cx) * state.cut.nx + (z - state.cut.cz) * state.cut.nz;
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
    for (const m of state.mechs) {
      if (!m.heavy || !m.alive) continue;
      const inShaft =
        Math.abs(m.x - rs.x) < rs.w / 2 - 0.2 && Math.abs(m.z - rs.z) < rs.d / 2 - 0.2;
      if (inShaft || !walkableAt(m.x, m.z)) {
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
      s.slideOff = 0;
      s.slideAxis = null;
    }
    if (state.room === 1) {
      const cw = state.slabs.find((s) => s.bridge);
      const target = state.roomData.catwalkTarget;
      if (cw && target) {
        const bridgeX = target.catwalkX;
        if (Math.abs(cw.x - bridgeX) <= CATWALK_ALIGN_TOL) {
          state.catwalkAligned = true;
          cw.x = bridgeX;
          cw.z = 0;
        } else {
          state.catwalkAligned = false;
        }
      }
      if (cw && state.catwalkAligned) cw.walk = true;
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

  function updateKael(dt) {
    const k = state.kael;
    const dx = k.tx - k.x;
    const dz = k.tz - k.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) {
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
    if (!walkableAt(k.x, k.z) && !iFrameAfterSnap()) hurt();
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
    };
  }

  return {
    state,
    start,
    loadRoom,
    moveKael,
    cut,
    slide,
    snap,
    step,
    pause,
    resume,
    publicState,
    walkableAt,
    resetRoom,
  };
}