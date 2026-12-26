/* On-demand script loader. Boot stays small; heavy optional files load on first use.
 * Data Saver asks before any optional download over ~100KB gzip. */
(function (W) {
  "use strict";
  var pending = {};
  var SAVE_KEY = "afa-data-saver";

  function dataSaverOn() {
    try {
      if (localStorage.getItem(SAVE_KEY) === "1") return true;
    } catch (e) {}
    var c = W.navigator && W.navigator.connection;
    return !!(c && c.saveData);
  }

  function setDataSaver(on) {
    try { localStorage.setItem(SAVE_KEY, on ? "1" : "0"); } catch (e) {}
  }

  function loadScript(src) {
    if (pending[src]) return pending[src];
    pending[src] = new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-lazy-src="' + src + '"]');
      if (existing && existing.dataset.loaded === "1") { resolve(); return; }
      var s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.dataset.lazySrc = src;
      s.onload = function () { s.dataset.loaded = "1"; resolve(); };
      s.onerror = function () { reject(new Error("Failed to load " + src)); };
      document.head.appendChild(s);
    });
    return pending[src];
  }

  function confirmHeavy(label, gzipLabel) {
    if (!dataSaverOn()) return Promise.resolve(true);
    var ok = W.confirm(label + " is about " + gzipLabel + ". Download it now?");
    return Promise.resolve(!!ok);
  }

  function loadAll(list) {
    return list.reduce(function (chain, src) {
      return chain.then(function () { return loadScript(src); });
    }, Promise.resolve());
  }

  var V = "069";
  W.AFALazy = {
    dataSaverOn: dataSaverOn,
    setDataSaver: setDataSaver,
    loadScript: loadScript,
    confirmHeavy: confirmHeavy,
    careers: function () {
      return confirmHeavy("Player careers", "0.44MB").then(function (ok) {
        if (!ok) return false;
        return loadAll([
          "careers/careers-data.js?v=" + V,
          "careers/careers-ui.js?v=" + V,
          "careers/players-tab.js?v=" + V
        ]).then(function () { return true; });
      });
    },
    profiles: function () {
      return confirmHeavy("Player profiles", "0.62MB").then(function (ok) {
        if (!ok) return false;
        return loadScript("careers/profiles-data.js?v=" + V).then(function () { return true; });
      });
    },
    stats: function () {
      if (W.AFA_STATS_2025) return Promise.resolve(true);
      return loadScript("js/stats-2025.js?v=" + V).then(function () { return true; });
    },
    workspace: function () {
      return loadAll([
        "js/workspace-data.js?v=" + V,
        "js/league-scout.js?v=" + V,
        "js/workspace-ui.js?v=" + V
      ]).then(function () { return true; });
    }
  };
})(window);
