/* Tidekeeper 3D bay (tk-armada13).
   The sim owns the tide plane. This view samples it into the terrain and the
   water, locks the hull to that surface, and follows the boat you steer.
   Signal Beacon towers, pulse rings, and Boost Ram bursts are drawn from armada state.
   Props sit on the drawn terrain triangles, not the analytical height.
   As the sun drops toward the low end of the day, the key light warms and
   the horizon fog goes orange-gold. Deep water stays at least as bright.
   Wakes, splash crowns, muzzle smoke, and boost sparkles are pooled.
   High-tier stern sparkles are about twice the tk-gfx3 size, with a few
   longer additive streaks behind the stern. Low tier halves that.
   Boats stay procedural: player, Echo, and gunboat read apart by sail and hull.
   A sunk gunboat lists and leaves three flat tan planks and foam for about 3s;
   a sunk Echo leaves a short gold shimmer.
   st.pieces stays empty. */
import * as THREE from 'three';

const gfxState = { tier: 'high', locked: false, stepped: false, reason: 'default' };

function readGfxFlag() {
  try {
    const q = new URLSearchParams(window.location.search).get('gfx');
    if (q === 'low' || q === 'high') return q;
  } catch (e) {}
  return '';
}

function weakMobileGPU() {
  let gl = null;
  try {
    const c = document.createElement('canvas');
    gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = ext ? (gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    const s = String(raw).toLowerCase();
    if (!s) return false;
    if (/mali-(4|t|g31|g51|g52|g71|g72)/.test(s)) return true;
    if (/adreno \(tm\) [345]\d\d/.test(s)) return true;
    if (/adreno \(tm\) 61[0-2]/.test(s)) return true;
    if (/powervr|sgx|videocore/.test(s)) return true;
    return false;
  } catch (e) {
    return false;
  } finally {
    try {
      if (gl) {
        const lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      }
    } catch (e2) {}
  }
}

function pickGfxTier() {
  const forced = readGfxFlag();
  if (forced) return { tier: forced, locked: true, stepped: false, reason: 'query' };
  let tier = 'high';
  let reason = 'default';
  try {
    const mem = typeof navigator !== 'undefined' ? navigator.deviceMemory : undefined;
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined;
    if (mem != null && mem <= 4) { tier = 'low'; reason = 'memory'; }
    else if (cores != null && cores <= 4) { tier = 'low'; reason = 'cores'; }
    else if (weakMobileGPU()) { tier = 'low'; reason = 'gpu'; }
  } catch (e) {}
  return { tier: tier, locked: tier === 'low', stepped: false, reason: reason };
}

function tuneAcesSaturation() {
  const chunk = THREE.ShaderChunk && THREE.ShaderChunk.tonemapping_pars_fragment;
  if (!chunk || chunk.indexOf('tkLuma') !== -1) return;
  const next = chunk.replace(
    /color = ACESOutputMat \* color;\s*return saturate\( color \);/,
    'color = ACESOutputMat * color;\n\tfloat tkLuma = dot(color, vec3(0.2126, 0.7152, 0.0722));\n\tcolor = mix(vec3(tkLuma), color, 1.08);\n\treturn saturate( color );'
  );
  if (next !== chunk) THREE.ShaderChunk.tonemapping_pars_fragment = next;
}
tuneAcesSaturation();

const _eye = new THREE.Vector3();
const _projView = new THREE.Matrix4();
const _z = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _lightDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _raycaster = new THREE.Raycaster();

// Spacing is 2 so a vertex lands on every sim cell center (x,z ≡ 2 mod 4).
// A coarser grid shaved those centers off and left props floating or buried.
const TERRAIN = { x0: -40, x1: 220, z0: -24, z1: 268, segX: 130, segZ: 146 };
// South edge meets the outer sea plane at z = 220. No overlap, no gap.
const WATER = { x0: 0, x1: 180, z0: 0, z1: 220, segX: 72, segZ: 88 };
const BOAT_SCALE = 0.85;
// Sheer sits this far above the drawn water at the hull center.
// At BOAT_SCALE 0.85 the keel bottom is about 0.58 below the origin, so
// 0.42 leaves the keel wet while the boot stripe, gunwales, and deck stay
// above wave crests.
// Transparent water is renderOrder 2 and depthWrite false; a negative
// polygon offset used to pull that sheet over the low topsides. The hull
// is raised, and the water shader discards fragments inside the hull plan.
const HULL_OFFSET = 0.42;
// Trunks and rock bases tuck this far into the drawn triangle so a slope
// facet cannot leave a lit edge hovering. Kept under the 0.05 seat budget.
const SEAT = 0.03;

const MOODS = {
  day: {
    id: 'day', sky: '', seabed: 0x1c4c6c, lampFloor: 0, foam: 1,
    fogNear: 100, fogFar: 460,
    shallow: [0.28, 0.78, 0.74], deep: [0.05, 0.16, 0.36], deepNight: [0.12, 0.24, 0.42]
  },
  golden: {
    id: 'golden', sky: 'golden', seabed: 0x1c4034, lampFloor: 0, foam: 1.05,
    fogNear: 72, fogFar: 440,
    shallow: [0.46, 0.64, 0.40], deep: [0.12, 0.24, 0.26], deepNight: [0.20, 0.28, 0.24]
  },
  dusk: {
    id: 'dusk', sky: 'dusk', seabed: 0x14243c, lampFloor: 6.2, foam: 0.95,
    fogNear: 80, fogFar: 440,
    shallow: [0.36, 0.55, 0.72], deep: [0.10, 0.16, 0.34], deepNight: [0.16, 0.22, 0.42]
  },
  overcast: {
    id: 'overcast', sky: 'overcast', seabed: 0x1a3040, lampFloor: 1.4, foam: 1.7,
    fogNear: 64, fogFar: 380,
    shallow: [0.42, 0.58, 0.60], deep: [0.08, 0.15, 0.20], deepNight: [0.12, 0.18, 0.22]
  }
};

function makeSoftPoints(count, map, pointCap) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  for (let i = 0; i < count; i++) pos[i * 3 + 1] = -80;
  const posA = new THREE.BufferAttribute(pos, 3);
  const colA = new THREE.BufferAttribute(col, 3);
  const sizeA = new THREE.BufferAttribute(size, 1);
  const alphaA = new THREE.BufferAttribute(alpha, 1);
  posA.setUsage(THREE.DynamicDrawUsage);
  colA.setUsage(THREE.DynamicDrawUsage);
  sizeA.setUsage(THREE.DynamicDrawUsage);
  alphaA.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posA);
  geo.setAttribute('aColor', colA);
  geo.setAttribute('aSize', sizeA);
  geo.setAttribute('aAlpha', alphaA);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map } },
    vertexShader: [
      'attribute float aSize;',
      'attribute float aAlpha;',
      'attribute vec3 aColor;',
      'varying float vAlpha;',
      'varying vec3 vColor;',
      'void main() {',
      '  vColor = aColor;',
      '  vAlpha = aAlpha;',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  gl_PointSize = clamp(aSize * 520.0 / max(8.0, -mv.z), 0.0, ' + (pointCap || 64).toFixed(0) + '.0);',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D uMap;',
      'varying float vAlpha;',
      'varying vec3 vColor;',
      'void main() {',
      '  float a = texture2D(uMap, gl_PointCoord).a * vAlpha;',
      '  if (a < 0.04) discard;',
      '  gl_FragColor = vec4(vColor, a);',
      '}'
    ].join('\n'),
    transparent: true,
    depthWrite: false,
    toneMapped: false
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  return { pts: pts, pos: pos, col: col, size: size, alpha: alpha, posA: posA, colA: colA, sizeA: sizeA, alphaA: alphaA, n: count };
}

function touchCloud(cloud) {
  cloud.posA.needsUpdate = true;
  cloud.colA.needsUpdate = true;
  cloud.sizeA.needsUpdate = true;
  cloud.alphaA.needsUpdate = true;
}

function hidePoint(cloud, i) {
  cloud.alpha[i] = 0;
  cloud.size[i] = 0;
  cloud.pos[i * 3 + 1] = -80;
}

function showPoint(cloud, i, x, y, z, r, g, b, size, a) {
  const p = i * 3;
  cloud.pos[p] = x;
  cloud.pos[p + 1] = y;
  cloud.pos[p + 2] = z;
  cloud.col[p] = r;
  cloud.col[p + 1] = g;
  cloud.col[p + 2] = b;
  cloud.size[i] = size;
  cloud.alpha[i] = a;
}

