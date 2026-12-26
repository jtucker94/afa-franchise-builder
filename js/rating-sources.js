/* Match a pool player to an official Madden NFL 27 overall and the attributes
 * EA publishes on that player's ratings page. No match means not on record.
 * This does not invent a grade, average split ratings, or convert PFF.
 */
(function (root) {
  "use strict";

  var ALIAS = {
    "a j dillon|RB": "aj dillon|RB",
    "nick singleton|RB": "nicholas singleton|RB"
  };

  function fold(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/[’']/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\b(jr|sr|ii|iii|iv)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tight(name) { return fold(name).replace(/ /g, ""); }

  function doc() {
    return root.AFA_MADDEN_EA || null;
  }

  function nflCode(code) {
    var c = String(code || "").toUpperCase();
    if (c === "WAS" || c === "WSH") return "WSH";
    if (c === "JAC") return "JAX";
    return c;
  }

  function index() {
    var book = doc();
    if (!book) return null;
    if (book._index) return book._index;
    var byKey = {};
    var urls = {};
    (book.lists || []).forEach(function (list) { urls[list.pos] = list.url; });
    var byTeam = {};
    (book.players || []).forEach(function (row) {
      var key = fold(row.name) + "|" + row.pos;
      if (!byKey[key]) byKey[key] = [];
      byKey[key].push(row);
      if (row.nfl) {
        var tk = tight(row.name) + "|" + nflCode(row.nfl);
        if (!byTeam[tk]) byTeam[tk] = [];
        byTeam[tk].push(row);
      }
    });
    book._index = { byKey: byKey, byTeam: byTeam, urls: urls };
    return book._index;
  }

  function lookup(player) {
    var book = doc();
    var ix = index();
    if (!book || !ix || !player) return null;
    // Identity is name + position + team. A shared name is never enough
    // (Justin Jefferson WR and Justin Jefferson LB are different players).
    var key = fold(player.name) + "|" + player.pos;
    var rows = (ix.byKey[key] || []).slice();
    if (!rows.length) {
      var wanted = Object.keys(ALIAS).filter(function (listKey) { return ALIAS[listKey] === key; });
      if (wanted.length === 1) rows = (ix.byKey[wanted[0]] || []).slice();
    }
    if (player.nflTeam) {
      var teamRows = rows.filter(function (row) { return row.nfl && nflCode(player.nflTeam) === nflCode(row.nfl); });
      var teamKnown = rows.some(function (row) { return row.nfl; });
      if (teamRows.length) rows = teamRows;
      else if (teamKnown) return null;
    }
    if (rows.length > 1 && player.college) {
      var schoolRows = rows.filter(function (row) { return row.college && fold(player.college) === fold(row.college); });
      if (schoolRows.length) rows = schoolRows;
    }
    if (rows.length !== 1 && player.nflTeam) {
      // Fallback: same person on the same NFL club, listed by EA at a neighboring
      // position (pool LB vs EA edge, OG vs C, and spelling like "AJ" vs "A.J.").
      var tk = tight(player.name) + "|" + nflCode(player.nflTeam);
      var alt = (ix.byTeam[tk] || []).filter(function (row) { return row.pos !== "LS"; });
      if (alt.length === 1) rows = alt;
    }
    if (rows.length !== 1 || typeof rows[0].ovr !== "number") return null;
    var row = rows[0];
    return {
      ovr: row.ovr,
      attrs: row.attrs || {},
      edition: book.edition,
      iteration: book.iteration && book.iteration.label,
      retrievedAt: book.retrievedAt,
      publisher: book.publisher,
      compiler: "EA Sports",
      eaPos: row.eaPos,
      nfl: row.nfl || null,
      college: row.college || null,
      sourceUrl: ix.urls[row.eaPos] || book.source,
      scale: "madden-ovr",
      pff: null
    };
  }

  function coverage() {
    var book = doc();
    var ix = index();
    var positions = {};
    (book && book.lists || []).forEach(function (list) {
      positions[list.pool || list.pos] = (positions[list.pool || list.pos] || 0) + (list.count || 0);
    });
    return {
      edition: book && book.edition,
      iteration: book && book.iteration && book.iteration.label,
      retrievedAt: book && book.retrievedAt,
      publisher: book && book.publisher,
      listed: book && book.players ? book.players.length : 0,
      usable: ix ? Object.keys(ix.byKey).reduce(function (n, key) { return n + (ix.byKey[key].length === 1 ? 1 : 0); }, 0) : 0,
      positions: positions,
      pff: "Not stored. A PFF grade is a different scale and is not converted into an overall.",
      absent: "A player who is not on these EA pages has no Madden number in this build."
    };
  }

  /* Players EA does not list get a Madden-SCALE estimate, never a Madden number.
   * Method: the player's percentile among all AFA pool players at his position
   * (by the old pool overall) is read off EA's own overall distribution at that
   * position. Labeled "Madden-scale estimate" everywhere it shows. */
  var est = null;
  function estimateBook() {
    if (est) return est;
    var book = doc();
    var pool = root.AFA_NFL_PLAYERS || (root.AFA && root.AFA.PLAYERS) || [];
    var ea = {};
    (book && book.players || []).forEach(function (row) {
      if (row.pos === "LS" || typeof row.ovr !== "number") return;
      var pos = row.pos === "FB" ? "RB" : row.pos;
      (ea[pos] = ea[pos] || []).push(row.ovr);
    });
    var pl = {};
    pool.forEach(function (p) { if (p && typeof (p.poolOvr != null ? p.poolOvr : p.ovr) === "number") (pl[p.pos] = pl[p.pos] || []).push(p.poolOvr != null ? p.poolOvr : p.ovr); });
    Object.keys(ea).forEach(function (k) { ea[k].sort(function (a, b) { return a - b; }); });
    Object.keys(pl).forEach(function (k) { pl[k].sort(function (a, b) { return a - b; }); });
    est = { ea: ea, pool: pl };
    return est;
  }

  function estimate(player) {
    if (!player || typeof player.ovr !== "number") return null;
    var b = estimateBook();
    var eaList = b.ea[player.pos];
    var poolList = b.pool[player.pos];
    var raw = player.poolOvr != null ? player.poolOvr : player.ovr;
    if (!eaList || !eaList.length || !poolList || !poolList.length) return null;
    var below = 0, same = 0;
    for (var i = 0; i < poolList.length; i++) { if (poolList[i] < raw) below++; else if (poolList[i] === raw) same++; }
    var f = (below + same / 2) / poolList.length;
    var idx = Math.max(0, Math.min(eaList.length - 1, Math.round(f * (eaList.length - 1))));
    return eaList[idx];
  }

  /* Madden-style rookie overall from a big-board rank inside one class.
   * Anchors follow how Madden rates incoming rookies by draft slot: a top-5
   * pick usually opens 74-78, the end of round 1 near 70, day-3 picks 55-64.
   * A curve, not an EA number. */
  var ROOKIE_CURVE = [[1, 78], [5, 75], [12, 73], [32, 70], [64, 67], [100, 64], [160, 61], [224, 58], [260, 56], [400, 52]];
  function rookieOvr(rank) {
    var r = Math.max(1, Number(rank) || 1);
    for (var i = 1; i < ROOKIE_CURVE.length; i++) {
      var a = ROOKIE_CURVE[i - 1], b = ROOKIE_CURVE[i];
      if (r <= b[0]) return Math.round(a[1] + (b[1] - a[1]) * (r - a[0]) / (b[0] - a[0]));
    }
    return ROOKIE_CURVE[ROOKIE_CURVE.length - 1][1];
  }

  /* Set ovr / ovrBase to the Madden anchor. Called for new AND loaded saves.
   * Returns the anchor. Rookies (college prospects) are handled by rookieAnchor. */
  function anchor(player) {
    if (!player) return { locked: false, src: null };
    if (player.poolOvr == null && player.ratingBasis !== "madden-nfl27-ea" && player.ratingBasis !== "madden-scale-estimate") player.poolOvr = player.ovr;
    var src = lookup(player);
    if (src) {
      player.ovr = src.ovr;
      player.ovrBase = src.ovr;
      player.maddenAnchor = src.ovr;
      player.ratingBasis = "madden-nfl27-ea";
      player.externalRatings = { madden: src, pff: null };
      return { locked: true, src: src };
    }
    player.externalRatings = { madden: null, pff: null };
    if (player.prospect || player.fictional) {
      if (player.ovrBase == null) player.ovrBase = player.ovr;
      return { locked: false, src: null };
    }
    var e = estimate(player);
    if (e != null) {
      // Unsourced estimates stay out of the elite tier until a public rating exists.
      if (e > 88) e = 88;
      player.ovr = e;
      player.ovrBase = e;
      player.maddenAnchor = e;
      player.ratingBasis = "madden-scale-estimate";
      return { locked: false, src: null, estimate: e };
    }
    if (player.ovrBase == null) player.ovrBase = player.ovr;
    if (!player.ratingBasis) player.ratingBasis = "afa-pool";
    return { locked: false, src: null };
  }

  function applyFresh(player) { return anchor(player); }

  root.AFARatings = {
    fold: fold,
    lookup: lookup,
    coverage: coverage,
    applyFresh: applyFresh,
    anchor: anchor,
    estimate: estimate,
    rookieOvr: rookieOvr
  };
})(typeof window !== "undefined" ? window : globalThis);
