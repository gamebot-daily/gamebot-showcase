/* Echo Armada (tk-armada13): 20s loops, each finished run becomes a golden Echo.
   Up to 8 Echoes replay together and fire port/starboard broadsides. Gunboats
   that sink stay sunk across loops. Level 1 spawns five gunboats; Level 2
   (Iron Strait) spawns seven; Level 3 (Beacon Shoals) spawns eight. All use
   three depth bands on reachable water, at least one gunboat hull (6.04) apart.
   Band 1 hunts on loop 1, bands 1–2 on loop 2, and every living gunboat from
   loop 3. Reload and hull come from the chart (Level 1 stays 5.0/1.65/1.15
   and 72 HP). A band 2 or 3 patrol wakes for the rest of the run if the player
   or a live Echo comes within 40. Echo wakes younger than 2.5s are boost lanes
   for the player hull only. Level 3 unlocks Boost Ramming while that lane is
   active, and two Signal Beacons that heal living gunboats on each new loop. */
var TKArmada = (function () {
  var ECHO_HP = 78;
  var GUN_HP = 72;
  var PLAYER_HP = 100;
  var SINK_T = 0.72;
  var BROAD_DMG = 24;
  var ARMOR_BROAD = 12;
  var ARMOR_CRACK_T = 7.0;
  var GUN_DMG = 16;
  var BROAD_CD = 0.82;
  var GUN_CD = 1.15;
  var BROAD_DIST = 15.5;
  var GUN_DIST = 20;
  var BROAD_REACH = 1.32;
  var GUN_REACH = 1.15;
  var MAX_ECHOES = 8;
  var SAMPLE_DT = 0.12;
  var SAFE_ZONE_R = 20;
  var LOOP_GRACE = 5;
  var BAND_WAKE_R = 40;
  var HULL_LEN_DEFAULT = 5.695;
  var REACH_GRID = 2;
  var GUN_SEP = 6.04;
  var WAKE_LIFE = 2.5;
  var WAKE_STEP = 1.05;
  var WAKE_SLOTS = 224;
  var WAKE_HOLD = 1.2;
  var WAKE_EASE = 0.4;
  var WAKE_BANK = WAKE_HOLD + WAKE_EASE;
  var WAKE_REACH = 1.5;
  var BEACON_HP = 96;
  var BEACON_BROAD = 12;
  var BEACON_HEAL = 24;
  var RAM_DMG = 48;
  var RAM_GUN_R = 4.2;
  var RAM_BEACON_R = 4.8;
  var RAM_COOL = 0.8;
  var RAM_KNOCK = 5.5;
  var RAM_NUDGE = 1.5;
  var RAM_COLLIDE_R = 4.0;
  var SMOKE_CD = 11.0;
  var SMOKE_LIFE = 4.5;
  var SMOKE_R = 13.5;
  var MAX_SMOKES = 6;
  var ENDLESS_BEST_KEY = 'tk_endless_best';
  var DAILY_BEST_KEY = 'tk_daily_reef_day';

  function smokeCdBase(a) {
    return (a && a.metaSmokeCd > 0) ? a.metaSmokeCd : SMOKE_CD;
  }
  function smokeLifeBase(a) {
    return SMOKE_LIFE + ((a && a.metaSmokeLifeBonus) || 0);
  }
  function wakeLifeBase(a) {
    return WAKE_LIFE + ((a && a.metaWakeLifeBonus) || 0);
  }
  function broadCdBase(a) {
    var m = a && a.metaBroadMult;
    return BROAD_CD * (m > 0 ? m : 1);
  }
  function playerMaxHp(run) {
    var bonus = run && run.metaMods ? (run.metaMods.hullBonus | 0) : 0;
    return PLAYER_HP + bonus;
  }
  function applyRunMeta(run) {
    if (!run || !run.armada) return;
    var a = run.armada;
    var mods = run.metaMods;
    if (!mods) {
      a.playerMax = PLAYER_HP;
      a.metaBroadMult = 1;
      a.metaSmokeCd = SMOKE_CD;
      a.metaSmokeLifeBonus = 0;
      a.metaWakeLifeBonus = 0;
      normPlayerHp(a);
      return;
    }
    a.playerMax = playerMaxHp(run);
    a.metaBroadMult = mods.broadMult > 0 ? mods.broadMult : 1;
    a.metaSmokeCd = Math.max(4, SMOKE_CD - (mods.smokeCdReduce || 0));
    a.metaSmokeLifeBonus = mods.smokeLifeBonus || 0;
    a.metaWakeLifeBonus = mods.wakeLifeBonus || 0;
    if (a.playerHp > a.playerMax) a.playerHp = a.playerMax;
    normPlayerHp(a);
  }

  function hypot(x, y) { return Math.sqrt(x * x + y * y); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function inSmoke(smokes, x, z) {
    if (!smokes || !smokes.length) return false;
    for (var i = 0; i < smokes.length; i++) {
      var s = smokes[i];
      if (s.age >= s.life) continue;
      var dx = x - s.x;
      var dz = z - s.z;
      if (dx * dx + dz * dz < s.r * s.r) return true;
    }
    return false;
  }

  function lerpAngle(a, b, u) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * u;
  }
  function steerTo(hd, want, dt, rate) {
    var d = want - hd;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    var step = rate * dt;
    if (Math.abs(d) <= step) return want;
    return hd + (d > 0 ? step : -step);
  }
  function sideOf(x, z, hd, tx, tz) {
    var dx = tx - x;
    var dz = tz - z;
    var dist = hypot(dx, dz);
    if (dist < 0.05) return null;
    var ang = Math.atan2(dx, dz);
    var rel = ang - hd;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    return { dist: dist, rel: rel, beam: Math.abs(Math.abs(rel) - Math.PI / 2) };
  }

  function sampleAt(samples, t) {
    if (!samples || !samples.length) return null;
    if (samples.length === 1 || t <= samples[0].t) return samples[0];
    var last = samples[samples.length - 1];
    if (t >= last.t) return last;
    for (var i = 1; i < samples.length; i++) {
      if (samples[i].t >= t) {
        var a = samples[i - 1];
        var b = samples[i];
        var u = (t - a.t) / Math.max(1e-4, b.t - a.t);
        return {
          x: a.x + (b.x - a.x) * u,
          z: a.z + (b.z - a.z) * u,
          hd: lerpAngle(a.hd, b.hd, u)
        };
      }
    }
    return last;
  }

  function routesOf(layout) {
    if (layout.patrols && layout.patrols.length) return layout.patrols;
    return [layout.patrol];
  }

  function hullLenPlayer() {
    if (window.TK && typeof TK.hullLength === 'function') {
      var h = TK.hullLength('player');
      if (h && isFinite(h.length) && h.length > 0) return h.length;
      if (isFinite(h) && h > 0) return h;
    }
    return HULL_LEN_DEFAULT;
  }

  function distPort(run, x, z) {
    return hypot(x - run.port.x, z - run.port.y);
  }

  function inSafeZone(run, x, z) {
    return distPort(run, x, z) < SAFE_ZONE_R;
  }

  function pushOutsideSafe(run, x, z, margin) {
    var cx = run.port.x;
    var cz = run.port.y;
    var r = SAFE_ZONE_R + (margin || 0);
    var dx = x - cx;
    var dz = z - cz;
    var d = hypot(dx, dz);
    if (d >= r) return { x: x, z: z };
    if (d < 1e-4) return { x: cx + r, z: cz };
    var s = r / d;
    return { x: cx + dx * s, z: cz + dz * s };
  }

  function spawnMargin() {
    return 2 * hullLenPlayer();
  }

  function gunScale() {
    return window.TKSail && TKSail.GUN_SCALE ? TKSail.GUN_SCALE : 0.9;
  }

  function gunOnWater(run, x, z, hd) {
    if (!window.TKCore || !TKCore.depthAt) return true;
    var d = TKCore.depthAt(run.st, x, z);
    if (d < run.draft * 0.42) return false;
    if (d >= run.draft * 1.12) return true;
    if (!window.TKSail || !TKSail.floatable) return d >= run.draft;
    return TKSail.floatable(run, TKCore, x, z, hd == null ? Math.PI : hd, gunScale());
  }

  function playerFloatable(run, x, z, hd) {
    if (!window.TKCore || !TKCore.depthAt) return true;
    var d = TKCore.depthAt(run.st, x, z);
    if (d < run.draft * 0.42) return false;
    if (d >= run.draft * 1.12) return true;
    if (!window.TKSail || !TKSail.floatable) return d >= run.draft;
    var boatScale = TKSail.BOAT_SCALE || 0.85;
    return TKSail.floatable(run, TKCore, x, z, hd == null ? Math.PI : hd, boatScale);
  }

  function reachCellKey(ix, iz) {
    return ix + ',' + iz;
  }

  function reachCacheKey(run) {
    var st = run.st;
    var L = st && st.L != null ? st.L : 0;
    return L.toFixed(3) + '@' + run.port.x + ',' + run.port.y;
  }

  function buildPlayerReachable(run) {
    var core = window.TKCore;
    var step = REACH_GRID;
    var hd = Math.PI;
    var minX = 4;
    var maxX = (core ? core.C * core.DX : 180) - 4;
    var minZ = 4;
    var maxZ = (core ? core.R * core.DX : 220) - 4;
    var cells = {};
    if (!core) {
      return { step: step, cells: cells, count: 0, maxZ: 0, seedX: run.port.x, seedZ: run.port.y };
    }
    var sx = run.port.x + 1.6;
    var sz = run.port.y - 2.4;
    if (!playerFloatable(run, sx, sz, hd) && run.st.boats[0]) {
      sx = run.st.boats[0].x;
      sz = run.st.boats[0].y;
    }
    var queue = [];
    var zMax = sz;
    function tryAdd(x, z) {
      var ix = Math.round(x / step);
      var iz = Math.round(z / step);
      var k = reachCellKey(ix, iz);
      if (cells[k]) return;
      var cx = ix * step;
      var cz = iz * step;
      if (cx < minX || cx > maxX || cz < minZ || cz > maxZ) return;
      if (!playerFloatable(run, cx, cz, hd)) return;
      cells[k] = { x: cx, z: cz };
      queue.push(cells[k]);
      if (cz > zMax) zMax = cz;
    }
    tryAdd(sx, sz);
    for (var qi = 0; qi < queue.length; qi++) {
      var p = queue[qi];
      tryAdd(p.x + step, p.z);
      tryAdd(p.x - step, p.z);
      tryAdd(p.x, p.z + step);
      tryAdd(p.x, p.z - step);
    }
    return { step: step, cells: cells, count: queue.length, maxZ: zMax, seedX: sx, seedZ: sz };
  }

  function getReachable(run) {
    var key = reachCacheKey(run);
    if (run._armadaReach && run._armadaReach.key === key) return run._armadaReach.set;
    var set = buildPlayerReachable(run);
    run._armadaReach = { key: key, set: set };
    return set;
  }

  function isPlayerReachable(run, x, z) {
    var R = getReachable(run);
    if (!R || !R.cells) return true;
    if (!playerFloatable(run, x, z, Math.PI)) return false;
    var step = R.step;
    var ix = Math.round(x / step);
    var iz = Math.round(z / step);
    if (R.cells[reachCellKey(ix, iz)]) return true;
    for (var dix = -1; dix <= 1; dix++) {
      for (var diz = -1; diz <= 1; diz++) {
        if (R.cells[reachCellKey(ix + dix, iz + diz)]) return true;
      }
    }
    return false;
  }

  function playerReachMeta(run) {
    var R = getReachable(run);
    if (!R) return null;
    return { step: R.step, count: R.count, maxZ: R.maxZ, seedX: R.seedX, seedZ: R.seedZ };
  }

  function ringDist(run, x, z) {
    return distPort(run, x, z);
  }

  function nearestReachableGun(run, x, z, minRing) {
    var R = getReachable(run);
    if (!R || !R.cells) return null;
    var hd = Math.PI;
    var best = null;
    var bestD = 1e9;
    var keys = Object.keys(R.cells);
    for (var i = 0; i < keys.length; i++) {
      var c = R.cells[keys[i]];
      if (ringDist(run, c.x, c.z) < minRing - 0.15) continue;
      if (!gunOnWater(run, c.x, c.z, hd)) continue;
      var d = hypot(c.x - x, c.z - z);
      var tie = best && Math.abs(d - bestD) <= 1e-6 && (c.x < best.x - 1e-6 || (Math.abs(c.x - best.x) <= 1e-6 && c.z < best.z));
      if (d < bestD - 1e-6 || tie) {
        bestD = d;
        best = { x: c.x, z: c.z };
      }
    }
    return best;
  }

  function snapGunToWater(run, x, z, minRing, preferAng) {
    var cx = run.port.x;
    var cz = run.port.y;
    var hd = Math.PI;
    if (gunOnWater(run, x, z, hd) && isPlayerReachable(run, x, z) && ringDist(run, x, z) >= minRing - 0.15) {
      return { x: x, z: z };
    }
    var local = null;
    var localD = 1e9;
    for (var ox = -18; ox <= 18; ox += 1) {
      for (var oz = -18; oz <= 18; oz += 1) {
        var lx = x + ox;
        var lz = z + oz;
        if (ringDist(run, lx, lz) < minRing - 0.15) continue;
        if (!gunOnWater(run, lx, lz, hd) || !isPlayerReachable(run, lx, lz)) continue;
        var ld = hypot(ox, oz);
        var ltie = local && Math.abs(ld - localD) <= 1e-6 && (lx < local.x - 1e-6 || (Math.abs(lx - local.x) <= 1e-6 && lz < local.z));
        if (ld < localD - 1e-6 || ltie) {
          localD = ld;
          local = { x: lx, z: lz };
        }
      }
    }
    if (local) return local;
    var near = nearestReachableGun(run, x, z, minRing);
    if (near) return near;
    var best = null;
    var bestCost = 1e9;
    var ang0 = preferAng != null ? preferAng : Math.atan2(x - cx, z - cz);
    var daMax = Math.PI;
    var core = window.TKCore;
    var draft = run.draft;
    for (var da = 0; da <= daMax; da += 0.11) {
      for (var side = 0; side < 2; side++) {
        var a = da === 0 ? ang0 : ang0 + (side ? 1 : -1) * da;
        for (var dr = 0; dr <= 28; dr += 1.0) {
          var r = minRing + dr;
          var tx = cx + Math.sin(a) * r;
          var tz = cz + Math.cos(a) * r;
          if (ringDist(run, tx, tz) < minRing - 0.15) continue;
          if (!gunOnWater(run, tx, tz, hd)) continue;
          if (!isPlayerReachable(run, tx, tz)) continue;
          var dep = core ? core.depthAt(run.st, tx, tz) : draft;
          var shallow = dep < draft ? 4 : dep < draft * 1.05 ? 0.6 : 0;
          var cost = hypot(tx - x, tz - z) + dr * 0.08 + da * 0.35 + shallow;
          if (cost < bestCost - 1e-6 || (Math.abs(cost - bestCost) < 1e-6 && best && (tx < best.x - 1e-6 || (Math.abs(tx - best.x) < 1e-6 && tz < best.z)))) {
            bestCost = cost;
            best = { x: tx, z: tz };
          }
        }
      }
    }
    if (best) return best;
    var out = pushOutsideSafe(run, x, z, 0);
    return { x: out.x, z: out.z };
  }

  function ensureGunOnWater(run, g) {
    if (gunOnWater(run, g.x, g.z, g.hd) && isPlayerReachable(run, g.x, g.z)) return;
    var core = window.TKCore;
    if (!core || !core.depthAt) return;
    var minRing = g.minRing != null ? g.minRing : SAFE_ZONE_R + spawnMargin();
    var pad = minRing - SAFE_ZONE_R;
    var px = g.x;
    var pz = g.z;
    for (var step = 0; step < 18; step++) {
      if (gunOnWater(run, g.x, g.z, g.hd) && isPlayerReachable(run, g.x, g.z) && ringDist(run, g.x, g.z) >= minRing - 0.15) return;
      var h = 0.85;
      var gx = core.depthAt(run.st, g.x + h, g.z) - core.depthAt(run.st, g.x - h, g.z);
      var gz = core.depthAt(run.st, g.x, g.z + h) - core.depthAt(run.st, g.x, g.z - h);
      var len = hypot(gx, gz);
      if (len < 1e-4) {
        var ang = Math.atan2(g.x - run.port.x, g.z - run.port.y) + 0.35;
        g.x = run.port.x + Math.sin(ang) * minRing;
        g.z = run.port.y + Math.cos(ang) * minRing;
      } else {
        g.x += (gx / len) * 1.15;
        g.z += (gz / len) * 1.15;
      }
      var out = pushOutsideSafe(run, g.x, g.z, pad);
      g.x = out.x;
      g.z = out.z;
      clampGunRing(run, g, false);
      if (!isPlayerReachable(run, g.x, g.z)) {
        g.x = px;
        g.z = pz;
        break;
      }
      px = g.x;
      pz = g.z;
    }
    if (!gunOnWater(run, g.x, g.z, g.hd) || !isPlayerReachable(run, g.x, g.z)) {
      var ang0 = Math.atan2(g.x - run.port.x, g.z - run.port.y);
      var snap = snapGunToWater(run, g.x, g.z, minRing, ang0);
      g.x = snap.x;
      g.z = snap.z;
    }
  }

  function farFromPlaced(x, z, placed) {
    for (var i = 0; i < placed.length; i++) {
      if (hypot(x - placed[i].x, z - placed[i].z) < GUN_SEP) return false;
    }
    return true;
  }

  function spotOk(run, x, z, minRing, placed) {
    if (ringDist(run, x, z) < minRing - 0.15) return false;
    if (inSafeZone(run, x, z)) return false;
    if (!gunOnWater(run, x, z, Math.PI)) return false;
    if (!isPlayerReachable(run, x, z)) return false;
    if (!farFromPlaced(x, z, placed)) return false;
    return true;
  }

  function nudgeGun(run, g, dx, dz) {
    var scales = [1, 0.65, 0.35];
    for (var s = 0; s < scales.length; s++) {
      var x = g.x + dx * scales[s];
      var z = g.z + dz * scales[s];
      if (!gunOnWater(run, x, z, g.hd)) continue;
      if (!isPlayerReachable(run, x, z)) continue;
      if (inSafeZone(run, x, z)) continue;
      g.x = x;
      g.z = z;
      return true;
    }
    return false;
  }

  function separateLivingGuns(run, dt) {
    var guns = run.armada && run.armada.guns;
    if (!guns || !(dt > 0)) return;
    var rate = 7.5;
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < guns.length; i++) {
        var a = guns[i];
        if (!a.alive) continue;
        for (var j = i + 1; j < guns.length; j++) {
          var b = guns[j];
          if (!b.alive) continue;
          var dx = b.x - a.x;
          var dz = b.z - a.z;
          var d = hypot(dx, dz);
          if (d >= GUN_SEP) continue;
          var nx, nz;
          if (d < 1e-3) {
            var ang = (i * 2 + 1) * 0.9;
            nx = Math.sin(ang);
            nz = Math.cos(ang);
          } else {
            nx = dx / d;
            nz = dz / d;
          }
          var step = Math.min((GUN_SEP - d) * 0.5, rate * dt);
          var movedB = nudgeGun(run, b, nx * step, nz * step);
          var movedA = nudgeGun(run, a, -nx * step, -nz * step);
          if (movedA && movedB) continue;
          var d2 = hypot(b.x - a.x, b.z - a.z);
          if (d2 >= GUN_SEP) continue;
          var left = Math.min(GUN_SEP - d2, rate * dt);
          var ux = d2 < 1e-3 ? nx : (b.x - a.x) / d2;
          var uz = d2 < 1e-3 ? nz : (b.z - a.z) / d2;
          if (!movedB) nudgeGun(run, b, ux * left, uz * left);
          else if (!movedA) nudgeGun(run, a, -ux * left, -uz * left);
        }
      }
    }
  }

  function bandRing(layout, band) {
    var rings = layout && layout.bandRings;
    if (!rings) return null;
    return rings[(band || 1) - 1] || null;
  }

  function bandSpawnFloor(band, layout) {
    var ring = bandRing(layout, band);
    if (ring) return ring[0];
    if ((band || 1) >= 3) return 115;
    if (band === 2) return 70;
    return 40;
  }

  function bandSpawnCeil(band, layout) {
    var ring = bandRing(layout, band);
    if (ring) return ring[1];
    if ((band || 1) >= 3) return 160;
    if (band === 2) return 110;
    return 65;
  }

  function pickSpacedWater(run, tx, tz, floor, ceil, placed) {
    var R = getReachable(run);
    if (!R || !R.cells) return null;
    var best = null;
    var bestD = 1e9;
    var keys = Object.keys(R.cells);
    for (var i = 0; i < keys.length; i++) {
      var c = R.cells[keys[i]];
      var ring = ringDist(run, c.x, c.z);
      if (ceil != null && ring > ceil + 0.15) continue;
      if (!spotOk(run, c.x, c.z, floor, placed)) continue;
      var d = hypot(c.x - tx, c.z - tz);
      var tie = best && Math.abs(d - bestD) <= 1e-6 && (c.x < best.x - 1e-6 || (Math.abs(c.x - best.x) <= 1e-6 && c.z < best.z));
      if (d < bestD - 1e-6 || tie) {
        bestD = d;
        best = { x: c.x, z: c.z };
      }
    }
    return best;
  }

  function placeBandGun(run, tx, tz, band, placed, layout) {
    var floor = bandSpawnFloor(band, layout);
    var ceil = bandSpawnCeil(band, layout);
    var ang = Math.atan2(tx - run.port.x, tz - run.port.y);
    var pos = snapGunToWater(run, tx, tz, floor, ang);
    if (spotOk(run, pos.x, pos.z, floor, placed) && ringDist(run, pos.x, pos.z) <= ceil + 0.15) return pos;
    var inBand = pickSpacedWater(run, tx, tz, floor, ceil, placed);
    if (inBand) return inBand;
    return pickSpacedWater(run, tx, tz, floor, null, placed) || pos;
  }

  function snapPatrolPoint(run, x, z) {
    var ang = Math.atan2(x - run.port.x, z - run.port.y);
    return snapGunToWater(run, x, z, 40, ang);
  }

  function initGuns(layout, run) {
    var routes = routesOf(layout);
    var ring = SAFE_ZONE_R + spawnMargin();
    var placed = [];
    var guns = [];
    for (var i = 0; i < routes.length; i++) {
      var p = routes[i];
      var band = p.band || (i === 0 ? 1 : (i < 3 ? 2 : 3));
      var tx = p.sx != null ? p.sx : p.x;
      var tz = p.sz != null ? p.sz : p.z;
      var pos = placeBandGun(run, tx, tz, band, placed, layout);
      placed.push(pos);
      var a = snapPatrolPoint(run, p.x, p.z);
      var b = snapPatrolPoint(run, p.x2, p.z2);
      var hp = p.hp > 0 ? p.hp : GUN_HP;
      guns.push({
        x: pos.x, z: pos.z, spawnX: pos.x, spawnZ: pos.z, minRing: ring,
        band: band, woke: false,
        hd: Math.PI, hp: hp, max: hp,
        armored: !!p.armored, crackedT: 0,
        alive: true, cool: 0.35 + i * 0.14, sink: 0, ping: 0, target: null,
        route: { x: a.x, z: a.z, x2: b.x, z2: b.z, band: band }
      });
    }
    return guns;
  }

  function initBeacons(layout, run) {
    var src = layout && layout.beacons;
    if (!src || !src.length) return [];
    var list = [];
    for (var i = 0; i < src.length; i++) {
      var b = src[i];
      var ang = Math.atan2(b.x - run.port.x, b.z - run.port.y);
      var pos = snapGunToWater(run, b.x, b.z, 40, ang);
      var hp = b.hp > 0 ? b.hp : BEACON_HP;
      list.push({
        x: pos.x, z: pos.z, hp: hp, max: hp, alive: true, pulseT: 0, sink: 0
      });
    }
    return list;
  }

  function beaconsAlive(a) {
    var n = 0;
    var list = a && a.beacons;
    if (!list) return 0;
    for (var i = 0; i < list.length; i++) {
      if (a && a.endless && list[i].inactive) continue;
      if (list[i].alive) n++;
    }
    return n;
  }

  function activeGunsAlive(a) {
    var n = 0;
    if (!a || !a.guns) return 0;
    for (var i = 0; i < a.guns.length; i++) {
      var g = a.guns[i];
      if (g.inactive) continue;
      if (g.alive) n++;
    }
    return n;
  }

  function activeBeaconsAlive(a) {
    var n = 0;
    var list = a && a.beacons;
    if (!list) return 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].inactive) continue;
      if (list[i].alive) n++;
    }
    return n;
  }

  function loadEndlessBest() {
    try {
      var raw = localStorage.getItem(ENDLESS_BEST_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        return { score: o.score | 0, wave: o.wave | 0 };
      }
    } catch (e) {}
    return { score: 0, wave: 0 };
  }

  function saveEndlessBest(score, wave) {
    try {
      localStorage.setItem(ENDLESS_BEST_KEY, JSON.stringify({ score: score | 0, wave: wave | 0 }));
    } catch (e) {}
  }

  function touchEndlessBest(a) {
    if (!a || !a.endless) return;
    var ch = false;
    if (a.score > a.bestScore) {
      a.bestScore = a.score;
      ch = true;
    }
    if (a.wave > a.bestWave) {
      a.bestWave = a.wave;
      ch = true;
    }
    if (ch) saveEndlessBest(a.bestScore, a.bestWave);
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function endlessWaveRow(wave) {
    var rows = typeof TK_ENDLESS_WAVES !== 'undefined' ? TK_ENDLESS_WAVES : (window.TK_ENDLESS_WAVES || []);
    var idx = wave <= 7 ? wave - 1 : 6;
    var base = rows[idx] || rows[rows.length - 1];
    var cd = wave >= 7 ? Math.max(1.0, 1.3 - 0.05 * (wave - 7)) : base.cd;
    return {
      guns: base.guns, iron: base.iron, slots: base.slots, beacons: base.beacons, cd: cd
    };
  }

  function deactivateGun(g) {
    g.inactive = true;
    g.alive = false;
    g.hp = 0;
    g.sink = 99;
    g.target = null;
  }

  function deactivateBeacon(b) {
    b.inactive = true;
    b.alive = false;
    b.hp = 0;
    b.sink = 99;
  }

  function clearEndlessShots(a) {
    var shots = a.shots || [];
    for (var si = 0; si < shots.length; si++) {
      shots[si].done = true;
      shots[si].hit = false;
      shots[si].alive = false;
      shots[si].active = false;
      shots[si].t = 0;
    }
    a.shots.length = 0;
  }

  function applyEndlessWave(run, a, wave) {
    clearEndlessShots(a);
    var row = endlessWaveRow(wave);
    if (a.dailySeed) {
      var rng = mulberry32((a.dailySeed + wave * 997) >>> 0);
      var slots = row.slots.slice();
      for (var sj = slots.length - 1; sj > 0; sj--) {
        var ri = Math.floor(rng() * (sj + 1));
        var tmp = slots[sj];
        slots[sj] = slots[ri];
        slots[ri] = tmp;
      }
      row = { guns: row.guns, iron: row.iron, slots: slots, beacons: row.beacons, cd: row.cd };
    }
    a.waveCd = row.cd;
    var i;
    for (i = 0; i < a.guns.length; i++) deactivateGun(a.guns[i]);
    var beacons = a.beacons || [];
    for (i = 0; i < beacons.length; i++) deactivateBeacon(beacons[i]);
    var ironSet = {};
    for (i = 0; i < row.iron.length; i++) ironSet[row.iron[i]] = true;
    a.waveGunTotal = row.slots.length;
    a.waveBeaconTotal = row.beacons.length;
    for (i = 0; i < row.slots.length; i++) {
      var si = row.slots[i];
      var g = a.guns[si];
      if (!g) continue;
      g.x = g.spawnX;
      g.z = g.spawnZ;
      g.ping = 0;
      g.hd = Math.PI;
      g.alive = true;
      g.inactive = false;
      g.sink = 0;
      g.armored = !!ironSet[si];
      g.hp = g.max = g.armored ? 108 : 72;
      g.crackedT = 0;
      g.woke = false;
      g.cool = 0.35 + si * 0.14;
      g.target = null;
    }
    for (i = 0; i < row.beacons.length; i++) {
      var bi = row.beacons[i];
      var beacon = beacons[bi];
      if (!beacon) continue;
      beacon.alive = true;
      beacon.inactive = false;
      beacon.hp = beacon.max;
      beacon.sink = 0;
      beacon.pulseT = 0;
    }
    a.waveGuard = 0.35;
    writeView(run);
  }

  function maybeWin(run) {
    var a = run.armada;
    if (!a || a.won) return;
    if (a.endless) {
      if (a.over || a.playerSinking || a.playerHp <= 0) return;
      if (activeGunsAlive(a) !== 0) return;
      if (activeBeaconsAlive(a) !== 0) return;
      var bonus = 500 * a.wave;
      a.score += bonus;
      if (a.score > a.bestScore) a.newBest = true;
      touchEndlessBest(a);
      a.playerHp = Math.min(a.playerMax || playerMaxHp(run), a.playerHp + 25);
      a.wave += 1;
      touchEndlessBest(a);
      run.events.push({ type: 'waveClear', wave: a.wave, bonus: bonus });
      applyEndlessWave(run, a, a.wave);
      return;
    }
    if (gunsAlive(a) !== 0) return;
    if (beaconsAlive(a) !== 0) return;
    a.won = true;
    run.events.push({ type: 'armadaVictory', loop: a.loop, echoes: a.echoes.length });
  }

  function makeState(layout, run) {
    var guns = initGuns(layout, run);
    var beacons = initBeacons(layout, run);
    var levelNum = layout && layout.levelNum | 0;
    if (levelNum < 1) levelNum = 1;
    return {
      layout: layout,
      level: levelNum,
      gunTotal: guns.length,
      beacons: beacons,
      beaconTotal: beacons.length,
      loop: 1,
      period: layout.period || 20,
      time: 0,
      acc: 0,
      recording: [],
      recSmokes: [],
      echoes: [],
      live: [],
      shots: [],
      smokes: [],
      smokeCd: 0,
      guns: guns,
      ramUnlocked: !!(layout && layout.ramUnlocked),
      ramCooldown: 0,
      ramShieldT: 0,
      ramHits: 0,
      bursts: [],
      won: false,
      playerHp: PLAYER_HP,
      playerMax: PLAYER_HP,
      playerCoolP: 0,
      playerCoolS: 0,
      playerFlash: 0,
      shake: 0,
      flash: 0,
      spawnFlash: 0,
      playerDown: 0,
      playerSinking: false,
      wakes: makeWakePool(),
      waveGuard: 0
    };
  }

  function makeEndlessState(layout, run) {
    var guns = initGuns(layout, run);
    var beacons = initBeacons(layout, run);
    var best = loadEndlessBest();
    return {
      layout: layout,
      level: 0,
      endless: true,
      wave: 1,
      score: 0,
      over: false,
      newBest: false,
      bestScore: best.score,
      bestWave: best.wave,
      waveGunTotal: 0,
      waveBeaconTotal: 0,
      waveCd: 2.4,
      gunTotal: guns.length,
      beacons: beacons,
      beaconTotal: beacons.length,
      loop: 1,
      period: layout.period || 20,
      time: 0,
      acc: 0,
      recording: [],
      recSmokes: [],
      echoes: [],
      live: [],
      shots: [],
      smokes: [],
      smokeCd: 0,
      guns: guns,
      ramUnlocked: !!(layout && layout.ramUnlocked),
      ramCooldown: 0,
      ramShieldT: 0,
      ramHits: 0,
      bursts: [],
      won: false,
      playerHp: PLAYER_HP,
      playerMax: PLAYER_HP,
      playerCoolP: 0,
      playerCoolS: 0,
      playerFlash: 0,
      shake: 0,
      flash: 0,
      spawnFlash: 0,
      playerDown: 0,
      playerSinking: false,
      wakes: makeWakePool(),
      waveGuard: 0
    };
  }

  function makeWakePool() {
    var list = new Array(WAKE_SLOTS);
    for (var i = 0; i < WAKE_SLOTS; i++) list[i] = { x: 0, z: 0, age: WAKE_LIFE, on: false };
    return list;
  }

  function dropEchoWake(a, x, z) {
    var list = a.wakes;
    var slot = null;
    var oldestI = 0;
    var oldest = -1;
    for (var i = 0; i < list.length; i++) {
      var w = list[i];
      if (!w.on) { slot = w; break; }
      if (w.age > oldest) { oldest = w.age; oldestI = i; }
    }
    if (!slot) slot = list[oldestI];
    slot.x = x;
    slot.z = z;
    slot.age = 0;
    slot.on = true;
  }

  function layEchoWakes(run) {
    var a = run.armada;
    if (!a || !a.wakes || !a.live) return;
    for (var i = 0; i < a.live.length; i++) {
      var e = a.live[i];
      if (!e || e.sunk) {
        if (e) e.woke = false;
        continue;
      }
      if (!e.woke) {
        e.woke = true;
        e.wx = e.x;
        e.wz = e.z;
        continue;
      }
      var dx = e.x - e.wx;
      var dz = e.z - e.wz;
      var dist = hypot(dx, dz);
      if (dist < WAKE_STEP) continue;
      if (dist > 6) {
        e.wx = e.x;
        e.wz = e.z;
        continue;
      }
      var steps = (dist / WAKE_STEP) | 0;
      if (steps < 1) steps = 1;
      if (steps > 3) steps = 3;
      for (var s = 1; s <= steps; s++) {
        var u = s / steps;
        dropEchoWake(a, e.wx + dx * u, e.wz + dz * u);
      }
      e.wx = e.x;
      e.wz = e.z;
    }
  }

  // Player hull within 1.5 of an Echo wake younger than 2.5s: +35% speed.
  // Full boost refills to 1.6s (1.2s hold + 0.4s ease). No stacking, no randomness.
  function wakeBoost(run, dt) {
    if (!run) return;
    if (!run.armada || !run.st || !run.st.boats || !run.st.boats[0]) {
      if (run) {
        run.wakeK = 0;
        run.wakeT = 0;
        run.wakeOn = false;
      }
      return;
    }
    var step = dt > 0 ? dt : 0;
    var wakes = run.armada.wakes;
    if (wakes) {
      for (var i = 0; i < wakes.length; i++) {
        var w = wakes[i];
        if (!w.on) continue;
        w.age += step;
        var wLife = wakeLifeBase(run.armada);
        if (w.age >= wLife) w.on = false;
      }
    }
    var b = run.st.boats[0];
    var lane = false;
    var rad = WAKE_REACH * WAKE_REACH;
    if (wakes) {
      for (var j = 0; j < wakes.length; j++) {
        var s = wakes[j];
        var wLife2 = wakeLifeBase(run.armada);
        if (!s.on || s.age >= wLife2) continue;
        var dx = b.x - s.x;
        var dz = b.y - s.z;
        if (dx * dx + dz * dz <= rad) { lane = true; break; }
      }
    }
    if (lane) {
      if (!(run.wakeT > 0) && run.events) run.events.push({ type: 'wakeBoost' });
      run.wakeT = WAKE_BANK;
    } else if (run.wakeT > 0) {
      run.wakeT -= step;
      if (run.wakeT < 0) run.wakeT = 0;
    } else {
      run.wakeT = 0;
    }
    if (run.wakeT > WAKE_EASE) run.wakeK = 1;
    else if (run.wakeT > 0) run.wakeK = run.wakeT / WAKE_EASE;
    else run.wakeK = 0;
    run.wakeOn = run.wakeT > 0;
  }

  function normPlayerHp(a) {
    var max = Number(a.playerMax);
    var hp = Number(a.playerHp);
    if (!isFinite(max) || max < 1) max = PLAYER_HP;
    if (!isFinite(hp)) hp = max;
    a.playerMax = max;
    a.playerHp = Math.max(0, Math.min(max, hp));
  }

  function resetLoopCombat(run) {
    var a = run.armada;
    a.playerHp = playerMaxHp(run);
    a.playerMax = playerMaxHp(run);
    a.playerCoolP = 0;
    a.playerCoolS = 0;
    a.playerFlash = 0;
    a.shake = 0;
    a.playerDown = 0;
    a.playerSinking = false;
    applyRunMeta(run);
    a.shots = [];
    a.smokes = [];
    a.smokeCd = 0;
    a.live = a.echoes.map(function (e) {
      var s = e.samples[0] || { x: run.port.x, z: run.port.y, hd: Math.PI };
      return {
        hp: ECHO_HP, max: ECHO_HP, sunk: false,
        x: s.x, z: s.z, hd: s.hd || Math.PI,
        coolP: 0.12, coolS: 0.12, smokeIdx: 0
      };
    });
  }

  function gunView(g) {
    return {
      x: g.x, z: g.z, hd: g.hd, hp: g.hp, max: g.max,
      alive: !!g.alive, sink: g.sink || 0, target: g.target,
      armored: !!g.armored,
      cracked: !!(g.crackedT > 0),
      crackedT: g.crackedT || 0
    };
  }

  function broadDmgAgainst(g) {
    if (g.armored && !(g.crackedT > 0)) return ARMOR_BROAD;
    return BROAD_DMG;
  }

  function writeView(run) {
    var a = run.armada;
    if (!a) { run.st.heistView = null; return; }
    var lay = a.layout;
    var pb = run.st.boats[0];
    run.st.heistView = {
      armada: true,
      hideDecor: true,
      gateOpen: 1,
      blocking: false,
      held: false,
      holders: [],
      crank: lay.crank,
      gate: lay.gate,
      vault: { x: lay.vault.x, z: lay.vault.z, r: lay.vault.r, taken: true },
      smokes: (a.smokes || []).map(function (s) {
        return { x: s.x, z: s.z, r: s.r, age: s.age, life: s.life };
      }),
      playerVeiled: pb ? inSmoke(a.smokes, pb.x, pb.y) : false,
      echoes: a.echoes.map(function (e, i) {
        var live = a.live[i];
        return {
          x: live.x, z: live.z, hd: live.hd, hp: live.hp, max: live.max,
          sunk: !!live.sunk, samples: e.samples, shots: e.shots
        };
      }),
      guns: a.guns.map(gunView),
      gun: gunView(a.guns[0]),
      beacons: (a.beacons || []).map(function (b) {
        return {
          x: b.x, z: b.z, hp: b.hp, max: b.max, alive: !!b.alive,
          pulseT: b.pulseT || 0, sink: b.sink || 0
        };
      }),
      bursts: (a.bursts || []).map(function (b) {
        return { x: b.x, z: b.z, t: b.t || 0, life: b.life || 0.55, kind: b.kind || 'wood', spin: b.spin || 0 };
      }),
      shots: a.shots.map(function (s) {
        return {
          x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1, t: s.t, dur: s.dur,
          done: !!s.done, who: s.who, hit: !!s.hit, side: s.side || 0, n: s.n || 0
        };
      }),
      flash: a.flash || 0,
      spawnFlash: a.spawnFlash || 0,
      tide: a.loop,
      treasure: false,
      playerHp: a.playerHp,
      playerMax: a.playerMax || PLAYER_HP,
      playerFlash: a.playerFlash || 0,
      shake: a.shake || 0,
      playerDown: a.playerDown || 0,
      playerSink: a.playerSinking ? Math.max(0, Math.min(1, 1 - (a.playerDown || 0) / SINK_T)) : 0,
      loopTime: a.time,
      loopPeriod: a.period,
      echoCount: a.echoes.length,
      echoPulse: a.spawnFlash || 0,
      newestEcho: a.echoes.length > 0 ? a.echoes.length - 1 : -1
    };
  }

  function returnToPort(run) {
    var b = run.st.boats[0];
    b.x = run.port.x + 1.6;
    b.y = run.port.y - 2.4;
    b.vx = 0;
    b.vy = 0;
    b.sp = 0;
    b.hd = Math.PI;
    b.grounded = false;
    run.groundedT = 0;
    run.shallow = 0;
    run.caughtT = 0;
    run.groundLock = false;
    run.inRing = true;
    run.wasInRing = true;
    run.boostT = 0;
    run.boostHeld = false;
    run.boostCd = 0;
  }

  function living(run) {
    var a = run.armada;
    var b = run.st.boats[0];
    var list = [{ id: 'player', i: -1, x: b.x, z: b.y, hd: b.hd, alive: true }];
    for (var i = 0; i < a.live.length; i++) {
      var e = a.live[i];
      if (e.sunk) continue;
      list.push({ id: 'echo' + i, i: i, x: e.x, z: e.z, hd: e.hd, alive: true });
    }
    return list;
  }

  function gunsAlive(a) {
    var n = 0;
    for (var i = 0; i < a.guns.length; i++) if (a.guns[i].alive) n++;
    return n;
  }

  function muzzle(x, z, hd, tx, tz, sideSign, reach) {
    var fx = Math.sin(hd);
    var fz = Math.cos(hd);
    var rx = -fz;
    var rz = fx;
    var dist = reach == null ? BROAD_REACH : reach;
    return { x: x + rx * sideSign * dist, z: z + rz * sideSign * dist, side: sideSign };
  }

  function fire(run, who, x, z, hd, targetId, tx, tz, dmg, sideSign, reach) {
    var m = muzzle(x, z, hd, tx, tz, sideSign, reach);
    var a = run.armada;
    a.shotN = (a.shotN || 0) + 1;
    a.shots.push({
      x0: m.x, z0: m.z, x1: tx, z1: tz, t: 0, dur: 0.52,
      dmg: dmg, who: who, target: targetId, done: false, hit: false, side: m.side, n: a.shotN,
      wave: a.endless ? a.wave : 0, active: true
    });
    run.events.push({ type: 'cannon', who: who, x: m.x, z: m.z, tx: tx, tz: tz });
  }

  function fireGun(run, gi, g, target) {
    fire(run, 'gun' + gi, g.x, g.z, g.hd, target.id, target.x, target.z, GUN_DMG, 0, GUN_REACH);
  }

  function hurt(run, target, dmg) {
    var a = run.armada;
    if (target === 'player' && a.ramShieldT > 0) return;
    a.flash = 0.18;
    if (target === 'player') {
      a.playerFlash = 0.2;
      a.shake = 0.22;
      if (a.playerSinking) return;
      normPlayerHp(a);
      a.playerHp = Math.max(0, a.playerHp - dmg);
      run.events.push({ type: 'hullHit', who: 'player', dmg: dmg, hp: a.playerHp });
      if (a.playerHp <= 0) {
        a.playerHp = 0;
        a.playerSinking = true;
        a.playerDown = SINK_T;
        run.events.push({ type: 'playerSunk', loop: a.loop, echoes: a.echoes.length });
      }
      return;
    }
    if (target && target.indexOf('gun') === 0) {
      var gi = target === 'gun' ? 0 : +target.slice(3);
      var g = a.guns[gi];
      if (a.endless && a.waveGuard > 0) return;
      if (!g || !g.alive || g.inactive) return;
      g.hp -= dmg;
      run.events.push({ type: 'hullHit', who: 'gun' + gi, dmg: dmg, hp: Math.max(0, g.hp) });
      if (g.hp <= 0) {
        var armoredAtDeath = !!g.armored;
        g.hp = 0;
        g.alive = false;
        g.sink = 0;
        if (a.endless && !g.inactive) {
          a.score += armoredAtDeath ? 200 : 100;
          if (a.score > a.bestScore) a.newBest = true;
          touchEndlessBest(a);
        }
        run.events.push({ type: 'sink', who: 'gun' + gi });
        maybeWin(run);
      }
      return;
    }
    if (target && target.indexOf('beacon') === 0) {
      var bi = +target.slice(6);
      var beacon = a.beacons && a.beacons[bi];
      if (a.endless && a.waveGuard > 0) return;
      if (!beacon || !beacon.alive || beacon.inactive) return;
      beacon.hp -= dmg;
      run.events.push({ type: 'hullHit', who: target, dmg: dmg, hp: Math.max(0, beacon.hp) });
      if (beacon.hp <= 0) {
        beacon.hp = 0;
        beacon.alive = false;
        beacon.sink = 0;
        if (a.endless && !beacon.inactive) {
          a.score += 250;
          if (a.score > a.bestScore) a.newBest = true;
          touchEndlessBest(a);
        }
        run.events.push({ type: 'beaconSink', who: target });
        maybeWin(run);
      }
      return;
    }
    if (target && target.indexOf('echo') === 0) {
      var i = +target.slice(4);
      var e = a.live[i];
      if (!e || e.sunk) return;
      e.hp -= dmg;
      run.events.push({ type: 'hullHit', who: target, dmg: dmg, hp: Math.max(0, e.hp) });
      if (e.hp <= 0) {
        e.hp = 0;
        e.sunk = true;
        run.events.push({ type: 'sink', who: target });
      }
    }
  }

  function moveEchoes(run) {
    var a = run.armada;
    for (var i = 0; i < a.echoes.length; i++) {
      var live = a.live[i];
      if (!live || live.sunk) continue;
      var s = sampleAt(a.echoes[i].samples, a.time);
      if (!s) continue;
      live.x = s.x;
      live.z = s.z;
      live.hd = s.hd;
    }
  }

  function settleCraft(run, body, dt, scale) {
    if (!window.TKSail || !TKSail.nudge) return;
    TKSail.nudge(run, body, dt, window.TKCore, scale);
  }

  function bandHunts(band, loop) {
    var b = band || 1;
    if (b <= 1) return true;
    if (b === 2) return loop >= 2;
    return loop >= 3;
  }

  function wakePatrollers(run) {
    var a = run.armada;
    var list = living(run);
    for (var gi = 0; gi < a.guns.length; gi++) {
      var g = a.guns[gi];
      if (g.inactive || !g.alive || g.woke) continue;
      if ((g.band || 1) < 2) continue;
      if (bandHunts(g.band, a.loop)) continue;
      for (var i = 0; i < list.length; i++) {
        if (hypot(list[i].x - g.x, list[i].z - g.z) <= BAND_WAKE_R) {
          g.woke = true;
          break;
        }
      }
    }
  }

  function hunterSet(run) {
    wakePatrollers(run);
    var a = run.armada;
    var set = {};
    for (var gi = 0; gi < a.guns.length; gi++) {
      var g = a.guns[gi];
      if (g.inactive || !g.alive) continue;
      if (g.woke || bandHunts(g.band, a.loop)) set[gi] = true;
    }
    return set;
  }

  function hunterCount(a) {
    if (!a || !a.guns) return 0;
    var n = 0;
    for (var i = 0; i < a.guns.length; i++) {
      var g = a.guns[i];
      if (g.inactive || !g.alive) continue;
      if (g.woke || bandHunts(g.band, a.loop)) n++;
    }
    return n;
  }

  function gunMayFire(run, a, target, g) {
    if (a.time < LOOP_GRACE) return false;
    if (!target || inSafeZone(run, target.x, target.z)) return false;
    if (g && run.armadaInView && !run.armadaInView(g.x, g.z)) return false;
    return true;
  }

  function gunCdForLoop(loop, layout, armada) {
    if (armada && armada.endless) return armada.waveCd || 2.4;
    var cd = layout && layout.gunCd;
    if (cd && cd.length) {
      if (loop <= 1) return cd[0];
      if (loop === 2) return cd.length > 1 ? cd[1] : cd[0];
      return cd.length > 2 ? cd[2] : cd[cd.length - 1];
    }
    if (loop <= 1) return 5;
    if (loop === 2) return 1.65;
    return GUN_CD;
  }

  function clampGunRing(run, g, hunting) {
    var cx = run.port.x;
    var cz = run.port.y;
    var r = hunting ? SAFE_ZONE_R + 0.4 : (g.minRing != null ? g.minRing : SAFE_ZONE_R + spawnMargin());
    var dx = g.x - cx;
    var dz = g.z - cz;
    var d = hypot(dx, dz);
    if (d >= r) return;
    if (d < 1e-4) { g.x = cx + r; g.z = cz; return; }
    var s = r / d;
    g.x = cx + dx * s;
    g.z = cz + dz * s;
  }

  function patrolGun(run, g, dt, speed, steerRate) {
    var p = g.route || {};
    var goal = g.ping
      ? { x: p.x != null ? p.x : g.spawnX, z: p.z != null ? p.z : g.spawnZ }
      : { x: p.x2 != null ? p.x2 : g.spawnX, z: p.z2 != null ? p.z2 : g.spawnZ };
    var patrolPad = g.minRing != null ? g.minRing - SAFE_ZONE_R : spawnMargin();
    goal = pushOutsideSafe(run, goal.x, goal.z, patrolPad);
    var dx = goal.x - g.x;
    var dz = goal.z - g.z;
    if (hypot(dx, dz) < 1.3) g.ping = g.ping ? 0 : 1;
    g.hd = steerTo(g.hd, Math.atan2(dx, dz), dt, steerRate);
    g.x += Math.sin(g.hd) * speed * dt;
    g.z += Math.cos(g.hd) * speed * dt;
  }

  function moveGuns(run, dt) {
    var a = run.armada;
    var list = living(run);
    var hunters = hunterSet(run);
    a._hunters = Object.keys(hunters).length;
    var maxX = (window.TKCore ? TKCore.C * TKCore.DX : 180) - 4;
    var maxZ = (window.TKCore ? TKCore.R * TKCore.DX : 220) - 4;
    var gScale = gunScale();
    for (var gi = 0; gi < a.guns.length; gi++) {
      var g = a.guns[gi];
      if (g.inactive) continue;
      if (!g.alive) { g.sink += dt; continue; }
      var target = null;
      var best = 1e9;
      for (var i = 0; i < list.length; i++) {
        if (inSafeZone(run, list[i].x, list[i].z)) continue;
        if (inSmoke(a.smokes, list[i].x, list[i].z)) continue;
        var d = hypot(list[i].x - g.x, list[i].z - g.z);
        if (d < best) { best = d; target = list[i]; }
      }
      var hunting = !!hunters[gi];
      if (hunting && target && best < 42) {
        g.target = target.id;
        var want = Math.atan2(target.x - g.x, target.z - g.z);
        g.hd = steerTo(g.hd, want, dt, 1.6);
        if (best > 17.5) {
          g.x += Math.sin(g.hd) * 4.6 * dt;
          g.z += Math.cos(g.hd) * 4.6 * dt;
        } else if (best < 6.5) {
          g.x -= Math.sin(g.hd) * 3.4 * dt;
          g.z -= Math.cos(g.hd) * 3.4 * dt;
        }
        if (g.cool <= 0 && best < GUN_DIST && best > 2.5 && gunMayFire(run, a, target, g)) {
          g.cool = gunCdForLoop(a.loop, a.layout, a);
          fireGun(run, gi, g, target);
        }
      } else {
        g.target = null;
        patrolGun(run, g, dt, hunting && !target ? 3.5 : 3.5, 0.9);
        if (!hunting && g.cool <= 0 && target && best < GUN_DIST && best > 2.5 && gunMayFire(run, a, target, g)) {
          g.cool = gunCdForLoop(a.loop, a.layout, a);
          fireGun(run, gi, g, target);
        }
      }
      if (g.cool > 0) g.cool -= dt;
      var chasing = hunting && target && best < 42;
      clampGunRing(run, g, chasing);
      var body = { x: g.x, y: g.z, vx: 0, vy: 0, hd: g.hd };
      settleCraft(run, body, dt, gScale);
      g.x = clamp(body.x, 4, maxX);
      g.z = clamp(body.y, 4, maxZ);
      g.hd = body.hd;
      ensureGunOnWater(run, g);
      if (inSafeZone(run, g.x, g.z)) {
        var out = pushOutsideSafe(run, g.x, g.z, 0.4);
        g.x = out.x;
        g.z = out.z;
      } else if (!chasing) {
        clampGunRing(run, g, false);
      }
    }
    separateLivingGuns(run, dt);
  }

  function considerBroadside(best, ship, sideSign, x, z, id, dmg) {
    var rel = sideOf(ship.x, ship.z, ship.hd, x, z);
    if (!rel || rel.dist >= BROAD_DIST || rel.dist <= 2.2 || rel.beam >= 0.72) return best;
    var onSide = rel.rel > 0 ? 1 : -1;
    if (onSide !== sideSign) return best;
    if (best && rel.dist >= best.dist) return best;
    return { id: id, x: x, z: z, dist: rel.dist, dmg: dmg };
  }

  function bestBroadsideTarget(run, ship, sideSign) {
    var a = run.armada;
    var best = null;
    var i;
    for (i = 0; i < a.guns.length; i++) {
      var g = a.guns[i];
      if (!g.alive) continue;
      best = considerBroadside(best, ship, sideSign, g.x, g.z, 'gun' + i, broadDmgAgainst(g));
    }
    var beacons = a.beacons || [];
    for (i = 0; i < beacons.length; i++) {
      var b = beacons[i];
      if (!b.alive) continue;
      best = considerBroadside(best, ship, sideSign, b.x, b.z, 'beacon' + i, BEACON_BROAD);
    }
    return best;
  }

  function broadsides(run, dt) {
    var a = run.armada;
    if (!a.guns || !a.guns.length) return;
    if (a.playerCoolP > 0) a.playerCoolP -= dt;
    if (a.playerCoolS > 0) a.playerCoolS -= dt;
    for (var i = 0; i < a.live.length; i++) {
      if (a.live[i].coolP > 0) a.live[i].coolP -= dt;
      if (a.live[i].coolS > 0) a.live[i].coolS -= dt;
    }
    var ships = living(run);
    for (var s = 0; s < ships.length; s++) {
      var ship = ships[s];
      var sides = [
        { sign: -1, cool: ship.i < 0 ? a.playerCoolP : a.live[ship.i].coolP, set: function (v) {
          if (ship.i < 0) a.playerCoolP = v; else a.live[ship.i].coolP = v;
        }},
        { sign: 1, cool: ship.i < 0 ? a.playerCoolS : a.live[ship.i].coolS, set: function (v) {
          if (ship.i < 0) a.playerCoolS = v; else a.live[ship.i].coolS = v;
        }}
      ];
      for (var si = 0; si < sides.length; si++) {
        var side = sides[si];
        if (side.cool > 0) continue;
        var near = bestBroadsideTarget(run, ship, side.sign);
        if (!near) continue;
        side.set(broadCdBase(a));
        fire(run, ship.id, ship.x, ship.z, ship.hd, near.id, near.x, near.z, near.dmg, side.sign, BROAD_REACH);
      }
    }
  }

  function stepShots(run, dt) {
    var a = run.armada;
    var shots = a.shots;
    var frameWave = a.endless ? a.wave : 0;
    for (var i = shots.length - 1; i >= 0; i--) {
      var s = shots[i];
      if (s.active === false) {
        shots.splice(i, 1);
        continue;
      }
      s.t += dt;
      if (!s.done && s.t >= s.dur) {
        s.done = true;
        var stale = a.endless && (
          a.waveGuard > 0 ||
          (s.wave != null && s.wave !== a.wave) ||
          (frameWave !== a.wave)
        );
        if (stale) {
          s.hit = false;
          s.active = false;
        } else {
          s.hit = true;
          hurt(run, s.target, s.dmg);
          if (a.endless && a.wave !== frameWave) {
            frameWave = a.wave;
          }
        }
      }
      if (s.t > s.dur + 0.48) shots.splice(i, 1);
    }
  }

  function pushSample(run) {
    var a = run.armada;
    var b = run.st.boats[0];
    a.recording.push({
      t: +a.time.toFixed(3),
      x: b.x, z: b.y, hd: b.hd
    });
  }

  function finishSink(run) {
    var a = run.armada;
    if (a.endless) {
      a.over = true;
      a.playerDown = 0;
      a.playerSinking = true;
      touchEndlessBest(a);
      run.events.push({
        type: 'endlessOver',
        score: a.score,
        wave: a.wave,
        bestScore: a.bestScore,
        bestWave: a.bestWave,
        newBest: !!a.newBest
      });
      writeView(run);
      return;
    }
    var kept = a.echoes.length;
    var loop = a.loop;
    a.playerDown = 0;
    a.playerSinking = false;
    a.recording = [];
    a.acc = 0;
    a.time = 0;
    resetLoopCombat(run);
    returnToPort(run);
    run.events.push({ type: 'sunkRedo', loop: loop, echoes: kept });
    writeView(run);
  }

  function noteWaveArrival(run) {
    var a = run.armada;
    var band = 0;
    var text = '';
    if (a.loop === 2) {
      band = 2;
      text = 'Flankers closing in';
    } else if (a.loop === 3) {
      band = 3;
      text = 'Far gunboats incoming';
    } else return;
    for (var i = 0; i < a.guns.length; i++) {
      if (a.guns[i].alive && a.guns[i].band === band) {
        run.events.push({ type: 'waveArrival', band: band, text: text, pulse: 2 });
        return;
      }
    }
  }

  function pushBurst(a, x, z, kind) {
    if (!a.bursts) a.bursts = [];
    a.bursts.push({
      x: x, z: z, t: 0, life: 0.55, kind: kind || 'wood', spin: (a.ramHits || 0) * 0.7
    });
    if (a.bursts.length > 8) a.bursts.shift();
  }

  function knockGunBack(run, g, px, pz) {
    var dx = g.x - px;
    var dz = g.z - pz;
    var dist = hypot(dx, dz);
    if (dist < 1e-3) { dx = 1; dz = 0; dist = 1; }
    var nx = dx / dist;
    var nz = dz / dist;
    var bestX = g.x;
    var bestZ = g.z;
    var maxX = (window.TKCore ? TKCore.C * TKCore.DX : 180) - 4;
    var maxZ = (window.TKCore ? TKCore.R * TKCore.DX : 220) - 4;
    for (var s = 0.5; s <= RAM_KNOCK + 1e-6; s += 0.5) {
      var x = clamp(g.x + nx * s, 4, maxX);
      var z = clamp(g.z + nz * s, 4, maxZ);
      if (!gunOnWater(run, x, z, g.hd)) break;
      if (!isPlayerReachable(run, x, z)) break;
      if (inSafeZone(run, x, z)) break;
      bestX = x;
      bestZ = z;
    }
    g.x = bestX;
    g.z = bestZ;
  }

  function nudgePlayerFrom(run, bx, bz) {
    var b = run.st.boats[0];
    var dx = b.x - bx;
    var dz = b.y - bz;
    var dist = hypot(dx, dz);
    if (dist < 1e-3) { dx = 0; dz = 1; dist = 1; }
    var nx = dx / dist;
    var nz = dz / dist;
    var tries = [RAM_NUDGE, 1.0, 0.6];
    for (var i = 0; i < tries.length; i++) {
      var x = b.x + nx * tries[i];
      var z = b.y + nz * tries[i];
      if (!playerFloatable(run, x, z, b.hd)) continue;
      b.x = x;
      b.y = z;
      break;
    }
    var into = b.vx * -nx + b.vy * -nz;
    if (into > 0) {
      b.vx += nx * into;
      b.vy += nz * into;
    }
  }

  function armRam(run, a) {
    a.ramCooldown = RAM_COOL;
    a.ramShieldT = RAM_COOL;
    a.ramHits = (a.ramHits || 0) + 1;
  }

  function boostRam(run) {
    var a = run.armada;
    if (!a || !a.ramUnlocked || a.playerSinking) return;
    if (!(run.wakeT > 0) || a.ramCooldown > 0) return;
    var b = run.st.boats[0];
    if (!b) return;
    var best = null;
    var bestD = 1e9;
    var i;
    for (i = 0; i < a.guns.length; i++) {
      var g = a.guns[i];
      if (!g.alive) continue;
      var d = hypot(g.x - b.x, g.z - b.y);
      if (d <= RAM_GUN_R && d < bestD) {
        bestD = d;
        best = { kind: 'gun', i: i, d: d };
      }
    }
    var beacons = a.beacons || [];
    for (i = 0; i < beacons.length; i++) {
      var beacon = beacons[i];
      if (!beacon.alive) continue;
      var db = hypot(beacon.x - b.x, beacon.z - b.y);
      if (db <= RAM_BEACON_R && db < bestD) {
        bestD = db;
        best = { kind: 'beacon', i: i, d: db };
      }
    }
    if (!best) return;
    if (best.kind === 'gun') {
      var gun = a.guns[best.i];
      hurt(run, 'gun' + best.i, RAM_DMG);
      knockGunBack(run, gun, b.x, b.y);
      armRam(run, a);
      if (gun.armored && gun.alive) {
        var wasCracked = gun.crackedT > 0;
        gun.crackedT = ARMOR_CRACK_T;
        pushBurst(a, (b.x + gun.x) * 0.5, (b.y + gun.z) * 0.5, 'spark');
        if (!wasCracked) {
          run.events.push({ type: 'armorCrack', who: 'gun' + best.i, x: gun.x, z: gun.z });
        }
      } else {
        pushBurst(a, (b.x + gun.x) * 0.5, (b.y + gun.z) * 0.5, 'wood');
      }
      run.events.push({ type: 'ram', kind: 'gun', x: gun.x, z: gun.z });
      return;
    }
    var target = beacons[best.i];
    hurt(run, 'beacon' + best.i, RAM_DMG);
    nudgePlayerFrom(run, target.x, target.z);
    armRam(run, a);
    pushBurst(a, target.x, target.z, 'spark');
    run.events.push({ type: 'ram', kind: 'beacon', x: target.x, z: target.z });
  }

  function gunCollision(run) {
    var a = run.armada;
    if (!a || !a.ramUnlocked || a.playerSinking || a.ramShieldT > 0) return;
    var b = run.st.boats[0];
    if (!b || inSafeZone(run, b.x, b.y)) return;
    for (var i = 0; i < a.guns.length; i++) {
      var g = a.guns[i];
      if (!g.alive || g.touchCd > 0) continue;
      if (hypot(g.x - b.x, g.z - b.y) > RAM_COLLIDE_R) continue;
      g.touchCd = 0.7;
      hurt(run, 'player', GUN_DMG);
      if (a.playerSinking || a.ramShieldT > 0) return;
    }
  }

  function tickArmadaAmbient(run, dt) {
    var a = run.armada;
    if (!a) return;
    if (a.ramShieldT > 0) a.ramShieldT = Math.max(0, a.ramShieldT - dt);
    if (a.ramCooldown > 0) a.ramCooldown = Math.max(0, a.ramCooldown - dt);
    if (a.waveGuard > 0) a.waveGuard = Math.max(0, a.waveGuard - dt);
    var guns = a.guns || [];
    for (var gi = 0; gi < guns.length; gi++) {
      if (guns[gi].touchCd > 0) guns[gi].touchCd = Math.max(0, guns[gi].touchCd - dt);
      if (guns[gi].crackedT > 0) {
        guns[gi].crackedT = Math.max(0, guns[gi].crackedT - dt);
      }
    }
    var beacons = a.beacons || [];
    for (var i = 0; i < beacons.length; i++) {
      var beacon = beacons[i];
      if (beacon.pulseT > 0) beacon.pulseT = Math.max(0, beacon.pulseT - dt);
      if (!beacon.alive) beacon.sink += dt;
    }
    var bursts = a.bursts || [];
    for (var j = bursts.length - 1; j >= 0; j--) {
      bursts[j].t += dt;
      if (bursts[j].t >= bursts[j].life) bursts.splice(j, 1);
    }
  }

  function beaconLoopHeal(run) {
    var a = run.armada;
    var beacons = a.beacons || [];
    if (!beacons.length || a.loop < 2) return;
    var living = 0;
    var i;
    for (i = 0; i < beacons.length; i++) {
      if (!beacons[i].alive) continue;
      living++;
      beacons[i].pulseT = 1.6;
    }
    if (!living) return;
    var healed = 0;
    var guns = a.guns || [];
    for (i = 0; i < guns.length; i++) {
      var g = guns[i];
      if (!g.alive) continue;
      var before = g.hp;
      var next = before + BEACON_HEAL * living;
      if (next > g.max) next = g.max;
      if (next < 0) next = 0;
      g.hp = next;
      if (next > before + 1e-6) healed++;
    }
    if (healed > 0) {
      run.events.push({ type: 'beaconHeal', text: 'Beacon healed gunboats', healed: healed });
    }
  }

  function spawnSmoke(run, x, z, who) {
    var a = run.armada;
    if (!a) return;
    if (!a.smokes) a.smokes = [];
    var life = smokeLifeBase(run.armada);
    a.smokes.push({ x: x, z: z, r: SMOKE_R, age: 0, life: life, who: who || 'player' });
    if (a.smokes.length > MAX_SMOKES) a.smokes.shift();
    run.events.push({ type: 'smoke', who: who || 'player', x: x, z: z });
  }

  function dropSmoke(run) {
    var a = run && run.armada;
    if (!a || a.won || a.over || a.playerSinking) return { ok: false, reason: 'off' };
    if (a.smokeCd > 0.01) return { ok: false, reason: 'cd', cd: a.smokeCd };
    var b = run.st.boats[0];
    if (!b) return { ok: false, reason: 'boat' };
    var sx = b.x - Math.sin(b.hd) * 2.5;
    var sz = b.y - Math.cos(b.hd) * 2.5;
    var cdBase = smokeCdBase(a);
    a.smokeCd = cdBase;
    if (!a.recSmokes) a.recSmokes = [];
    a.recSmokes.push({ t: +a.time.toFixed(3), x: sx, z: sz });
    spawnSmoke(run, sx, sz, 'player');
    writeView(run);
    return { ok: true, cd: cdBase, x: sx, z: sz };
  }

  function tickSmokes(run, dt) {
    var a = run.armada;
    if (!a) return;
    if (a.smokeCd > 0) a.smokeCd = Math.max(0, a.smokeCd - dt);
    if (!a.smokes) a.smokes = [];
    for (var i = a.smokes.length - 1; i >= 0; i--) {
      a.smokes[i].age += dt;
      if (a.smokes[i].age >= a.smokes[i].life) a.smokes.splice(i, 1);
    }
    for (var ei = 0; ei < a.echoes.length; ei++) {
      var e = a.echoes[ei];
      var live = a.live[ei];
      if (!live || live.sunk || !e.smokes || !e.smokes.length) continue;
      while (live.smokeIdx < e.smokes.length && e.smokes[live.smokeIdx].t <= a.time) {
        var sm = e.smokes[live.smokeIdx++];
        spawnSmoke(run, sm.x, sm.z, 'echo' + ei);
      }
    }
  }

  function endLoop(run) {
    var a = run.armada;
    if (!a || a.won || a.over) return { ok: false, reason: a && a.over ? 'over' : 'won' };
    if (!a.recording.length) {
      var b = run.st.boats[0];
      a.recording.push({ t: 0, x: b.x, z: b.y, hd: b.hd });
    }
    a.echoes.push({ samples: a.recording.slice(), shots: [], smokes: (a.recSmokes || []).slice() });
    var cap = (a.layout && a.layout.maxEchoes) || MAX_ECHOES;
    if (a.echoes.length > cap) {
      a.echoes.shift();
      run.events.push({ type: 'echoDrop', cap: cap });
    }
    a.loop += 1;
    a.recording = [];
    a.recSmokes = [];
    a.acc = 0;
    a.time = 0;
    a.spawnFlash = 0.42;
    run.events.push({ type: 'echoSpawn', loop: a.loop, echoes: a.echoes.length });
    noteWaveArrival(run);
    resetLoopCombat(run);
    returnToPort(run);
    beaconLoopHeal(run);
    writeView(run);
    return { ok: true, loop: a.loop, echoes: a.echoes.length };
  }

  function syncArmadaEngine(run) {
    if (window.TKSail && TKSail.applyEngine) TKSail.applyEngine(run);
    run._armadaReach = null;
  }

  function attach(run, level) {
    if (!run) return null;
    if (!level || !level.armada) {
      run.armada = null;
      if (run.st) run.st.heistView = null;
      return null;
    }
    run.heist = null;
    var lay = level.armada;
    if (lay && lay.endless) {
      run.armada = makeEndlessState(lay, run);
      run.armada.endless = true;
      if (run.dailyReef) {
        run.armada.dailyReef = true;
        var dayKey = run.dailyDayKey || (window.TKMeta && TKMeta.utcDayKey ? TKMeta.utcDayKey() : '');
        run.armada.dailySeed = run.dailySeed || (window.TKMeta ? TKMeta.dailySeed(dayKey) : 0);
        if (window.TKMeta && dayKey) {
          var dayRec = TKMeta.loadDaily();
          if (dayRec.day === dayKey) {
            run.armada.bestScore = dayRec.bestScore | 0;
            run.armada.bestWave = dayRec.bestWave | 0;
          }
        }
      }
      run.armada.wave = 1;
      run.armada.score = 0;
      run.armada.over = false;
      run.armada.newBest = false;
      resetLoopCombat(run);
      returnToPort(run);
      applyEndlessWave(run, run.armada, 1);
    } else {
      run.armada = makeState(lay, run);
      resetLoopCombat(run);
      returnToPort(run);
      writeView(run);
    }
    applyRunMeta(run);
    syncArmadaEngine(run);
    return snapshot(run);
  }

  function pre(run) {
    if (!run || !run.armada || !run.obstacles) return;
    run.obstacles.gate = null;
  }

  function post(run, dt) {
    if (!run || !run.armada || !(dt > 0)) return;
    var a = run.armada;
    tickArmadaAmbient(run, dt);
    if (a.over) { writeView(run); return; }
    if (a.won) { writeView(run); return; }
    a.time += dt;
    if (a.flash > 0) a.flash -= dt;
    if (a.spawnFlash > 0) a.spawnFlash -= dt;
    if (a.playerFlash > 0) a.playerFlash -= dt;
    if (a.shake > 0) a.shake -= dt;
    moveEchoes(run);
    layEchoWakes(run);
    tickSmokes(run, dt);
    moveGuns(run, dt);
    boostRam(run);
    gunCollision(run);
    broadsides(run, dt);
    stepShots(run, dt);
    if (a.playerSinking) {
      a.playerDown -= dt;
      if (a.playerDown <= 0) {
        finishSink(run);
        return;
      }
    }
    a.acc += dt;
    if (a.acc >= SAMPLE_DT) {
      a.acc = 0;
      pushSample(run);
    }
    if (a.playerSinking) { writeView(run); return; }
    if (a.time >= a.period) {
      endLoop(run);
      return;
    }
    writeView(run);
  }

  function forceLoopEnd(run) {
    if (!run || !run.armada) return { ok: false, reason: 'off' };
    var a = run.armada;
    if (a.over) return { ok: false, reason: 'over' };
    if (a.won) return { ok: false, reason: 'won' };
    a.time = a.period;
    return endLoop(run);
  }

  function reset(run) {
    if (!run || !run.armada) return { ok: false, reason: 'off' };
    var layout = run.armada.layout;
    if (layout && layout.endless) {
      run.armada = makeEndlessState(layout, run);
      run.armada.endless = true;
      if (run.dailyReef) {
        run.armada.dailyReef = true;
        run.armada.dailySeed = run.dailySeed || (window.TKMeta ? TKMeta.dailySeed(run.dailyDayKey || '') : 0);
      }
      run.armada.wave = 1;
      run.armada.score = 0;
      run.armada.over = false;
      run.armada.newBest = false;
      resetLoopCombat(run);
      returnToPort(run);
      applyEndlessWave(run, run.armada, 1);
    } else {
      run.armada = makeState(layout, run);
      resetLoopCombat(run);
      returnToPort(run);
      writeView(run);
    }
    applyRunMeta(run);
    syncArmadaEngine(run);
    run.events.push({ type: 'armadaReset' });
    return { ok: true, loop: 1, echoes: 0 };
  }

  function endlessClearWave(run) {
    var a = run && run.armada;
    if (!a || !a.endless || a.over) return { ok: false, reason: 'off' };
    var startWave = a.wave;
    var i;
    for (i = 0; i < a.guns.length; i++) {
      if (a.wave !== startWave) break;
      var g = a.guns[i];
      if (!g.inactive && g.alive) hurt(run, 'gun' + i, g.hp);
    }
    var beacons = a.beacons || [];
    for (i = 0; i < beacons.length; i++) {
      if (a.wave !== startWave) break;
      if (!beacons[i].inactive && beacons[i].alive) hurt(run, 'beacon' + i, beacons[i].hp);
    }
    writeView(run);
    return { ok: true, score: a.score, wave: a.wave, startWave: startWave };
  }

  function sinkGun(run, index) {
    var a = run.armada;
    if (!a || !a.guns) return { ok: false, reason: 'off' };
    var gi = index | 0;
    var g = a.guns[gi];
    if (!g || !g.alive) return { ok: false, reason: 'gun' };
    hurt(run, 'gun' + gi, g.hp);
    writeView(run);
    return { ok: true, index: gi, alive: !!g.alive };
  }

  function gunSpawnAudit(run) {
    var a = run.armada;
    if (!a || !a.guns) return null;
    var ring = SAFE_ZONE_R + spawnMargin();
    return a.guns.map(function (g, i) {
      return {
        i: i,
        x: g.x,
        z: g.z,
        spawnX: g.spawnX,
        spawnZ: g.spawnZ,
        distPort: ringDist(run, g.x, g.z),
        minRing: ring,
        onWater: gunOnWater(run, g.x, g.z, g.hd),
        outsideRing: ringDist(run, g.x, g.z) >= ring - 0.15,
        reachable: isPlayerReachable(run, g.x, g.z)
      };
    });
  }

  function snapshot(run) {
    var a = run.armada;
    if (!a) return null;
    var mesh = run.gunMeshAudit ? run.gunMeshAudit() : null;
    var pb = run.st && run.st.boats && run.st.boats[0];
    return {
      level: a.level || 1,
      gunTotal: a.gunTotal || a.guns.length,
      beacons: (a.beacons || []).map(function (b, i) {
        return { i: i, x: b.x, z: b.z, hp: b.hp, max: b.max, alive: !!b.alive, pulseT: b.pulseT || 0 };
      }),
      beaconsAlive: beaconsAlive(a),
      beaconsTotal: a.beaconTotal || 0,
      ramUnlocked: !!a.ramUnlocked,
      ramHits: a.ramHits || 0,
      ramShieldT: a.ramShieldT || 0,
      ramCooldown: a.ramCooldown || 0,
      smokes: (a.smokes || []).length,
      smokeCd: a.smokeCd || 0,
      smokeMaxCd: SMOKE_CD,
      playerVeiled: pb ? inSmoke(a.smokes, pb.x, pb.y) : false,
      loop: a.loop,
      time: a.time,
      period: a.period,
      echoes: a.echoes.length,
      echoCount: a.echoes.length,
      gunsAlive: gunsAlive(a),
      gunMeshesVisible: mesh ? mesh.gunMeshesVisible : null,
      gunMeshes: mesh ? mesh.guns : null,
      hunters: hunterCount(a),
      graceRemaining: Math.max(0, LOOP_GRACE - a.time),
      safeZoneRadius: SAFE_ZONE_R,
      guns: a.guns.map(function (g, i) {
        return {
          i: i, x: g.x, z: g.z, hp: g.hp, alive: !!g.alive, sink: g.sink || 0,
          band: g.band || 1, woke: !!g.woke,
          armored: !!g.armored, cracked: !!(g.crackedT > 0), crackedT: g.crackedT || 0
        };
      }),
      won: !!a.won,
      endless: !!a.endless,
      over: !!a.over,
      wave: a.wave || 0,
      score: a.score || 0,
      bestScore: a.bestScore || 0,
      bestWave: a.bestWave || 0,
      newBest: !!a.newBest,
      waveGunTotal: a.waveGunTotal || 0,
      waveBeaconTotal: a.waveBeaconTotal || 0,
      waveGunsAlive: a.endless ? activeGunsAlive(a) : gunsAlive(a),
      waveBeaconsAlive: a.endless ? activeBeaconsAlive(a) : beaconsAlive(a),
      playerHp: a.playerHp,
      countdown: Math.max(0, a.period - a.time)
    };
  }

  return {
    attach: attach,
    pre: pre,
    post: post,
    wakeBoost: wakeBoost,
    dropSmoke: dropSmoke,
    endLoop: endLoop,
    forceLoopEnd: forceLoopEnd,
    reset: reset,
    sinkGun: sinkGun,
    endlessClearWave: endlessClearWave,
    snapshot: snapshot,
    ramState: function (run) {
      var a = run && run.armada;
      return {
        unlocked: !!(a && a.ramUnlocked),
        shieldT: a && a.ramShieldT > 0 ? a.ramShieldT : 0,
        cooldown: a && a.ramCooldown > 0 ? a.ramCooldown : 0,
        hits: a && a.ramHits ? a.ramHits : 0
      };
    },
    gunOnWater: gunOnWater,
    gunSpawnAudit: gunSpawnAudit,
    playerReachMeta: playerReachMeta,
    isPlayerReachable: isPlayerReachable,
    MAX_ECHOES: MAX_ECHOES,
    ECHO_HP: ECHO_HP,
    GUN_HP: GUN_HP,
    SAFE_ZONE_R: SAFE_ZONE_R,
    LOOP_GRACE: LOOP_GRACE,
    SMOKE_CD: SMOKE_CD,
    SMOKE_R: SMOKE_R,
    applyRunMeta: applyRunMeta,
    smokeCdBase: smokeCdBase
  };
})();