export function createView(canvas, core) {
  const picked = pickGfxTier();
  gfxState.tier = picked.tier;
  gfxState.locked = picked.locked;
  gfxState.stepped = picked.stepped;
  gfxState.reason = picked.reason;
  function pixelRatioFor() {
    const dpr = window.devicePixelRatio || 1;
    return gfxState.tier === 'low' ? Math.min(1.25, dpr) : Math.min(2, dpr);
  }
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: gfxState.tier === 'high',
    alpha: false,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(pixelRatioFor());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0xb9d6e6, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc5d8e6, 120, 340);

  const camera = new THREE.PerspectiveCamera(37, 1, 0.45, 2200);
  const cam = {
    yaw: 0.56,
    pitch: 0.5,
    yaw0: 0.56,
    pitch0: 0.5,
    dist: 150,
    target: new THREE.Vector3(40, 5.2, 52),
    dragging: false,
    userOrbit: false,
    reduce: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  };

  const hemi = new THREE.HemisphereLight(0xc5e6ff, 0xe4c49a, 0.4);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d4, 3.6);
  sun.castShadow = true;
  const shadowPx = gfxState.tier === 'low' ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowPx, shadowPx);
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.045;
  const shadow = sun.shadow.camera;
  shadow.near = 8;
  shadow.far = 320;
  shadow.left = shadow.bottom = -110;
  shadow.right = shadow.top = 110;
  scene.add(sun);
  scene.add(sun.target);
  const moonFill = new THREE.DirectionalLight(0xb9cfff, 0);
  scene.add(moonFill);
  scene.add(moonFill.target);
  // Cool key from high and to the side, only when both bodies are down,
  // so cliffs still separate from the beaches and the water.
  const starFill = new THREE.DirectionalLight(0xd5e4ff, 0);
  scene.add(starFill);
  scene.add(starFill.target);

  const sky = buildSky();
  scene.add(sky.mesh);
  const stars = buildStars();
  stars.geometry.setDrawRange(0, gfxState.tier === 'low' ? 75 : 150);
  scene.add(stars);
  const sunOrb = buildOrb(0xfff4c8, 2.15, glowTexture(255, 214, 140), 4.4);
  const moonOrb = buildOrb(0xfff7e4, 1.7, glowTexture(220, 230, 255), 3.6);
  // The chase camera looks down at the bay, so the old horizon discs land on
  // the water ahead of the boat. Keep the groups: placeBody still parks them
  // for the sky gradient, moon fill, and water shader directions.
  sunOrb.visible = false;
  moonOrb.visible = false;
  scene.add(sunOrb, moonOrb);

  const scratch = { bed: 0, sand: 0, extra: 0, ground: 0, eta: 0, u: 0, v: 0, visual: 0, surface: 0, depth: 0 };
  const WORLD_W = core.C * core.DX;
  const WORLD_D = core.R * core.DX;

  const terrain = buildTerrain(core);
  const water = buildWater();
  const coast = buildCoast(water.mat);
  scene.add(coast.seabed, terrain.mesh, water.mesh, coast.sea);

  const props = new THREE.Group();
  scene.add(props);
  let boat = null;
  let foam = null;
  let heistKit = null;
  let gateBlocking = false;
  let gulls = [];
  let ring = null;
  let liveLevel = null;
  let placedRocks = [];
  let staff = null;
  let lamps = [];
  let sweep = null;
  let mood = MOODS.day;
  let built = false;
  let projCacheReady = false;
  let followBoatTicks = 0;
  let sunAlt = 1;
  let moonAlt = 0;
  let sailMode = false;
  let playMode = '';
  let clock = 0;
  let viewWpx = 1;
  let viewHpx = 1;
  const fpsMarks = [];
  const lootMeshes = new Map();
  const fxMap = glowTexture(255, 255, 255);
  const wakeCloud = makeSoftPoints(192, fxMap);
  const dropCloud = makeSoftPoints(80, fxMap);
  const smokeCloud = makeSoftPoints(20, fxMap);
  const sparkCloud = makeSoftPoints(12, fxMap, 128);
  sparkCloud.pts.material.blending = THREE.AdditiveBlending;
  sparkCloud.pts.material.depthWrite = false;
  wakeCloud.pts.renderOrder = 4;
  dropCloud.pts.renderOrder = 5;
  smokeCloud.pts.renderOrder = 5;
  sparkCloud.pts.renderOrder = 6;
  scene.add(wakeCloud.pts, dropCloud.pts, smokeCloud.pts, sparkCloud.pts);
  const wakeSlots = [];
  const smokeSlots = [];
  const sparkSlots = [];
  const tracks = [];
  for (let i = 0; i < 192; i++) wakeSlots.push({ on: false, age: 10, x: 0, z: 0, kind: 0 });
  for (let i = 0; i < 20; i++) smokeSlots.push({ on: false, age: 10, x: 0, z: 0, dx: 0, dz: 0, n: 0 });
  for (let i = 0; i < 12; i++) sparkSlots.push({ on: false, age: (i / 12) * 0.5, x: 0, z: 0, y: 0, dx: 0, dz: 0 });
  const streakSlots = [];
  const streakMap = glowTexture(255, 220, 130);
  for (let i = 0; i < 4; i++) {
    const mesh = new THREE.Sprite(new THREE.SpriteMaterial({
      map: streakMap,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0
    }));
    mesh.visible = false;
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;
    scene.add(mesh);
    streakSlots.push({ mesh: mesh, on: false, age: 10, x: 0, y: 0, z: 0, dx: 0, dz: 0 });
  }
  for (let i = 0; i < 14; i++) tracks.push({ x: 0, z: 0, hd: 0, seen: false });
  const pickupRingCap = 4;
  const pickupRings = [];
  const pickupRingGeo = new THREE.RingGeometry(0.35, 0.52, 28);
  for (let i = 0; i < pickupRingCap; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffe7a8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(pickupRingGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    mesh.renderOrder = 7;
    scene.add(mesh);
    pickupRings.push({ mesh: mesh, on: false, age: 0, x: 0, z: 0 });
  }
  const pickupSparkCloud = makeSoftPoints(32, glowTexture(180, 255, 240), 160);
  pickupSparkCloud.pts.material.blending = THREE.AdditiveBlending;
  pickupSparkCloud.pts.material.depthWrite = false;
  pickupSparkCloud.pts.renderOrder = 7;
  scene.add(pickupSparkCloud.pts);
  const pickupSparkSlots = [];
  for (let i = 0; i < 32; i++) {
    pickupSparkSlots.push({ on: false, age: 1, x: 0, y: 0, z: 0, dx: 0, dz: 0, dy: 0 });
    hidePoint(pickupSparkCloud, i);
  }
  let wakeCursor = 0;

  function pickupBurst(x, z, waterY) {
    for (let i = 0; i < pickupRingCap; i++) {
      const r = pickupRings[i];
      if (!r.on) {
        r.on = true;
        r.age = 0;
        r.x = x;
        r.z = z;
        r.mesh.visible = true;
        r.mesh.position.set(x, (waterY != null ? waterY : 0) + 0.1, z);
        r.mesh.scale.setScalar(0.5);
        if (r.mesh.material) r.mesh.material.opacity = 0.9;
        break;
      }
    }
    const wy = waterY != null ? waterY : visualWaterY(x, z, clock, 4.5);
    for (let j = 0; j < 14; j++) {
      const s = pickupSparkSlots[(j + (wakeCursor | 0)) % pickupSparkSlots.length];
      const ang = (j / 14) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.6 + Math.random() * 1.8;
      s.on = true;
      s.age = 0;
      s.x = x;
      s.y = wy + 0.15;
      s.z = z;
      s.dx = Math.cos(ang) * spd;
      s.dz = Math.sin(ang) * spd;
      s.dy = 1.4 + Math.random() * 1.1;
    }
  }

  function sampleSim(st, x, z, out) {
    const ix = Math.max(0.04, Math.min(WORLD_W - 0.04, x));
    const iz = Math.max(0.04, Math.min(WORLD_D - 0.04, z));
    core.sampleInto(st, ix, iz, out);
    if (z > WORLD_D) {
      out.ground = Math.max(-2.4, 0.95 - (z - WORLD_D) * 0.085);
      out.eta = st.L;
      out.u = 0;
      out.v = 0;
    } else if (x < -0.5 || x > WORLD_W + 0.5 || z < -0.5) {
      out.ground = Math.max(out.ground, 13.45);
      out.eta = out.ground;
      out.u = 0;
      out.v = 0;
    }
    return out;
  }

  function fieldAt(st, x, z, out) {
    sampleSim(st, x, z, out);
    out.visual = sculpt(out.ground, x, z);
    if (sailMode) {
      // One flat tide. Interpolating eta onto a dry cell ramps a fake surface
      // up the beach; the hull was following that sheet onto the land.
      out.surface = st.L;
    } else {
      const simWet = out.eta - out.ground > 0.08;
      out.surface = simWet ? out.eta : st.L;
    }
    out.depth = out.surface - out.visual;
    return out;
  }

  function heightAt(st, x, z) {
    return fieldAt(st, x, z, scratch).visual;
  }

  // Barycentric height of the terrain triangle under (x, z).
  // gridGeometry splits each cell on the (ix, iz+1)-(ix+1, iz) diagonal,
  // which is tx + tz = 1. ensureUp only flips winding, not the vertex set.
  function triHeight(x, z, sampleY) {
    const x0 = TERRAIN.x0, x1 = TERRAIN.x1, z0 = TERRAIN.z0, z1 = TERRAIN.z1;
    const segX = TERRAIN.segX, segZ = TERRAIN.segZ;
    let fx = ((x - x0) / (x1 - x0)) * segX;
    let fz = ((z - z0) / (z1 - z0)) * segZ;
    fx = clamp(fx, 0, segX);
    fz = clamp(fz, 0, segZ);
    const ix = Math.min(segX - 1, Math.floor(fx));
    const iz = Math.min(segZ - 1, Math.floor(fz));
    const tx = fx - ix;
    const tz = fz - iz;
    const y00 = sampleY(ix, iz);
    const y10 = sampleY(ix + 1, iz);
    const y01 = sampleY(ix, iz + 1);
    const y11 = sampleY(ix + 1, iz + 1);
    if (tx + tz <= 1) return y00 * (1 - tx - tz) + y01 * tz + y10 * tx;
    return y10 * (1 - tz) + y01 * (1 - tx) + y11 * (tx + tz - 1);
  }

  function drawnTerrainHeightAt(st, x, z) {
    const x0 = TERRAIN.x0, x1 = TERRAIN.x1, z0 = TERRAIN.z0, z1 = TERRAIN.z1;
    const segX = TERRAIN.segX, segZ = TERRAIN.segZ;
    return triHeight(x, z, (i, j) => {
      const px = x0 + (i / segX) * (x1 - x0);
      const pz = z0 + (j / segZ) * (z1 - z0);
      return heightAt(st, px, pz);
    });
  }

  function sampleMeshY(x, z) {
    const pos = terrain.geo.attributes.position;
    const vx = TERRAIN.segX + 1;
    return triHeight(x, z, (i, j) => pos.getY(j * vx + i));
  }

  function seatY(st, x, z) {
    return drawnTerrainHeightAt(st, x, z) - SEAT;
  }

  // Lowest drawn height under a disc, so a flat base meets the downhill lip
  // instead of hanging over a bank. A steep lip walks uphill a short way
  // first; sinking the whole prop into a cliff face is the fallback.
  function seatFoot(st, x, z, radius, maxShift, allow) {
    radius = Math.max(0.18, radius || 0.4);
    const cap = maxShift == null ? 1.4 : maxShift;
    const allowDrop = allow == null ? 0.14 : allow;
    function disk(px, pz) {
      let minH = 1e9;
      let maxH = -1e9;
      const rings = [0, radius * 0.5, radius];
      const counts = [1, 8, 24];
      for (let r = 0; r < rings.length; r++) {
        const n = counts[r];
        for (let i = 0; i < n; i++) {
          const a = n === 1 ? 0 : (i / n) * Math.PI * 2;
          const h = drawnTerrainHeightAt(st, px + Math.cos(a) * rings[r], pz + Math.sin(a) * rings[r]);
          if (h < minH) minH = h;
          if (h > maxH) maxH = h;
        }
      }
      return { minH: minH, maxH: maxH, drop: maxH - minH };
    }
    let best = disk(x, z);
    best.x = x;
    best.z = z;
    if (best.drop > allowDrop && cap > 0.05) {
      const hL = drawnTerrainHeightAt(st, x - 0.5, z);
      const hR = drawnTerrainHeightAt(st, x + 0.5, z);
      const hD = drawnTerrainHeightAt(st, x, z - 0.5);
      const hU = drawnTerrainHeightAt(st, x, z + 0.5);
      let gx = hR - hL;
      let gz = hU - hD;
      const glen = Math.hypot(gx, gz) || 1;
      gx /= glen;
      gz /= glen;
      const sideX = -gz;
      const sideZ = gx;
      for (let s = 1; s <= 5; s++) {
        const dist = cap * (s / 5);
        const spots = [
          [x + gx * dist, z + gz * dist],
          [x + gx * dist + sideX * dist * 0.4, z + gz * dist + sideZ * dist * 0.4],
          [x + gx * dist - sideX * dist * 0.4, z + gz * dist - sideZ * dist * 0.4]
        ];
        for (let k = 0; k < spots.length; k++) {
          const px = spots[k][0];
          const pz = spots[k][1];
          if (Math.hypot(px - x, pz - z) > cap + 0.02) continue;
          const d = disk(px, pz);
          const tighter = d.drop < best.drop - 0.02;
          const higher = Math.abs(d.drop - best.drop) <= 0.02 && d.minH > best.minH + 0.08;
          if (tighter || higher) {
            best = d;
            best.x = px;
            best.z = pz;
          }
        }
        if (best.drop <= allowDrop) break;
      }
    }
    // A few centimeters of tuck hides the lip. Kept small so a short rock
    // on a cliff still shows on the downhill face.
    return { x: best.x, z: best.z, y: best.minH - 0.05 };
  }

  // Drawn water at a world XZ: the filtered mesh height plus the same swell
  // the vertex shader adds. Null when the point is outside the bay grid.
  function waterSurfaceAt(x, z, time) {
    const segX = WATER.segX;
    const segZ = WATER.segZ;
    const fx = ((x - WATER.x0) / (WATER.x1 - WATER.x0)) * segX;
    const fz = ((z - WATER.z0) / (WATER.z1 - WATER.z0)) * segZ;
    if (fx < 0 || fz < 0 || fx > segX || fz > segZ) return null;
    const ix = Math.min(segX - 1, Math.floor(fx));
    const iz = Math.min(segZ - 1, Math.floor(fz));
    const tx = fx - ix;
    const tz = fz - iz;
    const vx = segX + 1;
    const pos = water.geo.attributes.position;
    const depthA = water.geo.attributes.aDepth;
    function corner(i, j) {
      const idx = (iz + j) * vx + (ix + i);
      const d = depthA.getX(idx);
      const wy = pos.getY(idx) + swellAt(pos.getX(idx), pos.getZ(idx), time, d);
      return { y: wy, d: d };
    }
    const a = corner(0, 0);
    const b = corner(1, 0);
    const c = corner(0, 1);
    const d = corner(1, 1);
    const y = (a.y * (1 - tx) + b.y * tx) * (1 - tz) + (c.y * (1 - tx) + d.y * tx) * tz;
    const depth = (a.d * (1 - tx) + b.d * tx) * (1 - tz) + (c.d * (1 - tx) + d.d * tx) * tz;
    return { y: y, depth: depth };
  }

  // Drawn water height, including the tide already stored in the mesh and the
  // same swell the vertex shader adds. Null samples fall back to the tide plane.
  function visualWaterY(x, z, time, tide) {
    const s = waterSurfaceAt(x, z, time);
    if (s) return s.y;
    return tide + swellAt(x, z, time, 1);
  }

  let terrainMoved = false;
  let lastTerrainL = NaN;
  let lastWaterL = NaN;
  let waterSettled = false;
  function refreshTerrain(st, move) {
    const pos = terrain.geo.attributes.position;
    const col = terrain.geo.attributes.color;
    const xz = terrain.xz;
    const sand = terrain.sand;
    const depth = terrain.depth;
    const n = xz.length / 2;
    // Sail ground is static. Rebuild vertices when the bay changes, then only
    // recolor when the tide line actually shifts.
    const reshape = move !== false || !terrainMoved;
    if (!reshape && sailMode && Number.isFinite(lastTerrainL) && Math.abs(st.L - lastTerrainL) < 0.005) {
      return;
    }
    if (reshape) {
      for (let i = 0; i < n; i++) {
        const f = fieldAt(st, xz[i * 2], xz[i * 2 + 1], scratch);
        pos.setY(i, f.visual);
        sand[i] = f.sand;
        depth[i] = f.depth;
      }
      pos.needsUpdate = true;
      terrain.geo.computeVertexNormals();
      ensureUp(terrain.geo);
      terrainMoved = true;
    } else {
      for (let i = 0; i < n; i++) depth[i] = st.L - pos.getY(i);
    }
    const normal = terrain.geo.attributes.normal;
    for (let i = 0; i < n; i++) {
      const slope = 1 - clamp(normal.getY(i), 0, 1);
      writeTerrainColor(col, i, pos.getY(i), sand[i], slope, st.L, depth[i], xz[i * 2], xz[i * 2 + 1]);
    }
    col.needsUpdate = true;
    if (reshape) normal.needsUpdate = true;
    lastTerrainL = st.L;
  }

  function refreshWater(st, dt) {
    if (sailMode && waterSettled && Number.isFinite(lastWaterL) && Math.abs(st.L - lastWaterL) < 0.003) {
      return;
    }
    const pos = water.geo.attributes.position;
    const depth = water.geo.attributes.aDepth;
    const vel = water.geo.attributes.aVel;
    const xz = water.xz;
    const k = dt > 0 ? 1 - Math.exp(-14 * Math.min(0.05, dt)) : 1;
    let maxDiff = 0;
    for (let i = 0; i < xz.length / 2; i++) {
      const f = fieldAt(st, xz[i * 2], xz[i * 2 + 1], scratch);
      const curY = pos.getY(i);
      const nextY = curY + (f.surface - curY) * k;
      const dy = Math.abs(f.surface - nextY);
      if (dy > maxDiff) maxDiff = dy;
      pos.setY(i, nextY);
      depth.setX(i, f.depth);
      const tu = f.depth > 0.08 ? f.u : 0;
      const tv = f.depth > 0.08 ? f.v : 0;
      vel.setXY(i, vel.getX(i) + (tu - vel.getX(i)) * k, vel.getY(i) + (tv - vel.getY(i)) * k);
    }
    pos.needsUpdate = true;
    depth.needsUpdate = true;
    vel.needsUpdate = true;
    lastWaterL = st.L;
    waterSettled = sailMode && maxDiff < 0.001;
  }

  const SUN_HOT = new THREE.Color(0xfff6e2);
  const SUN_GOLD = new THREE.Color(0xffc56a);
  const SUN_WARM = new THREE.Color(0xff6e2a);
  const HEMI_SKY = new THREE.Color(0xc5e6ff);
  const HEMI_NIGHT = new THREE.Color(0x6a86c0);
  const HEMI_STAR = new THREE.Color(0x7e9bc4);
  const HEMI_GROUND = new THREE.Color(0xe4c49a);
  const HEMI_GROUND_NIGHT = new THREE.Color(0x4c596e);
  const HEMI_GROUND_STAR = new THREE.Color(0x564e46);
  let starAmt = 0;

  function basisFromCamera() {
    _z.copy(camera.position).sub(cam.target);
    if (_z.lengthSq() < 1e-6) _z.set(0, 0.4, 1);
    _z.normalize();
    _x.crossVectors(_up, _z);
    if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
    _x.normalize();
    _y.crossVectors(_z, _x).normalize();
  }

  function disposeProps() {
    const seen = new Set();
    while (props.children.length) {
      const child = props.children[0];
      props.remove(child);
      child.traverse((o) => {
        if (o.geometry && !seen.has(o.geometry)) {
          seen.add(o.geometry);
          o.geometry.dispose();
        }
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (let m = 0; m < mats.length; m++) {
          const mat = mats[m];
          if (!mat || seen.has(mat)) continue;
          seen.add(mat);
          if (mat.map) mat.map.dispose();
          mat.dispose();
        }
      });
    }
  }

  function applyMood(level) {
    const id = (level && level.mood) || 'day';
    mood = MOODS[id] || MOODS.day;
    sky.mood = mood.sky || '';
    coast.seabed.material.color.setHex(mood.seabed);
  }

  function tuneMood() {
    if (!mood || mood.id === 'day') return;
    if (mood.id === 'golden') {
      sun.color.lerp(SUN_WARM, 0.4);
      hemi.color.lerp(SUN_WARM, 0.2);
      hemi.groundColor.lerp(SUN_WARM, 0.16);
      sun.intensity *= 0.9;
    } else if (mood.id === 'dusk') {
      hemi.intensity = Math.max(hemi.intensity, 0.88);
      starFill.intensity = Math.max(starFill.intensity, 0.4);
      renderer.toneMappingExposure = Math.max(renderer.toneMappingExposure, 1.06);
      hemi.color.lerp(DUSK_HEMI, 0.28);
      hemi.groundColor.lerp(DUSK_GROUND, 0.34);
    } else if (mood.id === 'overcast') {
      sun.color.lerp(OVER_SUN, 0.75);
      sun.intensity *= 0.58;
      hemi.color.lerp(OVER_SUN, 0.5);
      hemi.groundColor.lerp(OVER_GROUND, 0.3);
      hemi.intensity = Math.max(hemi.intensity, 0.74);
      renderer.toneMappingExposure = Math.max(renderer.toneMappingExposure, 1.14);
      starFill.intensity *= 0.15;
    }
  }

  function combatKitDef(level, mode) {
    if (!level) return null;
    if (mode === 'armada' && level.armada) return level.armada;
    if (level.heist) return level.heist;
    return level.armada || null;
  }

  function build(level, st, mode) {
    cam.frame = frameFor(level);
    liveLevel = level;
    sailMode = !!level.sail;
    playMode = mode || '';
    cam.zoomDist = null;
    cam.zoomFrom = null;
    cam.zoomGoal = null;
    cam.zoomT = 0;
    cam.followBase = 0;
    cam.boostZoom = 1;
    disposeProps();
    lootMeshes.clear();
    terrainMoved = false;
    lastTerrainL = NaN;
    lastWaterL = NaN;
    waterSettled = false;
    lamps = [];
    sweep = null;
    applyMood(level);
    if (sailMode) {
      cam.lookX = null;
      cam.fx = null;
      cam.camHd = null;
    }
    dress(level, st);
    boat = makeBoat('player');
    props.add(boat);
    if (boat.userData.lamps) lamps.push.apply(lamps, boat.userData.lamps);
    foam = makeFoam();
    foam.scale.setScalar(BOAT_SCALE / 1.22);
    props.add(foam);
    var combatDef = combatKitDef(level, mode);
    heistKit = combatDef ? makeHeistKit(combatDef, st, (x, z) => seatY(st, x, z)) : null;
    if (heistKit) props.add(heistKit.group);
    coast.sea.position.y = st.L;
    gulls = [makeGull(), makeGull()];
    if (sailMode) gulls.push(makeGull());
    gulls.forEach((g) => props.add(g));
    refreshTerrain(st);
    refreshWater(st);
    resetFxMotion();
    built = true;
  }

  function dress(level, st) {
    lamps = [];
    const avoid = [];
    const harbor = harborBounds(level);
    const marks = level.marks || [];
    let light = null;
    marks.forEach((m) => {
      if (m.kind === 'light') light = m;
    });
    if (!light) light = { c: 5, r: 8 };
    const lx = (light.c + 0.5) * core.DX;
    const lz = (light.r + 0.5) * core.DX;
    const lh = makeLighthouse();
    lh.position.set(lx, seatY(st, lx, lz), lz);
    lh.userData.groundKind = 'lighthouse';
    lh.rotation.y = Math.atan2(harbor.x - lx, harbor.z - lz);
    props.add(lh);
    if (lh.userData.lamps) lamps.push.apply(lamps, lh.userData.lamps);
    if (level.beam) {
      sweep = makeSweep();
      sweep.position.y = lh.userData.lampY || 6.8;
      lh.add(sweep);
    }
    avoid.push({ x: lx, z: lz, r: 3.2 });

    const cottageMarks = marks.filter((m) => m.kind === 'cottage');
    if (!cottageMarks.length) cottageMarks.push({ c: 16.5, r: 2.6, raw: true });
    cottageMarks.forEach((m) => {
      const cx = m.raw ? m.c * core.DX : (m.c + 0.5) * core.DX;
      const cz = m.raw ? m.r * core.DX : (m.r + 0.5) * core.DX;
      const cottage = makeCottage();
      cottage.position.set(cx, seatY(st, cx, cz), cz);
      cottage.userData.groundKind = 'cottage';
      cottage.rotation.y = Math.atan2(harbor.x - cx, harbor.z - cz);
      props.add(cottage);
      if (cottage.userData.lamps) lamps.push.apply(lamps, cottage.userData.lamps);
      avoid.push({ x: cx, z: cz, r: 4.2 });
    });

    const dock = makeDock(st, harbor, (x, z) => drawnTerrainHeightAt(st, x, z));
    props.add(dock.group);
    if (dock.group.userData.lamps) lamps.push.apply(lamps, dock.group.userData.lamps);
    avoid.push({ x: dock.midX, z: dock.z, r: 7 });

    if (level.sail) {
      ring = makePort(level.portRadius || 6);
      ring.position.set(harbor.x, 0, harbor.z);
    } else {
      ring = makeRing();
      ring.position.set(harbor.x + 1.2, st.L + 0.12, harbor.z + 1.4);
    }
    props.add(ring);

    staff = makeStaff();
    const staffMark = marks.filter((m) => m.kind === 'staff')[0];
    let sx;
    let sz;
    if (staffMark && level.name !== 'Cut the Bar') {
      sx = (staffMark.c + 0.35) * core.DX;
      sz = (staffMark.r + 0.55) * core.DX;
    } else if (level.name === 'Cut the Bar') {
      // East bank of the notch, so the pole sinks with the shore beside the cut
      // instead of standing in the channel the tide is digging.
      sx = 12.2 * core.DX;
      sz = 13.2 * core.DX;
    } else {
      const spot = findStaffSpot(st, harbor);
      sx = spot.x;
      sz = spot.z;
    }
    staff.position.set(sx, seatY(st, sx, sz), sz);
    staff.userData.groundKind = 'staff';
    props.add(staff);
    avoid.push({ x: sx, z: sz, r: 2.2 });

    (level.cairns || []).forEach((p) => {
      const cairn = makeCairn(p.s || 1);
      const foot = seatFoot(st, p.x, p.z, 0.55 * (p.s || 1), 1.15, 0.16);
      cairn.position.set(foot.x, foot.y, foot.z);
      cairn.userData.groundKind = 'cairn';
      cairn.rotation.y = p.rot || 0;
      props.add(cairn);
      avoid.push({ x: foot.x, z: foot.z, r: 2.2 });
    });
    (level.pillars || []).forEach((p) => {
      const pillar = makePillar();
      const foot = seatFoot(st, p.x, p.z, 0.9, 1.15, 0.2);
      pillar.position.set(foot.x, foot.y, foot.z);
      pillar.userData.groundKind = 'pillar';
      props.add(pillar);
      avoid.push({ x: foot.x, z: foot.z, r: 2.4 });
    });
    if (level.road) {
      const seatFn = (x, z) => seatY(st, x, z);
      if (Array.isArray(level.road)) {
        level.road.forEach((rect) => props.add(makeRoad(seatFn, rect)));
      } else {
        props.add(makeRoad(seatFn, level.road));
      }
    }

    (level.wrecks || []).forEach((w) => {
      const x = (w.c + 0.5) * core.DX;
      const z = (w.r + 0.5) * core.DX;
      const wreck = makeWreck();
      wreck.position.set(x, seatY(st, x, z), z);
      wreck.userData.groundKind = 'wreck';
      wreck.rotation.y = w.yaw || 0;
      props.add(wreck);
      avoid.push({ x: x, z: z, r: 2.6 });
    });
    (level.arches || []).forEach((a) => {
      const arch = makeArch();
      arch.position.set(a.x, seatY(st, a.x, a.z), a.z);
      arch.rotation.y = a.yaw || 0;
      arch.userData.groundKind = 'arch';
      props.add(arch);
      avoid.push({ x: a.x, z: a.z, r: 3.4 });
    });

    scatterNature(st, level, avoid, marks);
  }

  function scatterNature(st, level, avoid, marks) {
    const trees = [];
    const shrubs = [];
    const rocks = [];
    const stacks = [];
    const seenTree = new Set();
    const tideTop = (level.tideMid || level.base || 6) + (level.tideAmp || level.Am || 1.2);
    function addTree(x, z, scale) {
      const key = (x | 0) + ',' + (z | 0);
      if (seenTree.has(key)) return;
      if (!clearOf(x, z, avoid, 2.4)) return;
      const land = heightAt(st, x, z);
      if (land < 10.5) return;
      seenTree.add(key);
      const radius = 0.28 * scale;
      let foot = seatFoot(st, x, z, radius, 2.2, 0.16);
      if (heightAt(st, foot.x, foot.z) < 10.2 || !clearOf(foot.x, foot.z, avoid, 2.1)) {
        foot = seatFoot(st, x, z, radius, 0, 0.16);
      }
      trees.push({
        x: foot.x, y: foot.y, z: foot.z, s: scale,
        rot: hash(x * 10 | 0, z * 10 | 0) * Math.PI * 2,
        variant: hash(x * 3 | 0, z * 5 | 0)
      });
    }
    marks.forEach((m) => {
      if (m.kind === 'tree') addTree((m.c + 0.5) * core.DX, (m.r + 0.5) * core.DX, 1.15);
    });
    for (let r = 0; r < core.R; r++) {
      for (let c = 0; c < core.C; c++) {
        const i = r * core.C + c;
        if (level.ocean[i] || level.harbor[i]) continue;
        const jx = (hash(c + 3, r + 11) - 0.5) * 2.4;
        const jz = (hash(r + 5, c + 19) - 0.5) * 2.4;
        const x = (c + 0.5) * core.DX + jx;
        const z = (r + 0.5) * core.DX + jz;
        const y = heightAt(st, x, z);
        const slope = slopeAt(st, x, z);
        const clump = hash(c >> 1, (r >> 1) + 2);
        const n = hash(c + 1, r + 4);
        if (y > 11.7 && slope < 0.42 && clump > 0.42 && n > 0.38 && trees.length < 24) addTree(x, z, 0.82 + hash(c, r + 8) * 0.5);
        else if (y > 9.4 && y < 13.2 && slope < 0.5 && n > 0.8 && shrubs.length < 28 && clearOf(x, z, avoid, 1.8)) {
          const s = 0.75 + hash(r, c) * 0.7;
          let foot = seatFoot(st, x, z, 0.62 * s, 1.6, 0.12);
          if (!clearOf(foot.x, foot.z, avoid, 1.4)) foot = seatFoot(st, x, z, 0.62 * s, 0, 0.12);
          shrubs.push({ x: foot.x, y: foot.y, z: foot.z, s: s, rot: n * 6.2 });
        }
        // Scatter stays above high water so a boulder the boat can reach is never decoration-only.
        const rockFloor = Math.max(level.sail ? 8.6 : 4.6, tideTop + 0.7);
        const seated = seatY(st, x, z);
        if (y > rockFloor && seated + SEAT > tideTop + 0.55 && y < 10.4 && slope > 0.28 && hash(c + 8, r + 2) > 0.72 && rocks.length < 16 && clearOf(x, z, avoid, 1.6)) {
          const sx = 0.55 + hash(c, r) * 0.9;
          const sy = 0.4 + hash(r, c + 3) * 0.55;
          const sz = 0.5 + hash(c + 2, r + 6) * 0.85;
          const reach = 0.7 * Math.max(sx, sz);
          let foot = seatFoot(st, x, z, reach, 2.4, Math.max(0.1, sy * 0.3));
          if (foot.y < tideTop - 0.2 || !clearOf(foot.x, foot.z, avoid, 1.4)) {
            foot = seatFoot(st, x, z, reach, 0, Math.max(0.1, sy * 0.3));
          }
          rocks.push({
            x: foot.x, y: foot.y, z: foot.z,
            sx: sx, sy: sy, sz: sz,
            rot: hash(r + 1, c + 1) * 6,
            authored: false
          });
        }
      }
    }
    shoreRocks(level).forEach((p, n) => {
      const sy = p[3] || 0.55;
      const sx = p[2] || 0.85;
      const sz = p[4] || p[2] || 0.78;
      const reach = (sy > 2.2 ? 1.15 : 0.7) * Math.max(sx, sz);
      const foot = seatFoot(st, p[0], p[1], reach, 1.15, sy > 2.2 ? 0.22 : 0.12);
      const spot = {
        x: foot.x, y: foot.y, z: foot.z,
        sx: sx,
        sy: sy,
        sz: sz,
        rot: n * 0.7 + 0.2,
        authored: true
      };
      if (sy > 2.2) stacks.push(spot);
      else rocks.push(spot);
    });
    for (let i = 0; i < 16; i++) {
      const x = -70 + hash(i, 21) * 220;
      const z = -48 + hash(i, 33) * 36;
      if (z > 6 && x > -4 && x < 84) continue;
      addTree(x, z, 0.85 + hash(i, 4) * 0.45);
    }
    placedRocks = [];
    rocks.forEach((r) => { if (r.authored) placedRocks.push(r); });
    stacks.forEach((s) => placedRocks.push(s));
    if (trees.length) props.add(instancedTrees(trees));
    if (shrubs.length) props.add(instancedShrubs(shrubs));
    if (rocks.length) props.add(instancedRocks(rocks, level && level.rockTint));
    stacks.forEach((s) => {
      const stack = makeSeaStack(s, level && level.rockTint);
      stack.position.set(s.x, s.y, s.z);
      stack.rotation.y = s.rot;
      stack.userData.groundKind = 'stack';
      props.add(stack);
    });
  }

  function applyLock() {
    const lock = cam.lock;
    if (!lock) return false;
    camera.position.set(lock.x, lock.y, lock.z);
    camera.lookAt(lock.look[0], lock.look[1], lock.look[2]);
    if (lock.fov && camera.fov !== lock.fov) {
      camera.fov = lock.fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld(true);
    return true;
  }

  function syncProjectionCache() {
    camera.updateMatrixWorld(true);
    _projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    projCacheReady = true;
  }

  function echoZoomMul(st) {
    let n = 0;
    const v = st && st.heistView;
    if (v && v.armada) n = v.echoCount || 0;
    if (n < 0) n = 0;
    if (n > 8) n = 8;
    const t = n / 8;
    const near = Math.sqrt(1.25);
    return near + (1.4 - near) * t;
  }

  function followBoat(st, dt) {
    followBoatTicks++;
    if (applyLock()) return;
    const b = st.boats && st.boats[0];
    if (!b) { placeCamera(0); return; }
    const sp = Math.hypot(b.vx || 0, b.vy || 0);
    const moveHd = sp > 0.7 ? Math.atan2(b.vx, b.vy) : (b.hd || 0);
    const ahead = 3.2 + Math.min(3.5, sp * 0.14);
    const tx = b.x + Math.sin(moveHd) * ahead;
    const tz = b.y + Math.cos(moveHd) * ahead;
    const snap = cam.lookX == null;
    const gap = snap ? 0 : Math.hypot(tx - cam.lookX, tz - cam.lookZ);
    const k = snap || !(dt > 0) || gap > 14 ? 1 : 1 - Math.exp(-3.1 * Math.min(0.14, dt));
    cam.lookX = snap ? tx : cam.lookX + (tx - cam.lookX) * k;
    cam.lookZ = snap ? tz : cam.lookZ + (tz - cam.lookZ) * k;
    cam.target.set(cam.lookX, 3.2, cam.lookZ);
    if (cam.camHd == null || snap) cam.camHd = moveHd;
    else {
      let d = moveHd - cam.camHd;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const hk = !(dt > 0) ? 1 : 1 - Math.exp(-2.6 * Math.min(0.14, dt));
      cam.camHd += d * hk;
    }
    const yaw = cam.camHd + Math.PI;
    if ((playMode === 'armada' || playMode === 'heist') && cam.followBase) {
      const goal = cam.followBase * echoZoomMul(st);
      if (cam.zoomDist == null) {
        cam.zoomDist = goal;
        cam.zoomFrom = goal;
        cam.zoomGoal = goal;
        cam.zoomT = 1.2;
      } else if (cam.zoomGoal !== goal) {
        cam.zoomFrom = cam.zoomDist;
        cam.zoomGoal = goal;
        cam.zoomT = 0;
      }
      if (dt > 0 && cam.zoomT < 1.2) {
        cam.zoomT = Math.min(1.2, cam.zoomT + dt);
        const u = cam.zoomT / 1.2;
        const e = u * u * (3 - 2 * u);
        cam.zoomDist = cam.zoomFrom + (cam.zoomGoal - cam.zoomFrom) * e;
      }
      cam.followDist = cam.zoomDist;
      const wantZoom = 1 + 0.05 * Math.max(0, Math.min(1, (st && st.wakeK) || 0));
      if (cam.boostZoom == null) cam.boostZoom = 1;
      const bk = dt > 0 ? 1 - Math.exp(-6 * Math.min(0.05, dt)) : 1;
      cam.boostZoom += (wantZoom - cam.boostZoom) * bk;
      cam.followDist = Math.min(cam.followBase * 1.47, cam.zoomDist * cam.boostZoom);
    }
    const dist = cam.followDist || 33;
    const pitch = cam.followPitch || 0.48;
    const cp = Math.cos(pitch);
    const spn = Math.sin(pitch);
    const cx = cam.target.x + Math.sin(yaw) * dist * cp;
    const cy = 3.1 + dist * spn;
    const cz = cam.target.z + Math.cos(yaw) * dist * cp;
    const ck = snap || !(dt > 0) || gap > 14 ? 1 : 1 - Math.exp(-3.4 * Math.min(0.14, dt));
    const gAhead = drawnTerrainHeightAt(st, cx, cz);
    const gHere = cam.fx == null ? gAhead : drawnTerrainHeightAt(st, cam.fx, cam.fz);
    const ty = Math.max(cy, Math.max(gAhead, gHere) + 6);
    if (cam.fx == null || snap) { cam.fx = cx; cam.fy = ty; cam.fz = cz; }
    else {
      cam.fx += (cx - cam.fx) * ck;
      cam.fy += (ty - cam.fy) * ck;
      cam.fz += (cz - cam.fz) * ck;
      // A cliff that slides under the lens lifts the camera over a few frames.
      const live = drawnTerrainHeightAt(st, cam.fx, cam.fz) + 6;
      if (cam.fy < live) {
        const uk = !(dt > 0) ? 1 : 1 - Math.exp(-7.5 * Math.min(0.08, dt));
        cam.fy += (live - cam.fy) * uk;
      }
    }
    camera.position.set(cam.fx, cam.fy, cam.fz);
    applyShake();
    camera.lookAt(cam.target.x, 2.6, cam.target.z);
    camera.updateMatrixWorld(true);
    centerBoatOnScreen(st, b);
  }

  function centerBoatOnScreen(st, b) {
    if (!boat || cam.lock || !b) return;
    const w = renderer.domElement.clientWidth || window.innerWidth;
    if (w < 1) return;
    const maxPx = w * 0.05;
    const py = visualWaterY(b.x, b.y, clock, st.L) + 0.35;
    const pr = projectPoint(b.x, py, b.y);
    if (pr.behind) return;
    const err = pr.x - w * 0.5;
    if (Math.abs(err) <= maxPx) return;
    const hd = cam.camHd != null ? cam.camHd : (b.hd || 0);
    const rx = Math.cos(hd);
    const rz = -Math.sin(hd);
    const pan = clamp(err / w, -0.12, 0.12) * 14;
    camera.lookAt(cam.target.x + rx * pan, 2.6, cam.target.z + rz * pan);
    camera.updateMatrixWorld(true);
  }
  function applyShake() {
    if (!(cam.shake > 0) || cam.reduce || cam.lock) return;
    const a = cam.shake * 1.35;
    camera.position.x += Math.sin(clock * 64) * a;
    camera.position.y += Math.cos(clock * 71) * a * 0.5;
    camera.position.z += Math.sin(clock * 58 + 0.7) * a * 0.4;
  }

  function syncLoot(st, time, dt) {
    const list = st.loot || [];
    const boatPos = boat ? boat.position : null;
    for (let n = 0; n < list.length; n++) {
      const item = list[n];
      let mesh = lootMeshes.get(item.id);
      if (!mesh) {
        mesh = item.kind === 'chest' ? makeChest() : makeCrate();
        lootMeshes.set(item.id, mesh);
        props.add(mesh);
      }
      const marked = !!(item.marked && item.alive && !item.flying);
      const show = item.flying || (item.alive && (item.kind !== 'chest' || item.hot || marked));
      mesh.visible = !!show;
      item.beaconOn = false;
      if (!show) {
        if (mesh.userData.beacon) mesh.userData.beacon.visible = false;
        if (mesh.userData.ping) mesh.userData.ping.visible = false;
        continue;
      }
      if (item.flying && boatPos) {
        if (item.fromY == null) item.fromY = mesh.position.y > 0.4 ? mesh.position.y : st.L + 0.5;
        item.flyT = (item.flyT || 0) + dt;
        const u = Math.min(1, item.flyT / 0.42);
        const e = u * u * (3 - 2 * u);
        const x = item.fromX + (boatPos.x - item.fromX) * e;
        const z = item.fromZ + (boatPos.z - item.fromZ) * e;
        const y = item.fromY + (boatPos.y + 0.5 - item.fromY) * e + Math.sin(u * Math.PI) * 1.65;
        mesh.position.set(x, y, z);
        mesh.scale.setScalar(Math.max(0.2, 1.05 - e * 0.6));
        if (mesh.userData.ring) mesh.userData.ring.visible = false;
        if (mesh.userData.halo) mesh.userData.halo.visible = false;
        if (mesh.userData.beacon) mesh.userData.beacon.visible = false;
        if (mesh.userData.ping) mesh.userData.ping.visible = false;
        if (u >= 1) { item.flying = false; mesh.visible = false; }
        mesh.userData.skipSeat = true;
        continue;
      }
      mesh.userData.skipSeat = false;
      mesh.scale.setScalar(1);
      const w = waterSurfaceAt(item.x, item.z, time);
      const wy = w ? w.y : st.L;
      if (item.kind === 'chest') {
        mesh.userData.groundKind = 'chest';
        mesh.userData.skipSeat = false;
        mesh.position.set(item.x, seatY(st, item.x, item.z), item.z);
        mesh.rotation.y = item.yaw || 0;
        const ringM = mesh.userData.ring;
        const hot = !!item.hot;
        if (ringM) {
          ringM.visible = hot || marked;
          const p = 0.5 + 0.5 * Math.sin(time * (marked && hot ? 6.4 : 3.4) + item.x);
          ringM.material.opacity = marked ? (0.55 + p * 0.4) : (0.42 + p * 0.48);
          ringM.material.color && ringM.material.color.setHex(marked ? (hot ? 0xffe08a : 0x9dffe0) : 0xffd56a);
          ringM.scale.setScalar(1 + p * (marked ? 0.28 : 0.14));
        }
        if (mesh.userData.halo) mesh.userData.halo.visible = hot || marked;
        const beacon = mesh.userData.beacon;
        const ping = mesh.userData.ping;
        if (beacon) {
          beacon.visible = marked;
          if (marked) {
            const p = 0.5 + 0.5 * Math.sin(time * (hot ? 7.2 : 2.5));
            beacon.material.opacity = (hot ? 0.34 : 0.18) + p * 0.28;
            beacon.material.color.setHex(hot ? 0xffe08a : 0x8dffe0);
            beacon.scale.set(1, hot ? 1.08 : 0.92, 1);
          }
        }
        if (ping) {
          ping.visible = marked;
          if (marked) {
            const p = 0.5 + 0.5 * Math.sin(time * (hot ? 5.6 : 2.1) + 0.8);
            ping.material.opacity = (hot ? 0.5 : 0.24) + p * 0.4;
            ping.scale.setScalar(1 + p * (hot ? 0.55 : 0.2));
          }
        }
        item.beaconOn = marked && !!(beacon && beacon.visible);
      } else {
        const bob = Math.sin(time * 1.8 + item.x * 0.2) * 0.04;
        mesh.position.set(item.x, wy + bob, item.z);
        mesh.rotation.y = time * 0.22 + item.x;
        mesh.rotation.z = Math.sin(time * 1.4 + item.z) * 0.06;
      }
    }
  }

  function resetFxMotion() {
    wakeCursor = 0;
    for (let i = 0; i < tracks.length; i++) tracks[i].seen = false;
    for (let i = 0; i < wakeSlots.length; i++) {
      wakeSlots[i].on = false;
      wakeSlots[i].age = 10;
      hidePoint(wakeCloud, i);
    }
    for (let i = 0; i < smokeSlots.length; i++) {
      smokeSlots[i].on = false;
      smokeSlots[i].age = 10;
      smokeSlots[i].n = 0;
      hidePoint(smokeCloud, i);
    }
    for (let i = 0; i < sparkSlots.length; i++) {
      sparkSlots[i].on = false;
      sparkSlots[i].age = (i / sparkSlots.length) * 0.5;
      hidePoint(sparkCloud, i);
    }
    for (let i = 0; i < streakSlots.length; i++) {
      streakSlots[i].on = false;
      streakSlots[i].age = 10;
      streakSlots[i].mesh.visible = false;
    }
    for (let i = 0; i < pickupRings.length; i++) {
      pickupRings[i].on = false;
      pickupRings[i].age = 0;
      pickupRings[i].mesh.visible = false;
    }
    for (let i = 0; i < pickupSparkSlots.length; i++) {
      pickupSparkSlots[i].on = false;
      hidePoint(pickupSparkCloud, i);
    }
    for (let i = 0; i < dropCloud.n; i++) hidePoint(dropCloud, i);
    touchCloud(wakeCloud);
    touchCloud(dropCloud);
    touchCloud(smokeCloud);
    touchCloud(sparkCloud);
  }

  function emitWake(x, z, kind) {
    const cap = gfxState.tier === 'low' ? 96 : wakeSlots.length;
    if (wakeCursor >= cap) wakeCursor = 0;
    const w = wakeSlots[wakeCursor];
    wakeCursor = (wakeCursor + 1) % cap;
    w.on = true;
    w.age = 0;
    w.x = x;
    w.z = z;
    w.kind = kind;
  }

  function trackCraft(slot, x, z, hd, kind, alive, dt) {
    const t = tracks[slot];
    if (!alive) { t.seen = false; return; }
    if (!t.seen) {
      t.seen = true;
      t.x = x;
      t.z = z;
      t.hd = hd;
      return;
    }
    const dx = x - t.x;
    const dz = z - t.z;
    const dist = Math.hypot(dx, dz);
    const sp = dt > 1e-4 ? dist / Math.max(dt, 1e-4) : 0;
    if (dist >= 7 || sp <= 0.45) {
      t.x = x;
      t.z = z;
      t.hd = hd;
      return;
    }
    if (dist < 1.15) return;
    const fx = Math.sin(hd);
    const fz = Math.cos(hd);
    let steps = (dist / 1.15) | 0;
    if (steps < 1) steps = 1;
    if (steps > 4) steps = 4;
    for (let s = 1; s <= steps; s++) {
      const u = s / steps;
      emitWake(t.x + dx * u - fx * 1.15, t.z + dz * u - fz * 1.15, kind);
    }
    t.x = x;
    t.z = z;
    t.hd = hd;
  }

  function hullNear(x, z, px, pz) {
    const dx = px - x;
    const dz = pz - z;
    return dx * dx + dz * dz <= 6.76;
  }

  function impactOnHull(x, z, view, px, pz) {
    if (px != null && hullNear(x, z, px, pz)) return true;
    const echoes = view && view.echoes;
    const echoN = echoes ? echoes.length : 0;
    for (let i = 0; i < echoN; i++) {
      const e = echoes[i];
      if (!e || e.sunk) continue;
      if (hullNear(x, z, e.x, e.z)) return true;
    }
    const guns = view && view.guns;
    const gunN = guns ? guns.length : 0;
    for (let i = 0; i < gunN; i++) {
      const g = guns[i];
      if (!g || !g.alive) continue;
      if (hullNear(x, z, g.x, g.z)) return true;
    }
    return false;
  }

  function takeSmoke(shot) {
    const cap = gfxState.tier === 'low' ? 10 : smokeSlots.length;
    const id = shot.n || 0;
    if (!id) return null;
    for (let i = 0; i < cap; i++) if (smokeSlots[i].n === id) return null;
    let slot = null;
    let oldest = -1;
    for (let i = 0; i < cap; i++) {
      const s = smokeSlots[i];
      if (!s.on) return s;
      if (s.age > oldest) { oldest = s.age; slot = s; }
    }
    return slot;
  }

  function placeSpark(s, i, x, z, y, hd) {
    const side = (i % 2 ? 1 : -1) * (0.16 + (i % 3) * 0.12);
    const fx = Math.sin(hd);
    const fz = Math.cos(hd);
    const rx = -fz;
    const rz = fx;
    s.on = true;
    s.age = 0;
    s.x = x - fx * 1.3 + rx * side;
    s.z = z - fz * 1.3 + rz * side;
    s.y = y + 0.2 + (i % 4) * 0.1;
    s.dx = -fx * 1.7 + rx * side * 0.35;
    s.dz = -fz * 1.7 + rz * side * 0.35;
  }

  function placeStreak(s, i, x, z, y, hd) {
    const fx = Math.sin(hd);
    const fz = Math.cos(hd);
    const rx = -fz;
    const rz = fx;
    const side = (i % 2 ? 1 : -1) * 0.2;
    s.on = true;
    s.age = 0;
    s.x = x - fx * (1.7 + i * 0.45) + rx * side;
    s.z = z - fz * (1.7 + i * 0.45) + rz * side;
    s.y = y + 0.22;
    s.dx = -fx * 2.6;
    s.dz = -fz * 2.6;
  }

  function syncGfxFx(st, time, dt) {
    const step = dt > 0 ? dt : 0;
    const view = st && st.heistView;
    const b = st && st.boats && st.boats[0];
    const wakeK = (st && st.wakeK) || 0;
    const px = b ? b.x : 0;
    const pz = b ? b.y : 0;
    if (b) trackCraft(0, b.x, b.y, b.hd || 0, wakeK > 0.12 ? 3 : 0, true, step);
    else trackCraft(0, 0, 0, 0, 0, false, step);
    const echoes = view && view.echoes;
    for (let i = 0; i < 8; i++) {
      const e = echoes && echoes[i];
      if (e && !e.sunk) trackCraft(1 + i, e.x, e.z, e.hd || 0, 1, true, step);
      else trackCraft(1 + i, 0, 0, 0, 1, false, step);
    }
    const guns = view && view.guns;
    for (let i = 0; i < 5; i++) {
      const g = guns && guns[i];
      if (g && g.alive) trackCraft(9 + i, g.x, g.z, g.hd || 0, 2, true, step);
      else trackCraft(9 + i, 0, 0, 0, 2, false, step);
    }
    const wakeCap = gfxState.tier === 'low' ? 96 : wakeSlots.length;
    for (let i = 0; i < wakeSlots.length; i++) {
      const w = wakeSlots[i];
      if (i >= wakeCap) w.on = false;
      if (!w.on) { hidePoint(wakeCloud, i); continue; }
      w.age += step;
      if (w.age >= 2.5) { w.on = false; hidePoint(wakeCloud, i); continue; }
      let a = 1 - w.age / 2.5;
      let r = 0.95;
      let g = 0.97;
      let bl = 1;
      let size = 3.05;
      if (w.kind === 1) {
        r = 1; g = 0.84; bl = 0.38; size = 2.75; a *= 0.62;
        if (b) {
          const d = Math.hypot(w.x - px, w.z - pz);
          const near = d <= 5.5 ? 1 : d >= 8.4 ? 0 : (8.4 - d) / 2.9;
          a *= 1 - near * 0.75;
        }
      } else if (w.kind === 3) {
        r = 1; g = 0.76; bl = 0.18; size = 4.6; a *= 0.96;
      } else a *= 0.82;
      showPoint(wakeCloud, i, w.x, visualWaterY(w.x, w.z, time, st.L) + 0.12, w.z, r, g, bl, size, a);
    }
    const smokeCap = gfxState.tier === 'low' ? 10 : smokeSlots.length;
    const shots = (view && view.shots) || null;
    const shotN = shots ? shots.length : 0;
    for (let i = 0; i < shotN; i++) {
      const shot = shots[i];
      if (!shot || shot.done || !(shot.t < 0.5)) continue;
      const slot = takeSmoke(shot);
      if (!slot) continue;
      const dx = shot.x1 - shot.x0;
      const dz = shot.z1 - shot.z0;
      const len = Math.hypot(dx, dz) || 1;
      slot.on = true;
      slot.n = shot.n || 0;
      slot.age = 0;
      slot.x = shot.x0;
      slot.z = shot.z0;
      slot.dx = (dx / len) * 0.65;
      slot.dz = (dz / len) * 0.65;
    }
    for (let i = 0; i < smokeSlots.length; i++) {
      const s = smokeSlots[i];
      if (i >= smokeCap) { s.on = false; s.n = 0; }
      if (!s.on) { hidePoint(smokeCloud, i); continue; }
      s.age += step;
      if (s.age >= 1.2) { s.on = false; s.n = 0; hidePoint(smokeCloud, i); continue; }
      const k = s.age / 1.2;
      const x = s.x + s.dx * s.age;
      const z = s.z + s.dz * s.age;
      showPoint(smokeCloud, i, x, visualWaterY(x, z, time, st.L) + 0.85 + s.age * 1.55, z, 0.86, 0.88, 0.9, 1.7 + k * 2.3, (1 - k) * 0.8);
    }
    const dropN = gfxState.tier === 'low' ? 3 : 5;
    const rings = heistKit && heistKit.splashes;
    for (let i = 0; i < 16; i++) {
      const shot = shots && shots[i];
      const ring = rings && rings[i];
      if (ring) ring.visible = false;
      if (!shot || !shot.done) {
        for (let d = 0; d < 5; d++) hidePoint(dropCloud, i * 5 + d);
        continue;
      }
      const k = Math.min(1, (shot.t - shot.dur) / 0.48);
      const hx = shot.x1;
      const hz = shot.z1;
      const wy = visualWaterY(hx, hz, time, st.L);
      const onHull = impactOnHull(hx, hz, view, b ? b.x : null, b ? b.y : null);
      if (!onHull && ring) {
        ring.visible = true;
        ring.position.set(hx, wy + 0.08, hz);
        ring.scale.setScalar(0.55 + k * 2.15);
        if (ring.material) ring.material.opacity = 0.85 * (1 - k);
      }
      for (let d = 0; d < 5; d++) {
        const idx = i * 5 + d;
        if (d >= dropN) { hidePoint(dropCloud, idx); continue; }
        const ang = (d / dropN) * Math.PI * 2 + (onHull ? 0.35 : 0);
        const spread = (onHull ? 0.12 : 0.22) + k * (onHull ? 1.15 : 1.55);
        const rise = Math.sin(k * Math.PI);
        const wood = onHull && (d % 3) !== 2;
        const spark = onHull && !wood;
        const y = wy + (onHull ? 0.5 : 0.16) + rise * (spark ? 1.35 : (onHull ? 0.95 : 1.45));
        showPoint(
          dropCloud, idx,
          hx + Math.cos(ang) * spread, y, hz + Math.sin(ang) * spread,
          wood ? 0.72 : (spark ? 1 : 0.9),
          wood ? 0.4 : (spark ? 0.8 : 0.96),
          wood ? 0.18 : (spark ? 0.26 : 1),
          wood ? 1.15 : 1.4,
          (1 - k) * 0.9
        );
      }
    }
    const highGfx = gfxState.tier !== 'low';
    const sparkCap = highGfx ? sparkSlots.length : 6;
    const boosted = wakeK > 0.04 && boat && b;
    let shd = 0;
    let sx = 0;
    let sz = 0;
    let sy = 0;
    if (boosted) {
      shd = boat.rotation.y || 0;
      sx = boat.position.x;
      sz = boat.position.z;
      sy = boat.position.y + 0.15;
    }
    // tk-gfx3 high size was 2.9. High tier is about 2x that size and brightness.
    // Low tier halves count, size, and brightness.
    const sparkSize = highGfx ? 5.8 : 2.9;
    const sparkBright = highGfx ? 1 : 0.5;
    for (let i = 0; i < sparkSlots.length; i++) {
      const s = sparkSlots[i];
      if (i >= sparkCap || !boosted) { s.on = false; hidePoint(sparkCloud, i); continue; }
      s.age += step;
      if (!s.on || s.age > 0.5) placeSpark(s, i, sx, sz, sy, shd);
      s.x += s.dx * step;
      s.z += s.dz * step;
      s.y += step * 0.7;
      showPoint(
        sparkCloud, i, s.x, s.y, s.z,
        1, 0.92, 0.42,
        sparkSize,
        (1 - s.age / 0.5) * Math.min(1, wakeK) * sparkBright
      );
    }
    const streakCap = highGfx ? streakSlots.length : 2;
    const streakLife = 1.15;
    for (let i = 0; i < streakSlots.length; i++) {
      const s = streakSlots[i];
      const mesh = s.mesh;
      if (i >= streakCap || !boosted) {
        s.on = false;
        mesh.visible = false;
        continue;
      }
      s.age += step;
      if (!s.on || s.age > streakLife) placeStreak(s, i, sx, sz, sy, shd);
      s.x += s.dx * step;
      s.z += s.dz * step;
      const k = Math.max(0, 1 - s.age / streakLife);
      mesh.visible = true;
      mesh.position.set(s.x, visualWaterY(s.x, s.z, time, st.L) + 0.42, s.z);
      mesh.scale.set(highGfx ? 0.62 : 0.31, highGfx ? 3.4 : 1.7, 1);
      mesh.material.opacity = k * Math.min(1, wakeK) * (highGfx ? 0.95 : 0.48);
    }
    for (let i = 0; i < pickupRings.length; i++) {
      const r = pickupRings[i];
      if (!r.on) continue;
      r.age += step;
      const k = Math.min(1, r.age / 0.55);
      r.mesh.position.y = visualWaterY(r.x, r.z, time, st.L) + 0.1;
      r.mesh.scale.setScalar(0.5 + k * 3.2);
      if (r.mesh.material) r.mesh.material.opacity = 0.85 * (1 - k);
      if (k >= 1) { r.on = false; r.mesh.visible = false; }
    }
    for (let i = 0; i < pickupSparkSlots.length; i++) {
      const s = pickupSparkSlots[i];
      if (!s.on) { hidePoint(pickupSparkCloud, i); continue; }
      s.age += step;
      if (s.age > 0.7) { s.on = false; hidePoint(pickupSparkCloud, i); continue; }
      s.x += s.dx * step;
      s.z += s.dz * step;
      s.y += s.dy * step;
      const kk = 1 - s.age / 0.7;
      const cy = s.cyan != null ? s.cyan : 1;
      showPoint(pickupSparkCloud, i, s.x, s.y, s.z, 1, cy, 0.95, 2.2 + kk * 2.4, kk * 0.95);
    }
    touchCloud(wakeCloud);
    touchCloud(dropCloud);
    touchCloud(smokeCloud);
    touchCloud(sparkCloud);
    touchCloud(pickupSparkCloud);
  }

  function update(st, level, time, dt) {
    if (!built) return;
    projCacheReady = false;
    syncPieces(st);
    clock = time;
    cam.shake = (st.heistView && st.heistView.shake) || 0;
    if (sailMode) followBoat(st, dt);
    else placeCamera(time);
    const sunC = celestial(st.ss);
    const moonC = celestial(st.sm);
    sunAlt = sunC.alt;
    moonAlt = moonC.alt;
    const viewW = renderer.domElement.clientWidth || window.innerWidth;
    const viewH = renderer.domElement.clientHeight || window.innerHeight;
    placeBody(sunOrb, st.ss, 1, camera, cam, viewW, viewH, terrain.mesh);
    placeBody(moonOrb, st.sm, -1, camera, cam, viewW, viewH, terrain.mesh);
    const focus = cam.target;
    const warm = smoothstep(0.62, 0.06, sunAlt);
    const dayVis = smoothstep(-0.12, 0.18, sunAlt);
    const night = smoothstep(0.42, -0.06, sunAlt);
    const golden = warm * dayVis;
    const hour = dayVis * Math.max(warm, smoothstep(0.9, 0.52, sunAlt));
    aimLight(sunC, focus, hour);
    moonFill.position.copy(moonOrb.position);
    moonFill.target.position.copy(focus);
    const sunGate = smoothstep(-0.22, 0.2, sunAlt);
    const moonGate = smoothstep(-0.2, 0.28, moonAlt);
    const bothDown = (1 - sunGate) * (1 - moonGate);
    starAmt = bothDown;
    sun.color.copy(SUN_HOT).lerp(SUN_GOLD, Math.min(1, hour * 0.78)).lerp(SUN_WARM, hour * 0.16);
    sun.intensity = dayVis * (1.05 + clamp01(sunAlt) * 4.25) * (1 - hour * 0.06);
    // Night used to multiply a near-black hemisphere by 0.3 and drop exposure,
    // so a set sun and moon crushed the bay. The floor stays a readable indigo.
    // Day fill is lower than the key so hulls and shores show a lit side and a shade side.
    hemi.intensity = mix(0.34, 0.64, night) + bothDown * 0.2 + hour * 0.04;
    hemi.color.copy(HEMI_SKY).lerp(HEMI_NIGHT, night).lerp(SUN_WARM, golden * 0.28).lerp(HEMI_STAR, bothDown);
    if (hour > 0) hemi.color.lerp(SUN_GOLD, hour * 0.18);
    hemi.groundColor.copy(HEMI_GROUND).lerp(HEMI_GROUND_NIGHT, night).lerp(SUN_WARM, golden * 0.2).lerp(HEMI_GROUND_STAR, bothDown);
    if (hour > 0) hemi.groundColor.lerp(SUN_GOLD, hour * 0.22);
    starFill.intensity = bothDown * 0.46;
    starFill.position.set(focus.x + 34, 120, focus.z - 22);
    starFill.target.position.set(focus.x, 3.2, focus.z);
    renderer.toneMappingExposure = mix(1.13, 1.02, night) * mix(1, 0.985, hour) + bothDown * 0.03;
    tuneMood();
    const sunMat = sunOrb.children[0] && sunOrb.children[0].material;
    if (sunMat && sunMat.color) sunMat.color.set(0xfff6d2).lerp(SUN_WARM, warm * 0.78);
    const sunGlow = sunOrb.children[1];
    if (sunGlow) sunGlow.scale.setScalar(4.4 * (1 + golden * 0.55 + (1 - dayVis) * 0.2));
    moonFill.color.set(0xd5e4ff);
    moonFill.intensity = smoothstep(-0.08, 0.35, moonAlt) * (0.05 + night * 1.7);
    const moonGlow = moonOrb.children[1];
    if (moonGlow) moonGlow.scale.setScalar(3.6 * (1 + night * 0.35));
    paintSky(sky, sunOrb.position, moonOrb.position, sunAlt, moonAlt);
    const starK = night * (cam.reduce ? 0.72 : 0.66 + bothDown * 0.16 + Math.sin(time * 0.7) * 0.05);
    stars.material.opacity = clamp(starK, 0, 0.92);
    if (mood.id === 'dusk') stars.material.opacity = Math.min(stars.material.opacity, 0.34);
    else if (mood.id === 'overcast') stars.material.opacity = 0;
    else if (mood.id === 'golden') stars.material.opacity = Math.min(stars.material.opacity, 0.05);
    applyLamps(night, time);
    const horizon = sky.horizon;
    scene.fog.color.copy(horizon);
    renderer.setClearColor(horizon, 1);
    const dist = camera.position.distanceTo(cam.target);
    scene.fog.near = dist * 0.78;
    scene.fog.far = dist * 1.62;
    if (sailMode) {
      const reach = cam.followDist || 48;
      scene.fog.near = Math.max(mood.fogNear || 100, reach * 2.15);
      scene.fog.far = Math.max((mood.fogFar || 460) + 80, reach * 11);
    }
    const seaY = st.L;
    const seaK = dt > 0 ? 1 - Math.exp(-14 * Math.min(0.05, dt)) : 1;
    coast.sea.position.y += (seaY - coast.sea.position.y) * seaK;

    const tSh = terrain.mat.userData.shader;
    if (tSh) tSh.uniforms.uWater.value = st.L;
    const wSh = water.mat.userData.shader;
    if (wSh) {
      wSh.uniforms.uTime.value = time;
      wSh.uniforms.uSunDir.value.copy(sunOrb.position).sub(cam.target).normalize();
      wSh.uniforms.uSunColor.value.copy(sun.color);
      wSh.uniforms.uSunAmt.value = smoothstep(-0.08, 0.22, sunAlt);
      wSh.uniforms.uMoonDir.value.copy(moonOrb.position).sub(cam.target).normalize();
      wSh.uniforms.uMoonColor.value.set(0xd7e6ff);
      wSh.uniforms.uMoonAmt.value = smoothstep(-0.06, 0.28, moonAlt) * mix(0.12, 1, night);
      wSh.uniforms.uStarAmt.value = bothDown;
      wSh.uniforms.uStarColor.value.set(0xc5d4f2);
      wSh.uniforms.uCamXZ.value.set(camera.position.x, camera.position.z);
      wSh.uniforms.uHorizon.value.copy(horizon);
      wSh.uniforms.uZenith.value.copy(sky.zenith);
      if (wSh.uniforms.uRipple) wSh.uniforms.uRipple.value = gfxState.tier === 'low' ? 0 : 1;
      if (wSh.uniforms.uWakeGold) wSh.uniforms.uWakeGold.value = st.wakeK || 0;
      if (wSh.uniforms.uShallow) {
        wSh.uniforms.uShallow.value.set(mood.shallow[0], mood.shallow[1], mood.shallow[2]);
        wSh.uniforms.uDeep.value.set(mood.deep[0], mood.deep[1], mood.deep[2]);
        wSh.uniforms.uDeepNight.value.set(mood.deepNight[0], mood.deepNight[1], mood.deepNight[2]);
        wSh.uniforms.uFoam.value = mood.foam;
      }
    }

    refreshTerrain(st, !sailMode);
    refreshWater(st, dt);

    const b = st.boats[0];
    if (b && boat) {
      core.sampleInto(st, b.x, b.y, scratch);
      const follow = dt > 0 ? 1 - Math.exp(-14 * Math.min(0.05, dt)) : 1;
      const ud = boat.userData;
      ud.x = ud.x == null ? b.x : ud.x + (b.x - ud.x) * follow;
      ud.z = ud.z == null ? b.y : ud.z + (b.y - ud.z) * follow;
      const simHd = b.hd == null ? Math.atan2(b.vx, b.vy) : b.hd;
      ud.heading = dampAngle(ud.heading == null ? simHd : ud.heading, simHd, dt);
      const hd = ud.heading;
      const prevHd = ud.prevHd == null ? hd : ud.prevHd;
      let yv = hd - prevHd;
      while (yv > Math.PI) yv -= Math.PI * 2;
      while (yv < -Math.PI) yv += Math.PI * 2;
      ud.prevHd = hd;
      const yawRate = dt > 1e-4 ? yv / dt : 0;
      const fx = Math.sin(hd);
      const fz = Math.cos(hd);
      const rx = -fz;
      const rz = fx;
      const span = 3.1;
      const beam = 1.15;
      const centerY = visualWaterY(ud.x, ud.z, time, st.L);
      const bowY = visualWaterY(ud.x + fx * span, ud.z + fz * span, time, st.L);
      const sternY = visualWaterY(ud.x - fx * span, ud.z - fz * span, time, st.L);
      const portY = visualWaterY(ud.x - rx * beam, ud.z - rz * beam, time, st.L);
      const starY = visualWaterY(ud.x + rx * beam, ud.z + rz * beam, time, st.L);
      // Positive rotation.x lowers the bow, so a higher bow wave pitches nose-up.
      const pitchT = clamp(Math.atan2(sternY - bowY, span * 2), -0.04, 0.04);
      const bank = clamp(-yawRate * 0.035, -0.045, 0.045);
      const rollT = clamp(Math.atan2(starY - portY, beam * 2) + bank, -0.06, 0.06);
      const poseK = dt > 0 ? 1 - Math.exp(-5 * Math.min(0.05, dt)) : 1;
      ud.bank = (ud.bank || 0) + (rollT - (ud.bank || 0)) * poseK;
      ud.pitch = (ud.pitch || 0) + (pitchT - (ud.pitch || 0)) * poseK;
      boat.rotation.y = hd;
      boat.rotation.z = ud.bank;
      boat.rotation.x = ud.pitch;
      // Lock the sheer to the drawn surface. Never lift onto the seabed:
      // a falling tide or a shoal keeps the hull flat on the water plane.
      const y = centerY + HULL_OFFSET;
      const sink = (st.heistView && st.heistView.playerSink) || 0;
      boat.position.set(ud.x, y - sink * 1.55, ud.z);
      if (sink > 0) boat.rotation.z += sink * 0.5;
      if (!boat.userData.ranked) {
        boat.traverse((o) => { if (o.isMesh) o.renderOrder = 1; });
        boat.userData.ranked = true;
      }
      const hv = st.heistView;
      if (boat.userData.hullMat) {
        const pf = (hv && hv.playerFlash) || 0;
        if (sink > 0.05) {
          boat.userData.hullMat.emissive.setHex(0xfff1d2);
          boat.userData.hullMat.emissiveIntensity = 0.9;
        } else if (pf > 0.01) {
          boat.userData.hullMat.emissive.setHex(0xd42020);
          boat.userData.hullMat.emissiveIntensity = 0.45 + pf * 2.4;
        } else {
          boat.userData.hullMat.emissive.setHex(0x000000);
          boat.userData.hullMat.emissiveIntensity = 0;
        }
      }
      kickCannons(boat, hv && hv.shots, 'player');
      puffSmoke(boat, hv, time);
      const sp = Math.hypot(b.vx, b.vy);
      ud.sp = ud.sp == null ? sp : ud.sp + (sp - ud.sp) * follow;
      if (boat.userData.flag) boat.userData.flag.rotation.y = Math.sin(time * 4.2) * 0.45;
      if (boat.userData.sail) {
        boat.userData.sail.rotation.z = Math.sin(time * 0.7) * 0.04 + (st.boosting ? -0.06 : 0);
        boat.userData.sail.scale.setScalar(1 + (st.engineTier || 0) * 0.05);
        if (boat.userData.sail.material) boat.userData.sail.material.emissiveIntensity = st.boosting ? 0.85 : 0.22;
      }
      const boxes = boat.userData.cargoBoxes;
      const hold = st.hold || [];
      if (boxes) {
        for (let i = 0; i < boxes.length; i++) {
          const box = boxes[i];
          const item = hold[i];
          box.visible = !!item;
          if (!item) continue;
          const gold = item.kind === 'chest';
          box.material.color.set(gold ? 0xe6b34a : 0xb5814a);
          box.material.emissive.set(gold ? 0xffc56a : 0x3a2414);
          box.material.emissiveIntensity = gold ? 0.45 : 0.05;
        }
      }
      if (wSh) {
        wSh.uniforms.uBoat.value.set(ud.x, ud.z);
        wSh.uniforms.uBoatDir.value.set(Math.sin(hd), Math.cos(hd));
        wSh.uniforms.uBoatSpeed.value = ud.sp;
        syncLampUniforms(wSh);
      }
    } else if (wSh) syncLampUniforms(wSh);
    if (ring && ring.userData.port) {
      const hx = ring.position.x;
      const hz = ring.position.z;
      const radius = ring.userData.radius;
      const buoys = ring.userData.buoys;
      let sum = 0;
      for (let i = 0; i < buoys.length; i++) {
        const b = buoys[i];
        const wx = hx + b.position.x;
        const wz = hz + b.position.z;
        const wy = visualWaterY(wx, wz, time, st.L);
        const bob = Math.sin(time * 1.7 + b.userData.phase) * 0.07;
        b.position.y = wy + bob;
        sum += wy;
      }
      const mid = buoys.length ? sum / buoys.length : visualWaterY(hx, hz, time, st.L);
      ring.userData.rope.position.y = mid + 0.04;
      ring.userData.disc.position.y = mid + 0.03;
      const hold = st.hold ? st.hold.length : 0;
      const bx = boat ? boat.position.x : hx;
      const bz = boat ? boat.position.z : hz;
      const inside = Math.hypot(bx - hx, bz - hz) < radius;
      const warm = hold > 0 ? (inside ? 1 : 0.55) : 0;
      ring.userData.warm = warm;
      const discM = ring.userData.disc.material;
      discM.color.setHex(warm > 0 ? 0xffc56a : 0xb7e6d4);
      discM.opacity = 0.14 + warm * 0.34 + Math.sin(time * 1.6) * 0.02;
      const ropeM = ring.userData.rope.material;
      ropeM.emissive.setHex(warm > 0 ? 0xffb15a : 0x000000);
      ropeM.emissiveIntensity = warm * 0.45;
      for (let i = 0; i < buoys.length; i++) {
        const lamp = buoys[i].userData.lamp;
        if (lamp) lamp.material.emissiveIntensity = 0.15 + warm * 1.35;
      }
    } else if (ring && ring.material) {
      fieldAt(st, ring.position.x, ring.position.z, scratch);
      const y = (scratch.depth > 0 ? scratch.surface : st.L) + 0.12;
      const rk = dt > 0 ? 1 - Math.exp(-14 * Math.min(0.05, dt)) : 1;
      ring.userData.y = ring.userData.y == null ? y : ring.userData.y + (y - ring.userData.y) * rk;
      ring.position.y = ring.userData.y;
      const p = 0.5 + 0.5 * Math.sin(time * 2.1);
      ring.material.opacity = 0.28 + (1 - p) * 0.4;
    }
    if (staff) {
      const gy = seatY(st, staff.position.x, staff.position.z);
      staff.position.y += (gy - staff.position.y) * Math.min(1, dt * 6);
      const waterY = st.L;
      const base = staff.position.y;
      const mark = staff.userData.marker;
      const along = clamp(waterY - base, 0.2, 7.6);
      mark.position.y = along;
      mark.material.emissiveIntensity = waterY > base + 0.15 ? 0.9 : 0.2;
    }
    if (sweep) sweep.rotation.y = time * 0.55;
    const gullCap = gfxState.tier === 'low' ? Math.max(1, Math.floor(gulls.length / 2)) : gulls.length;
    gulls.forEach((g, i) => {
      g.visible = i < gullCap;
      if (!g.visible) return;
      const phase = i * 2.2;
      const radius = 15 + i * 7;
      const speed = 0.28 + i * 0.07;
      const a = time * speed + phase;
      const y = 23 + i * 3.4 + Math.sin(time * 1.2 + phase) * 0.7;
      g.position.set(cam.target.x + Math.cos(a) * radius, y, cam.target.z + Math.sin(a) * radius * 0.72);
      g.rotation.y = -a;
      const flap = Math.sin(time * (6.5 + i) + phase);
      g.userData.wings[0].rotation.z = 0.2 + flap * 0.5;
      g.userData.wings[1].rotation.z = -0.2 - flap * 0.5;
      g.rotation.z = Math.sin(a) * 0.12;
    });
    if (sailMode) syncLoot(st, time, dt);
    syncFoam(st, time);
    syncHeist(st, time, dt);
    syncGfxFx(st, time, dt);
    syncProjectionCache();
  }

  function poseCraft(group, x, z, hd, st, time, sink) {
    const y = visualWaterY(x, z, time, st.L) + HULL_OFFSET - (sink || 0);
    group.position.set(x, y, z);
    group.rotation.order = 'YXZ';
    group.rotation.y = hd || 0;
    group.rotation.x = 0;
    group.rotation.z = sink ? Math.min(0.9, sink * 0.35) : 0;
  }

  function syncGunWreck(bits, gun, st, time) {
    if (!bits) return;
    const age = gun && !gun.alive ? (gun.sink || 0) : -1;
    const show = age >= 0 && age < 3;
    bits.group.visible = show;
    if (!show) return;
    const wy = visualWaterY(gun.x, gun.z, time, st.L) + 0.06;
    bits.group.position.set(gun.x, wy, gun.z);
    bits.group.rotation.y = gun.hd || 0;
    const fade = age < 2.15 ? 1 : Math.max(0, 1 - (age - 2.15) / 0.85);
    bits.foam.material.opacity = 0.7 * fade;
    bits.foam.scale.setScalar(0.85 + age * 0.45);
    const planks = bits.planks;
    for (let i = 0; i < planks.length; i++) {
      const p = planks[i];
      const ang = (i - 1) * 1.05;
      const rad = 1.05 + i * 0.28;
      p.position.set(Math.sin(ang) * rad, 0.03, Math.cos(ang) * rad);
      p.rotation.set(0, ang * 0.45 + i * 0.55, 0);
    }
  }

  function syncEchoShimmer(sprite, echo, st, time, dt) {
    if (!sprite) return;
    if (!echo || !echo.sunk) {
      sprite.visible = false;
      sprite.userData.age = 0;
      return;
    }
    const age = (sprite.userData.age || 0) + (dt > 0 ? dt : 0);
    sprite.userData.age = age;
    const show = age < 1.7;
    sprite.visible = show;
    if (!show) return;
    sprite.position.set(echo.x, visualWaterY(echo.x, echo.z, time, st.L) + 0.07, echo.z);
    const k = 1 - age / 1.7;
    sprite.material.opacity = 0.82 * k;
    const s = 5.2 + age * 3.4;
    sprite.scale.set(s, s, 1);
  }

  function syncFoam(st, time) {
    if (!foam || !boat) return;
    const x = boat.position.x;
    const z = boat.position.z;
    const y = visualWaterY(x, z, time, st.L) + 0.07;
    foam.position.set(x, y, z);
    foam.rotation.y = boat.rotation.y;
    foam.visible = true;
    const k = (st && st.wakeK) || 0;
    foam.scale.setScalar((BOAT_SCALE / 1.22) * (1 + k * 0.5));
    const kids = foam.children;
    for (let i = 0; i < kids.length; i++) {
      const m = kids[i].material;
      if (m && m.color) m.color.setHex(k > 0.04 ? 0xffd15a : (i === 0 ? 0xffffff : 0xf7fbff));
    }
  }

  function syncBeaconKit(view, st, time) {
    if (!heistKit || !heistKit.beacons) return;
    const list = (view && view.beacons) || [];
    for (let i = 0; i < heistKit.beacons.length; i++) {
      const mesh = heistKit.beacons[i];
      const bar = heistKit.beaconBars[i];
      const b = list[i];
      if (!b) {
        mesh.visible = false;
        if (bar) bar.visible = false;
        continue;
      }
      const sink = b.alive ? 0 : Math.min(2.8, (b.sink || 0) * 0.7);
      const y = visualWaterY(b.x, b.z, time, st.L) + 0.05 - sink;
      const shrink = b.alive ? 1 : Math.max(0.22, 1 - sink * 0.32);
      mesh.position.set(b.x, y, b.z);
      mesh.scale.setScalar(shrink);
      mesh.visible = b.alive || sink < 2.6;
      const ud = mesh.userData;
      if (ud.debris) ud.debris.visible = !b.alive && sink < 2.6;
      if (ud.foam && ud.foam.material) {
        ud.foam.visible = !b.alive && sink < 2.6;
        ud.foam.material.opacity = !b.alive ? Math.max(0, 0.7 - sink * 0.22) : 0;
      }
      if (ud.lantern && ud.lantern.material) {
        ud.lantern.material.emissiveIntensity = b.alive ? 1.15 + Math.sin(time * 3.2 + i) * 0.28 : 0.08;
      }
      if (ud.halo && ud.halo.material) {
        ud.halo.material.opacity = b.alive ? 0.72 + Math.sin(time * 3.2 + i) * 0.12 : 0.12;
      }
      if (ud.pulse && ud.pulse.material) {
        const p = b.pulseT || 0;
        ud.pulse.visible = p > 0.02 && !!b.alive;
        if (ud.pulse.visible) {
          const age = Math.max(0, 1.6 - p);
          ud.pulse.scale.set(1.4 + age * 8.5, 1.4 + age * 8.5, 1);
          ud.pulse.material.opacity = Math.max(0, p / 1.6) * 0.78;
          ud.pulse.material.color.setHex(i === 0 ? 0xff3048 : 0xff8a2a);
        }
      }
      if (bar) {
        bar.position.set(b.x, y + 5.1 * shrink, b.z);
        bar.scale.x = Math.max(0.08, (b.hp / (b.max || 96)) * 1.8);
        bar.material.color.setHex(b.hp < b.max * 0.5 ? 0xff5a4a : 0xffb35a);
        bar.visible = !!b.alive;
      }
    }
  }

  function syncRamBursts(view, st, time) {
    if (!heistKit || !heistKit.bursts) return;
    const bursts = (view && view.bursts) || [];
    const bits = heistKit.bursts.bits;
    let n = 0;
    for (let i = 0; i < bursts.length && n < bits.length; i++) {
      const b = bursts[i];
      const life = b.life || 0.55;
      const u = Math.max(0, Math.min(1, (b.t || 0) / life));
      const wood = b.kind !== 'spark';
      const wy = visualWaterY(b.x, b.z, time, st.L);
      for (let k = 0; k < 4 && n < bits.length; k++) {
        const spr = bits[n++];
        const ang = (b.spin || 0) + k * 1.57;
        const rad = 0.35 + u * (2.1 + k * 0.4);
        spr.position.set(
          b.x + Math.sin(ang) * rad,
          wy + 0.45 + u * 1.5 + (k % 2) * 0.35,
          b.z + Math.cos(ang) * rad
        );
        spr.visible = true;
        spr.material.color.setHex(wood ? (k % 2 ? 0xc47a3a : 0xf2d2a2) : (k % 2 ? 0xfff1c2 : 0xff8a3a));
        spr.material.opacity = (1 - u) * 0.92;
        const s = wood ? 0.7 + u * 1.7 : 0.95 + u * 2.3;
        spr.scale.set(s, s, 1);
      }
    }
    for (; n < bits.length; n++) bits[n].visible = false;
  }

  function syncSmokeClouds(pool, list, st, time) {
    if (!pool || !pool.length) return;
    const src = list || [];
    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i];
      const item = src[i];
      if (!item || item.age >= item.life) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      const wy = visualWaterY(item.x, item.z, time, st.L);
      slot.group.position.set(item.x, wy + 0.14, item.z);
      const u = clamp01(item.age / Math.max(0.1, item.life));
      const grow = Math.min(1, u / 0.16);
      const fade = u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.28) : 1;
      const rScale = (item.r || 13.5) / 13.5;
      slot.ring.scale.setScalar(rScale * (0.45 + 0.55 * grow));
      slot.ring.material.opacity = 0.42 * fade * (0.85 + Math.sin(time * 4 + i) * 0.15);
      for (let p = 0; p < slot.puffs.length; p++) {
        const pf = slot.puffs[p];
        const ang = pf.baseAng + time * pf.spin;
        const rad = pf.rad * rScale * (0.4 + 0.6 * grow);
        pf.sprite.position.set(Math.cos(ang) * rad, pf.y + Math.sin(time * 1.7 + p) * 0.32, Math.sin(ang) * rad);
        pf.sprite.scale.setScalar(pf.size * rScale * (0.55 + 0.55 * grow));
        pf.sprite.material.opacity = pf.alpha * fade;
      }
    }
  }

  function syncHeist(st, time, dt) {
    const view = st.heistView;
    if (!heistKit) return;
    if (!view) { heistKit.group.visible = false; return; }
    heistKit.group.visible = true;
    gateBlocking = !!view.blocking;
    const hideDecor = !!view.hideDecor;
    heistKit.gate.visible = !hideDecor;
    heistKit.vault.visible = !hideDecor;
    const waterY = st.L;
    const open = hideDecor ? 1 : (view.gateOpen || 0);
    const gate = heistKit.gate;
    const boomY = waterY + 1.25 + (waterY - 1.55 - (waterY + 1.25)) * open;
    gate.boom.position.y = boomY;
    gate.boom.rotation.z = -1.25 * open;
    gate.glow.material.opacity = 0.25 + (view.held ? 0.45 : 0.1) + Math.sin(time * 3) * 0.05;
    const viewCranks = (view.cranks && view.cranks.length) ? view.cranks : (view.crank ? [{ x: view.crank.x, z: view.crank.z, r: view.crank.r, held: !!view.held }] : []);
    const crankMeshes = heistKit.cranks && heistKit.cranks.length ? heistKit.cranks : [heistKit.crank];
    for (let ci = 0; ci < crankMeshes.length; ci++) {
      const cm = crankMeshes[ci];
      const vc = viewCranks[ci];
      if (hideDecor || !vc) {
        cm.visible = false;
        continue;
      }
      cm.visible = true;
      cm.position.set(vc.x, visualWaterY(vc.x, vc.z, time, st.L) + 0.12, vc.z);
      const cHeld = !!vc.held;
      cm.userData.ring.material.color.setHex(cHeld ? 0xffc56a : 0x9dffce);
      cm.userData.ring.material.opacity = cHeld ? 0.76 : 0.42;
      cm.userData.buoy.position.y = 0.35 + Math.sin(time * 1.8 + ci * 1.4) * 0.08;
    }
    const vault = view.vault;
    const vy = visualWaterY(vault.x, vault.z, time, st.L);
    heistKit.vault.visible = hideDecor ? false : !vault.taken;
    heistKit.vault.position.set(vault.x, vy + 0.35 + Math.sin(time * 2.2) * 0.12, vault.z);
    heistKit.vault.rotation.y = time * 0.6;
    syncSmokeClouds(heistKit.smokes, view.smokes, st, time);
    const echoes = view.echoes || [];
    for (let i = 0; i < heistKit.echoes.length; i++) {
      const slot = heistKit.echoes[i];
      const echo = echoes[i];
      slot.group.visible = !!echo;
      if (!echo) {
        if (slot.shimmer) {
          slot.shimmer.visible = false;
          slot.shimmer.userData.age = 0;
        }
        continue;
      }
      poseCraft(slot.boat, echo.x, echo.z, echo.hd, st, time, echo.sunk ? 0.15 : 0);
      kickCannons(slot.boat, view.shots, 'echo' + i);
      const px = boat ? boat.position.x : echo.x;
      const pz = boat ? boat.position.z : echo.z;
      const dist = Math.hypot(echo.x - px, echo.z - pz);
      const near = dist <= 5.5 ? 1 : dist >= 8.4 ? 0 : (8.4 - dist) / (8.4 - 5.5);
      const step = 1 - Math.exp(-10 * Math.max(0.016, dt || 0.016));
      if (view.armada) {
        const loopT = view.loopTime || 0;
        const gate = loopT <= 3 ? 0 : loopT >= 3.5 ? 1 : (loopT - 3) / 0.5;
        slot.fade = near * gate;
      } else {
        slot.fade = slot.fade == null ? near : slot.fade + (near - slot.fade) * step;
      }
      const faded = slot.fade > 0.04;
      const opacity = 1 - slot.fade * 0.75;
      const pulse = view.echoPulse > 0 && i === view.newestEcho;
      const pulseK = pulse ? 0.55 + 0.45 * (view.echoPulse / 0.42) : 0;
      slot.boat.traverse((o) => {
        if (o.isSprite && o.material) {
          const role = o.userData && o.userData.role;
          let base = echo.sunk ? 0.2 : 0.85;
          if (role === 'halo') base = echo.sunk ? 0.28 : 1;
          else if (role === 'water') base = echo.sunk ? 0.1 : 0.58;
          const halo = base * opacity;
          const hot = pulse && role === 'halo';
          o.material.opacity = hot ? Math.min(1, halo + pulseK * 0.4) : halo;
          o.renderOrder = faded ? -1 : (role === 'water' ? 3 : 4);
          return;
        }
        if (!o.isMesh || !o.material) return;
        if (o.userData && o.userData.role === 'rim') {
          o.material.transparent = true;
          o.material.opacity = (echo.sunk ? 0.16 : 0.92) * opacity;
          o.material.depthWrite = false;
          o.renderOrder = faded ? -1 : 2;
          return;
        }
        if (o.material.emissive) o.material.emissiveIntensity = (echo.sunk ? 0.08 : 0.72) * (faded ? 0.4 : 1);
        if (o.material.transparent !== faded) {
          o.material.transparent = faded;
          o.material.needsUpdate = true;
        }
        o.material.opacity = opacity;
        o.material.depthWrite = !faded;
        o.renderOrder = faded ? -1 : 1;
      });
      const samples = echo.samples || [];
      const dots = slot.dots;
      const discs = dots.userData.discs;
      let count = 0;
      let last = null;
      for (let p = 0; p < samples.length && count < discs.length; p++) {
        const s = samples[p];
        if (last && Math.hypot(s.x - last.x, s.z - last.z) < 1.85) continue;
        const py = visualWaterY(s.x, s.z, time, st.L) + 0.85;
        const disc = discs[count];
        disc.visible = true;
        disc.position.set(s.x, py, s.z);
        last = s;
        count++;
      }
      for (let p = count; p < discs.length; p++) discs[p].visible = false;
      dots.userData.mat.opacity = echo.sunk ? 0.16 : 0.35;
      dots.visible = count > 1;
      const bar = slot.bar;
      if (bar.material.transparent !== faded) {
        bar.material.transparent = faded;
        bar.material.needsUpdate = true;
      }
      bar.material.opacity = faded ? opacity : 1;
      bar.material.depthWrite = !faded;
      bar.renderOrder = faded ? -1 : 5;
      bar.position.set(echo.x, slot.boat.position.y + 3.5, echo.z);
      bar.scale.x = Math.max(0.08, (echo.hp / echo.max) * 1.6);
      bar.material.color.setHex(echo.sunk ? 0x8a9098 : echo.hp < echo.max * 0.4 ? 0xe25b4a : 0xf0d48a);
      bar.visible = !echo.sunk;
      syncEchoShimmer(slot.shimmer, echo, st, time, dt);
    }
    const guns = view.guns || (view.gun ? [view.gun] : []);
    for (let gi = 0; gi < heistKit.guns.length; gi++) {
      const gun = guns[gi];
      const mesh = heistKit.guns[gi];
      const bar = heistKit.gunBars[gi];
      if (!gun) {
        mesh.visible = false;
        bar.visible = false;
        if (mesh.userData.wreck) mesh.userData.wreck.group.visible = false;
        continue;
      }
      const sink = gun.alive ? 0 : Math.min(2.4, (gun.sink || 0) * 0.85);
      poseCraft(mesh, gun.x, gun.z, gun.hd, st, time, sink);
      if (!gun.alive) {
        const side = gi % 2 === 0 ? 1 : -1;
        mesh.rotation.z = side * Math.min(1.15, (gun.sink || 0) * 0.62);
      }
      mesh.visible = gun.alive ? true : sink < 2.2;
      syncGunWreck(mesh.userData.wreck, gun, st, time);
      syncGunArmor(mesh, gun, time);
      bar.position.set(gun.x, mesh.position.y + 4.2, gun.z);
      bar.scale.x = Math.max(0.08, (gun.hp / gun.max) * 1.8);
      if (gun.armored && gun.alive) {
        bar.material.color.setHex(gun.cracked ? 0xffb84a : 0xa8d4ff);
      } else {
        bar.material.color.setHex(!gun.alive ? 0x666666 : gun.hp < gun.max * 0.45 ? 0xff5a4a : 0xffb4a8);
      }
      bar.visible = gun.alive;
      if (mesh.userData.hullMat) {
        mesh.userData.hullMat.emissiveIntensity = view.flash > 0 ? 0.2 + view.flash * 5 : 0.16;
      }
    }
    syncBeaconKit(view, st, time);
    syncRamBursts(view, st, time);
    const shots = view.shots || [];
    for (let i = 0; i < heistKit.balls.length; i++) {
      const ball = heistKit.balls[i];
      const splash = heistKit.splashes[i];
      const flash = heistKit.flashes[i];
      const shot = shots[i];
      if (!shot) {
        ball.visible = splash.visible = flash.visible = false;
        continue;
      }
      const u = Math.max(0, Math.min(1, shot.t / shot.dur));
      const x = shot.x0 + (shot.x1 - shot.x0) * u;
      const z = shot.z0 + (shot.z1 - shot.z0) * u;
      const arc = Math.sin(u * Math.PI) * 2.4;
      const wy = visualWaterY(x, z, time, st.L);
      ball.position.set(x, wy + 0.45 + arc, z);
      ball.visible = !shot.done;
      const broad = shot.who === 'player' || (shot.who && String(shot.who).indexOf('echo') === 0);
      flash.visible = u < 0.18 && !shot.done;
      if (flash.material) flash.material.depthTest = !broad;
      if (flash.visible) {
        flash.position.set(shot.x0, visualWaterY(shot.x0, shot.z0, time, st.L) + 0.85, shot.z0);
        flash.scale.setScalar(broad ? (4.2 + u * 6) : (1.4 + u * 6));
      }
      splash.visible = false;
    }
  }

  function aimLight(sunC, focus, rake) {
    basisFromCamera();
    const elev = clamp01(sunC.alt);
    let vert = mix(0.16, 0.94, Math.pow(elev, 0.85));
    vert = mix(vert, Math.min(vert, 0.36), clamp01(rake || 0));
    const horiz = Math.sqrt(Math.max(0.0001, 1 - vert * vert));
    _lightDir.set(0, 0, 0);
    _lightDir.addScaledVector(_x, sunC.across * horiz);
    _lightDir.addScaledVector(_up, vert);
    _lightDir.addScaledVector(_z, -horiz * 0.42);
    _lightDir.normalize();
    sun.position.copy(focus).addScaledVector(_lightDir, 180);
    sun.target.position.set(focus.x, 3.4, focus.z);
  }

  function syncLampUniforms(wSh) {
    const amt = wSh.uniforms.uLampAmt.value;
    const pos = wSh.uniforms.uLampPos.value;
    amt.set(0, 0, 0);
    for (let i = 0; i < lamps.length; i++) {
      const L = lamps[i];
      const slot = L.slot == null ? -1 : L.slot;
      if (slot < 0 || slot > 2) continue;
      L.light.getWorldPosition(pos[slot]);
      amt.setComponent(slot, Math.min(1.6, L.light.intensity / 12));
    }
  }

  function applyLamps(night, time) {
    const k = smoothstep(0.05, 0.85, night);
    const floor = mood && mood.lampFloor ? mood.lampFloor : 0;
    for (let i = 0; i < lamps.length; i++) {
      const L = lamps[i];
      let inten = mix(L.lo, L.hi, k);
      if (floor) inten = Math.max(inten, floor);
      if (L.beacon) inten *= 0.8 + 0.2 * (0.5 + 0.5 * Math.sin(time * 1.7));
      L.light.intensity = inten;
      if (L.glow && L.glow.material) L.glow.material.opacity = mix(L.glowLo, L.glowHi, k);
      const mats = L.mats;
      for (let m = 0; m < mats.length; m++) {
        if (mats[m].emissive) mats[m].emissiveIntensity = mix(L.emiLo, L.emiHi, k);
      }
    }
  }

  function placeCamera(time) {
    const wobble = cam.dragging || cam.reduce ? 0 : 1;
    const yaw = cam.yaw + Math.sin(time * 0.17) * 0.012 * wobble;
    const pitch = cam.pitch + Math.sin(time * 0.14 + 0.7) * 0.006 * wobble;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    camera.position.set(
      cam.target.x + Math.sin(yaw) * cam.dist * cp,
      cam.target.y + cam.dist * sp,
      cam.target.z + Math.cos(yaw) * cam.dist * cp
    );
    camera.lookAt(cam.target);
    camera.updateMatrixWorld(true);
  }

  function resize(w, h, insets) {
    viewWpx = w;
    viewHpx = h;
    renderer.setPixelRatio(pixelRatioFor());
    renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    const portrait = aspect < 0.92;
    camera.aspect = aspect;
    if (sailMode) {
      camera.fov = portrait ? 44 : 36;
      camera.updateProjectionMatrix();
      // tk-loop2 was 34 / 0.62 portrait and 40 / 0.54 landscape.
      // tk-gfx1 pulls Armada and Heist back again so more sea is in frame.
      // Pitch stays put so the extra distance shows water, not sky.
      const base = portrait ? 46.8 : 55;
      cam.followPitch = portrait ? 0.7 : 0.62;
      if (playMode === 'armada' || playMode === 'heist') {
        const prevBase = cam.followBase || base;
        cam.followBase = base;
        if (cam.zoomDist == null) {
          cam.zoomDist = base * Math.sqrt(1.25);
          cam.zoomFrom = cam.zoomDist;
          cam.zoomGoal = cam.zoomDist;
          cam.zoomT = 1.2;
        } else if (Math.abs(prevBase - base) > 0.5 && prevBase > 0) {
          const s = base / prevBase;
          cam.zoomDist *= s;
          if (cam.zoomFrom != null) cam.zoomFrom *= s;
          if (cam.zoomGoal != null) cam.zoomGoal *= s;
        }
        cam.followDist = cam.zoomDist;
      } else {
        cam.followBase = base;
        cam.followDist = base;
      }
      camera.clearViewOffset();
      return;
    }
    camera.fov = portrait ? 40 : 37;
    camera.updateProjectionMatrix();
    const top = (insets && insets.top) || 0;
    const bot = (insets && insets.bottom) || 0;
    const f = cam.frame || frameFor(null);
    cam.yaw0 = portrait ? f.yawP : f.yaw;
    cam.pitch0 = portrait ? f.pitchP : f.pitch;
    if (!cam.userOrbit) {
      cam.yaw = cam.yaw0;
      cam.pitch = cam.pitch0;
    }
    const fov = camera.fov * Math.PI / 180;
    const hFov = 2 * Math.atan(Math.tan(fov / 2) * aspect);
    const halfW = portrait ? 30 : 34;
    const halfD = portrait ? 40 : 44;
    const dist = Math.max(halfW / Math.tan(Math.max(0.2, hFov / 2)), halfD / Math.tan(fov / 2));
    cam.dist = dist * (portrait ? 1.02 : 0.9) * (f.dist || 1);
    const lift = (bot - top) / Math.max(1, h);
    const tz = (portrait ? f.z + (f.zP || 4) : f.z) - lift * 6;
    cam.target.set(f.x, portrait ? 4.2 : 5.2, tz);
    camera.clearViewOffset();
    placeCamera(0);
  }

  function resetCamera() {
    cam.userOrbit = false;
    cam.yaw = cam.yaw0;
    cam.pitch = cam.pitch0;
    if (sailMode) {
      cam.lookX = null;
      cam.fx = null;
      cam.camHd = null;
    }
  }

  let pointer = null;
  function orbitDown(e) {
    if (sailMode) return;
    if (e.button != null && e.button !== 0) return;
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  }
  function orbitMove(e) {
    if (!pointer || e.pointerId !== pointer.id) return;
    const dx = e.clientX - pointer.x;
    const dy = e.clientY - pointer.y;
    if (!pointer.moved) {
      if (dx * dx + dy * dy < 16) return;
      pointer.moved = true;
      cam.dragging = true;
      cam.userOrbit = true;
    }
    cam.yaw = clamp(cam.yaw - dx * 0.005, cam.yaw0 - 0.7, cam.yaw0 + 0.7);
    cam.pitch = clamp(cam.pitch + dy * 0.003, 0.28, 0.86);
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  }
  function orbitUp(e) {
    if (pointer && e.pointerId === pointer.id) {
      pointer = null;
      cam.dragging = false;
    }
  }

  function applyLowTier(why) {
    if (gfxState.tier === 'low') return;
    gfxState.tier = 'low';
    gfxState.stepped = true;
    gfxState.reason = why || 'fps';
    renderer.setPixelRatio(pixelRatioFor());
    renderer.setSize(viewWpx, viewHpx, false);
    sun.shadow.mapSize.set(1024, 1024);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
    if (stars && stars.geometry) stars.geometry.setDrawRange(0, 75);
    const wSh = water.mat.userData.shader;
    if (wSh && wSh.uniforms.uRipple) wSh.uniforms.uRipple.value = 0;
  }

  function watchTier() {
    if (gfxState.tier === 'low' || gfxState.locked) return;
    const now = performance.now();
    fpsMarks.push(now);
    const cut = now - 2000;
    while (fpsMarks.length && fpsMarks[0] < cut) fpsMarks.shift();
    if (fpsMarks.length < 30) return;
    const span = (now - fpsMarks[0]) / 1000;
    if (span < 1.9) return;
    const fps = (fpsMarks.length - 1) / span;
    if (fps < 45) applyLowTier('fps');
  }

  function render() {
    watchTier();
    renderer.render(scene, camera);
  }

  function meshSample(x, z) {
    const pos = terrain.geo.attributes.position;
    const col = terrain.geo.attributes.color;
    const xz = terrain.xz;
    let best = 1e9;
    let idx = 0;
    for (let i = 0; i < xz.length / 2; i++) {
      const dx = xz[i * 2] - x;
      const dz = xz[i * 2 + 1] - z;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; idx = i; }
    }
    const normal = terrain.geo.attributes.normal;
    return {
      y: pos.getY(idx),
      sand: terrain.sand[idx],
      depth: terrain.depth[idx],
      color: [col.getX(idx), col.getY(idx), col.getZ(idx)],
      ny: normal.getY(idx)
    };
  }

  function skyBodies() {
    const lamp = lamps[0] && lamps[0].light ? lamps[0].light.intensity : 0;
    return {
      sun: {
        x: sunOrb.position.x, y: sunOrb.position.y, z: sunOrb.position.z,
        alt: sunAlt, px: sunOrb.userData.px || 0
      },
      moon: {
        x: moonOrb.position.x, y: moonOrb.position.y, z: moonOrb.position.z,
        alt: moonAlt, px: moonOrb.userData.px || 0
      },
      intensity: sun.intensity,
      exposure: renderer.toneMappingExposure,
      color: sun.color.getHexString(),
      moonLight: moonFill.intensity,
      lamp: lamp,
      stars: stars.material.opacity,
      hemi: hemi.intensity,
      star: starFill.intensity,
      starAmt: starAmt
    };
  }

  function projectPoint(x, y, z) {
    _eye.set(x, y, z).project(camera);
    const w = renderer.domElement.clientWidth || window.innerWidth;
    const h = renderer.domElement.clientHeight || window.innerHeight;
    return {
      x: (_eye.x * 0.5 + 0.5) * w,
      y: (-_eye.y * 0.5 + 0.5) * h,
      behind: _eye.z > 1
    };
  }

  function hullInFrustum(x, z, waterY, margin) {
    if (!projCacheReady) syncProjectionCache();
    const m = margin == null ? 1.1 : margin;
    const y = waterY == null ? 2.6 : waterY;
    _eye.set(x, y, z).applyMatrix4(_projView);
    if (_eye.z < -1 || _eye.z > 1) return false;
    return Math.abs(_eye.x) <= m && Math.abs(_eye.y) <= m;
  }

  function ancestorsVisible(o) {
    for (let p = o; p; p = p.parent) {
      if (p.visible === false) return false;
    }
    return true;
  }

  function gunMeshAudit(st) {
    const view = st && st.heistView;
    if (!heistKit || !view) {
      return { gunsAlive: 0, gunMeshesVisible: 0, guns: [] };
    }
    const guns = view.guns || [];
    let alive = 0;
    let vis = 0;
    const rows = [];
    const kitVis = heistKit.group.visible;
    for (let gi = 0; gi < heistKit.guns.length; gi++) {
      const g = guns[gi];
      const mesh = heistKit.guns[gi];
      const isAlive = !!(g && g.alive);
      if (isAlive) alive++;
      const meshVis = isAlive && kitVis && mesh.visible && mesh.parent && ancestorsVisible(mesh);
      if (meshVis) vis++;
      rows.push({
        i: gi,
        alive: isAlive,
        meshVisible: !!mesh.visible,
        inScene: !!mesh.parent,
        ancestorsVisible: ancestorsVisible(mesh)
      });
    }
    return { gunsAlive: alive, gunMeshesVisible: vis, guns: rows };
  }

  function boatScreenCenter(st) {
    const b = st && st.boats && st.boats[0];
    if (!b) return null;
    const w = renderer.domElement.clientWidth || window.innerWidth;
    const h = renderer.domElement.clientHeight || window.innerHeight;
    const py = visualWaterY(b.x, b.y, clock, st.L) + 0.35;
    const pr = projectPoint(b.x, py, b.y);
    return {
      x: pr.x,
      y: pr.y,
      w,
      h,
      behind: pr.behind,
      offsetPx: Math.abs(pr.x - w * 0.5),
      maxPx: w * 0.05
    };
  }

  slopeAt.height = heightAt;

  function boatPose() {
    if (!boat) return null;
    const w = waterSurfaceAt(boat.position.x, boat.position.z, clock);
    return {
      x: boat.position.x,
      y: boat.position.y,
      z: boat.position.z,
      water: w ? w.y : null,
      heading: boat.rotation.y,
      pitch: boat.rotation.x,
      roll: boat.rotation.z,
      cam: camera.position.distanceTo(boat.position),
      camX: camera.position.x,
      camY: camera.position.y,
      camZ: camera.position.z,
      meshX: boat.position.x,
      meshZ: boat.position.z,
      followDist: cam.followDist,
      followPitch: cam.followPitch,
      fov: camera.fov,
      fogNear: scene.fog.near,
      fogFar: scene.fog.far
    };
  }

  function waterAt(x, z, t) {
    return waterSurfaceAt(x, z, t == null ? clock : t);
  }

  function seaMinZ(geo) {
    const pos = geo.attributes.position;
    let minZ = 1e9;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      if (z < minZ) minZ = z;
    }
    return minZ;
  }

  function southEdge() {
    const pos = water.geo.attributes.position;
    const segX = WATER.segX;
    const segZ = WATER.segZ;
    const vx = segX + 1;
    let min = 1e9;
    let max = -1e9;
    let z = 0;
    for (let ix = 0; ix <= segX; ix++) {
      const i = segZ * vx + ix;
      const y = pos.getY(i);
      if (y < min) min = y;
      if (y > max) max = y;
      z = pos.getZ(i);
    }
    return { min: min, max: max, z: z };
  }

  function inspect(st) {
    const gaps = [];
    let maxAbs = 0;
    let worst = null;
    const dummyP = new THREE.Vector3();
    const dummyQ = new THREE.Quaternion();
    const dummyS = new THREE.Vector3();
    const mat = new THREE.Matrix4();
    function push(kind, x, y, z) {
      const drawn = sampleMeshY(x, z);
      const delta = y - drawn;
      const abs = Math.abs(delta);
      const row = { kind, x, z, y, drawn, delta };
      gaps.push(row);
      if (abs > maxAbs) { maxAbs = abs; worst = row; }
    }
    props.traverse((o) => {
      if (!o.userData) return;
      if (o.userData.spots && o.isInstancedMesh) {
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, mat);
          mat.decompose(dummyP, dummyQ, dummyS);
          push(o.userData.groundKind || 'prop', dummyP.x, dummyP.y, dummyP.z);
        }
        return;
      }
      if (!o.userData.groundKind || o.userData.skipSeat || o.visible === false) return;
      push(o.userData.groundKind, o.position.x, o.position.y, o.position.z);
    });
    const level = liveLevel;
    const tideTop = level ? (level.tideMid || level.base || 6) + (level.tideAmp || level.Am || 1.2) : 8;
    const collision = (level && level.rocks && level.rocks.length) ? level.rocks : shoreRocks(level);
    const shown = [];
    props.traverse((o) => {
      if (!o.userData || !o.userData.groundKind) return;
      if (o.userData.groundKind === 'pillar' || o.userData.groundKind === 'stack' || o.userData.groundKind === 'cairn') {
        shown.push({ x: o.position.x, z: o.position.z, kind: o.userData.groundKind });
      }
    });
    placedRocks.forEach((r) => shown.push({ x: r.x, z: r.z, kind: r.sy > 2.2 ? 'stack' : 'rock', y: r.y }));
    function near(x, z, list, rad) {
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const px = p.x != null ? p.x : p[0];
        const pz = p.z != null ? p.z : p[1];
        if ((px - x) * (px - x) + (pz - z) * (pz - z) <= rad * rad) return true;
      }
      return false;
    }
    const missingVisual = [];
    collision.forEach((r) => {
      if (!near(r[0], r[1], shown, 1.6)) missingVisual.push([r[0], r[1]]);
    });
    const missingCollision = [];
    placedRocks.forEach((r) => {
      const drawn = r.y + SEAT;
      if (drawn > tideTop + 0.35) return;
      if (!near(r.x, r.z, collision, 1.6)) missingCollision.push([r.x, r.z, drawn]);
    });
    const port = ring && ring.userData.port ? {
      radius: ring.userData.radius,
      x: ring.position.x,
      z: ring.position.z,
      warm: ring.userData.warm || 0,
      buoyR: ring.userData.buoys.map((b) => Math.hypot(b.position.x, b.position.z)),
      buoyY: ring.userData.buoys.map((b) => b.position.y),
      discY: ring.userData.disc.position.y,
      water: st ? visualWaterY(ring.position.x, ring.position.z, clock, st.L) : null
    } : null;
    const edge = southEdge();
    return {
      count: gaps.length,
      maxAbs: maxAbs,
      worst: worst,
      gaps: gaps,
      missingVisual: missingVisual,
      missingCollision: missingCollision,
      collision: collision.length,
      visuals: placedRocks.length,
      port: port,
      seaY: coast.sea.position.y,
      seaNorth: coast.sea.position.z + seaMinZ(coast.sea.geometry),
      tide: st ? st.L : null,
      south: edge,
      camY: camera.position.y
    };
  }

  const _wl = new THREE.Vector3();
  function waterline(st) {
    if (!boat || !boat.userData.hull) return null;
    boat.updateMatrixWorld(true);
    const hull = boat.userData.hull;
    const pos = hull.geometry.attributes.position;
    let keelY = Infinity;
    let gunwaleY = Infinity;
    let stripeY = Infinity;
    let gunN = 0;
    let stripeN = 0;
    for (let i = 0; i < pos.count; i++) {
      const ly = pos.getY(i);
      _wl.fromBufferAttribute(pos, i).applyMatrix4(hull.matrixWorld);
      if (_wl.y < keelY) keelY = _wl.y;
      if (ly > 0.45) {
        gunN++;
        if (_wl.y < gunwaleY) gunwaleY = _wl.y;
      }
      if (ly > 0.2 && ly < 0.42) {
        stripeN++;
        if (_wl.y < stripeY) stripeY = _wl.y;
      }
    }
    const deck = boat.userData.deck;
    deck.updateWorldMatrix(true, false);
    _wl.set(0, deck.userData.localY || 0.52, 0.2).applyMatrix4(deck.matrixWorld);
    const deckY = _wl.y;
    if (boat.userData.band) {
      boat.userData.band.updateWorldMatrix(true, false);
      boat.userData.band.getWorldPosition(_wl);
      if (_wl.y < stripeY) stripeY = _wl.y;
      stripeN++;
    }
    const bx = boat.position.x;
    const bz = boat.position.z;
    const surface = waterSurfaceAt(bx, bz, clock);
    const surfaceY = surface ? surface.y : (st ? st.L : 0);
    let crestY = surfaceY;
    const hd = boat.rotation.y;
    const fx = Math.sin(hd);
    const fz = Math.cos(hd);
    const rx = -fz;
    const rz = fx;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const ox = Math.cos(a) * 3.35;
      const oz = Math.sin(a) * 1.25;
      const x = bx + fx * ox + rx * oz;
      const z = bz + fz * ox + rz * oz;
      const s = waterSurfaceAt(x, z, clock);
      const y = s ? s.y : surfaceY;
      if (y > crestY) crestY = y;
    }
    return {
      deckY: deckY,
      gunwaleY: gunwaleY,
      keelY: keelY,
      stripeY: stripeY,
      surfaceY: surfaceY,
      crestY: crestY,
      clearDeck: deckY - crestY,
      clearGunwale: gunwaleY - crestY,
      clearStripe: stripeY - crestY,
      keelWet: keelY < surfaceY - 0.02,
      gunN: gunN,
      stripeN: stripeN,
      above: deckY > crestY + 0.15 && gunwaleY > crestY + 0.15 && stripeY > crestY + 0.1
    };
  }

  function frameLock(spec) {
    if (!spec) {
      cam.lock = null;
      const portrait = (camera.aspect || 1) < 0.92;
      camera.fov = sailMode ? (portrait ? 44 : 36) : (portrait ? 40 : 37);
      camera.updateProjectionMatrix();
      return null;
    }
    cam.lock = spec;
    applyLock();
    return spec;
  }

  function echoFade() {
    if (!heistKit) return [];
    return heistKit.echoes.map((slot) => {
      const mat = slot.boat.userData.hullMat;
      return {
        visible: slot.boat.visible,
        opacity: mat ? mat.opacity : 1,
        transparent: !!(mat && mat.transparent),
        depthWrite: mat ? mat.depthWrite !== false : true,
        fade: slot.fade || 0
      };
    });
  }

  function occluded() {
    if (!boat || !boat.userData.hull) return { blocked: 0, samples: 0 };
    boat.updateMatrixWorld(true);
    const pts = [];
    const tmp = new THREE.Vector3();
    function add(mesh, x, y, z) {
      if (!mesh) return;
      tmp.set(x, y, z).applyMatrix4(mesh.matrixWorld);
      pts.push(tmp.clone());
    }
    add(boat.userData.hull, 0, 0.35, 0.2);
    add(boat.userData.hull, 0, 0.4, 1.5);
    add(boat.userData.hull, 0, 0.25, -1.1);
    add(boat.userData.sail, 0.7, 1.3, 0);
    add(boat.userData.sail, 0.3, 2.1, 0);
    let dock = null;
    props.traverse((o) => { if (!dock && o.userData && o.userData.dock) dock = o; });
    if (!dock) return { blocked: 0, samples: pts.length };
    dock.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const part = new THREE.Box3();
    let any = false;
    dock.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.matrixWorld) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      if (!any) { box.copy(part); any = true; }
      else box.union(part);
    });
    if (!any) return { blocked: 0, samples: pts.length };
    const dir = new THREE.Vector3();
    let blocked = 0;
    for (let i = 0; i < pts.length; i++) {
      dir.copy(pts[i]).sub(camera.position);
      let tmin = 0;
      let tmax = 1;
      let miss = false;
      for (const axis of ['x', 'y', 'z']) {
        const d = dir[axis];
        const o = camera.position[axis];
        if (Math.abs(d) < 1e-8) {
          if (o < box.min[axis] || o > box.max[axis]) miss = true;
          continue;
        }
        let t1 = (box.min[axis] - o) / d;
        let t2 = (box.max[axis] - o) / d;
        if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmax < tmin) miss = true;
      }
      if (!miss && tmin < 0.97 && tmax > 0) blocked++;
    }
    return { blocked: blocked, samples: pts.length };
  }

  window.TKMesh = {
    terrainY: (x, z) => sampleMeshY(x, z),
    scale: BOAT_SCALE,
    water: () => {
      const w = WATER.x1 - WATER.x0;
      const h = WATER.z1 - WATER.z0;
      return { x0: WATER.x0, x1: WATER.x1, z0: WATER.z0, z1: WATER.z1, w, h, area: w * h };
    }
  };

  function hullLocals(geo) {
    const pos = geo.attributes.position;
    let zmin = Infinity;
    let zmax = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      if (z < zmin) zmin = z;
      if (z > zmax) zmax = z;
    }
    const span = Math.max(0.001, zmax - zmin);
    const picks = [];
    const stations = 7;
    for (let s = 0; s < stations; s++) {
      const tz = zmin + span * (s / (stations - 1));
      const band = span / stations;
      let keel = null;
      let beamP = null;
      let beamN = null;
      let wlP = null;
      let wlN = null;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        if (Math.abs(z - tz) > band) continue;
        const p = { x, y, z };
        if (!keel || y < keel.y) keel = p;
        if (x >= 0 && (!beamP || x > beamP.x)) beamP = p;
        if (x <= 0 && (!beamN || x < beamN.x)) beamN = p;
        if (y > 0.18 && y < 0.55) {
          if (x >= 0 && (!wlP || x > wlP.x)) wlP = p;
          if (x < 0 && (!wlN || x < wlN.x)) wlN = p;
        }
      }
      [keel, beamP, beamN, wlP, wlN].forEach((p) => { if (p) picks.push(p); });
    }
    let bow = null;
    let stern = null;
    for (let i = 0; i < pos.count; i++) {
      const p = { x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i) };
      if (!bow || p.z > bow.z) bow = p;
      if (!stern || p.z < stern.z) stern = p;
    }
    picks.push(bow, stern);
    return picks;
  }

  function solidPen(x, z) {
    const level = liveLevel;
    if (!level) return 0;
    let pen = 0;
    const harbor = harborBounds(level);
    const zc = harbor.z + 3.6;
    const dock = { x0: harbor.x - 22, x1: harbor.x - 15, z0: zc - 1.22, z1: zc + 1.22 };
    if (x >= dock.x0 && x <= dock.x1 && z >= dock.z0 && z <= dock.z1) {
      pen = Math.max(pen, Math.min(x - dock.x0, dock.x1 - x, z - dock.z0, dock.z1 - z));
    }
    const rocks = level.rocks || [];
    for (let i = 0; i < rocks.length; i++) {
      const p = rocks[i];
      const rad = 0.62 * Math.max(p[2], p[3]) + 0.18;
      const dist = Math.hypot(x - p[0], z - p[1]);
      if (dist < rad) pen = Math.max(pen, rad - dist);
    }
    const gate = level.heist && level.heist.gate;
    if (gate && gateBlocking) {
      const half = gate.half || 1.35;
      const x0 = Math.min(gate.x0, gate.x1);
      const x1 = Math.max(gate.x0, gate.x1);
      if (x >= x0 && x <= x1 && Math.abs(z - gate.z) <= half) {
        pen = Math.max(pen, half - Math.abs(z - gate.z));
      }
    }
    return pen;
  }

  function craftOverlap(group) {
    if (!group || !group.userData || !group.userData.hull) return { overlap: 0 };
    group.updateMatrixWorld(true);
    const hull = group.userData.hull;
    const geo = hull.geometry;
    if (!geo.userData.outline) geo.userData.outline = hullLocals(geo);
    const pts = geo.userData.outline;
    const e = hull.matrixWorld.elements;
    let worst = 0;
    let at = null;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const x = e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12];
      const y = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13];
      const z = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14];
      const ty = sampleMeshY(x, z);
      let pen = y < ty ? ty - y : 0;
      pen = Math.max(pen, solidPen(x, z));
      if (pen > worst) {
        worst = pen;
        at = { x, y, z, terrain: ty };
      }
    }
    return { overlap: worst > 0.012 ? worst : 0, at };
  }

  function crateSeat(st, time) {
    const rows = [];
    lootMeshes.forEach((mesh, id) => {
      if (!mesh.visible) return;
      mesh.updateMatrixWorld(true);
      const v = new THREE.Vector3();
      let bottom = Infinity;
      mesh.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          if (v.y < bottom) bottom = v.y;
        }
      });
      const item = (st.loot || []).filter((it) => it.id === id)[0];
      if (!item || item.kind !== 'crate') return;
      const x = item.x;
      const z = item ? item.z : mesh.position.z;
      const w = waterSurfaceAt(x, z, time == null ? clock : time);
      const water = w ? w.y : (st.L || 0);
      rows.push({ id, x, z, bottom, water, gap: bottom - water });
    });
    let worst = null;
    for (let i = 0; i < rows.length; i++) {
      if (!worst || Math.abs(rows[i].gap) > Math.abs(worst.gap)) worst = rows[i];
    }
    return { worst, rows };
  }

  function spanOf(group) {
    if (!group || !group.userData || !group.userData.hull) return null;
    const pos = group.userData.hull.geometry.attributes.position;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    const scale = Math.abs(group.scale.x) || 1;
    return { length: (z1 - z0) * scale, scale: scale };
  }

  function hullLength(kind) {
    if (!kind || kind === 'player') return spanOf(boat);
    if (kind === 'echo') return heistKit ? spanOf(heistKit.echoes[0].boat) : null;
    if (kind === 'gunboat' || kind === 'gun') return heistKit ? spanOf(heistKit.guns[0]) : null;
    return null;
  }

  function hullClip(which, index) {
    const crafts = [];
    if (boat) crafts.push({ id: 'player', mesh: boat });
    if (heistKit) {
      heistKit.echoes.forEach((slot, i) => crafts.push({ id: 'echo' + i, mesh: slot.boat }));
      heistKit.guns.forEach((g, i) => crafts.push({ id: 'gun' + i, mesh: g }));
    }
    let list = crafts;
    if (which === 'player') list = crafts.filter((c) => c.id === 'player');
    else if (which === 'echo') list = crafts.filter((c) => c.id === 'echo' + ((index | 0)));
    else if (which === 'gun') list = crafts.filter((c) => c.id === 'gun' + ((index | 0)));
    let worst = 0;
    let who = null;
    const parts = [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c.mesh || c.mesh.visible === false) {
        parts.push({ id: c.id, overlap: 0, hidden: true });
        continue;
      }
      const r = craftOverlap(c.mesh);
      parts.push({ id: c.id, overlap: r.overlap, at: r.at });
      if (r.overlap > worst) {
        worst = r.overlap;
        who = c.id;
      }
    }
    hullClip.last = { overlap: worst, who, parts };
    return list.length ? worst : -1;
  }

  function boatSpan() {
    if (!boat) return null;
    boat.updateMatrixWorld(true);
    const w = renderer.domElement.clientWidth || window.innerWidth;
    const h = renderer.domElement.clientHeight || window.innerHeight;
    const v = new THREE.Vector3();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let n = 0;
    boat.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position;
      o.updateWorldMatrix(true, false);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        v.project(camera);
        if (v.z < -1 || v.z > 1) continue;
        const sx = (v.x * 0.5 + 0.5) * w;
        const sy = (-v.y * 0.5 + 0.5) * h;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
        n++;
      }
    });
    if (!n || !isFinite(minX)) return null;
    return {
      width: maxX - minX,
      height: maxY - minY,
      frac: (maxX - minX) / w,
      screenW: w,
      screenH: h,
      camDist: camera.position.distanceTo(boat.position),
      fov: camera.fov
    };
  }

  return {
    build, update, resize, render, resetCamera, orbitDown, orbitMove, orbitUp,
    camera, scene, meshSample, skyBodies, projectPoint, renderer,
    boatPose, waterAt, inspect, waterline, frameLock, echoFade, occluded, hullClip, boatSpan, crateSeat, hullLength,
    hullInFrustum, gunMeshAudit, boatScreenCenter,
    resetFollowBoatTicks: () => { followBoatTicks = 0; return 0; },
    followBoatTicks: () => followBoatTicks,
    smoking: () => !!(boat && boat.userData.smoke && boat.userData.smoke.visible),
    gfxTier: () => gfxState.tier,
    pickupBurst: pickupBurst
  };
}

