/* Remaining Phase 5 replay systems. All simulated content is labeled. */
(function (W) {
  "use strict";

  var GAMEPLAN_CAP = 2;
  var FOCUS = {
    balanced: { id: "balanced", label: "Balanced", power: 0, injury: 1, note: "No lean. Neutral simulated week." },
    run: { id: "run", label: "Lean run", power: 1.2, vs: "run", injury: 1.04, note: "+1.2 power vs a run-lean opponent, −0.6 vs a pass-lean opponent. Injury chance +4%." },
    pass: { id: "pass", label: "Lean pass", power: 1.2, vs: "pass", injury: 1.04, note: "+1.2 power vs a pass-lean opponent, −0.6 vs a run-lean opponent. Injury chance +4%." },
    protect: { id: "protect", label: "Protect", power: -0.4, injury: 0.92, note: "−0.4 power, injury chance −8%." },
    pressure: { id: "pressure", label: "Pressure", power: 0.8, injury: 1.1, note: "+0.8 power, injury chance +10%." }
  };

  var GLOSSARY = [
    { term: "Cap", text: "Simulated salary cap. Room is cap minus roster hits and dead money." },
    { term: "Dead money", text: "Cap charge left after a cut. It amortizes over two simulated seasons." },
    { term: "Trade value", text: "Simulated worth of a player or pick. CPU clubs want a small surplus." },
    { term: "Scheme fit", text: "Simulated bonus when a player's style matches the head coach." },
    { term: "Playoff odds", text: "Monte Carlo forecast from remaining games. Labeled simulated, with n shown." }
  ];

  function clamp(n, lo, hi) {
    n = Number(n);
    if (!isFinite(n)) n = 0;
    return Math.max(lo, Math.min(hi, n));
  }

  function hash(str) {
    var h = 2166136261;
    var s = String(str || "");
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rngFrom(seed) {
    var t = (seed >>> 0) || 1;
    return function () {
      t |= 0;
      t = (t + 0x6d2b79f5) | 0;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function defaults(state) {
    state = state || {};
    if (!state.weeklyPlan) state.weeklyPlan = { focus: "balanced", rest: false, week: 0 };
    if (!state.roles) state.roles = {};
    if (!state.practiceSquad) state.practiceSquad = {};
    if (!state.waivers) state.waivers = [];
    if (!state.compPicks) state.compPicks = [];
    if (!state.untouchables) state.untouchables = {};
    if (!state.tradeBlock) state.tradeBlock = {};
    if (!state.cpuLog) state.cpuLog = [];
    if (!state.recordBook) state.recordBook = [];
    if (!state.ownerGoals) state.ownerGoals = {};
    if (!state.onboarding) state.onboarding = { seen: false, skipped: false };
    if (!state.compareIds) state.compareIds = [];
    if (!state.lastRosterMove) state.lastRosterMove = null;
    if (!state.gameDayInactive) state.gameDayInactive = {};
    return state;
  }

  function opponentLean(roster) {
    var pass = 0;
    var run = 0;
    (roster || []).forEach(function (p) {
      if (!p) return;
      if (p.pos === "QB" || p.pos === "WR" || p.pos === "TE") pass += p.ovr || 70;
      if (p.pos === "RB" || p.pos === "OT" || p.pos === "OG" || p.pos === "C") run += p.ovr || 70;
    });
    if (pass === run) return "even";
    return pass > run ? "pass" : "run";
  }

  function scoutingReport(opp, roster, rec) {
    var lean = opponentLean(roster);
    var top = (roster || []).slice().sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); }).slice(0, 3);
    rec = rec || { w: 0, l: 0 };
    return {
      simulated: true,
      lean: lean,
      record: (rec.w || 0) + "–" + (rec.l || 0),
      names: top.map(function (p) { return p.name + " " + p.pos + " " + p.ovr; }),
      text: (opp || "Opponent") + " leans " + lean + " in this simulated scout. Record " + (rec.w || 0) + "–" + (rec.l || 0) + ". Top ratings: " + top.map(function (p) { return p.name; }).join(", ") + "."
    };
  }

  function gameplanEffect(plan, oppLean) {
    plan = plan || {};
    var focus = FOCUS[plan.focus] || FOCUS.balanced;
    var power = focus.power;
    if (focus.vs) power = oppLean === focus.vs ? focus.power : (oppLean === "even" ? 0.3 : -0.6);
    if (plan.rest) power -= 1.5;
    power = clamp(power, -GAMEPLAN_CAP, GAMEPLAN_CAP);
    var injury = focus.injury * (plan.rest ? 0.85 : 1);
    return { power: power, injury: injury, rest: !!plan.rest, focus: focus.id, simulated: true, cap: GAMEPLAN_CAP };
  }

  function applyGameplanToRoster(roster, plan, teamId, userTeamId) {
    var out = (roster || []).map(function (p) { return Object.assign({}, p); });
    if (!plan || teamId !== userTeamId) return out;
    if (plan.rest) {
      out.slice().sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); }).slice(0, 2).forEach(function (star) {
        var hit = out.find(function (p) { return p.id === star.id; });
        if (hit) {
          hit.inactive = true;
          hit.rested = true;
        }
      });
    }
    var effect = gameplanEffect(plan, "even");
    if (effect.power) {
      out.forEach(function (p) {
        if (p.inactive) return;
        p.ovr = clamp(Math.round((p.ovr || 70) + effect.power * 0.15), 40, 99);
      });
    }
    return out;
  }

  function defaultRoles(roster) {
    var byPos = {};
    (roster || []).forEach(function (p) {
      if (!p) return;
      if (!byPos[p.pos]) byPos[p.pos] = [];
      byPos[p.pos].push(p);
    });
    Object.keys(byPos).forEach(function (pos) {
      byPos[pos].sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); });
    });
    var wr = byPos.WR || [];
    var cb = byPos.CB || [];
    var rb = byPos.RB || [];
    var ret = (wr[2] || wr[0] || rb[1] || rb[0] || null);
    return {
      returner: ret && ret.id,
      slot: (wr[2] || wr[1] || wr[0] || {}).id || null,
      nickel: (cb[2] || cb[1] || cb[0] || {}).id || null,
      thirdRb: (rb[2] || rb[1] || {}).id || null
    };
  }

  function activesFor(roster, inactiveIds) {
    var inactive = {};
    (inactiveIds || []).forEach(function (id) { inactive[id] = true; });
    var healthy = (roster || []).filter(function (p) { return p && !p.onIR && !(p.currentInjury && p.currentInjury.out); });
    var active = healthy.filter(function (p) { return !inactive[p.id]; });
    if (active.length > 48) {
      active = active.slice().sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); }).slice(0, 48);
    }
    return { active: active, inactive: healthy.filter(function (p) { return active.indexOf(p) < 0; }), rule: "48 active / 53 roster, simplified and documented" };
  }

  function waiverOrder(teams, records) {
    return (teams || []).slice().sort(function (a, b) {
      var ra = (records && records[a.id || a]) || { w: 0, l: 0 };
      var rb = (records && records[b.id || b]) || { w: 0, l: 0 };
      var wa = ra.w || 0;
      var wb = rb.w || 0;
      if (wa !== wb) return wa - wb;
      return String(a.id || a).localeCompare(String(b.id || b));
    });
  }

  function practiceSquadAdd(squad, player, rosterIds) {
    squad = (squad || []).slice();
    if (!player || !player.id) return { ok: false, reason: "No player." };
    if ((rosterIds || []).indexOf(player.id) >= 0) return { ok: false, reason: "Already on the 53." };
    if (squad.indexOf(player.id) >= 0) return { ok: false, reason: "Already on the practice squad." };
    if (squad.length >= 8) return { ok: false, reason: "Practice squad is full (8)." };
    squad.push(player.id);
    return { ok: true, squad: squad };
  }

  function compPicksFor(lost, signed, teamId, year) {
    var net = Math.max(0, (lost || 0) - (signed || 0));
    var n = Math.min(2, net);
    var out = [];
    for (var i = 0; i < n; i++) {
      out.push({
        id: "comp_" + year + "_" + teamId + "_" + i,
        year: year,
        round: 7,
        originalTeamId: teamId,
        ownerTeamId: teamId,
        compensatory: true,
        simulated: true
      });
    }
    return out;
  }

  function winProb(homePower, awayPower) {
    var diff = (homePower || 70) - (awayPower || 70) + 1.6;
    return 1 / (1 + Math.exp(-diff / 6));
  }

  function playoffOdds(opts) {
    opts = opts || {};
    var n = Math.max(20, Math.min(400, opts.n || 200));
    var teams = opts.teams || [];
    var records = opts.records || {};
    var remaining = opts.remaining || [];
    var powerOf = opts.powerOf || function () { return 70; };
    var rng = rngFrom(opts.seed || 2027);
    var made = {};
    teams.forEach(function (t) { made[t.id || t] = 0; });
    for (var s = 0; s < n; s++) {
      var rec = {};
      teams.forEach(function (t) {
        var id = t.id || t;
        var r = records[id] || { w: 0, l: 0, t: 0 };
        rec[id] = { w: r.w || 0, l: r.l || 0, t: r.t || 0 };
      });
      remaining.forEach(function (g) {
        var hp = powerOf(g.home);
        var ap = powerOf(g.away);
        if (rng() < winProb(hp, ap)) rec[g.home].w += 1;
        else rec[g.away].w += 1;
      });
      var ranked = teams.map(function (t) { return t.id || t; }).sort(function (a, b) {
        if (rec[b].w !== rec[a].w) return rec[b].w - rec[a].w;
        return String(a).localeCompare(String(b));
      });
      ranked.slice(0, 14).forEach(function (id) { made[id] += 1; });
    }
    var rows = teams.map(function (t) {
      var id = t.id || t;
      return { id: id, odds: made[id] / n, n: n, simulated: true };
    }).sort(function (a, b) { return b.odds - a.odds; });
    return { n: n, rows: rows, simulated: true, label: "Simulated playoff odds from " + n + " season finishes." };
  }

  function powerRankings(teams, powerOf, prev) {
    var rows = (teams || []).map(function (t) {
      var id = t.id || t;
      return { id: id, power: powerOf(id), simulated: true };
    }).sort(function (a, b) { return b.power - a.power || String(a.id).localeCompare(String(b.id)); });
    rows.forEach(function (row, i) {
      row.rank = i + 1;
      var was = prev && prev[row.id];
      row.move = was ? was - row.rank : 0;
    });
    return rows;
  }

  function awardRaces(statsById, playersById) {
    function top(key, n) {
      return Object.keys(statsById || {}).map(function (id) {
        var st = statsById[id] || {};
        var p = (playersById && playersById(id)) || { id: id, name: id };
        return { id: id, name: p.name, pos: p.pos, value: Number(st[key]) || 0, games: st.games || 0 };
      }).filter(function (r) { return r.games >= 4; }).sort(function (a, b) { return b.value - a.value; }).slice(0, n || 5);
    }
    return {
      simulated: true,
      mvp: top("passYds", 5),
      opoy: top("rushYds", 5),
      dpoy: top("sacks", 5)
    };
  }

  function ownerGoal(teamId, culture) {
    var patience = culture && culture.patience;
    if (patience === "Short") return { id: "playoffs", label: "Make the simulated playoffs", wins: 9, fireBelow: 22 };
    if (patience === "Long") return { id: "compete", label: "Stay competitive and develop", wins: 6, fireBelow: 16 };
    return { id: "winning", label: "Finish at or above .500", wins: 9, fireBelow: 20 };
  }

  function firingRisk(approval, goal) {
    var score = Number(approval) || 60;
    var line = (goal && goal.fireBelow) || 20;
    if (score < line) return { risk: "high", label: "Firing risk is high", simulated: true };
    if (score < line + 15) return { risk: "watch", label: "Owner patience is thin", simulated: true };
    return { risk: "low", label: "Owner support is steady", simulated: true };
  }

  function cpuLists(roster) {
    var sorted = (roster || []).slice().sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); });
    return {
      untouchables: sorted.filter(function (p) { return (p.ovr || 0) >= 90 || (p.pos === "QB" && (p.ovr || 0) >= 86); }).map(function (p) { return p.id; }),
      tradeBlock: sorted.filter(function (p) { return (p.ovr || 0) <= 76 && (p.age || 0) >= 29; }).slice(0, 4).map(function (p) { return p.id; })
    };
  }

  function draftTradeOffer(opts) {
    opts = opts || {};
    var userPick = opts.userOverall || 1;
    var cpuPick = opts.cpuOverall || userPick + 8;
    if (cpuPick <= userPick) return null;
    return {
      from: opts.cpuTeamId,
      giveOverall: cpuPick,
      wantOverall: userPick,
      extraRound: 4,
      text: "CPU offers pick " + cpuPick + " and a later 4th for your pick " + userPick + ". Simulated draft-day trade.",
      simulated: true
    };
  }

  function cpuCpuDeal(opts) {
    opts = opts || {};
    var a = opts.a;
    var b = opts.b;
    if (!a || !b || a.id === b.id) return null;
    var aNeed = (a.needs && a.needs[0]) || "WR";
    var bNeed = (b.needs && b.needs[0]) || "CB";
    var aPool = (a.roster || []).filter(function (p) { return p.pos === bNeed; }).sort(function (x, y) { return (y.ovr || 0) - (x.ovr || 0); });
    var bPool = (b.roster || []).filter(function (p) { return p.pos === aNeed; }).sort(function (x, y) { return (y.ovr || 0) - (x.ovr || 0); });
    var aGive = aPool[1] || aPool[0];
    var bGive = bPool[1] || bPool[0];
    if (!aGive || !bGive) return null;
    if (Math.abs((aGive.ovr || 0) - (bGive.ovr || 0)) > 6) return null;
    return {
      from: a.id,
      to: b.id,
      send: [aGive.id],
      receive: [bGive.id],
      text: (a.name || a.id) + " sent " + aGive.name + " to " + (b.name || b.id) + " for " + bGive.name + ". Simulated CPU trade.",
      simulated: true
    };
  }

  function comparePlayers(a, b) {
    if (!a || !b) return null;
    return {
      a: { id: a.id, name: a.name, pos: a.pos, ovr: a.ovr, age: a.age },
      b: { id: b.id, name: b.name, pos: b.pos, ovr: b.ovr, age: b.age },
      ovrDelta: (a.ovr || 0) - (b.ovr || 0),
      ageDelta: (a.age || 0) - (b.age || 0)
    };
  }

  function snapshotMove(kind, payload) {
    return { kind: kind, payload: payload, at: Date.now() };
  }

  function abGameplan(n, seed) {
    n = n || 400;
    var rng = rngFrom(seed || 7);
    var baseWins = 0;
    var planWins = 0;
    for (var i = 0; i < n; i++) {
      var home = 78 + rng() * 4;
      var away = 78 + rng() * 4;
      if (rng() < winProb(home, away)) baseWins += 1;
      var boosted = home + gameplanEffect({ focus: "run", rest: false }, "run").power;
      if (rng() < winProb(boosted, away)) planWins += 1;
    }
    return { n: n, baseWinPct: baseWins / n, planWinPct: planWins / n, cap: GAMEPLAN_CAP, simulated: true };
  }

  W.AFAPhase5 = {
    GAMEPLAN_CAP: GAMEPLAN_CAP,
    FOCUS: FOCUS,
    GLOSSARY: GLOSSARY,
    defaults: defaults,
    opponentLean: opponentLean,
    scoutingReport: scoutingReport,
    gameplanEffect: gameplanEffect,
    applyGameplanToRoster: applyGameplanToRoster,
    defaultRoles: defaultRoles,
    activesFor: activesFor,
    waiverOrder: waiverOrder,
    practiceSquadAdd: practiceSquadAdd,
    compPicksFor: compPicksFor,
    winProb: winProb,
    playoffOdds: playoffOdds,
    powerRankings: powerRankings,
    awardRaces: awardRaces,
    ownerGoal: ownerGoal,
    firingRisk: firingRisk,
    cpuLists: cpuLists,
    draftTradeOffer: draftTradeOffer,
    cpuCpuDeal: cpuCpuDeal,
    comparePlayers: comparePlayers,
    snapshotMove: snapshotMove,
    abGameplan: abGameplan,
    hash: hash,
    rngFrom: rngFrom
  };
})(typeof window !== "undefined" ? window : globalThis);
