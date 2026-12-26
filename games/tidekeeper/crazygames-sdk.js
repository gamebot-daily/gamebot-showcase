/**
 * Lightweight CrazyGames SDK v3 wrapper. Safe no-ops off-platform.
 */
(function (global) {
  var mutedByAd = false;
  var prevMute = null;

  function sdk() {
    try {
      return global.CrazyGames && global.CrazyGames.SDK;
    } catch (e) {
      return null;
    }
  }

  function safeCall(fn) {
    try {
      var s = sdk();
      if (s && typeof s[fn] === 'function') s[fn]();
    } catch (e) { /* noop */ }
  }

  var CG = {
    available: function () {
      return !!sdk();
    },
    gameplayStart: function () {
      safeCall('gameplayStart');
    },
    gameplayStop: function () {
      safeCall('gameplayStop');
    },
    happytime: function () {
      safeCall('happytime');
    },
    muteForAd: function () {
      if (mutedByAd) return;
      mutedByAd = true;
      try {
        var raw = localStorage.getItem('tidekeeper.sail1.mute');
        prevMute = raw === 'true';
      } catch (e) {
        prevMute = false;
      }
      if (typeof global.__tkAdMute === 'function') global.__tkAdMute(true);
    },
    unmuteAfterAd: function () {
      if (!mutedByAd) return;
      mutedByAd = false;
      if (typeof global.__tkAdMute === 'function') global.__tkAdMute(prevMute === true);
      prevMute = null;
    },
    requestAd: function (kind) {
      var s = sdk();
      if (!s || typeof s.ad !== 'object' || typeof s.ad.requestAd !== 'function') {
        return Promise.resolve({ shown: false });
      }
      return new Promise(function (resolve) {
        var done = false;
        function finish(shown) {
          if (done) return;
          done = true;
          resolve({ shown: !!shown });
        }
        try {
          CG.muteForAd();
          s.ad.requestAd(kind || 'midgame', {
            adFinished: function () {
              CG.unmuteAfterAd();
              finish(true);
            },
            adError: function () {
              CG.unmuteAfterAd();
              finish(false);
            }
          });
        } catch (e) {
          CG.unmuteAfterAd();
          finish(false);
        }
      });
    }
  };

  global.TKCrazyGames = CG;
})(typeof window !== 'undefined' ? window : globalThis);