function syncPieces(st) {
  // Step 3 reads st.pieces (sandbag, sluice, seawall, mill).
  // An empty list leaves the bay unchanged.
  if (!st.pieces || !st.pieces.length) return;
}

function buildTerrain() {
  const g = gridGeometry(TERRAIN.x0, TERRAIN.x1, TERRAIN.z0, TERRAIN.z1, TERRAIN.segX, TERRAIN.segZ);
  const count = g.xz.length / 2;
  const colors = new Float32Array(count * 3);
  colors.fill(1);
  g.geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, vertexColors: true });
  mat.customProgramCacheKey = function () { return 'tk-terrain-3'; };
  mat.onBeforeCompile = function (shader) {
    shader.uniforms.uWater = { value: 4 };
    shader.vertexShader = 'varying vec3 vTkP;\nvarying vec3 vTkN;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvTkP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTkN = normalize(mat3(modelMatrix) * normal);'
    );
    shader.fragmentShader = [
      'varying vec3 vTkP;',
      'varying vec3 vTkN;',
      'uniform float uWater;',
      'vec3 tkLin(vec3 c){ return pow(max(c, vec3(0.0)), vec3(2.2)); }',
      'float tkHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
      'float tkNoise(vec2 p){',
      '  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
      '  float a = tkHash(i); float b = tkHash(i + vec2(1.0, 0.0));',
      '  float c = tkHash(i + vec2(0.0, 1.0)); float d = tkHash(i + vec2(1.0, 1.0));',
      '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
      '}',
      ''
    ].join('\n') + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      [
        '{',
        '  float h = vTkP.y;',
        '  float slope = 1.0 - clamp(vTkN.y, 0.0, 1.0);',
        '  float n = tkNoise(vTkP.xz * 0.075);',
        '  float n2 = tkNoise(vTkP.xz * 0.2 + 3.0);',
        '  float wet = smoothstep(uWater + 0.65, uWater - 0.55, h);',
        '  float rock = smoothstep(0.16, 0.48, slope);',
        '  float grass = smoothstep(10.6, 12.3, h) * (1.0 - rock) * (1.0 - wet * 0.75);',
        '  vec3 sand = tkLin(mix(vec3(0.93, 0.78, 0.52), vec3(0.82, 0.64, 0.40), n));',
        '  vec3 wetSand = tkLin(mix(vec3(0.62, 0.50, 0.34), vec3(0.42, 0.34, 0.26), smoothstep(0.3, 3.0, uWater - h)));',
        '  vec3 rockC = tkLin(mix(vec3(0.72, 0.66, 0.58), vec3(0.42, 0.40, 0.38), n2));',
        '  rockC = mix(rockC, tkLin(vec3(0.58, 0.60, 0.48)), smoothstep(0.5, 0.2, slope) * n * 0.4);',
        '  vec3 grassC = tkLin(mix(vec3(0.40, 0.60, 0.26), vec3(0.58, 0.74, 0.32), n));',
        '  grassC = mix(grassC, tkLin(vec3(0.30, 0.48, 0.20)), smoothstep(0.62, 0.95, n2) * 0.65);',
        '  vec3 alb = mix(sand, wetSand, wet * (1.0 - rock));',
        '  alb = mix(alb, rockC, rock);',
        '  alb = mix(alb, grassC, clamp(grass, 0.0, 1.0));',
        '  alb *= mix(0.94, 1.06, n);',
        '#ifdef USE_COLOR',
        '  alb = mix(alb, vColor, 0.86);',
        '#endif',
        '  diffuseColor.rgb = alb;',
        '}'
      ].join('\n')
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      [
        'float tkSlope = 1.0 - clamp(vTkN.y, 0.0, 1.0);',
        'float tkWet = smoothstep(uWater + 0.65, uWater - 0.55, vTkP.y);',
        'float tkRock = smoothstep(0.16, 0.48, tkSlope);',
        'float tkGrass = smoothstep(10.6, 12.3, vTkP.y) * (1.0 - tkRock);',
        'float roughnessFactor = mix(0.94, 0.58, tkWet * (1.0 - tkRock));',
        'roughnessFactor = mix(roughnessFactor, 0.86, tkRock);',
        'roughnessFactor = mix(roughnessFactor, 0.98, clamp(tkGrass, 0.0, 1.0));'
      ].join('\n')
    );
    mat.userData.shader = shader;
  };
  const mesh = new THREE.Mesh(g.geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return {
    mesh, geo: g.geo, xz: g.xz, mat,
    sand: new Float32Array(count),
    depth: new Float32Array(count)
  };
}

