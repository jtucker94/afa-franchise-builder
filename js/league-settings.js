/* League settings, presets, share codes, and CPU identity. All simulated. */
(function (W) {
  "use strict";
  var PRESETS = {
    "win-now": { label: "Win Now", difficulty: 1, injuryRate: 1, tradeGreed: 1.1, capGrowth: 1.05, developmentSpeed: 1 },
    youth: { label: "Youth Movement", difficulty: 1, injuryRate: 1, tradeGreed: 0.9, capGrowth: 1.05, developmentSpeed: 1.25 },
    "cap-hell": { label: "Cap Hell", difficulty: 1.1, injuryRate: 1, tradeGreed: 1.2, capGrowth: 1.02, developmentSpeed: 1 },
    expansion: { label: "Expansion", difficulty: 0.9, injuryRate: 0.9, tradeGreed: 0.85, capGrowth: 1.05, developmentSpeed: 1.1 }
  };

  function defaults() {
    return { preset: "win-now", difficulty: 1, injuryRate: 1, tradeGreed: 1, capGrowth: 1.05, developmentSpeed: 1, seed: 2027 };
  }

  function applyPreset(settings, id) {
    var base = defaults();
    var preset = PRESETS[id] || PRESETS["win-now"];
    return Object.assign(base, preset, { preset: PRESETS[id] ? id : "win-now", seed: (settings && settings.seed) || base.seed });
  }

  function shareCode(settings, teamId) {
    var s = settings || defaults();
    return ["AFA", s.seed || 2027, s.preset || "win-now", teamId || "prov"].join("-");
  }

  function parseShare(code) {
    var parts = String(code || "").trim().split("-");
    if (parts[0] !== "AFA" || parts.length < 4) return null;
    return { seed: Number(parts[1]) || 2027, preset: parts[2], teamId: parts[3] };
  }

  function cpuIdentity(wins, losses) {
    var games = (wins || 0) + (losses || 0);
    if (!games) return { id: "even", label: "Even", simulated: true };
    var pct = wins / games;
    if (pct >= 0.6) return { id: "contender", label: "Contender", simulated: true };
    if (pct <= 0.4) return { id: "rebuilder", label: "Rebuilder", simulated: true };
    return { id: "even", label: "Even", simulated: true };
  }

  W.AFALeagueSettings = { PRESETS: PRESETS, defaults: defaults, applyPreset: applyPreset, shareCode: shareCode, parseShare: parseShare, cpuIdentity: cpuIdentity };
})(typeof window !== "undefined" ? window : globalThis);
