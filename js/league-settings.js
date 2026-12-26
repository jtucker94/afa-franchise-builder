/* League settings, presets, share codes, and CPU identity. All simulated. */
(function (W) {
  "use strict";

  var PRESETS = {
    "win-now": { label: "Win Now", difficulty: 1, injuryRate: 1, tradeGreed: 1.1, capGrowth: 1.05, developmentSpeed: 1, simSpeed: 1 },
    youth: { label: "Youth Movement", difficulty: 1, injuryRate: 1, tradeGreed: 0.9, capGrowth: 1.05, developmentSpeed: 1.25, simSpeed: 1 },
    "cap-hell": { label: "Cap Hell", difficulty: 1.1, injuryRate: 1, tradeGreed: 1.2, capGrowth: 1.02, developmentSpeed: 1, simSpeed: 1 },
    expansion: { label: "Expansion", difficulty: 0.9, injuryRate: 0.9, tradeGreed: 0.85, capGrowth: 1.05, developmentSpeed: 1.1, simSpeed: 1 }
  };

  /* Documented effect sizes. Caps keep a slider from rewriting the season. */
  var EFFECTS = {
    difficulty: { min: 0.8, max: 1.2, note: "User-club gameday overall is scaled by 1/difficulty, then clamped to ±8%." },
    injuryRate: { min: 0.7, max: 1.3, note: "Each rolled injury is kept with probability equal to injuryRate, capped 0.7–1.3." },
    tradeGreed: { min: 0.7, max: 1.4, note: "CPU greed = max(8, round(loss * 0.10 * tradeGreed))." },
    capGrowth: { min: 1.01, max: 1.08, note: "Next-year cap = round(current * capGrowth). Default 1.05." },
    developmentSpeed: { min: 0.75, max: 1.35, note: "Weekly review interval is round(4 / developmentSpeed) weeks, min 2." },
    simSpeed: { min: 1, max: 2, note: "2 skips replay timelines on simmed games. Scores are unchanged." }
  };

  var CHALLENGES = {
    "ten-wins": { id: "ten-wins", label: "Ten-win season", goal: "Finish the regular season with at least 10 wins.", wins: 10 },
    "cap-survive": { id: "cap-survive", label: "Cap survivor", goal: "Finish the regular season under the simulated cap.", cap: true },
    "youth-rise": { id: "youth-rise", label: "Youth rise", goal: "Finish with a winning record and a roster average age of 26 or younger.", wins: 9, maxAge: 26 }
  };

  function clamp(n, lo, hi) {
    n = Number(n);
    if (!isFinite(n)) n = lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function defaults() {
    return {
      preset: "win-now",
      difficulty: 1,
      injuryRate: 1,
      tradeGreed: 1,
      capGrowth: 1.05,
      developmentSpeed: 1,
      simSpeed: 1,
      seed: 2027,
      challenge: null,
      locked: false
    };
  }

  function normalize(settings) {
    var base = defaults();
    var s = Object.assign(base, settings || {});
    s.difficulty = clamp(s.difficulty, EFFECTS.difficulty.min, EFFECTS.difficulty.max);
    s.injuryRate = clamp(s.injuryRate, EFFECTS.injuryRate.min, EFFECTS.injuryRate.max);
    s.tradeGreed = clamp(s.tradeGreed, EFFECTS.tradeGreed.min, EFFECTS.tradeGreed.max);
    s.capGrowth = clamp(s.capGrowth, EFFECTS.capGrowth.min, EFFECTS.capGrowth.max);
    s.developmentSpeed = clamp(s.developmentSpeed, EFFECTS.developmentSpeed.min, EFFECTS.developmentSpeed.max);
    s.simSpeed = clamp(s.simSpeed, EFFECTS.simSpeed.min, EFFECTS.simSpeed.max);
    s.seed = Math.max(1, Math.round(Number(s.seed) || 2027));
    if (s.challenge && !CHALLENGES[s.challenge]) s.challenge = null;
    if (!PRESETS[s.preset]) s.preset = "custom";
    return s;
  }

  function applyPreset(settings, id) {
    var preset = PRESETS[id] || PRESETS["win-now"];
    var seed = (settings && settings.seed) || 2027;
    var challenge = settings && settings.challenge;
    return normalize(Object.assign(defaults(), preset, {
      preset: PRESETS[id] ? id : "win-now",
      seed: seed,
      challenge: challenge || null
    }));
  }

  function shareCode(settings, teamId) {
    var s = normalize(settings);
    var parts = ["AFA", s.seed || 2027, s.preset || "win-now", teamId || "prov"];
    if (s.challenge) parts.push(s.challenge);
    return parts.join("-");
  }

  function parseShare(code) {
    var raw = String(code || "").trim();
    if (!raw) return null;
    try {
      if (raw.indexOf("share=") >= 0) {
        raw = decodeURIComponent(raw.split("share=")[1].split(/[&#]/)[0]);
      } else if (/^https?:/i.test(raw) || raw.indexOf("?") >= 0) {
        var q = raw.split("?")[1] || "";
        var hit = q.split("&").filter(function (p) { return p.indexOf("share=") === 0; })[0];
        if (hit) raw = decodeURIComponent(hit.slice(6));
      }
    } catch (e) {}
    var challenge = null;
    Object.keys(CHALLENGES).forEach(function (id) {
      var suffix = "-" + id;
      if (!challenge && raw.length > suffix.length && raw.slice(-suffix.length) === suffix) {
        challenge = id;
        raw = raw.slice(0, -suffix.length);
      }
    });
    var parts = raw.split("-").filter(Boolean);
    if (parts[0] !== "AFA" || parts.length < 4) return null;
    var seed = Number(parts[1]) || 2027;
    var teamId = parts[parts.length - 1];
    var preset = parts.slice(2, parts.length - 1).join("-") || "win-now";
    return { seed: seed, preset: preset, teamId: teamId, challenge: challenge };
  }

  function shareUrl(settings, teamId, origin) {
    var code = shareCode(settings, teamId);
    var base = origin || "";
    return base + (base.indexOf("?") >= 0 ? "&" : "?") + "share=" + encodeURIComponent(code);
  }

  function cpuIdentity(wins, losses) {
    var games = (wins || 0) + (losses || 0);
    if (!games) return { id: "even", label: "Even", simulated: true };
    var pct = wins / games;
    if (pct >= 0.6) return { id: "contender", label: "Contender", simulated: true };
    if (pct <= 0.4) return { id: "rebuilder", label: "Rebuilder", simulated: true };
    return { id: "even", label: "Even", simulated: true };
  }

  function userOvrScale(settings) {
    var d = normalize(settings).difficulty;
    return clamp(1 / d, 0.92, 1.08);
  }

  function keepInjury(rate, roll) {
    var r = clamp(rate, EFFECTS.injuryRate.min, EFFECTS.injuryRate.max);
    if (r >= 1) return true;
    return (Number(roll) || 0) < r;
  }

  function extraInjuryChance(rate) {
    var r = clamp(rate, EFFECTS.injuryRate.min, EFFECTS.injuryRate.max);
    return r > 1 ? r - 1 : 0;
  }

  function reviewEvery(settings) {
    var speed = normalize(settings).developmentSpeed;
    return Math.max(2, Math.round(4 / speed));
  }

  function greedFor(loss, settings) {
    var g = normalize(settings).tradeGreed;
    return Math.max(8, Math.round((Number(loss) || 0) * 0.1 * g));
  }

  function growCap(current, settings) {
    var cap = Number(current) || 279200000;
    return Math.round(cap * normalize(settings).capGrowth);
  }

  function challengeResult(challengeId, snap) {
    var ch = CHALLENGES[challengeId];
    snap = snap || {};
    if (!ch) return null;
    var wins = Number(snap.wins) || 0;
    var losses = Number(snap.losses) || 0;
    var ok = true;
    var notes = [];
    if (ch.wins != null) {
      ok = ok && wins >= ch.wins;
      notes.push(wins + " wins (need " + ch.wins + ")");
    }
    if (ch.cap) {
      ok = ok && !!snap.underCap;
      notes.push(snap.underCap ? "under the simulated cap" : "over the simulated cap");
    }
    if (ch.maxAge != null) {
      ok = ok && (Number(snap.avgAge) || 99) <= ch.maxAge && wins > losses;
      notes.push("avg age " + (snap.avgAge || "—") + " (need ≤ " + ch.maxAge + ") and a winning record");
    }
    return {
      id: ch.id,
      label: ch.label,
      goal: ch.goal,
      passed: ok,
      notes: notes,
      simulated: true,
      text: (ok ? "Challenge cleared: " : "Challenge missed: ") + ch.label + ". " + notes.join("; ") + ". Simulated AFA result."
    };
  }

  W.AFALeagueSettings = {
    PRESETS: PRESETS,
    EFFECTS: EFFECTS,
    CHALLENGES: CHALLENGES,
    defaults: defaults,
    normalize: normalize,
    applyPreset: applyPreset,
    shareCode: shareCode,
    parseShare: parseShare,
    shareUrl: shareUrl,
    cpuIdentity: cpuIdentity,
    userOvrScale: userOvrScale,
    keepInjury: keepInjury,
    extraInjuryChance: extraInjuryChance,
    reviewEvery: reviewEvery,
    greedFor: greedFor,
    growCap: growCap,
    challengeResult: challengeResult
  };
})(typeof window !== "undefined" ? window : globalThis);