function buildCoast(waterMat) {
  const seabed = new THREE.Mesh(
    new THREE.PlaneGeometry(980, 980),
    new THREE.MeshStandardMaterial({ color: 0x1c4c6c, roughness: 1, metalness: 0 })
  );
  seabed.rotation.x = -Math.PI / 2;
  seabed.position.set(90, -1.4, 110);
  seabed.receiveShadow = true;
  const seaGeo = new THREE.PlaneGeometry(640, 260, 24, 12);
  seaGeo.rotateX(-Math.PI / 2);
  const count = seaGeo.attributes.position.count;
  seaGeo.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(count).fill(7), 1));
  seaGeo.setAttribute('aVel', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  const sea = new THREE.Mesh(seaGeo, waterMat);
  sea.position.set(90, 4, 350);
  sea.receiveShadow = true;
  sea.renderOrder = 1;
  sea.frustumCulled = false;
  return { seabed, sea };
}

function buildWater() {
  const g = gridGeometry(WATER.x0, WATER.x1, WATER.z0, WATER.z1, WATER.segX, WATER.segZ);
  const count = g.xz.length / 2;
  g.geo.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(count), 1));
  g.geo.setAttribute('aVel', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.16,
    metalness: 0.02,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    envMapIntensity: 0
  });
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -1;
  mat.polygonOffsetUnits = -2;
  mat.customProgramCacheKey = function () { return 'tk-water-gfx2'; };
  mat.onBeforeCompile = function (shader) {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uSunDir = { value: new THREE.Vector3(0.2, 0.8, 0.3) };
    shader.uniforms.uSunColor = { value: new THREE.Color(0xfff1d4) };
    shader.uniforms.uSunAmt = { value: 1 };
    shader.uniforms.uMoonDir = { value: new THREE.Vector3(-0.2, 0.7, 0.2) };
    shader.uniforms.uMoonColor = { value: new THREE.Color(0xd7e6ff) };
    shader.uniforms.uMoonAmt = { value: 0 };
    shader.uniforms.uCamXZ = { value: new THREE.Vector2(40, 140) };
    shader.uniforms.uHorizon = { value: new THREE.Color(0xc5d8e6) };
    shader.uniforms.uZenith = { value: new THREE.Color(0x7eb6e8) };
    shader.uniforms.uBoat = { value: new THREE.Vector2(40, 70) };
    shader.uniforms.uBoatDir = { value: new THREE.Vector2(0, -1) };
    shader.uniforms.uBoatSpeed = { value: 0 };
    shader.uniforms.uStarAmt = { value: 0 };
    shader.uniforms.uStarColor = { value: new THREE.Color(0xc5d4f2) };
    shader.uniforms.uLampPos = { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] };
    shader.uniforms.uLampAmt = { value: new THREE.Vector3() };
    shader.uniforms.uShallow = { value: new THREE.Vector3(0.28, 0.78, 0.74) };
    shader.uniforms.uDeep = { value: new THREE.Vector3(0.05, 0.16, 0.36) };
    shader.uniforms.uDeepNight = { value: new THREE.Vector3(0.12, 0.24, 0.42) };
    shader.uniforms.uFoam = { value: 1 };
    shader.uniforms.uRipple = { value: gfxState.tier === 'low' ? 0 : 1 };
    shader.uniforms.uWakeGold = { value: 0 };
    shader.vertexShader = [
      'attribute float aDepth;',
      'attribute vec2 aVel;',
      'varying float vDepth;',
      'varying vec2 vVel;',
      'varying float vSwell;',
      'varying vec3 vSwellN;',
      'varying vec3 vWPos;',
      'uniform float uTime;',
      ''
    ].join('\n') + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      [
        '#include <begin_vertex>',
        'float tkAmp = smoothstep(0.05, 1.4, aDepth) * 0.14;',
        'vec3 tkWorldP = (modelMatrix * vec4(position, 1.0)).xyz;',
        'vec2 tkP = tkWorldP.xz;',
        'float tkW1 = sin(dot(tkP, vec2(0.155, 0.06)) + uTime * 1.15);',
        'float tkW2 = sin(dot(tkP, vec2(-0.075, 0.16)) - uTime * 0.92);',
        'float tkW3 = sin(dot(tkP, vec2(0.12, -0.09)) + uTime * 1.5);',
        'float tkSwell = tkAmp * (0.52 * tkW1 + 0.31 * tkW2 + 0.17 * tkW3);',
        'transformed.y += tkSwell;',
        'float tkC1 = cos(dot(tkP, vec2(0.155, 0.06)) + uTime * 1.15);',
        'float tkC2 = cos(dot(tkP, vec2(-0.075, 0.16)) - uTime * 0.92);',
        'float tkC3 = cos(dot(tkP, vec2(0.12, -0.09)) + uTime * 1.5);',
        'vec2 tkD = tkAmp * vec2(',
        '  0.52 * 0.155 * tkC1 + 0.31 * -0.075 * tkC2 + 0.17 * 0.12 * tkC3,',
        '  0.52 * 0.06 * tkC1 + 0.31 * 0.16 * tkC2 + 0.17 * -0.09 * tkC3);',
        'vSwellN = normalMatrix * vec3(-tkD.x, 0.0, -tkD.y);',
        'vSwell = tkSwell;',
        'vDepth = aDepth;',
        'vVel = aVel;'
      ].join('\n')
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    shader.fragmentShader = [
      'varying float vDepth;',
      'varying vec2 vVel;',
      'varying float vSwell;',
      'varying vec3 vSwellN;',
      'varying vec3 vWPos;',
      'uniform float uTime;',
      'uniform vec3 uSunDir;',
      'uniform vec3 uSunColor;',
      'uniform float uSunAmt;',
      'uniform vec3 uMoonDir;',
      'uniform vec3 uMoonColor;',
      'uniform float uMoonAmt;',
      'uniform vec2 uCamXZ;',
      'uniform vec3 uHorizon;',
      'uniform vec3 uZenith;',
      'uniform vec2 uBoat;',
      'uniform vec2 uBoatDir;',
      'uniform float uBoatSpeed;',
      'uniform float uStarAmt;',
      'uniform vec3 uStarColor;',
      'uniform vec3 uLampPos[3];',
      'uniform vec3 uLampAmt;',
      'uniform vec3 uShallow;',
      'uniform vec3 uDeep;',
      'uniform vec3 uDeepNight;',
      'uniform float uFoam;',
      'uniform float uRipple;',
      'uniform float uWakeGold;',
      'vec3 tkLin(vec3 c){ return pow(max(c, vec3(0.0)), vec3(2.2)); }',
      ''
    ].join('\n') + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      [
        '#include <normal_fragment_begin>',
        '{',
        '  vec3 tkN = normal + vSwellN * 3.2;',
        '  float tkFade = (1.0 - smoothstep(22.0, 78.0, distance(vWPos.xz, uCamXZ))) * uRipple;',
        '  if (tkFade > 0.001) {',
        '    vec2 tkP = vWPos.xz;',
        '    float tkT = uTime;',
        '    float tkW1 = dot(tkP, vec2(1.65, 0.85)) + tkT * 2.35;',
        '    float tkW2 = dot(tkP, vec2(-1.15, 1.55)) - tkT * 1.75;',
        '    float tkW3 = dot(tkP, vec2(0.72, -1.85)) + tkT * 2.9;',
        '    float tkAmp = tkFade * 0.22;',
        '    vec2 tkD = tkAmp * vec2(',
        '      0.50 * 1.65 * cos(tkW1) + 0.32 * -1.15 * cos(tkW2) + 0.22 * 0.72 * cos(tkW3),',
        '      0.50 * 0.85 * cos(tkW1) + 0.32 * 1.55 * cos(tkW2) + 0.22 * -1.85 * cos(tkW3));',
        '    tkN += vec3(-tkD.x, 0.0, -tkD.y);',
        '  }',
        '  normal = normalize(tkN);',
        '}'
      ].join('\n')
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      [
        'vec2 tkB = vWPos.xz - uBoat;',
        'float tkAlong = dot(tkB, uBoatDir);',
        'float tkAcross = abs(tkB.x * uBoatDir.y - tkB.y * uBoatDir.x);',
        'if (tkAlong > -1.85 && tkAlong < 2.85 && tkAcross < 0.62) discard;',
        'if (vDepth < 0.03) discard;',
        'vec3 shallow = tkLin(uShallow);',
        'vec3 deepCol = tkLin(mix(uDeep, uDeepNight, uStarAmt));',
        'vec3 sandCol = tkLin(vec3(0.76, 0.64, 0.40));',
        'float dK = smoothstep(0.15, 3.2, vDepth);',
        'vec3 alb = mix(shallow, deepCol, dK);',
        'alb = mix(alb, sandCol, smoothstep(1.05, 0.08, vDepth) * 0.38);',
        'diffuseColor.rgb = alb;',
        'diffuseColor.a = mix(0.42, 0.9, smoothstep(0.08, 2.2, vDepth));'
      ].join('\n')
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      [
        '{',
        '  vec3 viewDir = normalize(vViewPosition);',
        '  float ndv = clamp(dot(normalize(normal), viewDir), 0.0, 1.0);',
        '  float fres = pow(1.0 - ndv, 3.4);',
        '  vec3 refl = mix(uHorizon, uZenith, fres);',
        '  outgoingLight = mix(outgoingLight, refl, fres * 0.26);',
        '  vec3 sunVS = normalize(mat3(viewMatrix) * normalize(uSunDir));',
        '  float tkNdL = clamp(dot(normalize(normal), sunVS), 0.0, 1.0);',
        '  outgoingLight += diffuseColor.rgb * (1.0 - tkNdL) * 0.17 * uSunAmt;',
        '  float sunNd = clamp(dot(reflect(-sunVS, normalize(normal)), viewDir), 0.0, 1.0);',
        '  float spec = pow(sunNd, 220.0);',
        '  outgoingLight += uSunColor * spec * 0.36 * uSunAmt;',
        '  if (uRipple > 0.5) {',
        '    float tkSpark = pow(sunNd, 720.0);',
        '    float tkBr = fract(sin(dot(floor(vWPos.xz * 3.5), vec2(127.1, 311.7))) * 43758.5453);',
        '    tkBr = smoothstep(0.35, 0.82, tkBr);',
        '    float tkNear = 1.0 - smoothstep(18.0, 70.0, distance(vWPos.xz, uCamXZ));',
        '    outgoingLight += uSunColor * tkSpark * tkBr * 0.85 * tkNear * uSunAmt;',
        '  }',
        '  vec3 moonVS = normalize(mat3(viewMatrix) * normalize(uMoonDir));',
        '  float mspec = pow(clamp(dot(reflect(-moonVS, normalize(normal)), viewDir), 0.0, 1.0), 56.0);',
        '  outgoingLight += uMoonColor * mspec * uMoonAmt * 0.5;',
        '  outgoingLight += uStarColor * uStarAmt * (0.085 + 0.05 * ndv);',
        '  float ld0 = distance(vWPos, uLampPos[0]);',
        '  float ld1 = distance(vWPos, uLampPos[1]);',
        '  float ld2 = distance(vWPos, uLampPos[2]);',
        '  vec3 tkWarm = vec3(1.0, 0.62, 0.32);',
        '  outgoingLight += tkWarm * uLampAmt.x * exp(-ld0 * ld0 / 30.0) * 0.62;',
        '  outgoingLight += tkWarm * uLampAmt.y * exp(-ld1 * ld1 / 52.0) * 0.5;',
        '  outgoingLight += tkWarm * uLampAmt.z * exp(-ld2 * ld2 / 90.0) * 0.42;',
        '  vec2 mdir = uMoonDir.xz;',
        '  float ml = length(mdir);',
        '  if (ml > 0.001 && uMoonAmt > 0.02) {',
        '    mdir /= ml;',
        '    vec2 rel = vWPos.xz - uCamXZ;',
        '    float along = dot(rel, mdir);',
        '    float acrossM = abs(rel.x * mdir.y - rel.y * mdir.x);',
        '    float lane = smoothstep(2.6, 0.12, acrossM) * smoothstep(-4.0, 8.0, along) * smoothstep(90.0, 16.0, along);',
        '    float glint = 0.55 + 0.45 * sin(along * 1.6 - uTime * 2.1);',
        '    glint *= 0.7 + 0.3 * sin(vWPos.x * 2.8 + uTime * 3.2);',
        '    outgoingLight += uMoonColor * lane * glint * uMoonAmt * 0.28;',
        '  }',
        '  float edge = 0.55 + 0.12 * sin(vWPos.x * 0.85 + vWPos.z * 0.4 - uTime * 2.1);',
        '  float foam = smoothstep(edge, 0.0, vDepth);',
        '  foam = max(foam, smoothstep(0.11, 0.17, vSwell) * smoothstep(0.5, 1.4, vDepth) * mix(0.12, 0.24, uStarAmt));',
        '  float streak = 0.0;',
        '  float sp = length(vVel);',
        '  if (sp > 0.08) {',
        '    vec2 dir = vVel / sp;',
        '    float across = vWPos.x * dir.y - vWPos.z * dir.x;',
        '    float along = dot(vWPos.xz, dir);',
        '    float flow = along - uTime * (0.9 + sp * 0.28);',
        '    float lanes = sin(across * 2.15);',
        '    float dash = sin(flow * 1.25);',
        '    streak = smoothstep(0.72, 0.98, lanes) * smoothstep(0.28, 0.88, dash);',
        '    streak *= smoothstep(0.12, 1.15, sp) * smoothstep(0.18, 0.7, vDepth) * mix(0.42, 0.82, uStarAmt);',
        '  }',
        '  float wake = 0.0;',
        '  if (uBoatSpeed > 0.35) {',
        '    vec2 bp = vWPos.xz - uBoat;',
        '    float a = dot(bp, uBoatDir);',
        '    float c = abs(bp.x * uBoatDir.y - bp.y * uBoatDir.x);',
        '    float reach = mix(8.0, 22.0, smoothstep(0.6, 14.0, uBoatSpeed));',
        '    float wk = 1.0 + uWakeGold * 0.7;',
        '    if (a < -0.15 && a > -reach) {',
        '      float widen = (0.16 + (-a) * 0.19) * wk;',
        '      float band = abs(c - widen);',
        '      wake = smoothstep(0.28 * wk, 0.0, band);',
        '      wake *= smoothstep(0.0, -0.55, a) * smoothstep(-reach, -reach + 3.2, a);',
        '      float keel = smoothstep(0.55, 0.0, c) * smoothstep(-0.15, -1.1, a) * smoothstep(-reach, -reach * 0.45, a);',
        '      wake = max(wake, keel * 0.85);',
        '      wake *= smoothstep(0.35, 2.2, uBoatSpeed);',
        '    }',
        '  }',
        '  float white = clamp((foam * mix(0.92, 1.16, uStarAmt) + streak * mix(0.8, 1.2, uStarAmt)) * uFoam + wake, 0.0, 1.0);',
        '  vec3 foamCol = mix(vec3(0.88, 0.94, 0.98), vec3(0.97, 0.98, 1.0), uStarAmt);',
        '  foamCol = mix(foamCol, vec3(1.0, 0.78, 0.22), uWakeGold * smoothstep(0.05, 0.5, wake));',
        '  outgoingLight = mix(outgoingLight, foamCol, white);',
        '  float tkFar = smoothstep(42.0, 128.0, distance(vWPos.xz, uCamXZ));',
        '  outgoingLight = mix(outgoingLight, uHorizon, tkFar * 0.2 * (1.0 - white));',
        '  diffuseColor.a = mix(diffuseColor.a, min(0.94, diffuseColor.a + 0.28), white);',
        '  diffuseColor.a = mix(diffuseColor.a, 0.9, fres * 0.4);',
        '}',
        '#include <opaque_fragment>'
      ].join('\n')
    );
    mat.userData.shader = shader;
  };
  const mesh = new THREE.Mesh(g.geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, geo: g.geo, xz: g.xz, mat };
}

