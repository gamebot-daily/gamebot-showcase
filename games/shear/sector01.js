/** Sector 01: Reactor Breach — handcrafted 75s gauntlet row generator */
export const SECTOR_DURATION = 75;
const LANES = 5;
const PLAYER = 2;

export function sectorProgress(elapsed) {
  return Math.min(1, elapsed / SECTOR_DURATION);
}

export function getAct(elapsed) {
  if (elapsed < 18) return 1;
  if (elapsed < 38) return 2;
  if (elapsed < 58) return 3;
  return 4;
}

function full() {
  return [1, 1, 1, 1, 1];
}

function gapCenter() {
  return [1, 1, 0, 1, 1];
}

function gapLeft() {
  return [0, 1, 1, 1, 1];
}

function gapRight() {
  return [1, 1, 1, 1, 0];
}

function zeros() {
  return [0, 0, 0, 0, 0];
}

/** Deterministic sector row template for spawn index (upper deck only). */
export function sectorRowTemplate(elapsed, index) {
  const act = getAct(elapsed);
  const boost = zeros();
  const cracked = zeros();
  let solid = full();
  let coreLane = null;
  let missileLane = null;
  let laserLane = null;
  let extraction = false;
  let missileWarnOnly = false;

  const n = index % 7;

  if (act === 1) {
    if (n === 1 || n === 4) solid = gapCenter();
    if (n === 2) solid = gapLeft();
    if (n === 5) solid = gapRight();
    if (n === 1 || n === 4) coreLane = 3;
    if (n === 2) coreLane = 1;
    if (n === 5) coreLane = 4;
  } else if (act === 2) {
    if (n === 0 || n === 3) solid = gapCenter();
    if (n === 1) {
      solid = full();
      boost[PLAYER] = 1;
    }
    if (n === 2) {
      solid = full();
      cracked[1] = 1;
      cracked[3] = 1;
    }
    if (n === 4) {
      solid = gapCenter();
      boost[1] = 1;
    }
    if (n === 5) {
      solid = full();
      cracked[PLAYER] = 1;
    }
    if (n === 0) coreLane = 1;
  } else if (act === 3) {
    if (n === 0 || n === 3 || n === 6 % 7) solid = gapCenter();
    if (n === 1) {
      missileLane = 1;
      missileWarnOnly = true;
    }
    if (n === 2) {
      laserLane = 4;
      solid = full();
    }
    if (n === 4) {
      missileLane = 3;
      missileWarnOnly = true;
    }
    if (n === 5) solid = gapLeft();
    if (n === 3) coreLane = 4;
  } else {
    const tight = index % 9;
    if (tight < 3) {
      solid = gapCenter();
      boost[PLAYER] = 1;
      if (tight === 1) missileLane = 0;
    } else if (tight < 6) {
      solid = gapCenter();
      missileLane = 4;
      missileWarnOnly = true;
    } else if (tight === 6) {
      solid = full();
      cracked[2] = 1;
    } else if (tight === 7) {
      solid = full();
      extraction = false;
    } else {
      solid = full();
      extraction = true;
    }
  }

  if (elapsed >= SECTOR_DURATION - 2 && index > 80) {
    solid = full();
    extraction = true;
  }

  return {
    solid,
    boost,
    cracked,
    coreLane,
    missileLane,
    laserLane,
    extraction,
    missileWarnOnly,
  };
}

export function emptyRowFlags() {
  return {
    boost: zeros(),
    cracked: zeros(),
    crackedShattered: zeros(),
    crackedShatterAt: zeros(),
    extraction: false,
  };
}

export { LANES };