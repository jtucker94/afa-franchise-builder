/* Gridlock AFA playbook data (v0.1.45). Groundwork for user-made plays.
 *
 * Coordinates are in yards relative to the ball at the snap:
 *   x = downfield (+ toward the defense, - into the backfield)
 *   y = across the field (+ = offense's right, 0 = ball)
 * A path is a list of [x, y, t] waypoints, t = 0..1 of the play after the snap.
 *
 * Play shape (what a future "Create Play" screen will save):
 *   { id, name, kind: "pass" | "run", formation: "<formation id>",
 *     assign: { SLOT: { job: "route"|"block"|"run"|"pass"|"lead", path: [[x,y,t],...] } },
 *     carrier: "RB" | null, target: "WR1" | ... (pass), throwT: 0.0-1.0, handoffT }
 * Formations list the 11 slots and where they line up.
 * Hooks: AFAPlaybook.addPlay(play) validates and registers a custom play;
 *        AFAPlaybook.pick(simPlay) chooses the drawn play for a simulated snap.
 */
(function (root) {
  "use strict";
  var FORMATIONS = {
    shotgun_11: { name: "Shotgun Trips", slots: {
      LT: [-1, -4], LG: [-1, -2], C: [-1, 0], RG: [-1, 2], RT: [-1, 4],
      QB: [-5, 0], RB: [-5, 2], TE: [-1, 6], WR1: [-1, -19], WR2: [-1.5, 15], WR3: [-1.5, 10] } },
    singleback_12: { name: "Singleback Ace", slots: {
      LT: [-1, -4], LG: [-1, -2], C: [-1, 0], RG: [-1, 2], RT: [-1, 4],
      QB: [-1.5, 0], RB: [-6.5, 0], TE: [-1, 6], WR1: [-1, -19], WR2: [-1.5, 17], WR3: [-1, -6] } },
    i_form_21: { name: "I-Form Pro", slots: {
      LT: [-1, -4], LG: [-1, -2], C: [-1, 0], RG: [-1, 2], RT: [-1, 4],
      QB: [-1.5, 0], RB: [-7, 0], TE: [-1, 6], WR1: [-1, -19], WR2: [-1.5, 17], WR3: [-4.5, 0] } }
  };
  var DEF = { // base 4-3 versus the offense, yards past the ball
    DE1: [1, -5], DT1: [1, -1.5], DT2: [1, 1.5], DE2: [1, 5],
    LB1: [5, -4], LB2: [5.5, 0], LB3: [5, 4], CB1: [7, -18], CB2: [7, 16], S1: [13, -7], S2: [13, 7]
  };
  var BLOCK = function (dx, dy) { return { job: "block", path: [[0, 0, 0], [0.8 + dx, dy, 0.35], [1.2 + dx, dy, 1]] }; };
  function ol(push) { return { LT: BLOCK(push, -0.5), LG: BLOCK(push, 0), C: BLOCK(push, 0), RG: BLOCK(push, 0), RT: BLOCK(push, 0.5) }; }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
  var PLAYS = [
    { id: "pa_post", name: "PA Post", kind: "pass", formation: "singleback_12", throwT: 0.5, target: "WR1", assign: merge(ol(-1.5), {
      QB: { job: "pass", path: [[0, 0, 0], [-2, 0.5, 0.2], [-5, 0, 0.45], [-5, 0, 1]] },
      RB: { job: "block", path: [[0, 0, 0], [3, -1, 0.2], [2.5, -2, 1]] },
      TE: { job: "route", path: [[0, 0, 0], [5, 0, 0.3], [9, -4, 0.6], [12, -6, 1]] },
      WR1: { job: "route", path: [[0, 0, 0], [10, 0, 0.35], [18, 6, 0.6], [26, 10, 1]] },
      WR2: { job: "route", path: [[0, 0, 0], [12, 0, 0.45], [14, -3, 0.65], [16, -3, 1]] },
      WR3: { job: "route", path: [[0, 0, 0], [6, -1, 0.3], [8, -8, 0.7], [9, -10, 1]] } }) },
    { id: "slant_flat", name: "Slant Flat", kind: "pass", formation: "shotgun_11", throwT: 0.32, target: "WR3", assign: merge(ol(-1.2), {
      QB: { job: "pass", path: [[0, 0, 0], [-2, 0, 0.25], [-2, 0, 1]] },
      RB: { job: "route", path: [[0, 0, 0], [1, 4, 0.3], [3, 9, 0.7], [4, 11, 1]] },
      TE: { job: "route", path: [[0, 0, 0], [4, 0, 0.3], [6, -3, 0.6], [8, -5, 1]] },
      WR1: { job: "route", path: [[0, 0, 0], [3, 0, 0.15], [9, 6, 0.55], [12, 8, 1]] },
      WR2: { job: "route", path: [[0, 0, 0], [14, 0, 0.5], [22, 0, 1]] },
      WR3: { job: "route", path: [[0, 0, 0], [3, 0, 0.15], [8, -5, 0.5], [11, -7, 1]] } }) },
    { id: "four_verts", name: "Four Verticals", kind: "pass", formation: "shotgun_11", throwT: 0.55, target: "WR2", assign: merge(ol(-1.6), {
      QB: { job: "pass", path: [[0, 0, 0], [-2.5, 0, 0.3], [-2.5, 0.5, 1]] },
      RB: { job: "block", path: [[0, 0, 0], [2, -2, 0.25], [2, -3, 1]] },
      TE: { job: "route", path: [[0, 0, 0], [12, 0, 0.45], [24, 1, 1]] },
      WR1: { job: "route", path: [[0, 0, 0], [12, 2, 0.4], [30, 3, 1]] },
      WR2: { job: "route", path: [[0, 0, 0], [12, -1, 0.4], [30, -1, 1]] },
      WR3: { job: "route", path: [[0, 0, 0], [12, -2, 0.42], [27, -3, 1]] } }) },
    { id: "inside_zone", name: "Inside Zone", kind: "run", formation: "singleback_12", handoffT: 0.18, carrier: "RB", assign: merge(ol(1.5), {
      QB: { job: "fake", path: [[0, 0, 0], [-4, -1, 0.2], [-5, -3, 0.6], [-5, -4, 1]] },
      RB: { job: "run", path: [[0, 0, 0], [3, 0.5, 0.2], [6.5, 0.5, 0.35]] },
      TE: { job: "block", path: [[0, 0, 0], [2, 0, 0.3], [3, 1, 1]] },
      WR1: { job: "block", path: [[0, 0, 0], [5, 0, 0.4], [7, 2, 1]] },
      WR2: { job: "block", path: [[0, 0, 0], [5, 0, 0.4], [7, -2, 1]] },
      WR3: { job: "block", path: [[0, 0, 0], [2, 1, 0.3], [3, 2, 1]] } }) },
    { id: "power_o", name: "Power O", kind: "run", formation: "i_form_21", handoffT: 0.2, carrier: "RB", assign: merge(ol(1.3), {
      QB: { job: "fake", path: [[0, 0, 0], [-3, 2, 0.25], [-4, 2, 1]] },
      RB: { job: "run", path: [[0, 0, 0], [3, 1.5, 0.22], [6, 4, 0.38]] },
      WR3: { job: "lead", path: [[0, 0, 0], [3, 3, 0.22], [6, 5, 0.45], [8, 5.5, 1]] },
      TE: { job: "block", path: [[0, 0, 0], [2, 0.5, 0.3], [3, 1, 1]] },
      WR1: { job: "block", path: [[0, 0, 0], [5, 1, 0.4], [7, 3, 1]] },
      WR2: { job: "block", path: [[0, 0, 0], [5, -1, 0.4], [7, -3, 1]] } }) },
    { id: "toss_sweep", name: "Toss Sweep", kind: "run", formation: "shotgun_11", handoffT: 0.15, carrier: "RB", assign: merge(ol(0.8), {
      QB: { job: "pass", path: [[0, 0, 0], [-2, 1, 0.15], [-2, 1, 1]] },
      RB: { job: "run", path: [[0, 0, 0], [0, 5, 0.2], [3, 10, 0.4]] },
      TE: { job: "block", path: [[0, 0, 0], [2, 3, 0.3], [3, 5, 1]] },
      WR1: { job: "block", path: [[0, 0, 0], [4, 0, 0.4], [6, 2, 1]] },
      WR2: { job: "block", path: [[0, 0, 0], [3, -3, 0.35], [4, -4, 1]] },
      WR3: { job: "block", path: [[0, 0, 0], [3, -2, 0.35], [4, -3, 1]] } }) }
  ];
  var custom = [];
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function all() { return PLAYS.concat(custom); }
  var OFF_CALLS = {
    pa_post: "play_action", slant_flat: "slant_flat", four_verts: "fade",
    inside_zone: "power", power_o: "draw", toss_sweep: "outside_zone"
  };
  var DEFENSE_PLAYS = [
    { id: "cover3", name: "Cover 3 Sky", call: "cover3", description: "Balanced zone; protect deep thirds." },
    { id: "cover2", name: "Cover 2 Sink", call: "cover2", description: "Two-high shell; rally to short throws." },
    { id: "quarters", name: "Quarters Match", call: "quarters", description: "Four deep defenders; limit explosive passes." },
    { id: "cover1", name: "Cover 1 Man", call: "cover1", description: "Tight man coverage with a deep safety." },
    { id: "edge_storm", name: "Edge Storm", call: "edge_storm", description: "Bring pressure off the edge." },
    { id: "sim_lb", name: "Simulated Pressure", call: "sim_lb", description: "Show pressure, rush four, disguise coverage." },
    { id: "run_commit", name: "Run Commit", call: "run_commit", description: "Crowd the box against the run." }
  ];
  function pick(sim) {
    var kind = sim && sim.kind === "run" ? "run" : "pass";
    var list = all().filter(function (p) { return p.kind === kind; });
    if (!list.length) return null;
    var call = String((sim && (sim.offCall || sim.label)) || "");
    var depth = Math.abs((sim && sim.yards) || 0);
    if (kind === "pass") {
      // Deep completions draw a deep concept; short ones a quick game concept.
      if (depth >= 20) return byId("four_verts") || list[0];
      if (depth >= 12) return byId("pa_post") || list[0];
      if (depth <= 7) return byId("slant_flat") || list[0];
    }
    return list[hash(call + ":" + (sim && sim.playIndex) + ":" + (sim && sim.quarter)) % list.length];
  }
  function byId(id) { var l = all(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function callFor(id) { return OFF_CALLS[id] || null; }
  function byCall(call) {
    var l = all();
    for (var i = 0; i < l.length; i++) if (OFF_CALLS[l[i].id] === call) return l[i];
    return null;
  }
  function choices(side) {
    if (side === "defense") return DEFENSE_PLAYS.map(function (p) { return Object.assign({}, p); });
    return all().map(function (p) {
      return Object.assign({}, p, { engineCall: OFF_CALLS[p.id] || (p.kind === "run" ? "power" : "quick_game"), formationName: FORMATIONS[p.formation].name });
    });
  }
  function addPlay(play) {
    if (!play || !play.id || !FORMATIONS[play.formation] || !play.assign) throw new Error("A play needs id, a known formation, and assignments");
    Object.keys(play.assign).forEach(function (slot) { if (!FORMATIONS[play.formation].slots[slot]) throw new Error("Unknown slot " + slot); });
    custom = custom.filter(function (p) { return p.id !== play.id; }).concat([play]);
    return play;
  }
  root.AFAPlaybook = { FORMATIONS: FORMATIONS, DEFENSE: DEF, PLAYS: PLAYS, DEFENSE_PLAYS: DEFENSE_PLAYS, all: all, pick: pick, byId: byId, byCall: byCall, callFor: callFor, choices: choices, addPlay: addPlay };
})(typeof window !== "undefined" ? window : globalThis);