function gridGeometry(x0, x1, z0, z1, segX, segZ) {
  const vx = segX + 1;
  const vz = segZ + 1;
  const pos = new Float32Array(vx * vz * 3);
  const xz = new Float32Array(vx * vz * 2);
  const idx = new Uint32Array(segX * segZ * 6);
  for (let iz = 0; iz < vz; iz++) {
    const z = z0 + (iz / segZ) * (z1 - z0);
    for (let ix = 0; ix < vx; ix++) {
      const x = x0 + (ix / segX) * (x1 - x0);
      const i = iz * vx + ix;
      pos[i * 3] = x;
      pos[i * 3 + 1] = 0;
      pos[i * 3 + 2] = z;
      xz[i * 2] = x;
      xz[i * 2 + 1] = z;
    }
  }
  let k = 0;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * vx + ix;
      idx[k++] = a;
      idx[k++] = a + vx;
      idx[k++] = a + 1;
      idx[k++] = a + 1;
      idx[k++] = a + vx;
      idx[k++] = a + vx + 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  ensureUp(geo);
  return { geo, xz };
}

function ensureUp(geo) {
  const n = geo.attributes.normal;
  if (!n) return;
  let s = 0;
  const step = Math.max(1, (n.count / 24) | 0);
  for (let i = 0; i < n.count; i += step) s += n.getY(i);
  if (s < 0) {
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
    geo.index.needsUpdate = true;
    geo.computeVertexNormals();
  }
}

