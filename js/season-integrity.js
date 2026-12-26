/* Multi-season player, contract, cap, and offseason helpers.
 * Save fields are additive. Old saves migrate with defaults. */
(function (W) {
  "use strict";

  function clone(v) {
    return v == null ? v : JSON.parse(JSON.stringify(v));
  }

  function capturePlayerState(players) {
    var out = {};
    (players || []).forEach(function (p) {
      if (!p || !p.id) return;
      var row = {};
      if (p.age != null) row.age = p.age;
      if (p.contract) row.contract = clone(p.contract);
      if (p.retired) row.retired = true;
      if (p.pot != null) row.pot = p.pot;
      if (p.potential != null) row.potential = p.potential;
      if (p.bust) row.bust = true;
      if (Array.isArray(p.progression) && p.progression.length) row.progression = clone(p.progression.slice(-24));
      if (Array.isArray(p.injuryHistory) && p.injuryHistory.length) row.injuryHistory = clone(p.injuryHistory.slice(-16));
      if (p.ovrPreInjury != null) row.ovrPreInjury = p.ovrPreInjury;
      if (Object.keys(row).length) out[p.id] = row;
    });
    return out;
  }

  function applyPlayerState(playerById, map) {
    if (!map || typeof map !== "object") return 0;
    var n = 0;
    Object.keys(map).forEach(function (id) {
      var p = playerById(id);
      var row = map[id];
      if (!p || !row) return;
      if (row.age != null) p.age = row.age;
      if (row.contract) p.contract = clone(row.contract);
      if (row.retired) p.retired = true;
      if (row.pot != null) p.pot = row.pot;
      if (row.potential != null) p.potential = row.potential;
      if (row.bust) p.bust = true;
      if (Array.isArray(row.progression)) p.progression = clone(row.progression);
      if (Array.isArray(row.injuryHistory)) p.injuryHistory = clone(row.injuryHistory);
      if (row.ovrPreInjury != null) p.ovrPreInjury = row.ovrPreInjury;
      n++;
    });
    return n;
  }

  function migrateDeadEntry(value) {
    if (value && typeof value === "object") {
      return {
        amount: Math.max(0, Math.round(Number(value.amount) || 0)),
        yearsLeft: Math.max(0, value.yearsLeft == null ? 1 : (value.yearsLeft | 0))
      };
    }
    return { amount: Math.max(0, Math.round(Number(value) || 0)), yearsLeft: 1 };
  }

  function migrateDeadCap(deadCap) {
    var out = {};
    Object.keys(deadCap || {}).forEach(function (tid) {
      var bag = deadCap[tid] || {};
      out[tid] = {};
      Object.keys(bag).forEach(function (pid) {
        var row = migrateDeadEntry(bag[pid]);
        if (row.amount > 0 && row.yearsLeft > 0) out[tid][pid] = row;
      });
    });
    return out;
  }

  function deadCharge(entry) {
    var row = migrateDeadEntry(entry);
    if (!row.yearsLeft) return 0;
    return Math.round(row.amount / row.yearsLeft);
  }

  function teamDeadTotal(bag) {
    var sum = 0;
    Object.keys(bag || {}).forEach(function (pid) { sum += deadCharge(bag[pid]); });
    return sum;
  }

  function addDeadMoney(state, teamId, pid, amount) {
    if (!state.deadCap) state.deadCap = {};
    if (!state.deadCap[teamId]) state.deadCap[teamId] = {};
    var add = Math.max(0, Math.round(Number(amount) || 0));
    if (!add) return;
    var prev = state.deadCap[teamId][pid] ? migrateDeadEntry(state.deadCap[teamId][pid]) : { amount: 0, yearsLeft: 2 };
    state.deadCap[teamId][pid] = { amount: prev.amount + add, yearsLeft: 2 };
  }

  function amortizeDeadCap(state) {
    state.deadCap = migrateDeadCap(state.deadCap);
    Object.keys(state.deadCap).forEach(function (tid) {
      Object.keys(state.deadCap[tid]).forEach(function (pid) {
        var row = state.deadCap[tid][pid];
        var charge = deadCharge(row);
        row.amount = Math.max(0, row.amount - charge);
        row.yearsLeft = Math.max(0, row.yearsLeft - 1);
        if (!row.amount || !row.yearsLeft) delete state.deadCap[tid][pid];
      });
    });
  }

  function growCap(current, rate) {
    var cap = Number(current) || 279200000;
    var growth = Number(rate);
    if (!isFinite(growth) || growth <= 0) growth = 1.05;
    return Math.round(cap * growth);
  }

  function decrementContracts(players) {
    var expired = [];
    (players || []).forEach(function (p) {
      if (!p || !p.contract || p.retired) return;
      var years = p.contract.yearsRemaining | 0;
      if (years <= 0) { expired.push(p); return; }
      p.contract.yearsRemaining = years - 1;
      if (p.contract.yearsRemaining <= 0) expired.push(p);
    });
    return expired;
  }

  function tradeDeadAcceleration(player, deadMoneyFn) {
    if (!player || !player.contract) return 0;
    if (typeof deadMoneyFn === "function") return Math.max(0, Math.round(deadMoneyFn(player.contract) || 0));
    return Math.max(0, Math.round((Number(player.contract.capHit) || 0) * 0.15));
  }

  W.AFASeasonIntegrity = {
    capturePlayerState: capturePlayerState,
    applyPlayerState: applyPlayerState,
    migrateDeadCap: migrateDeadCap,
    migrateDeadEntry: migrateDeadEntry,
    deadCharge: deadCharge,
    teamDeadTotal: teamDeadTotal,
    addDeadMoney: addDeadMoney,
    amortizeDeadCap: amortizeDeadCap,
    growCap: growCap,
    decrementContracts: decrementContracts,
    tradeDeadAcceleration: tradeDeadAcceleration
  };
})(typeof window !== "undefined" ? window : globalThis);
