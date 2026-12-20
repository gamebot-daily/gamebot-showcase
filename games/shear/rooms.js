/** Handcrafted room layouts for shear-ch1 */
export const ROOM_COMMS = {
  1: { who: 'WARDEN-IX', line: 'Containment breach on Deck 01. Drop the catwalk. Keep him on the far side.' },
  2: { who: 'KAEL', line: 'Severed power line, locked blast door, and an Enforcer. Let\'s rearrange the deck.' },
  3: { who: 'WARDEN-IX', line: 'You\'re not leaving Deck 01 alive, Kael. Full salvo.' },
};

export const ROOM_TIPS = {
  1: [
    'Swipe a line across the chasm to shear the deck.',
    'Drag a deck half along the seam to align the catwalk.',
    'Snap shut, then tap the green Airlock to exit.',
  ],
  2: [
    'Shear to join the yellow power conduit halves.',
    'Drop enemies into the reactor vent or block their shots.',
    'Green conduit unseals the blast door north.',
  ],
  3: [
    'Diagonal shear through missiles and the beam path.',
    'Slide the upper deck to drop the Heavy Enforcer.',
    'Reach the green Elevator Lift to clear Chapter 1.',
  ],
};

export function createRoomData(n) {
  if (n === 1) return room1();
  if (n === 2) return room2();
  return room3();
}

function room1() {
  return {
    id: 1,
    name: 'Broken Catwalk',
    kaelStart: { x: -5, z: 7 },
    airlock: { x: -5, z: -6, w: 2.5, d: 1.5, locked: false },
    slabs: [
      { id: 'south', w: 8, d: 6, x: -5, z: 5, walk: true },
      { id: 'north', w: 10, d: 6, x: -3, z: -5, walk: true },
      { id: 'catwalk', w: 3, d: 8, x: 1.5, z: 0, walk: true, bridge: true },
    ],
    chasms: [{ x: -5, z: -0.5, w: 14, d: 3 }],
    turrets: [{ id: 't1', x: 0, z: -4, side: 'north' }],
    missiles: [],
    mechs: [],
    lasers: [],
    catwalkTarget: { catwalkX: -5, tol: 2.2 },
    vent: null,
    conduit: null,
    blastDoor: null,
    elevator: null,
    reactorShaft: null,
  };
}

function room2() {
  return {
    id: 2,
    name: 'Security Promenade',
    kaelStart: { x: -6, z: 6 },
    airlock: null,
    slabs: [
      { id: 'south', w: 12, d: 5, x: -4, z: 5, walk: true },
      { id: 'north', w: 12, d: 5, x: -4, z: -5, walk: true, hasDoor: true },
      { id: 'west', w: 4, d: 9, x: -8, z: -0.5, walk: true },
    ],
    chasms: [{ x: 4, z: 0, w: 5, d: 8, vent: true }],
    turrets: [{ id: 't1', x: 2, z: 2, side: 'south' }],
    missiles: [],
    mechs: [{ id: 'e1', x: 1, z: -2, heavy: false }],
    lasers: [],
    conduit: {
      partA: { x: -6, z: 0, w: 4, d: 0.8 },
      partB: { x: -2, z: 0, w: 4, d: 0.8 },
      alignedX: -4,
      tol: 1,
    },
    blastDoor: { x: -4, z: -7.5, w: 4, h: 2.5, sealed: true },
    vent: { x: 4, z: 0, w: 5, d: 8 },
    catwalkTarget: null,
    elevator: null,
    reactorShaft: null,
  };
}

function room3() {
  return {
    id: 3,
    name: 'Reactor Core Overlook',
    kaelStart: { x: -6, z: 6 },
    elevator: { x: -0.5, z: -6.35, w: 2.5, d: 1.6, locked: true },
    slabs: [
      { id: 'lower', w: 14, d: 6, x: -2, z: 4, walk: true },
      { id: 'ramp', w: 3.2, d: 11, x: -8.2, z: 0.5, walk: true },
      { id: 'upper', w: 10, d: 5, x: -5, z: -4, walk: true },
    ],
    chasms: [],
    reactorShaft: { x: 6, z: 0, w: 6, d: 10 },
    turrets: [{ id: 't1', x: -4, z: 0, side: 'lower' }],
    missiles: [],
    mechs: [{ id: 'he1', x: 0.5, z: -3, heavy: true }],
    lasers: [{ id: 'l1', x: -7, z: -2, angle: 0.35, len: 16, sweep: true }],
    salvoPending: true,
    blastDoor: null,
    conduit: null,
    vent: null,
    catwalkTarget: null,
    airlock: null,
  };
}