function sculpt(h, x, z) {
  const n1 = noise(x * 0.042, z * 0.042);
  const n2 = noise(x * 0.15 + 8.2, z * 0.15);
  const grain = (noise(x * 0.52, z * 0.52) - 0.5) * 0.06;
  let y = h + grain;
  if (h > 11.3) y += (n1 - 0.5) * 0.5;
  else if (h > 5.4 && h < 10.6) y += (n1 - 0.5) * 0.38 + (n2 - 0.5) * 0.14;
  else if (h < 4.2) y += (n2 - 0.5) * 0.1;
  return y;
}

function noise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hash(x0, y0);
  const b = hash(x0 + 1, y0);
  const c = hash(x0, y0 + 1);
  const d = hash(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function hash(ix, iy) {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function std(color, roughness, extra) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness, metalness: 0 }, extra || {}));
}

function solid(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function sitGeo(geo) {
  geo.computeBoundingBox();
  const dy = -geo.boundingBox.min.y;
  if (Math.abs(dy) > 1e-5) geo.translate(0, dy, 0);
  return geo;
}

// Drop a group's mesh bottom onto local y = 0. Sprites and lights are ignored
// so a glow card cannot drag the prop into the air.
function sitOnGround(group) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  let any = false;
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
    any = true;
  });
  if (!any || !isFinite(box.min.y)) return group;
  const dy = -box.min.y;
  if (Math.abs(dy) < 1e-4) return group;
  const s = Math.abs(group.scale.y) || 1;
  for (let i = 0; i < group.children.length; i++) group.children[i].position.y += dy / s;
  if (group.userData.lampY != null) group.userData.lampY += dy / s;
  return group;
}

// Keep this identical to tkSwell in the water vertex shader.
function swellAt(x, z, time, depth) {
  const amp = smoothstep(0.05, 1.4, depth) * 0.14;
  const w1 = Math.sin(x * 0.155 + z * 0.06 + time * 1.15);
  const w2 = Math.sin(x * -0.075 + z * 0.16 - time * 0.92);
  const w3 = Math.sin(x * 0.12 - z * 0.09 + time * 1.5);
  return amp * (0.52 * w1 + 0.31 * w2 + 0.17 * w3);
}

function makeFoam() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.1, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94, depthWrite: false, toneMapped: false })
  );
  ring.rotation.x = Math.PI / 2;
  ring.scale.set(1.72, 3.35, 1);
  ring.renderOrder = 4;
  const soft = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.2, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0xf7fbff, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false })
  );
  soft.rotation.x = Math.PI / 2;
  soft.scale.set(2.05, 3.85, 1);
  soft.renderOrder = 4;
  g.add(ring, soft);
  return g;
}

function makePost(height) {
  const g = new THREE.Group();
  const h = Math.max(1.2, height);
  const shaft = solid(new THREE.CylinderGeometry(0.38, 0.52, h, 8), std(0x8d8880, 0.88));
  shaft.position.y = h / 2;
  const cap = solid(new THREE.BoxGeometry(1.25, 0.26, 1.25), std(0x6a6560, 0.8));
  cap.position.y = h + 0.08;
  const lamp = solid(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshStandardMaterial({
    color: 0xfff1c9, emissive: 0xffb15a, emissiveIntensity: 0.8
  }));
  lamp.position.y = h + 0.36;
  g.add(shaft, cap, lamp);
  return g;
}

function makeBoom(length) {
  const g = new THREE.Group();
  const log = solid(new THREE.CylinderGeometry(0.18, 0.18, length, 8), std(0x6b4328, 0.62));
  log.rotation.z = Math.PI / 2;
  log.position.x = length / 2;
  g.add(log);
  const iron = std(0x3c4148, 0.35);
  const n = Math.max(5, Math.round(length / 1.25));
  for (let i = 0; i < n; i++) {
    const link = solid(new THREE.TorusGeometry(0.32, 0.055, 6, 12), iron);
    link.rotation.y = Math.PI / 2;
    link.position.set((i + 0.5) * (length / n), 0.42, 0);
    g.add(link);
  }
  return g;
}

function makeCrank(radius) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(1.2, radius - 0.28), radius, 48),
    new THREE.MeshBasicMaterial({
      color: 0x9dffce, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, toneMapped: false
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 3;
  const buoy = new THREE.Group();
  const body = solid(new THREE.CylinderGeometry(0.42, 0.5, 1.15, 8), std(0xf6f1e8, 0.48));
  body.position.y = 0.45;
  const band = solid(new THREE.CylinderGeometry(0.5, 0.5, 0.2, 8), std(0xe2b23a, 0.4));
  band.position.y = 0.72;
  const lamp = solid(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshStandardMaterial({
    color: 0xfff2c4, emissive: 0xffc56a, emissiveIntensity: 1.5, roughness: 0.3
  }));
  lamp.position.y = 1.2;
  buoy.add(body, band, lamp);
  g.add(ring, buoy);
  g.userData.ring = ring;
  g.userData.buoy = buoy;
  return g;
}

function makeVault() {
  const g = new THREE.Group();
  const chest = solid(new THREE.BoxGeometry(1.15, 0.72, 0.78), new THREE.MeshStandardMaterial({
    color: 0xf0c14a, emissive: 0xffc56a, emissiveIntensity: 0.9, roughness: 0.32
  }));
  const lid = solid(new THREE.BoxGeometry(1.2, 0.22, 0.82), new THREE.MeshStandardMaterial({
    color: 0xffe7a8, emissive: 0xffd56a, emissiveIntensity: 0.55, roughness: 0.38
  }));
  lid.position.y = 0.44;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.62, 7.2, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe08a, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, toneMapped: false
    })
  );
  beam.position.y = 3.6;
  beam.renderOrder = 3;
  g.add(chest, lid, beam);
  return g;
}

function makeDots() {
  const g = new THREE.Group();
  const geo = new THREE.CircleGeometry(0.48, 18);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffe7a8,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    depthTest: false,
    toneMapped: false
  });
  const discs = [];
  for (let i = 0; i < 48; i++) {
    const disc = new THREE.Mesh(geo, mat);
    disc.visible = false;
    disc.renderOrder = 4;
    disc.frustumCulled = false;
    g.add(disc);
    discs.push(disc);
  }
  g.userData.discs = discs;
  g.userData.mat = mat;
  return g;
}

function makeBar(color) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 0.14, 0.12),
    new THREE.MeshBasicMaterial({ color, toneMapped: false, depthWrite: false })
  );
  mesh.renderOrder = 5;
  return mesh;
}

function tintEcho(boat) {
  boat.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const m = o.material.clone();
    m.vertexColors = false;
    m.color.set(0xf0c14a);
    m.emissive.set(0xffb020);
    m.emissiveIntensity = 0.72;
    m.roughness = 0.38;
    o.material = m;
    if (o === boat.userData.hull) boat.userData.hullMat = m;
  });
}

function tintGun(boat) {
  if (boat.userData.hullMat) {
    boat.userData.hullMat.color.set(0x2c2422);
    boat.userData.hullMat.vertexColors = false;
    boat.userData.hullMat.emissive.set(0x8a2018);
    boat.userData.hullMat.emissiveIntensity = 0.16;
    boat.userData.hullMat.roughness = 0.72;
  }
  const sail = boat.userData.sail;
  if (sail && sail.material) {
    sail.material.emissive.set(0x8a1c16);
    sail.material.emissiveIntensity = 0.55;
  }
}

function attachGunArmor(boat) {
  const kit = new THREE.Group();
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x6f7f90, metalness: 0.88, roughness: 0.4
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xff7a2a, emissive: 0xff7a2a, emissiveIntensity: 1.1, roughness: 0.35, metalness: 0.2
  });
  const plates = [];
  const sideGeo = new THREE.BoxGeometry(0.08, 0.42, 1.35);
  [[1.18, 0.2], [1.18, -0.65], [-1.18, 0.2], [-1.18, -0.65]].forEach((spot) => {
    const p = solid(sideGeo, plateMat.clone());
    p.position.set(spot[0], 0.38, spot[1]);
    kit.add(p);
    plates.push(p);
  });
  const bow = solid(new THREE.BoxGeometry(0.9, 0.36, 0.1), plateMat.clone());
  bow.position.set(0, 0.4, 1.42);
  kit.add(bow);
  plates.push(bow);
  const core = solid(new THREE.BoxGeometry(0.12, 0.28, 1.1), coreMat);
  core.position.set(1.14, 0.38, 0.1);
  core.visible = false;
  kit.add(core);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.14, 6, 20),
    new THREE.MeshStandardMaterial({
      color: 0x9ed2ff, transparent: true, opacity: 0.82,
      metalness: 0.7, roughness: 0.35, emissive: 0x4a9fd8, emissiveIntensity: 0.35
    })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.22;
  kit.add(ring);
  kit.visible = false;
  boat.add(kit);
  boat.userData.armorKit = { group: kit, plates: plates, core: core, ring: ring };
}

function syncGunArmor(mesh, gun, time) {
  const kit = mesh && mesh.userData.armorKit;
  if (!kit) return;
  const show = !!(gun && gun.armored && gun.alive);
  kit.group.visible = show;
  if (!show) return;
  const cracked = !!(gun.cracked);
  const split = cracked ? 0.22 : 0;
  kit.plates.forEach((p) => {
    if (!p.userData.base) {
      p.userData.base = { x: p.position.x, z: p.position.z, rx: p.rotation.x, rz: p.rotation.z };
    }
    const b = p.userData.base;
    const side = b.x > 0.5 ? 1 : b.x < -0.5 ? -1 : 0;
    if (side) {
      p.rotation.z = cracked ? side * split : b.rz;
      p.position.x = side * (1.18 + (cracked ? 0.08 : 0));
      p.position.z = b.z;
    } else {
      p.rotation.x = cracked ? -split * 0.45 : b.rx;
      p.position.z = b.z + (cracked ? 0.06 : 0);
    }
  });
  kit.core.visible = cracked;
  const ringMat = kit.ring.material;
  if (cracked) {
    const pulse = 0.72 + Math.sin(time * 6) * 0.18;
    ringMat.color.setHex(0xff9b3d);
    ringMat.emissive.setHex(0xff6a1a);
    ringMat.emissiveIntensity = pulse;
    ringMat.opacity = 0.55 + pulse * 0.25;
  } else {
    ringMat.color.setHex(0x9ed2ff);
    ringMat.emissive.setHex(0x4a9fd8);
    ringMat.emissiveIntensity = 0.35;
    ringMat.opacity = 0.82;
  }
}

function makeBeaconMesh() {
  const g = new THREE.Group();
  const stone = std(0x8d93a0, 0.9);
  const iron = std(0x2a2e34, 0.42, { metalness: 0.62 });
  const base = solid(new THREE.CylinderGeometry(1.35, 1.7, 0.72, 6), stone);
  base.position.y = 0.36;
  const drum = solid(new THREE.CylinderGeometry(0.72, 0.95, 1.45, 6), stone);
  drum.position.y = 1.35;
  g.add(base, drum);
  for (let i = 0; i < 4; i++) {
    const post = solid(new THREE.BoxGeometry(0.12, 2.35, 0.12), iron);
    const a = i * Math.PI / 2 + Math.PI / 4;
    post.position.set(Math.cos(a) * 0.55, 2.55, Math.sin(a) * 0.55);
    g.add(post);
  }
  const cap = solid(new THREE.BoxGeometry(0.95, 0.16, 0.95), iron);
  cap.position.y = 3.78;
  const lantern = solid(new THREE.BoxGeometry(0.62, 0.62, 0.62), new THREE.MeshStandardMaterial({
    color: 0xff6a3a,
    emissive: 0xff3a22,
    emissiveIntensity: 1.25,
    roughness: 0.32
  }));
  lantern.position.y = 4.2;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(255, 150, 70),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.8
  }));
  halo.position.y = 4.25;
  halo.scale.set(3.2, 3.2, 1);
  const waterHalo = new THREE.Mesh(
    new THREE.RingGeometry(1.45, 2.15, 18),
    new THREE.MeshBasicMaterial({
      color: 0xff6a3a, transparent: true, opacity: 0.32, depthWrite: false,
      side: THREE.DoubleSide, toneMapped: false
    })
  );
  waterHalo.rotation.x = -Math.PI / 2;
  waterHalo.position.y = 0.08;
  const pulse = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1.02, 28),
    new THREE.MeshBasicMaterial({
      color: 0xff3048, transparent: true, opacity: 0, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false
    })
  );
  pulse.rotation.x = -Math.PI / 2;
  pulse.position.y = 0.14;
  pulse.visible = false;
  pulse.renderOrder = 4;
  const foam = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.16, 6, 14),
    new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
  );
  foam.rotation.x = Math.PI / 2;
  foam.position.y = 0.12;
  foam.visible = false;
  const debris = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const chip = solid(new THREE.BoxGeometry(0.48, 0.12, 0.22), std(0x9a6a48, 0.8));
    chip.position.set((i - 1) * 0.72, 0.1, (i - 1) * 0.28);
    chip.rotation.y = i * 0.85;
    debris.add(chip);
  }
  debris.visible = false;
  g.add(cap, lantern, halo, waterHalo, pulse, foam, debris);
  g.userData.lantern = lantern;
  g.userData.halo = halo;
  g.userData.waterHalo = waterHalo;
  g.userData.pulse = pulse;
  g.userData.foam = foam;
  g.userData.debris = debris;
  return g;
}

function makeRamBursts() {
  const group = new THREE.Group();
  const bits = [];
  for (let i = 0; i < 16; i++) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(255, 214, 150),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0
    }));
    spr.visible = false;
    spr.renderOrder = 6;
    spr.frustumCulled = false;
    group.add(spr);
    bits.push(spr);
  }
  return { group: group, bits: bits };
}

function makeSmokeCloud() {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(12.85, 13.5, 40),
    new THREE.MeshBasicMaterial({
      color: 0xd4eaf7, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false, toneMapped: false
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 4;
  group.add(ring);
  const tex = glowTexture(220, 236, 248);
  const puffs = [];
  const specs = [
    { ang: 0, rad: 0, y: 2.3, size: 17.5, alpha: 0.62, spin: 0.12 },
    { ang: 0.3, rad: 4.8, y: 2.0, size: 14.5, alpha: 0.52, spin: 0.18 },
    { ang: 1.9, rad: 5.2, y: 2.5, size: 15.0, alpha: 0.5, spin: -0.15 },
    { ang: 3.6, rad: 4.6, y: 1.8, size: 14.0, alpha: 0.48, spin: 0.21 },
    { ang: 5.1, rad: 5.0, y: 2.2, size: 14.2, alpha: 0.5, spin: -0.17 }
  ];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthWrite: false, opacity: sp.alpha
    }));
    sprite.renderOrder = 6;
    group.add(sprite);
    puffs.push({ sprite: sprite, baseAng: sp.ang, rad: sp.rad, y: sp.y, size: sp.size, alpha: sp.alpha, spin: sp.spin });
  }
  group.visible = false;
  return { group: group, ring: ring, puffs: puffs };
}

function makeHeistKit(def, st, seat) {
  const group = new THREE.Group();
  const len = Math.max(2, def.gate.x1 - def.gate.x0);
  const boom = makeBoom(len);
  boom.position.set(def.gate.x0, st.L + 1.25, def.gate.z);
  const towers = [def.gate.x0, def.gate.x1].map((x) => {
    const base = seat(x, def.gate.z);
    const post = makePost(Math.max(3.2, st.L + 2.5 - base));
    post.position.set(x, base, def.gate.z);
    post.userData.groundKind = 'fort';
    return post;
  });
  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(len, 0.08, 0.55),
    new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false })
  );
  glow.position.set((def.gate.x0 + def.gate.x1) / 2, st.L + 0.16, def.gate.z);
  glow.renderOrder = 3;
  const gate = new THREE.Group();
  gate.add(boom, glow);
  towers.forEach((p) => gate.add(p));
  group.add(gate);
  const crankDefs = (def.cranks && def.cranks.length) ? def.cranks : [def.crank];
  const cranks = crankDefs.map((c) => makeCrank(c.r || 7.2));
  const crank = cranks[0];
  const vault = makeVault();
  cranks.forEach((cm) => group.add(cm));
  group.add(vault);
  const smokes = [];
  for (let si = 0; si < 6; si++) {
    const sc = makeSmokeCloud();
    group.add(sc.group);
    smokes.push(sc);
  }
  const echoSlots = def.maxEchoes || Math.max(3, (def.tides || 4) - 1);
  const echoes = [];
  for (let i = 0; i < echoSlots; i++) {
    const boat = makeBoat('echo');
    tintEcho(boat);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(255, 228, 140),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 1
    }));
    halo.userData.role = 'halo';
    halo.position.set(0, 3.5, 0);
    halo.scale.set(7.4, 7.4, 7.4);
    boat.add(halo);
    dressEcho(boat);
    const dots = makeDots();
    const bar = makeBar(0xf0d48a);
    const shimmer = makeGoldShimmer();
    boat.visible = false;
    dots.visible = false;
    bar.visible = false;
    group.add(boat, dots, bar, shimmer);
    echoes.push({ group: boat, boat: boat, dots: dots, bar: bar, shimmer: shimmer });
  }
  const guns = [];
  const gunBars = [];
  const patrols = (def.patrols && def.patrols.length) ? def.patrols : [def.patrol];
  patrols.forEach(() => {
    const gun = makeBoat('gun');
    tintGun(gun);
    attachGunArmor(gun);
    gun.scale.multiplyScalar(1.06);
    const wreck = makeGunWreck();
    gun.userData.wreck = wreck;
    const gunBar = makeBar(0xff8d7a);
    group.add(gun, gunBar, wreck.group);
    guns.push(gun);
    gunBars.push(gunBar);
  });
  const balls = [];
  const splashes = [];
  const flashes = [];
  for (let i = 0; i < 32; i++) {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, toneMapped: false })
    );
    const splash = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.07, 6, 14),
      new THREE.MeshBasicMaterial({ color: 0xf7fbff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })
    );
    splash.rotation.x = Math.PI / 2;
    splash.renderOrder = 4;
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(255, 214, 150),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.95
    }));
    flash.scale.set(2.4, 2.4, 2.4);
    flash.renderOrder = 5;
    ball.visible = splash.visible = flash.visible = false;
    group.add(ball, splash, flash);
    balls.push(ball);
    splashes.push(splash);
    flashes.push(flash);
  }
  const beacons = [];
  const beaconBars = [];
  const beaconSrc = def.beacons || [];
  beaconSrc.forEach(() => {
    const mesh = makeBeaconMesh();
    const bar = makeBar(0xffb35a);
    mesh.visible = false;
    bar.visible = false;
    group.add(mesh, bar);
    beacons.push(mesh);
    beaconBars.push(bar);
  });
  const bursts = def.ramUnlocked ? makeRamBursts() : null;
  if (bursts) group.add(bursts.group);
  return {
    group, gate: { boom, glow }, crank, cranks, vault, smokes, echoes, guns, gunBars,
    gun: guns[0], gunBar: gunBars[0], balls, splashes, flashes,
    beacons, beaconBars, bursts
  };
}

function kickCannons(group, shots, who) {
  const cannons = group && group.userData && group.userData.cannons;
  if (!cannons || !cannons.length) return;
  let kickPort = 0;
  let kickStar = 0;
  const list = shots || [];
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (!s || s.who !== who || s.done || s.t > 0.2) continue;
    const k = 1 - s.t / 0.2;
    if (s.side < 0) kickPort = Math.max(kickPort, k);
    else if (s.side > 0) kickStar = Math.max(kickStar, k);
  }
  for (let i = 0; i < cannons.length; i++) {
    const c = cannons[i];
    const k = c.side < 0 ? kickPort : kickStar;
    c.mesh.position.x = c.baseX - c.side * k * 0.18;
    if (c.mesh.material && c.mesh.material.emissive) {
      c.mesh.material.emissive.setHex(k > 0.04 ? 0xffc56a : 0x000000);
      c.mesh.material.emissiveIntensity = k > 0.04 ? 2.2 * k : 0;
    }
    if (c.puff) {
      c.puff.visible = k > 0.04;
      if (c.puff.material) c.puff.material.opacity = Math.min(1, k * 1.15);
      c.puff.scale.setScalar(3.4 + (1 - k) * 2.4);
    }
  }
}

function puffSmoke(group, view, time) {
  let smoke = group.userData.smoke;
  if (!smoke) {
    smoke = new THREE.Group();
    smoke.frustumCulled = false;
    smoke.renderOrder = 20;
    const puffMap = smokeTexture(250, 252, 255);
    const shadeMap = smokeTexture(214, 220, 226);
    for (let i = 0; i < 4; i++) {
      const shade = new THREE.Sprite(new THREE.SpriteMaterial({
        map: shadeMap,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        fog: false,
        toneMapped: false,
        opacity: 0
      }));
      shade.frustumCulled = false;
      shade.renderOrder = 20;
      shade.userData.phase = i * 0.27;
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({
        map: puffMap,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        fog: false,
        toneMapped: false,
        opacity: 0
      }));
      puff.frustumCulled = false;
      puff.renderOrder = 21;
      puff.userData.phase = i * 0.27;
      smoke.add(shade);
      smoke.add(puff);
    }
    group.add(smoke);
    group.userData.smoke = smoke;
  }
  const hp = view ? view.playerHp : 100;
  const max = view ? (view.playerMax || 100) : 100;
  const low = max > 0 && hp / max < 0.35 && !(view && view.playerSink > 0.2);
  smoke.visible = !!low;
  if (!low) return;
  const pairs = gfxState.tier === 'low' ? 2 : 4;
  for (let i = 0; i < 4; i++) {
    const shade = smoke.children[i * 2];
    const puff = smoke.children[i * 2 + 1];
    if (i >= pairs) { shade.visible = false; puff.visible = false; continue; }
    shade.visible = true;
    puff.visible = true;
    const p = (time * 0.42 + shade.userData.phase) % 1;
    const y = 1.7 + p * 3.5;
    const spread = (i - 1.5) * 0.55;
    shade.position.set(0.95 + spread, y - 0.2, -1.65);
    puff.position.set(1.15 + spread * 0.8, y + 0.15, -1.4);
    shade.material.opacity = 0.62 + (1 - p) * 0.28;
    puff.material.opacity = 0.78 + (1 - p) * 0.2;
    shade.scale.setScalar(3.2 + p * 2.6);
    puff.scale.setScalar(2.7 + p * 2.4);
  }
}

function dressEcho(boat) {
  const hull = boat.userData.hull;
  if (hull && hull.geometry) {
    const rim = new THREE.Mesh(hull.geometry, new THREE.MeshBasicMaterial({
      color: 0xfff3c0,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      toneMapped: false
    }));
    rim.scale.set(1.055, 1.03, 1.045);
    rim.userData.role = 'rim';
    rim.renderOrder = 2;
    boat.add(rim);
  }
  const sail = boat.userData.sail;
  if (sail && sail.geometry) {
    const rim = new THREE.Mesh(sail.geometry, new THREE.MeshBasicMaterial({
      color: 0xffe7a0,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      toneMapped: false
    }));
    rim.scale.set(1.08, 1.06, 1.08);
    rim.position.set(0, 0, -0.04);
    rim.userData.role = 'rim';
    rim.renderOrder = 2;
    sail.add(rim);
  }
  const water = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(255, 196, 80),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.58
  }));
  water.userData.role = 'water';
  water.position.set(0, -0.55, 0);
  water.scale.set(9.4, 9.4, 1);
  water.renderOrder = 3;
  boat.add(water);
}

