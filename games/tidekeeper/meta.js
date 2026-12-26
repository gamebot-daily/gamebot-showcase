/** Persistent Salvage Coins + Drydock ship upgrades (tk_meta_v1). */
var TKMeta = (function () {
  var STORE_KEY = 'tk_meta_v1';
  var DAILY_KEY = 'tk_daily_reef_v1';

  var SPECS = [
    {
      id: 'hull',
      name: 'Reinforced Hull',
      desc: ['+1 max hull HP', '+2 max hull HP', '+3 max hull HP'],
      costs: [35, 75, 140],
      hullBonus: [1, 2, 3]
    },
    {
      id: 'broad',
      name: 'Twin Broadsides',
      desc: ['+12% cannon & Echo reload', '+24% cannon & Echo reload', '+36% cannon & Echo reload'],
      costs: [30, 70, 130],
      fireRate: [0.12, 0.24, 0.36]
    },
    {
      id: 'rudder',
      name: 'Wake Rudder',
      desc: ['+8% boat speed & wake boost', '+16% boat speed & wake boost', '+24% boat speed & wake boost'],
      costs: [30, 70, 130],
      speed: [0.08, 0.16, 0.24],
      wakeBonus: [0.25, 0.5, 0.75]
    },
    {
      id: 'smoke',
      name: 'Thick Smoke',
      desc: ['−1.5s Smoke CD · +1s cloud', '−3s Smoke CD · +2s cloud', '−4.5s Smoke CD · +3s cloud'],
      costs: [28, 65, 120],
      smokeCd: [1.5, 3, 4.5],
      smokeLife: [1, 2, 3]
    }
  ];

  function emptyStore() {
    return { coins: 0, up: { hull: 0, broad: 0, rudder: 0, smoke: 0 }, cleared: {} };
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      if (!parsed || typeof parsed !== 'object') return emptyStore();
      parsed.coins = parsed.coins | 0;
      parsed.up = parsed.up && typeof parsed.up === 'object' ? parsed.up : {};
      parsed.cleared = parsed.cleared && typeof parsed.cleared === 'object' ? parsed.cleared : {};
      return parsed;
    } catch (e) {
      return emptyStore();
    }
  }

  function save(store) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (e) {}
  }

  function utcDayKey(d) {
    d = d || new Date();
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }

  function loadDaily() {
    try {
      var raw = localStorage.getItem(DAILY_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveDaily(data) {
    try {
      localStorage.setItem(DAILY_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  function dailySeed(dayKey) {
    var s = 0;
    var str = String(dayKey || utcDayKey());
    for (var i = 0; i < str.length; i++) s = ((s << 5) - s + str.charCodeAt(i)) | 0;
    return (s >>> 0) || 1;
  }

  function tier(store, id) {
    store = store || load();
    var n = store.up && store.up[id] != null ? store.up[id] | 0 : 0;
    return n < 0 ? 0 : n > 3 ? 3 : n;
  }

  function modifiers(store) {
    store = store || load();
    var hull = 0;
    var rate = 0;
    var speed = 0;
    var wakeBonus = 0;
    var smokeCd = 0;
    var smokeLife = 0;
    for (var i = 0; i < SPECS.length; i++) {
      var sp = SPECS[i];
      var t = tier(store, sp.id);
      if (t < 1) continue;
      var idx = t - 1;
      if (sp.hullBonus) hull = sp.hullBonus[idx];
      if (sp.fireRate) rate = sp.fireRate[idx];
      if (sp.speed) speed = sp.speed[idx];
      if (sp.wakeBonus) wakeBonus = sp.wakeBonus[idx];
      if (sp.smokeCd) smokeCd = sp.smokeCd[idx];
      if (sp.smokeLife) smokeLife = sp.smokeLife[idx];
    }
    return {
      hullBonus: hull | 0,
      broadMult: rate > 0 ? 1 / (1 + rate) : 1,
      speedMult: 1 + speed,
      wakeLifeBonus: wakeBonus,
      smokeCdReduce: smokeCd,
      smokeLifeBonus: smokeLife
    };
  }

  function addCoins(amount, store) {
    store = store || load();
    var n = amount | 0;
    if (n <= 0) return store.coins | 0;
    store.coins = (store.coins | 0) + n;
    save(store);
    return store.coins | 0;
  }

  function missionCoinAward(kind, star, firstClear) {
    var base = kind === 'armada' ? 22 : 20;
    var starBonus = star === 'gold' ? 18 : star === 'silver' ? 10 : star === 'bronze' ? 4 : 0;
    var fc = firstClear ? 20 : 0;
    return base + starBonus + fc;
  }

  function specById(id) {
    for (var i = 0; i < SPECS.length; i++) if (SPECS[i].id === id) return SPECS[i];
    return null;
  }

  function upgradeView(store) {
    store = store || load();
    var list = [];
    for (var i = 0; i < SPECS.length; i++) {
      var sp = SPECS[i];
      var t = tier(store, sp.id);
      var maxed = t >= 3;
      var cost = maxed ? 0 : sp.costs[t];
      list.push({
        id: sp.id,
        name: sp.name,
        tier: t,
        maxed: maxed,
        cost: cost,
        desc: maxed ? sp.desc[2] : sp.desc[t],
        afford: !maxed && (store.coins | 0) >= cost
      });
    }
    return list;
  }

  function buyUpgrade(id) {
    var store = load();
    var sp = specById(id);
    if (!sp) return { ok: false, reason: 'unknown' };
    var t = tier(store, id);
    if (t >= 3) return { ok: false, reason: 'maxed' };
    var cost = sp.costs[t];
    if ((store.coins | 0) < cost) return { ok: false, reason: 'coins' };
    store.coins -= cost;
    store.up[id] = t + 1;
    save(store);
    return { ok: true, coins: store.coins, tier: t + 1 };
  }

  function touchDailyPlay() {
    var day = utcDayKey();
    var data = loadDaily();
    var prev = data.lastPlayDay || '';
    var streak = data.streak | 0;
    if (prev) {
      var prevD = new Date(prev + 'T00:00:00Z');
      var todayD = new Date(day + 'T00:00:00Z');
      var diff = (todayD - prevD) / 86400000;
      if (diff === 1) streak += 1;
      else if (diff > 1) streak = 1;
      else if (diff === 0) { /* same day */ }
      else streak = 1;
    } else {
      streak = 1;
    }
    if (prev !== day) data.lastPlayDay = day;
    data.streak = Math.max(1, streak);
    data.day = day;
    saveDaily(data);
    return data;
  }

  function recordDailyScore(score, wave) {
    var day = utcDayKey();
    var data = loadDaily();
    if (data.day !== day) {
      data.day = day;
      data.bestScore = 0;
      data.bestWave = 0;
    }
    score = score | 0;
    wave = wave | 0;
    if (score > (data.bestScore | 0)) data.bestScore = score;
    if (wave > (data.bestWave | 0)) data.bestWave = wave;
    saveDaily(data);
    return data;
  }

  return {
    STORE_KEY: STORE_KEY,
    DAILY_KEY: DAILY_KEY,
    SPECS: SPECS,
    load: load,
    save: save,
    utcDayKey: utcDayKey,
    dailySeed: dailySeed,
    loadDaily: loadDaily,
    tier: tier,
    modifiers: modifiers,
    addCoins: addCoins,
    missionCoinAward: missionCoinAward,
    upgradeView: upgradeView,
    buyUpgrade: buyUpgrade,
    touchDailyPlay: touchDailyPlay,
    recordDailyScore: recordDailyScore
  };
})();