function mergeBoxes(w, h, d, spots, colorFor) {
  const base = new THREE.BoxGeometry(w, h, d);
  const pos = base.attributes.position;
  const nrm = base.attributes.normal;
  const idx = base.index.array;
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  let vert = 0;
  for (let s = 0; s < spots.length; s++) {
    const spot = spots[s];
    const col = colorFor ? colorFor(spot) : null;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i) + spot[0], pos.getY(i) + spot[1], pos.getZ(i) + spot[2]);
      normals.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
      if (col) colors.push(col.r, col.g, col.b);
    }
    for (let i = 0; i < idx.length; i++) indices.push(idx[i] + vert);
    vert += pos.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (colors.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function cabinGeo() {
  const dark = new THREE.Color(0x241c1a);
  const red = new THREE.Color(0xc42822);
  const body = new THREE.BoxGeometry(1.22, 0.58, 1.4);
  body.translate(0, 1.02, -0.95);
  const roof = new THREE.BoxGeometry(1.42, 0.1, 1.62);
  roof.translate(0, 1.36, -0.95);
  return joinGeos([[body, dark], [roof, red]]);
}

function joinGeos(parts) {
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  let vert = 0;
  for (let p = 0; p < parts.length; p++) {
    const geo = parts[p][0];
    const col = parts[p][1];
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    const idx = geo.index.array;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
      colors.push(col.r, col.g, col.b);
    }
    for (let i = 0; i < idx.length; i++) indices.push(idx[i] + vert);
    vert += pos.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function makeBoat(kind) {
  const g = new THREE.Group();
  const hullGeo = buildHull();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0, vertexColors: true });
  const hull = solid(hullGeo, hullMat);
  g.add(hull);
  g.userData.hull = hull;
  g.userData.hullMat = hullMat;
  const deckGeo = new THREE.CircleGeometry(1, 22);
  deckGeo.rotateX(-Math.PI / 2);
  deckGeo.scale(0.78, 1, 2.05);
  deckGeo.translate(0, 0.52, 0.25);
  const deck = solid(deckGeo, std(0xd8b48a, 0.72));
  deck.userData.localY = 0.52;
  g.add(deck);
  g.userData.deck = deck;
  const floorGeo = new THREE.CircleGeometry(1.08, 24);
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.scale(1.2, 1, 2.45);
  floorGeo.translate(0, 0.47, 0.12);
  const floor = solid(floorGeo, std(0xc9a56a, 0.78));
  g.add(floor);
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.07, 6, 28),
    new THREE.MeshStandardMaterial({ color: 0xfffaf4, roughness: 0.28, emissive: 0xfff6ee, emissiveIntensity: 0.72 })
  );
  band.rotation.x = Math.PI / 2;
  band.scale.set(1.28, 2.15, 1);
  band.position.y = 0.31;
  g.add(band);
  g.userData.band = band;
  const portZ = kind === 'gun' ? [1.15, 0.35, -0.4, -1.15] : [1.15, -1.15];
  const portSpots = [];
  portZ.forEach((z) => {
    portSpots.push([1.12, 0.56, z], [-1.12, 0.56, z]);
  });
  const ports = solid(mergeBoxes(0.14, 0.2, 0.32, portSpots), std(0x161311, 0.5));
  g.add(ports);
  if (kind === 'gun') {
    const cabin = solid(cabinGeo(), new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.5, vertexColors: true
    }));
    g.add(cabin);
  }
  const benchMat = std(0xc49664, 0.7);
  [-0.35, 0.85].forEach((z) => {
    const bench = solid(new THREE.BoxGeometry(1.25, 0.08, 0.28), benchMat);
    bench.position.set(0, 0.64, z);
    g.add(bench);
  });
  const cannons = [];
  if (kind === 'gun') {
    const barrelGeo = new THREE.CylinderGeometry(0.055, 0.07, 0.52, 6);
    barrelGeo.rotateZ(Math.PI / 2);
    [[1, 0.15], [-1, 0.15], [1, -0.55], [-1, -0.55]].forEach((spot) => {
      const barrel = solid(barrelGeo, std(0x2c2824, 0.4));
      barrel.position.set(spot[0] * 1.02, 0.7, spot[1]);
      g.add(barrel);
    });
  } else {
    // Fat end outward on both sides, matching the starboard barrels that
    // already read as cannons. Port used to show only the thin muzzle.
    const mat = std(0x2c2824, 0.4);
    [[1, 0.15], [1, -0.55], [-1, 0.15], [-1, -0.55]].forEach((spot) => {
      const sign = spot[0];
      const geo = new THREE.CylinderGeometry(0.055, 0.078, 0.62, 7);
      geo.rotateZ(sign > 0 ? Math.PI / 2 : -Math.PI / 2);
      const barrel = solid(geo, mat.clone());
      const baseX = sign * 1.08;
      barrel.position.set(baseX, 0.7, spot[1]);
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture(255, 214, 150),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        opacity: 0
      }));
      puff.position.set(sign * 0.36, 0, 0);
      puff.scale.set(2.6, 2.6, 2.6);
      puff.visible = false;
      barrel.add(puff);
      g.add(barrel);
      cannons.push({ mesh: barrel, side: sign, baseX: baseX, puff: puff });
    });
  }
  g.userData.cannons = cannons;
  const mast = solid(new THREE.CylinderGeometry(0.055, 0.075, 4.5, 6), std(0x6b4428, 0.7));
  mast.position.set(0, 2.78, -0.15);
  g.add(mast);
  const sailGeo = buildSail();
  paintSail(sailGeo, kind === 'gun' ? 0xe23a32 : 0xffffff, kind === 'gun' ? 0x7a140e : 0x12b3a4);
  const sail = solid(sailGeo, new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.9, metalness: 0, side: THREE.DoubleSide,
    emissive: kind === 'gun' ? 0x5a120e : 0xf3f7f6, emissiveIntensity: kind === 'gun' ? 0.4 : 0.22,
    vertexColors: true
  }));
  sail.position.set(0, 1.15, -0.12);
  g.add(sail);
  g.userData.sail = sail;
  const boom = solid(new THREE.CylinderGeometry(0.035, 0.035, 2.3, 5), std(0x6b4428, 0.66));
  boom.rotation.z = Math.PI / 2;
  boom.position.set(1.05, 1.22, -0.12);
  g.add(boom);
  if (kind !== 'gun') {
    const pennant = makePennant(0x14c4b0);
    pennant.position.set(0.06, 4.88, -0.15);
    g.add(pennant);
    g.userData.flag = pennant;
  }
  const rudder = solid(new THREE.BoxGeometry(0.06, 0.62, 0.32), std(0x5c3a22, 0.68));
  rudder.position.set(0, -0.18, -2.55);
  rudder.rotation.x = 0.15;
  g.add(rudder);
  const bowPost = solid(new THREE.CylinderGeometry(0.04, 0.05, 0.78, 6), std(0x4a3428, 0.7));
  bowPost.position.set(0, 0.5, 2.55);
  g.add(bowPost);
  const bowMat = new THREE.MeshStandardMaterial({
    color: 0xffe2b8, emissive: 0xffb15a, emissiveIntensity: 1.3, roughness: 0.32
  });
  const bowLamp = solid(new THREE.BoxGeometry(0.24, 0.3, 0.24), bowMat);
  bowLamp.position.set(0, 0.98, 2.55);
  g.add(bowLamp);
  const bowCap = solid(new THREE.ConeGeometry(0.18, 0.16, 4), std(0x33302c, 0.6));
  bowCap.position.set(0, 1.2, 2.55);
  bowCap.rotation.y = Math.PI / 4;
  g.add(bowCap);
  const bowLight = new THREE.PointLight(0xffb36b, 0.35, 18, 2);
  bowLight.position.set(0, 1.0, 2.4);
  g.add(bowLight);
  const bowGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(255, 186, 110),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.18
  }));
  bowGlow.position.copy(bowLight.position);
  bowGlow.scale.set(2.6, 2.6, 2.6);
  g.add(bowGlow);
  g.userData.lamps = [{
    light: bowLight, glow: bowGlow, mats: [bowMat],
    lo: 0.28, hi: 9.5, glowLo: 0.12, glowHi: 0.95, emiLo: 0.18, emiHi: 2.6,
    slot: 0
  }];
  const cargo = new THREE.Group();
  const cargoBoxes = [];
  const spots = [
    [-0.32, 0.36, -0.2],
    [0.32, 0.36, -0.2],
    [-0.32, 0.36, 0.38],
    [0.32, 0.36, 0.38],
    [-0.32, 0.36, 0.96],
    [0.32, 0.36, 0.96],
    [0, 0.7, 0.1],
    [0, 0.7, 0.68]
  ];
  for (let i = 0; i < 16; i++) {
    const base = spots[i % 8];
    const layer = (i / 8) | 0;
    const box = solid(new THREE.BoxGeometry(0.4, 0.3, 0.4), std(0xb5814a, 0.78));
    box.position.set(base[0], base[1] + 0.32 + layer * 0.32, base[2]);
    box.visible = false;
    cargo.add(box);
    cargoBoxes.push(box);
  }
  g.add(cargo);
  g.userData.cargoBoxes = cargoBoxes;
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  g.scale.setScalar(BOAT_SCALE);
  g.rotation.order = 'XYZ';
  return g;
}

function buildHull() {
  const slices = 22;
  const seg = 14;
  const length = 6.7;
  const wood = new THREE.Color(0x9a5b32);
  const wet = new THREE.Color(0x6a3d22);
  const stripe = new THREE.Color(0xfff8f0);
  const positions = [];
  const colors = [];
  function beam(t) {
    const stern = Math.sin(Math.min(1, t * 4.4) * Math.PI * 0.5);
    const bow = Math.pow(Math.sin(Math.min(1, (1 - t) * 2.35) * Math.PI * 0.5), 0.9);
    let width = 1.18 * stern * (0.38 + 0.62 * bow);
    if (t > 0.72) {
      const tip = Math.pow((1 - t) / 0.28, 0.85);
      width *= Math.max(0.04, tip);
    }
    return width;
  }
  function keel(t) {
    return 0.1 + 0.58 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 0.85);
  }
  for (let s = 0; s <= slices; s++) {
    const t = s / slices;
    const z = (t - 0.4) * length;
    const bm = beam(t);
    const kd = keel(t);
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const side = Math.cos(u * Math.PI);
      const k = Math.sin(u * Math.PI);
      const x = side * bm * (1 - Math.pow(k, 1.22));
      const y = -kd * Math.pow(k, 1.04);
      const sheer = (1 - k) * (0.06 + 0.14 * Math.pow(Math.abs(t - 0.42) * 2.1, 1.3));
      // Lift only the topsides. k = 1 is the keel and stays in the water.
      const rise = 0.66 * Math.pow(1 - k, 0.55);
      const sternUp = (k < 0.32 && t < 0.2) ? (1 - k / 0.32) * (1 - t / 0.2) * 0.2 : 0;
      const yy = y + sheer + rise + sternUp;
      positions.push(x, yy, z);
      let col = yy < 0.18 ? wet : wood;
      if (yy > 0.2 && yy < 0.42) col = stripe;
      colors.push(col.r, col.g, col.b);
    }
  }
  const row = seg + 1;
  const idx = [];
  for (let s = 0; s < slices; s++) {
    for (let i = 0; i < seg; i++) {
      const a = s * row + i;
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildSail() {
  const geo = new THREE.PlaneGeometry(2.45, 3.15, 10, 12);
  geo.translate(1.22, 1.15, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = x / 2.45;
    const v = (y + 0.4) / 3.2;
    const pinch = 1 - 0.34 * Math.max(0, v - 0.12);
    pos.setX(i, x * pinch);
    pos.setZ(i, Math.sin(Math.max(0, u) * Math.PI) * 0.38 * (0.35 + 0.65 * v));
  }
  geo.computeVertexNormals();
  return geo;
}

function paintSail(geo, baseHex, bandHex) {
  const pos = geo.attributes.position;
  const base = new THREE.Color(baseHex);
  const band = new THREE.Color(bandHex);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const col = (y > 1.45 && y < 1.88) ? band : base;
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

function makePennant(color) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0.13, 0,
    0, -0.13, 0,
    0.42, 0, 0.02
  ], 3));
  geo.setIndex([0, 1, 2]);
  geo.computeVertexNormals();
  return solid(geo, std(color, 0.55, { side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.28 }));
}

function makeGunWreck() {
  const group = new THREE.Group();
  // Gun hull beam is the deck width (2 * 1.18) after BOAT_SCALE and the gun 1.06.
  const beam = 2 * 1.18 * BOAT_SCALE * 1.06;
  const length = beam * 0.8;
  const tan = std(0xf2d2a6, 0.62);
  const edge = std(0x3e2918, 0.82);
  const planks = [];
  for (let i = 0; i < 3; i++) {
    const wrap = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.BoxGeometry(length + 0.16, 0.04, 0.54), edge);
    rim.position.y = 0;
    rim.castShadow = false;
    rim.receiveShadow = false;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(length, 0.055, 0.36), tan);
    plank.position.y = 0.042;
    plank.castShadow = false;
    plank.receiveShadow = false;
    wrap.add(rim, plank);
    group.add(wrap);
    planks.push(wrap);
  }
  const foam = new THREE.Mesh(
    new THREE.CircleGeometry(1.55, 18),
    new THREE.MeshBasicMaterial({
      color: 0xf7fbff, transparent: true, opacity: 0.7,
      depthWrite: false, toneMapped: false, side: THREE.DoubleSide
    })
  );
  foam.rotation.x = -Math.PI / 2;
  foam.renderOrder = 4;
  group.add(foam);
  group.visible = false;
  return { group: group, planks: planks, foam: foam };
}

function makeGoldShimmer() {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(255, 210, 90),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0
  }));
  sprite.scale.set(6.2, 6.2, 1);
  sprite.renderOrder = 4;
  sprite.frustumCulled = false;
  sprite.visible = false;
  sprite.userData.age = 0;
  return sprite;
}

function makeDock(st, harbor, groundY) {
  const group = new THREE.Group();
  group.userData.dock = true;
  const wood = std(0x8d5a34, 0.74);
  const dark = std(0x5e3c24, 0.78);
  // West shore, south of the sail-out. Matches the dock box in sail.js.
  const x0 = harbor.x - 22;
  const x1 = harbor.x - 15;
  const z = harbor.z + 3.6;
  const sample = groundY || ((x, zz) => heightOf(st, x, zz));
  const landH = sample(x0, z);
  const deckY = Math.max(9.55, Math.min(landH + 0.05, 11.1));
  const length = x1 - x0;
  const planks = 8;
  const width = 2.2;
  for (let i = 0; i < planks; i++) {
    const oz = (i - (planks - 1) / 2) * (width / planks);
    const plank = solid(new THREE.BoxGeometry(length, 0.12, (width / planks) * 0.82), i % 2 ? wood : std(0x9a6840, 0.72));
    plank.position.set((x0 + x1) / 2, deckY, z + oz);
    group.add(plank);
  }
  for (let x = x0 + 0.3; x <= x1 + 0.05; x += 2.15) {
    for (const s of [-0.82, 0.82]) {
      const gh = Math.min(sample(x, z + s), deckY - 0.4);
      const h = Math.max(0.4, deckY - gh);
      const piling = solid(new THREE.CylinderGeometry(0.11, 0.16, h, 8), dark);
      piling.position.set(x, gh + h / 2, z + s);
      group.add(piling);
      const collar = solid(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 8), std(0x6a5038, 0.8));
      collar.position.set(x, deckY - 0.08, z + s);
      group.add(collar);
    }
  }
  const posts = [[x0 + 0.15, -1.05], [x0 + 0.15, 1.05], [x1 - 0.15, -1.05], [x1 - 0.15, 1.05]];
  posts.forEach((p) => {
    const post = solid(new THREE.CylinderGeometry(0.1, 0.12, 1.35, 8), dark);
    post.position.set(p[0], deckY + 0.62, z + p[1]);
    group.add(post);
    const cap = solid(new THREE.SphereGeometry(0.13, 8, 6), std(0xf2efe8, 0.5));
    cap.position.set(p[0], deckY + 1.32, z + p[1]);
    group.add(cap);
  });
  [-1.05, 1.05].forEach((s) => {
    const span = (x1 - 0.15) - (x0 + 0.15);
    const rail = solid(new THREE.CylinderGeometry(0.035, 0.035, span, 6), std(0x6a5038, 0.85));
    rail.rotation.z = Math.PI / 2;
    rail.position.set((x0 + x1) / 2, deckY + 0.95, z + s);
    group.add(rail);
    const rail2 = rail.clone();
    rail2.position.y = deckY + 0.48;
    group.add(rail2);
  });
  const crate = std(0xb5814a, 0.8);
  const c1 = solid(new THREE.BoxGeometry(0.7, 0.55, 0.7), crate);
  c1.position.set(x0 + 1.3, deckY + 0.34, z - 0.25);
  c1.rotation.y = 0.2;
  const c2 = solid(new THREE.BoxGeometry(0.5, 0.42, 0.5), std(0xc49258, 0.78));
  c2.position.set(x0 + 1.85, deckY + 0.28, z + 0.35);
  group.add(c1, c2);
  const barrel = solid(new THREE.CylinderGeometry(0.28, 0.28, 0.62, 8), std(0x7a4a2c, 0.7));
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(x0 + 2.5, deckY + 0.32, z + 0.15);
  group.add(barrel);
  const rope = solid(new THREE.TorusGeometry(0.28, 0.045, 6, 12), std(0x6a5038, 0.9));
  rope.rotation.x = Math.PI / 2;
  rope.position.set(x0 + 1.15, deckY + 0.1, z + 0.55);
  group.add(rope);
  const lampPost = solid(new THREE.CylinderGeometry(0.06, 0.07, 1.7, 6), dark);
  lampPost.position.set(x1 - 0.35, deckY + 0.85, z);
  group.add(lampPost);
  const lamp = solid(new THREE.BoxGeometry(0.32, 0.4, 0.32), new THREE.MeshStandardMaterial({
    color: 0xffe2b8, emissive: 0xffb15a, emissiveIntensity: 1.4, roughness: 0.35
  }));
  lamp.position.set(x1 - 0.35, deckY + 1.75, z);
  group.add(lamp);
  const cap = solid(new THREE.ConeGeometry(0.26, 0.22, 4), std(0x33302c, 0.6));
  cap.position.set(x1 - 0.35, deckY + 2.05, z);
  cap.rotation.y = Math.PI / 4;
  group.add(cap);
  const light = new THREE.PointLight(0xffb36b, 0.5, 26, 2);
  light.position.set(x1 - 0.35, deckY + 1.7, z);
  group.add(light);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(255, 186, 110),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.12
  }));
  glow.position.copy(light.position);
  glow.scale.set(4.6, 4.6, 4.6);
  group.add(glow);
  const shorePost = solid(new THREE.CylinderGeometry(0.055, 0.065, 1.45, 6), dark);
  shorePost.position.set(x0 + 0.55, deckY + 0.72, z + 0.15);
  group.add(shorePost);
  const shoreLamp = solid(new THREE.BoxGeometry(0.26, 0.32, 0.26), new THREE.MeshStandardMaterial({
    color: 0xffe2b8, emissive: 0xffb15a, emissiveIntensity: 1.1, roughness: 0.35
  }));
  shoreLamp.position.set(x0 + 0.55, deckY + 1.52, z + 0.15);
  group.add(shoreLamp);
  const shoreCap = solid(new THREE.ConeGeometry(0.2, 0.16, 4), std(0x33302c, 0.6));
  shoreCap.position.set(x0 + 0.55, deckY + 1.76, z + 0.15);
  shoreCap.rotation.y = Math.PI / 4;
  group.add(shoreCap);
  const shoreLight = new THREE.PointLight(0xffb36b, 0.35, 16, 2);
  shoreLight.position.set(x0 + 0.55, deckY + 1.5, z + 0.15);
  group.add(shoreLight);
  group.userData.lamps = [{
    light, glow, mats: [lamp.material],
    lo: 0.45, hi: 22, glowLo: 0.14, glowHi: 1, emiLo: 0.14, emiHi: 2.9,
    slot: 1
  }, {
    light: shoreLight, glow: null, mats: [shoreLamp.material],
    lo: 0.2, hi: 10, glowLo: 0, glowHi: 0, emiLo: 0.1, emiHi: 2.2,
    slot: -1
  }];
  return { group, midX: (x0 + x1) / 2, z, deckY };
}

function makeLighthouse() {
  const g = new THREE.Group();
  const white = std(0xf4f1ea, 0.72);
  const red = std(0xc43832, 0.62);
  const stone = std(0x8e8982, 0.9);
  const base = solid(new THREE.CylinderGeometry(1.55, 1.85, 0.7, 10), stone);
  base.position.y = 0.35;
  g.add(base);
  let y = 0.7;
  const bands = [white, red, white, red, white, red, white];
  bands.forEach((mat) => {
    const h = 0.78;
    const rTop = 1.22 - (y / 8.2) * 0.38;
    const rBot = 1.22 - ((y - h) / 8.2) * 0.38;
    const band = solid(new THREE.CylinderGeometry(Math.max(0.7, rTop), Math.max(0.75, rBot), h, 12), mat);
    band.position.y = y + h / 2;
    g.add(band);
    y += h;
  });
  const gallery = solid(new THREE.CylinderGeometry(1.05, 1.05, 0.14, 12), white);
  gallery.position.y = y;
  g.add(gallery);
  const rail = solid(new THREE.TorusGeometry(0.92, 0.035, 6, 16), std(0x2c3338, 0.5));
  rail.rotation.x = Math.PI / 2;
  rail.position.y = y + 0.32;
  g.add(rail);
  const glass = solid(new THREE.CylinderGeometry(0.58, 0.66, 0.95, 8), new THREE.MeshStandardMaterial({
    color: 0xfff0d2, emissive: 0xffc27a, emissiveIntensity: 0.85, roughness: 0.18, transparent: true, opacity: 0.72
  }));
  glass.position.y = y + 0.62;
  g.add(glass);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff6df }));
  bulb.position.y = y + 0.62;
  g.add(bulb);
  const lampY = y + 0.62;
  const lamp = new THREE.PointLight(0xffc58a, 1.4, 48, 2);
  lamp.position.y = lampY;
  g.add(lamp);
  g.userData.lampY = lampY;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(255, 214, 150),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.16
  }));
  glow.position.y = y + 0.7;
  glow.scale.set(9.2, 9.2, 9.2);
  g.add(glow);
  g.userData.lamps = [{
    light: lamp, glow, mats: [glass.material],
    lo: 1.2, hi: 38, glowLo: 0.18, glowHi: 1, emiLo: 0.24, emiHi: 3.2,
    slot: 2, beacon: true
  }];
  const roof = solid(new THREE.ConeGeometry(0.78, 0.72, 8), red);
  roof.position.y = y + 1.28;
  g.add(roof);
  const door = solid(new THREE.BoxGeometry(0.42, 0.78, 0.08), std(0x4a3428, 0.7));
  door.position.set(0, 1.15, 1.28);
  g.add(door);
  return sitOnGround(g);
}

function makeCottage() {
  const g = new THREE.Group();
  const wall = std(0xf3e6d0, 0.88);
  const roofM = std(0xc44138, 0.68);
  const body = solid(new THREE.BoxGeometry(3.6, 2.15, 2.75), wall);
  body.position.y = 1.2;
  g.add(body);
  const found = solid(new THREE.BoxGeometry(3.85, 0.28, 3.0), std(0x8d8880, 0.92));
  found.position.y = 0.1;
  g.add(found);
  const left = solid(new THREE.BoxGeometry(2.45, 0.16, 3.15), roofM);
  left.position.set(-0.82, 2.55, 0);
  left.rotation.z = 0.46;
  const right = solid(new THREE.BoxGeometry(2.45, 0.16, 3.15), roofM);
  right.position.set(0.82, 2.55, 0);
  right.rotation.z = -0.46;
  g.add(left, right);
  const ridge = solid(new THREE.BoxGeometry(0.18, 0.12, 3.2), std(0x8d2e2a, 0.6));
  ridge.position.y = 3.02;
  g.add(ridge);
  const chimney = solid(new THREE.BoxGeometry(0.38, 0.85, 0.38), std(0x7d746c, 0.85));
  chimney.position.set(1.05, 3.05, -0.55);
  g.add(chimney);
  const door = solid(new THREE.BoxGeometry(0.62, 1.15, 0.08), std(0x6b3d28, 0.75));
  door.position.set(-0.45, 0.78, 1.4);
  g.add(door);
  const glass = new THREE.MeshStandardMaterial({
    color: 0xffe6bf, emissive: 0xffb15e, emissiveIntensity: 0.7, roughness: 0.25
  });
  const win = solid(new THREE.BoxGeometry(0.55, 0.48, 0.06), glass);
  win.position.set(0.7, 1.25, 1.4);
  g.add(win);
  const win2 = solid(new THREE.BoxGeometry(0.46, 0.4, 0.06), glass);
  win2.position.set(-1.15, 1.3, 0.2);
  win2.rotation.y = Math.PI / 2;
  g.add(win2);
  const warm = new THREE.PointLight(0xffb36b, 0.4, 9, 2);
  warm.position.set(0.3, 1.4, 0.4);
  g.add(warm);
  const winGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(255, 186, 120),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.1
  }));
  winGlow.position.set(0.7, 1.25, 1.55);
  winGlow.scale.set(1.6, 1.3, 1);
  g.add(winGlow);
  g.userData.lamps = [{
    light: warm, glow: winGlow, mats: [glass],
    lo: 0.25, hi: 7.5, glowLo: 0.06, glowHi: 0.85, emiLo: 0.06, emiHi: 2.2
  }];
  return sitOnGround(g);
}

function makeStaff() {
  const g = new THREE.Group();
  const white = std(0xf7f4ee, 0.55);
  const red = std(0xd0453c, 0.55);
  for (let i = 0; i < 11; i++) {
    const band = solid(new THREE.CylinderGeometry(0.075, 0.085, 0.68, 8), i % 2 ? red : white);
    band.position.y = 0.15 + i * 0.68 + 0.34;
    g.add(band);
  }
  const foot = solid(new THREE.CylinderGeometry(0.28, 0.34, 0.16, 8), std(0x5c534c, 0.8));
  foot.position.y = 0.08;
  g.add(foot);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({
    color: 0xfff2c9, emissive: 0xffc56a, emissiveIntensity: 0.8, roughness: 0.35
  }));
  marker.position.y = 1;
  g.add(marker);
  g.userData.marker = marker;
  return sitOnGround(g);
}

function makeRing() {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.15, 0.07, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0xe7fff8, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })
  );
  ring.rotation.x = Math.PI / 2;
  ring.renderOrder = 3;
  return ring;
}

function makeGull() {
  const g = new THREE.Group();
  const white = std(0xf7f6f3, 0.55);
  const tip = std(0xd5dbe2, 0.5);
  const body = solid(new THREE.SphereGeometry(0.28, 8, 6), white);
  body.scale.set(1.7, 0.72, 0.82);
  const head = solid(new THREE.SphereGeometry(0.13, 8, 6), white);
  head.position.set(0.42, 0.1, 0);
  const beak = solid(new THREE.ConeGeometry(0.045, 0.22, 5), std(0xf0a04a, 0.45));
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.64, 0.08, 0);
  const wingL = new THREE.Group();
  const wingR = new THREE.Group();
  const wl = solid(wingShape(1), white);
  const wr = solid(wingShape(-1), white);
  const tl = solid(new THREE.BoxGeometry(0.28, 0.04, 0.16), tip);
  tl.position.set(1.05, 0, 0);
  const tr = solid(new THREE.BoxGeometry(0.28, 0.04, 0.16), tip);
  tr.position.set(-1.05, 0, 0);
  wingL.add(wl, tl);
  wingR.add(wr, tr);
  wingL.position.y = 0.05;
  wingR.position.y = 0.05;
  const tail = solid(new THREE.BoxGeometry(0.28, 0.04, 0.16), white);
  tail.position.set(-0.48, 0.02, 0);
  g.add(body, head, beak, wingL, wingR, tail);
  g.userData.wings = [wingL, wingR];
  g.scale.setScalar(1.65);
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return g;
}

function wingShape(sign) {
  const geo = new THREE.BoxGeometry(1.05, 0.05, 0.34);
  geo.translate(sign * 0.55, 0, 0);
  return geo;
}

function treeParts(variant) {
  const wind = variant === 1 ? 0.46 : variant === 2 ? -0.3 : 0.12;
  const trunk = new THREE.CylinderGeometry(0.08, 0.2, 1.5, 8);
  trunk.translate(0, 0.75, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    if (y > 0.35) tp.setX(i, tp.getX(i) + wind * (y - 0.35) * 0.22);
  }
  trunk.computeVertexNormals();
  const layers = variant === 2
    ? [[1.2, 0.9, 1.2, 0.18], [0.95, 0.8, 1.8, 0.32], [0.66, 0.72, 2.4, 0.42], [0.38, 0.6, 2.95, 0.5]]
    : variant === 1
      ? [[1.28, 0.78, 1.08, 0.16], [1.05, 0.7, 1.62, 0.3], [0.78, 0.64, 2.15, 0.42], [0.46, 0.56, 2.68, 0.52]]
      : [[1.02, 1.12, 1.22, 0.1], [0.8, 0.98, 1.98, 0.2], [0.55, 0.82, 2.68, 0.3], [0.3, 0.66, 3.28, 0.38]];
  const parts = layers.map((L) => {
    const c = new THREE.ConeGeometry(L[0], L[1], 8);
    c.translate(wind * L[3], L[2], 0);
    return c;
  });
  if (variant === 1) {
    const puff = new THREE.SphereGeometry(0.5, 8, 6);
    puff.scale(1.4, 0.58, 1.05);
    puff.translate(wind * 0.85, 1.55, 0.1);
    parts.push(puff);
    const puff2 = new THREE.SphereGeometry(0.34, 8, 6);
    puff2.scale(1.15, 0.7, 0.95);
    puff2.translate(wind * 0.45, 2.35, -0.06);
    parts.push(puff2);
  } else if (variant === 2) {
    const tuft = new THREE.SphereGeometry(0.28, 7, 5);
    tuft.scale(1.3, 0.65, 1);
    tuft.translate(wind * 0.2, 3.15, 0.05);
    parts.push(tuft);
  }
  return { trunk: sitGeo(trunk), leaf: mergeParts(parts) };
}

function instancedTrees(list) {
  const group = new THREE.Group();
  const buckets = [[], [], []];
  list.forEach((t) => {
    const v = Math.min(2, Math.floor((t.variant || 0) * 3));
    buckets[v].push(t);
  });
  const pals = [new THREE.Color(0x2d6b3c), new THREE.Color(0x3e8a46), new THREE.Color(0x567a38)];
  const dummy = new THREE.Object3D();
  buckets.forEach((bucket, v) => {
    if (!bucket.length) return;
    const parts = treeParts(v);
    const trunks = new THREE.InstancedMesh(parts.trunk, std(0x6a4630, 0.86), bucket.length);
    const leaves = new THREE.InstancedMesh(parts.leaf, std(0xffffff, 0.88), bucket.length);
    bucket.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      leaves.setMatrixAt(i, dummy.matrix);
      const tint = pals[v].clone();
      tint.offsetHSL(0, 0, ((i % 5) - 2) * 0.018);
      leaves.setColorAt(i, tint);
    });
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    trunks.castShadow = leaves.castShadow = true;
    trunks.receiveShadow = leaves.receiveShadow = true;
    trunks.userData.groundKind = 'tree';
    trunks.userData.spots = true;
    group.add(trunks, leaves);
  });
  return group;
}

function shrubGeo() {
  const parts = [];
  [[0, 0.34, 0, 0.42, 1.2], [0.3, 0.26, 0.08, 0.3, 1.05], [-0.24, 0.24, -0.06, 0.28, 0.95], [0.06, 0.46, -0.14, 0.22, 0.9]].forEach((p) => {
    const s = new THREE.SphereGeometry(p[3], 7, 5);
    s.scale(p[4], 0.75, 0.95);
    s.translate(p[0], p[1], p[2]);
    parts.push(s);
  });
  return sitGeo(mergeParts(parts));
}

function instancedShrubs(list) {
  const geo = shrubGeo();
  const mesh = new THREE.InstancedMesh(geo, std(0x3f7d40, 0.92), list.length);
  const dummy = new THREE.Object3D();
  list.forEach((t, i) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, new THREE.Color(0.86 + (i % 3) * 0.05, 1, 0.9));
  });
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.groundKind = 'shrub';
  mesh.userData.spots = true;
  return mesh;
}

function cragGeo(seed) {
  const geo = new THREE.IcosahedronGeometry(0.62, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n = noise(x * 2.6 + seed, z * 2.6 + seed * 1.3);
    const n2 = noise(y * 3.2 + seed * 2.0, x * 1.6 + 4);
    x *= 0.9 + n * 0.38;
    z *= 0.86 + n2 * 0.34;
    y = y * (0.48 + n * 0.28);
    if (y < -0.06) y = -0.02;
    else if (y > 0.02 && y < 0.16 && n > 0.66) y = 0.15;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return sitGeo(geo);
}

function instancedRocks(list, tint) {
  const group = new THREE.Group();
  const buckets = [[], []];
  list.forEach((t, i) => buckets[i % 2].push(t));
  const dummy = new THREE.Object3D();
  buckets.forEach((bucket, v) => {
    if (!bucket.length) return;
    const mesh = new THREE.InstancedMesh(cragGeo(v * 13 + 1.5), std(0x8a8680, 0.92), bucket.length);
    bucket.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.sx, t.sy, t.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const col = new THREE.Color(0.84 + (i % 4) * 0.04, 0.86, 0.82);
      if (tint) col.multiply(new THREE.Color(tint[0], tint[1], tint[2]));
      mesh.setColorAt(i, col);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.groundKind = 'rock';
    mesh.userData.spots = true;
    group.add(mesh);
  });
  return group;
}

function tintHex(hex, tint) {
  const c = new THREE.Color(hex);
  if (tint) c.multiply(new THREE.Color(tint[0], tint[1], tint[2]));
  return c.getHex();
}

function makeSeaStack(spec, tint) {
  const g = new THREE.Group();
  const sx = spec.sx || 1;
  const sz = spec.sz || sx;
  const sy = spec.sy || 4;
  const tiers = [
    { h: sy * 0.4, r: 1, y: 0, hex: 0x7c7872, lean: 0 },
    { h: sy * 0.32, r: 0.7, y: sy * 0.34, hex: 0x8e8982, lean: 0.14 },
    { h: sy * 0.22, r: 0.46, y: sy * 0.62, hex: 0x66705a, lean: -0.06 }
  ];
  tiers.forEach((t, i) => {
    const geo = new THREE.CylinderGeometry(t.r * 0.76, t.r, 1, 9, 3);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const yy = pos.getY(k);
      const n = noise(pos.getX(k) * 1.8 + i * 5, pos.getZ(k) * 1.8 + yy * 2);
      pos.setX(k, pos.getX(k) * (1 + (n - 0.5) * 0.28));
      pos.setZ(k, pos.getZ(k) * (1 + (0.5 - n) * 0.24));
      if (yy < -0.5) pos.setY(k, -0.5);
    }
    geo.computeVertexNormals();
    const mesh = solid(geo, std(tintHex(t.hex, tint), 0.93));
    mesh.scale.set(sx, t.h, sz);
    mesh.position.set(t.lean * sx, t.y + t.h * 0.5, (i - 1) * 0.06 * sz);
    mesh.rotation.y = i * 0.7;
    g.add(mesh);
  });
  return g;
}

function makeBuoy(red) {
  const g = new THREE.Group();
  const body = solid(new THREE.SphereGeometry(0.4, 12, 9), std(red ? 0xd24b3a : 0x248a4e, 0.4));
  body.scale.set(1.05, 0.8, 1.05);
  body.position.y = 0.04;
  const stripe = solid(new THREE.CylinderGeometry(0.43, 0.43, 0.09, 12), std(0xf6f3ec, 0.38));
  stripe.position.y = 0.1;
  const neck = solid(new THREE.CylinderGeometry(0.06, 0.09, 0.32, 7), std(0x2c3338, 0.55));
  neck.position.y = 0.4;
  const lamp = solid(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({
    color: 0xfff1d2, emissive: 0xffc56a, emissiveIntensity: 0.2, roughness: 0.35
  }));
  lamp.position.y = 0.6;
  g.add(body, stripe, neck, lamp);
  g.userData.lamp = lamp;
  return g;
}

function makePort(radius) {
  const g = new THREE.Group();
  const buoys = [];
  const count = 6;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    const buoy = makeBuoy(i % 2 === 0);
    buoy.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    buoy.userData.phase = i * 1.17;
    g.add(buoy);
    buoys.push(buoy);
  }
  const rope = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.032, 6, 72),
    new THREE.MeshStandardMaterial({ color: 0x6a5038, roughness: 0.9, metalness: 0, emissive: 0x000000, emissiveIntensity: 0 })
  );
  rope.rotation.x = Math.PI / 2;
  rope.castShadow = true;
  g.add(rope);
  const disc = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(0.2, radius - 0.2), radius + 0.2, 72),
    new THREE.MeshBasicMaterial({
      color: 0xb7e6d4, transparent: true, opacity: 0.18,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false
    })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.renderOrder = 3;
  g.add(disc);
  g.userData.port = true;
  g.userData.radius = radius;
  g.userData.buoys = buoys;
  g.userData.rope = rope;
  g.userData.disc = disc;
  return g;
}

function mergeParts(geos) {
  let vc = 0;
  let ic = 0;
  geos.forEach((g) => {
    g.computeVertexNormals();
    vc += g.attributes.position.count;
    ic += g.index.count;
  });
  const pos = new Float32Array(vc * 3);
  const nrm = new Float32Array(vc * 3);
  const idx = new Uint32Array(ic);
  let vo = 0;
  let io = 0;
  geos.forEach((g) => {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos[(vo + i) * 3] = p.getX(i);
      pos[(vo + i) * 3 + 1] = p.getY(i);
      pos[(vo + i) * 3 + 2] = p.getZ(i);
      nrm[(vo + i) * 3] = n.getX(i);
      nrm[(vo + i) * 3 + 1] = n.getY(i);
      nrm[(vo + i) * 3 + 2] = n.getZ(i);
    }
    for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo;
    vo += p.count;
    io += g.index.count;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  return geo;
}

function harborBounds(level) {
  let minC = 99, maxC = -1, minR = 99, maxR = -1, n = 0;
  const C = level.bed.length ? Math.round(Math.sqrt(level.bed.length)) : 20;
  // Harbor lives on the level grids, which match TKCore's C.
  const cols = (level && level.cols) || 20;
  for (let i = 0; i < level.harbor.length; i++) {
    if (!level.harbor[i]) continue;
    const c = i % cols;
    const r = (i / cols) | 0;
    if (c < minC) minC = c;
    if (c > maxC) maxC = c;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    n++;
  }
  if (!n) return { x: 40, z: 30, minC: 8, maxC: 11, minR: 5, maxR: 9 };
  const DX = 4;
  return {
    x: ((minC + maxC) / 2 + 0.5) * DX,
    z: ((minR + maxR) / 2 + 0.5) * DX,
    minC, maxC, minR, maxR
  };
}

function findStaffSpot(st, harbor) {
  let best = { x: harbor.x + 12, z: harbor.z + 28, y: 5 };
  let score = 1e9;
  for (let r = 13; r <= 18; r++) {
    for (let c = 12; c <= 14; c++) {
      const x = (c + 0.25) * 4;
      const z = (r + 0.5) * 4;
      const y = heightOf(st, x, z);
      if (y < 3.2 || y > 8.2) continue;
      const s = Math.abs(y - 5.2) + Math.abs(x - (harbor.x + 10)) * 0.05;
      if (s < score) {
        score = s;
        best = { x, z, y };
      }
    }
  }
  return best;
}

function heightOf(st, x, z) {
  return slopeAt.height(st, x, z);
}

function clearOf(x, z, avoid, rad) {
  for (let i = 0; i < avoid.length; i++) {
    const p = avoid[i];
    const rr = Math.max(rad, p.r || rad);
    const dx = p.x - x;
    const dz = p.z - z;
    if (dx * dx + dz * dz < rr * rr) return false;
  }
  return true;
}

function slopeAt(st, x, z) {
  // Filled in by patching height reads through a shared sampler set from createView.
  const h = slopeAt.height(st, x, z);
  const hx = slopeAt.height(st, x + 1.6, z);
  const hz = slopeAt.height(st, x, z + 1.6);
  return Math.max(Math.abs(hx - h), Math.abs(hz - h)) / 1.6;
}

function buildSky() {
  const geo = new THREE.SphereGeometry(860, 40, 28);
  const colors = new Float32Array(geo.attributes.position.count * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(40, 10, 50);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  const sky = {
    mesh,
    geo,
    horizon: new THREE.Color(0xf0d2b4),
    zenith: new THREE.Color(0x7eb6e8)
  };
  return sky;
}

const SKY_DAY_Z = new THREE.Color(0x8ec8f4);
const SKY_DAY_H = new THREE.Color(0xd5ebf6);
const SKY_GOLD_Z = new THREE.Color(0x6d92c4);
const SKY_GOLD_H = new THREE.Color(0xf0a05a);
const SKY_SET_Z = new THREE.Color(0x3a4e86);
const SKY_SET_H = new THREE.Color(0xe36b3c);
const SKY_NIGHT_Z = new THREE.Color(0x10182e);
const SKY_NIGHT_H = new THREE.Color(0x1c3050);
const SKY_AFTER_H = new THREE.Color(0xc45a48);
const _zenith = new THREE.Color();
const _horizon = new THREE.Color();
const _below = new THREE.Color();
const _tmp = new THREE.Color();
const _sunGlow = new THREE.Color(0xfff1c2);
const _moonGlow = new THREE.Color(0xe7eeff);
const SKY_GOLD_EXTRA_H = new THREE.Color(0xff7a32);
const SKY_GOLD_EXTRA_Z = new THREE.Color(0x6e84ae);
const SKY_DUSK_Z = new THREE.Color(0x2c3f6e);
const SKY_DUSK_H = new THREE.Color(0xe08a62);
const SKY_OVER_Z = new THREE.Color(0x8e99a3);
const SKY_OVER_H = new THREE.Color(0xb7c0c6);
const SKY_SUNSET_H = new THREE.Color(0xff8c3a);
const SKY_SUNSET_Z = new THREE.Color(0xffe0b0);
const DUSK_HEMI = new THREE.Color(0x9aafd4);
const DUSK_GROUND = new THREE.Color(0x6e5648);
const OVER_SUN = new THREE.Color(0xc5ccd2);
const OVER_GROUND = new THREE.Color(0x8a9298);
const _moonZen = new THREE.Color(0x355888);
const _goldHot = new THREE.Color(0xff7a32);
const _seaBelow = new THREE.Color(0x7ea4b8);
const _sunDir = new THREE.Vector3();
const _moonDir = new THREE.Vector3();

function paintSky(sky, sunPos, moonPos, sunAlt, moonAlt) {
  const pos = sky.geo.attributes.position;
  const col = sky.geo.attributes.color;
  const day = smoothstep(0.08, 0.72, sunAlt);
  const gold = smoothstep(0.55, 0.08, sunAlt) * smoothstep(-0.05, 0.22, sunAlt);
  const setting = smoothstep(0.18, -0.02, sunAlt) * smoothstep(-0.28, -0.02, sunAlt);
  const night = smoothstep(0.12, -0.16, sunAlt);
  _zenith.copy(SKY_DAY_Z).lerp(SKY_GOLD_Z, gold).lerp(SKY_SET_Z, setting).lerp(SKY_NIGHT_Z, night);
  if (night > 0.2) _zenith.lerp(_moonZen, clamp01(moonAlt) * night * 0.35);
  _horizon.copy(SKY_DAY_H).lerp(SKY_GOLD_H, Math.max(gold, setting * 0.85));
  _horizon.lerp(SKY_SET_H, setting * 0.65);
  _horizon.lerp(SKY_AFTER_H, smoothstep(0.05, -0.18, sunAlt) * 0.55);
  _horizon.lerp(SKY_NIGHT_H, night);
  _below.copy(_horizon).lerp(night > 0.5 ? SKY_NIGHT_Z : _seaBelow, 0.35);
  if (sky.mood === 'golden') {
    _horizon.lerp(SKY_GOLD_EXTRA_H, 0.42);
    _zenith.lerp(SKY_GOLD_EXTRA_Z, 0.22);
  } else if (sky.mood === 'dusk') {
    _zenith.lerp(SKY_DUSK_Z, 0.4);
    _horizon.lerp(SKY_DUSK_H, 0.5);
  } else if (sky.mood === 'overcast') {
    _zenith.lerp(SKY_OVER_Z, 0.84);
    _horizon.lerp(SKY_OVER_H, 0.86);
    _below.lerp(SKY_OVER_H, 0.45);
  }
  const dayVis = smoothstep(-0.12, 0.18, sunAlt);
  const warm = smoothstep(0.62, 0.06, sunAlt);
  const hour = dayVis * Math.max(warm, smoothstep(0.9, 0.52, sunAlt));
  if (sky.mood !== 'overcast' && hour > 0) {
    const k = sky.mood === 'dusk' ? hour * 0.28 : hour * 0.66;
    _horizon.lerp(SKY_SUNSET_H, k);
    _zenith.lerp(SKY_SUNSET_Z, hour * 0.08);
  }
  sky.horizon.copy(_horizon);
  sky.zenith.copy(_zenith);
  const center = sky.mesh.position;
  _sunDir.copy(sunPos).sub(center).normalize();
  _moonDir.copy(moonPos).sub(center).normalize();
  _sunGlow.set(0xfff1c2).lerp(_goldHot, 1 - day);
  let sunGlowK = (0.22 + clamp01(sunAlt) * 0.45) * smoothstep(-0.2, 0.05, sunAlt);
  if (sky.mood === 'overcast') sunGlowK *= 0.12;
  const moonGlowK = smoothstep(-0.05, 0.4, moonAlt) * (0.12 + night * 0.5);
  for (let i = 0; i < pos.count; i++) {
    const dx = pos.getX(i);
    const dy = pos.getY(i);
    const dz = pos.getZ(i);
    const len = Math.hypot(dx, dy, dz) || 1;
    const elev = dy / len;
    const t = clamp01((elev + 0.02) / 0.72);
    if (elev < 0) _tmp.copy(_below);
    else _tmp.copy(_horizon).lerp(_zenith, Math.pow(t, 0.85));
    const dotS = (dx * _sunDir.x + dy * _sunDir.y + dz * _sunDir.z) / len;
    const dotM = (dx * _moonDir.x + dy * _moonDir.y + dz * _moonDir.z) / len;
    if (dotS > 0) _tmp.lerp(_sunGlow, Math.pow(dotS, 10) * sunGlowK);
    if (dotM > 0) _tmp.lerp(_moonGlow, Math.pow(dotM, 16) * moonGlowK);
    col.setXYZ(i, _tmp.r, _tmp.g, _tmp.b);
  }
  col.needsUpdate = true;
}

function buildStars() {
  const positions = [];
  for (let i = 0; i < 150; i++) {
    const theta = hash(i, 2) * Math.PI * 2;
    const phi = 0.06 + hash(i, 9) * 0.62;
    const r = 620;
    const y = Math.cos(phi) * r;
    const xz = Math.sin(phi) * r * 0.85;
    positions.push(40 + Math.cos(theta) * xz, 40 + y * 0.42, 36 + Math.sin(theta) * xz);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xfff8ea,
    size: 1.35,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false
  });
  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = -1;
  pts.frustumCulled = false;
  return pts;
}

function buildOrb(color, radius, map, glowScale) {
  const g = new THREE.Group();
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 16), new THREE.MeshBasicMaterial({
    color, toneMapped: false, fog: false, depthWrite: false, depthTest: true
  }));
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false
  }));
  sprite.scale.set(glowScale, glowScale, glowScale);
  sprite.renderOrder = 4;
  sphere.renderOrder = 4;
  sphere.frustumCulled = false;
  sprite.frustumCulled = false;
  g.frustumCulled = false;
  g.add(sphere, sprite);
  return g;
}

/* Slider 0 is the eastern rise (left horizon), 0.5 is zenith, 1 is the western set.
   alt is negative below the horizon so tide pull stays weak there and the sky can go to night. */
function celestial(t) {
  const u = clamp01(t);
  const lift = Math.sin(Math.PI * u);
  const across = -Math.cos(Math.PI * u);
  const alt = lift * 1.32 - 0.32;
  return { lift, across, alt };
}

function screenArc(t, side, w, h) {
  const c = celestial(t);
  const narrow = h > w * 1.05;
  const marginX = narrow ? 42 : 156;
  const gap = narrow ? 20 : 36;
  const mid = w * 0.5;
  const half = Math.max(40, mid - marginX - gap);
  const x = mid + c.across * half + (side > 0 ? gap : -gap);
  const zenithY = narrow ? 124 : 116;
  const horizonY = narrow ? 214 : 188;
  let y = horizonY + (zenithY - horizonY) * c.lift;
  const bury = c.lift < 0.1 ? Math.pow((0.1 - c.lift) / 0.1, 1.15) * (narrow ? 64 : 82) : 0;
  y += bury;
  if (side < 0) y -= 5 * c.lift;
  return {
    x, y, alt: c.alt, lift: c.lift, across: c.across,
    radius: narrow ? 17 : 30,
    buried: bury > 10
  };
}

function placeBody(group, s, side, camera, cam, viewW, viewH, terrainMesh) {
  const arc = screenArc(s, side, Math.max(1, viewW), Math.max(1, viewH));
  const ndcX = (arc.x / viewW) * 2 - 1;
  const ndcY = 1 - (arc.y / viewH) * 2;
  _eye.set(ndcX, ndcY, 0.5).unproject(camera);
  _dir.copy(_eye).sub(camera.position);
  if (_dir.lengthSq() < 1e-8) _dir.set(0, 0.2, -1);
  _dir.normalize();
  // Distance still follows the old screen arc so sun and moon directions for
  // the sky and the water shader stay put. That arc now falls on the water
  // in front of the boat, so the discs stay hidden.
  let hitD = 2000;
  if (terrainMesh) {
    _raycaster.set(camera.position, _dir);
    _raycaster.far = 1800;
    const hits = _raycaster.intersectObject(terrainMesh, false);
    if (hits.length) hitD = hits[0].distance;
  }
  let dist;
  if (arc.buried && hitD < 420) {
    dist = hitD + (arc.lift < 0.05 ? 18 : 3);
  } else {
    dist = Math.min(128, Math.max(68, hitD * 0.62));
    if (dist > hitD - 12) dist = Math.max(56, hitD - 16);
  }
  group.visible = false;
  group.position.copy(camera.position).addScaledVector(_dir, dist);
  const vFov = camera.fov * Math.PI / 180;
  const baseR = side > 0 ? 2.15 : 1.7;
  const worldR = dist * Math.tan(vFov / 2) * ((arc.radius * 2) / Math.max(1, viewH));
  group.scale.setScalar(Math.max(0.2, worldR / baseR));
  group.userData.alt = arc.alt;
  group.userData.px = { x: arc.x, y: arc.y, r: arc.radius, hit: hitD, dist, vis: group.visible };
  return _dir;
}

function smokeTexture(r, g, b) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const grd = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  grd.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)');
  grd.addColorStop(0.42, 'rgba(' + r + ',' + g + ',' + b + ',0.94)');
  grd.addColorStop(0.72, 'rgba(' + r + ',' + g + ',' + b + ',0.55)');
  grd.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function glowTexture(r, g, b) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',0.95)');
  grd.addColorStop(0.28, 'rgba(' + r + ',' + g + ',' + b + ',0.38)');
  grd.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function dampAngle(cur, tgt, dt) {
  let d = tgt - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const k = 1 - Math.exp(-4.5 * dt);
  return cur + d * k;
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function mix(a, b, t) { return a + (b - a) * t; }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / ((e1 - e0) || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function frameFor(level) {
  const name = level && level.name;
  if (name === 'Ebb Away') return { x: 46, z: 46, yaw: 0.64, pitch: 0.42, yawP: 0.42, pitchP: 0.54, dist: 1.18, zP: 2 };
  if (name === 'Sun and Moon') return { x: 42, z: 50, yaw: 0.5, pitch: 0.48, yawP: 0.34, pitchP: 0.58, dist: 1.05, zP: 3 };
  if (name === 'Cut the Bar') return { x: 42, z: 54, yaw: 0.42, pitch: 0.5, yawP: 0.3, pitchP: 0.6, dist: 1.06, zP: 2 };
  return { x: 40, z: 52, yaw: 0.48, pitch: 0.46, yawP: 0.34, pitchP: 0.56, dist: 1, zP: 4 };
}

function shoreRocks(level) {
  if (level && level.visualRocks && level.visualRocks.length) return level.visualRocks;
  const name = level && level.name;
  if (name === 'Ebb Away') {
    return [
      [18, 38, 1.55, 0.95, 1.35],
      [22, 46, 1.85, 1.1, 1.55],
      [16, 54, 1.4, 0.85, 1.25],
      [26, 60, 1.65, 0.98, 1.4],
      [20, 66, 1.25, 0.72, 1.1],
      [30, 50, 1.15, 0.68, 1.0],
      [14, 44, 0.95, 0.58, 0.85]
    ];
  }
  if (name === 'Sun and Moon') {
    return [
      [26, 48, 1.1, 0.62, 0.95],
      [58, 50, 1.2, 0.66, 1.0],
      [24, 64, 0.95, 0.52, 0.82],
      [60, 66, 1.05, 0.58, 0.9],
      [30, 42, 0.8, 0.46, 0.72]
    ];
  }
  if (name === 'Cut the Bar') {
    return [
      [22, 46, 1.25, 0.72, 1.08],
      [62, 48, 1.3, 0.74, 1.12],
      [20, 66, 1.08, 0.62, 0.92],
      [64, 68, 1.18, 0.68, 1.02],
      [30, 42, 0.84, 0.5, 0.74]
    ];
  }
  if (name === 'Lumen Bay') {
    return [
      [14, 78, 1.15, 0.62, 0.95],
      [18, 86, 0.9, 0.5, 0.78],
      [66, 84, 1.05, 0.58, 0.9],
      [10, 28, 1.2, 0.7, 1.05],
      [30, 54, 0.85, 0.48, 0.72],
      [74, 24, 1.1, 0.62, 0.95]
    ];
  }
  return [
    [28, 46, 0.85, 0.5, 0.74],
    [54, 58, 0.95, 0.52, 0.8],
    [24, 52, 0.8, 0.48, 0.7],
    [58, 40, 0.9, 0.5, 0.76]
  ];
}

function writeTerrainColor(attr, i, h, sand, slope, water, depth, x, z) {
  const n = noise(x * 0.075, z * 0.075);
  const n2 = noise(x * 0.2 + 3, z * 0.2);
  const wet = smoothstep(water + 0.65, water - 0.55, h);
  const rock = smoothstep(0.16, 0.48, slope);
  const grassT = smoothstep(10.6, 12.3, h) * (1 - rock) * (1 - wet * 0.75);
  const pile = clamp(sand / 1.15, 0, 1) * (1 - rock);
  let r = mix(0.93, 0.82, n);
  let g = mix(0.78, 0.64, n);
  let b = mix(0.52, 0.40, n);
  r = mix(r, 0.98, pile * 0.82);
  g = mix(g, 0.88, pile * 0.82);
  b = mix(b, 0.58, pile * 0.82);
  const wetK = Math.max(smoothstep(0.3, 3.0, Math.max(0, water - h)), clamp(depth / 1.6, 0, 1));
  const wetMix = wet * (1 - rock);
  r = mix(r, mix(0.62, 0.42, wetK), wetMix);
  g = mix(g, mix(0.50, 0.34, wetK), wetMix);
  b = mix(b, mix(0.34, 0.26, wetK), wetMix);
  r = mix(r, mix(0.72, 0.42, n2), rock);
  g = mix(g, mix(0.66, 0.40, n2), rock);
  b = mix(b, mix(0.58, 0.38, n2), rock);
  const gk = clamp(grassT, 0, 1);
  r = mix(r, mix(0.40, 0.58, n), gk);
  g = mix(g, mix(0.60, 0.74, n), gk);
  b = mix(b, mix(0.26, 0.32, n), gk);
  const scour = clamp((0.22 - sand) / 0.22, 0, 1) * clamp((depth - 0.15) / 0.45, 0, 1) * (1 - rock) * (1 - gk);
  r = mix(r, 0.28, scour * 0.48);
  g = mix(g, 0.24, scour * 0.48);
  b = mix(b, 0.20, scour * 0.48);
  attr.setXYZ(i, Math.pow(Math.max(0, r), 2.2), Math.pow(Math.max(0, g), 2.2), Math.pow(Math.max(0, b), 2.2));
}

// slopeAt and the dock/staff helpers need the live height function. Wire it
// once createView exists by replacing slopeAt.height from the module init below.
slopeAt.height = function () { return 0; };

function makeCairn(scale) {
  const g = new THREE.Group();
  const cols = [0x8a8176, 0x6e675e, 0x9a9184];
  for (let i = 0; i < 3; i++) {
    const s = 1.15 - i * 0.22;
    const rock = solid(new THREE.DodecahedronGeometry(0.55 * s, 0), std(cols[i], 0.94));
    rock.position.y = 0.32 + i * 0.46;
    rock.rotation.set(i * 0.4, i * 0.8, 0.2);
    g.add(rock);
  }
  sitOnGround(g);
  g.scale.setScalar(scale || 1);
  return g;
}

function makePillar() {
  const g = new THREE.Group();
  const shaft = solid(new THREE.CylinderGeometry(0.55, 0.78, 3.6, 7), std(0x8d877e, 0.92));
  shaft.position.y = 1.8;
  const cap = solid(new THREE.BoxGeometry(1.55, 0.42, 1.55), std(0x6a645c, 0.94));
  cap.position.y = 3.7;
  g.add(shaft, cap);
  return sitOnGround(g);
}

function makeRoad(groundY, road) {
  const g = new THREE.Group();
  const mat = std(0x9a9186, 0.94);
  const mat2 = std(0x6e675e, 0.96);
  const slabGeo = new THREE.BoxGeometry(2.6, 0.18, 2.35);
  slabGeo.translate(0, 0.09, 0);
  let n = 0;
  for (let x = road.x0; x <= road.x1; x += 3.2) {
    for (let z = road.z0; z <= road.z1; z += 3.1) {
      const y = groundY(x, z);
      if (y < 4.2 || y > 8.6) continue;
      const slab = solid(slabGeo, n % 2 ? mat : mat2);
      slab.position.set(x, y, z);
      slab.rotation.y = ((n * 17) % 7) * 0.05;
      slab.userData.groundKind = 'road';
      g.add(slab);
      n++;
    }
  }
  return g;
}

function makeSweep() {
  const g = new THREE.Group();
  function beam(radius, len, opacity) {
    const geo = new THREE.ConeGeometry(radius, len, 28, 1, true);
    geo.translate(0, -len * 0.5, 0);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: 0xfff3d4,
      transparent: true,
      opacity: opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      toneMapped: false
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    return mesh;
  }
  g.add(beam(3.1, 30, 0.04), beam(1.15, 34, 0.075));
  return g;
}

function makeArch() {
  const g = new THREE.Group();
  const stone = std(0x8d8880, 0.9);
  function crag(seed, sx, sy, sz) {
    const geo = new THREE.IcosahedronGeometry(0.72, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const n = noise(x * 2.4 + seed, z * 2.2 + seed * 1.4);
      x *= 0.86 + n * 0.36;
      z *= 0.84 + (1 - n) * 0.32;
      y *= 0.55 + n * 0.35;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    const mesh = solid(geo, stone);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  }
  const left = crag(2.2, 1.35, 2.5, 1.2);
  left.position.set(-1.55, 1.15, 0);
  const right = crag(5.1, 1.25, 2.7, 1.15);
  right.position.set(1.6, 1.2, 0.08);
  const lintel = crag(8.4, 2.55, 0.72, 1.15);
  lintel.position.set(0.05, 2.45, 0.02);
  lintel.rotation.z = 0.08;
  g.add(left, right, lintel);
  sitOnGround(g);
  return g;
}

function makeWreck() {
  const g = new THREE.Group();
  const wood = std(0x7a5340, 0.84);
  const dark = std(0x3e2c20, 0.9);
  const bone = std(0xd5c6b0, 0.78);
  const keel = solid(new THREE.BoxGeometry(4.6, 0.16, 0.26), dark);
  keel.position.set(0.1, 0.14, 0);
  g.add(keel);
  for (let i = 0; i < 8; i++) {
    const t = (i - 3.5) / 3.5;
    const rib = solid(new THREE.BoxGeometry(0.09, 1.25, 0.11), i % 2 ? wood : dark);
    rib.position.set(t * 2.05, 0.7, 0);
    rib.rotation.z = t * 0.22;
    g.add(rib);
    if (i % 2 === 0) {
      const plank = solid(new THREE.BoxGeometry(0.62, 0.08, 0.2), wood);
      plank.position.set(t * 2.0, 0.42, 0.38);
      plank.rotation.set(0.5, 0.15, t * 0.08);
      g.add(plank);
    }
  }
  const strake = solid(new THREE.BoxGeometry(3.1, 0.1, 0.62), wood);
  strake.position.set(-0.15, 0.55, 0.32);
  strake.rotation.set(0.62, 0.12, 0.05);
  g.add(strake);
  const mast = solid(new THREE.CylinderGeometry(0.06, 0.09, 2.15, 7), dark);
  mast.position.set(-0.4, 1.25, 0.02);
  mast.rotation.z = 0.62;
  g.add(mast);
  const yard = solid(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 6), bone);
  yard.rotation.z = Math.PI / 2;
  yard.position.set(0.05, 1.85, 0.08);
  g.add(yard);
  const bow = solid(new THREE.BoxGeometry(0.85, 0.12, 0.32), dark);
  bow.position.set(2.25, 0.48, 0.02);
  bow.rotation.z = -0.7;
  g.add(bow);
  sitOnGround(g);
  g.scale.setScalar(1.22);
  return g;
}

function makeCrate() {
  const g = new THREE.Group();
  const box = solid(new THREE.BoxGeometry(0.78, 0.64, 0.78), new THREE.MeshStandardMaterial({
    color: 0xc4894a, roughness: 0.78, emissive: 0x6a3e1c, emissiveIntensity: 0.18
  }));
  box.position.y = 0.32;
  g.add(box);
  const slat = solid(new THREE.BoxGeometry(0.84, 0.08, 0.1), std(0x8a5a30, 0.7));
  slat.position.set(0, 0.48, 0.36);
  g.add(slat);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(255, 214, 160),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.45
  }));
  halo.position.y = 0.7;
  halo.scale.set(2.1, 2.1, 2.1);
  g.add(halo);
  return g;
}

function makeChest() {
  const g = new THREE.Group();
  const body = solid(new THREE.BoxGeometry(0.78, 0.42, 0.56), new THREE.MeshStandardMaterial({
    color: 0xd7a441, roughness: 0.42, metalness: 0.28, emissive: 0xffc56a, emissiveIntensity: 0.35
  }));
  body.position.y = 0.24;
  g.add(body);
  const lid = solid(new THREE.BoxGeometry(0.82, 0.16, 0.6), new THREE.MeshStandardMaterial({
    color: 0xf0c36a, roughness: 0.38, metalness: 0.32, emissive: 0xffd78a, emissiveIntensity: 0.42
  }));
  lid.position.y = 0.5;
  g.add(lid);
  const band = solid(new THREE.BoxGeometry(0.84, 0.08, 0.08), std(0x6a4324, 0.6));
  band.position.set(0, 0.28, 0.28);
  g.add(band);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.075, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0xffd56a, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.06;
  ring.renderOrder = 3;
  g.add(ring);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(255, 210, 110),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.9
  }));
  halo.position.y = 0.8;
  halo.scale.set(3.6, 3.6, 3.6);
  g.add(halo);
  g.userData.ring = ring;
  g.userData.halo = halo;
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.62, 8.2, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x9dffce, transparent: true, opacity: 0, depthWrite: false,
      side: THREE.DoubleSide, toneMapped: false
    })
  );
  beacon.position.y = 4.4;
  beacon.visible = false;
  beacon.renderOrder = 4;
  g.add(beacon);
  const ping = new THREE.Mesh(
    new THREE.TorusGeometry(2.55, 0.1, 8, 40),
    new THREE.MeshBasicMaterial({
      color: 0xb8ffd2, transparent: true, opacity: 0, depthWrite: false, toneMapped: false
    })
  );
  ping.rotation.x = Math.PI / 2;
  ping.position.y = 0.28;
  ping.visible = false;
  ping.renderOrder = 4;
  g.add(ping);
  g.userData.beacon = beacon;
  g.userData.ping = ping;
  return sitOnGround(g);
}
