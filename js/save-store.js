/* Franchise save store. IndexedDB holds the league; localStorage keeps a small pointer
 * and remains the fallback when IndexedDB is missing. Slot 1 key stays afa-gm-franchise-builder-v029. */
(function (root) {
  "use strict";

  var STORAGE = "afa-gm-franchise-builder-v029";
  var SLOT_ACTIVE = STORAGE + "-active-slot";
  var SLOT_COUNT = 3;
  var DB_NAME = "afa-gm-franchise-builder-idb";
  var STORE = "saves";
  var BACKUP_DB = "afa-franchise-save-backup-v1";
  var BACKUP_STORE = "slots";
  var LEGACY = [
    "afa-gm-franchise-builder-v028", "afa-gm-franchise-builder-v027", "afa-gm-franchise-builder-v026",
    "afa-gm-franchise-builder-v025", "afa-gm-franchise-builder-v024", "afa-gm-franchise-builder-v023",
    "afa-gm-franchise-builder-v022", "afa-gm-franchise-builder-v021"
  ];
  var LIVE_KEYS = {
    pbp: 1, timeline: 1, plays: 1, keyPlays: 1, driveChart: 1, drives: 1,
    wp: 1, wpSeries: 1, winProb: 1, winProbability: 1, liveFeed: 1, playFeed: 1
  };
  var STAT_KEEP = [
    "season", "games", "gamesStarted",
    "passYds", "passTd", "passInt", "passAtt", "passCmp",
    "rushYds", "rushTd", "rushAtt", "rec", "recYds", "recTd", "targets",
    "tackles", "sacks", "int", "forcedFum",
    "attempts", "completions", "passing_yards", "passing_tds", "passing_interceptions",
    "sacks_suffered", "sack_yards_lost", "carries", "rushing_yards", "rushing_tds",
    "receptions", "receiving_yards", "receiving_tds", "fumbles_total",
    "def_tackles_solo", "def_tackle_assists", "def_sacks", "def_interceptions",
    "fg_made", "fg_att", "pat_made", "pat_att"
  ];
  var cache = {};
  var dbPromise = null;
  var backupPromise = null;
  var pending = Promise.resolve();

  function slotKey(slot) {
    var n = Math.max(1, Math.min(SLOT_COUNT, slot | 0));
    return n === 1 ? STORAGE : STORAGE + "-slot-" + n;
  }

  function ls() {
    try { return root.localStorage; } catch (e) { return null; }
  }

  function idbFactory() {
    try { return root.indexedDB || null; } catch (e) { return null; }
  }

  function isPointer(raw) {
    if (!raw || typeof raw !== "string") return false;
    if (raw.charAt(0) !== "{") return false;
    try {
      var parsed = JSON.parse(raw);
      return !!(parsed && parsed.afaPtr === 1 && !parsed.state);
    } catch (e) { return false; }
  }

  function parseSave(raw) {
    if (!raw || isPointer(raw)) return null;
    try {
      var parsed = JSON.parse(raw);
      if (!parsed) return null;
      if (parsed.state && parsed.version) return parsed;
      if (parsed.version) return { version: parsed.version, savedAt: parsed.savedAt || 0, state: parsed, ui: null };
      return null;
    } catch (e) { return null; }
  }

  function savedAtOf(raw, fallback) {
    var parsed = parseSave(raw);
    return Number((parsed && parsed.savedAt) || fallback || 0) || 0;
  }

  function lightingOf(st) {
    var out = {};
    Object.keys((st && st.stadiums) || {}).forEach(function (id) {
      out[id] = st.stadiums[id] && st.stadiums[id].lighting || null;
    });
    return out;
  }

  function savesMatch(aRaw, bRaw) {
    var a = parseSave(aRaw);
    var b = parseSave(bRaw);
    if (!a || !b || !a.state || !b.state) return false;
    function scores(st) {
      return (st.schedule || []).map(function (week) {
        return (week || []).map(function (g) {
          return [g && g.home, g && g.away, g && g.hs, g && g.as, !!(g && g.played)];
        });
      });
    }
    return a.state.userTeamId === b.state.userTeamId
      && (a.state.week || 1) === (b.state.week || 1)
      && JSON.stringify(a.state.rosters || {}) === JSON.stringify(b.state.rosters || {})
      && JSON.stringify(scores(a.state)) === JSON.stringify(scores(b.state))
      && JSON.stringify(a.state.weeklyPrep || null) === JSON.stringify(b.state.weeklyPrep || null)
      && JSON.stringify(a.state.prospectBoards || null) === JSON.stringify(b.state.prospectBoards || null)
      && JSON.stringify(lightingOf(a.state)) === JSON.stringify(lightingOf(b.state));
  }

  function pointerFor(slot, parsed) {
    var st = parsed && parsed.state ? parsed.state : parsed || {};
    return JSON.stringify({
      afaPtr: 1,
      slot: slot,
      savedAt: (parsed && parsed.savedAt) || Date.now(),
      week: st.week || 1,
      seasonDone: !!st.seasonDone,
      userTeamId: st.userTeamId || null,
      mode: st.mode || null,
      phase: st.phase || null
    });
  }

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }

  function compactStatLine(line) {
    if (!line || typeof line !== "object") return null;
    var out = {
      playerId: line.playerId || line.id || null,
      pos: line.pos || ""
    };
    var keys = [
      "attempts", "completions", "passing_yards", "passing_tds", "passing_interceptions",
      "carries", "rushing_yards", "rushing_tds", "targets", "receptions", "receiving_yards", "receiving_tds",
      "tackles", "def_sacks", "def_interceptions", "fg_made", "fg_att", "pat_made", "pat_att",
      "passYd", "rushYd", "recYd", "passTd", "rushTd", "recTd", "td"
    ];
    var any = false;
    keys.forEach(function (k) {
      if (line[k] == null) return;
      var n = num(line[k]);
      if (!n) return;
      out[k] = n;
      any = true;
    });
    if (!any && !out.playerId) return null;
    return any ? out : null;
  }

  function compactBoxSide(side) {
    if (!side || typeof side !== "object") return side || null;
    var players = [];
    (side.players || []).forEach(function (row) {
      var compact = compactStatLine(row);
      if (compact) players.push(compact);
    });
    return {
      score: side.score,
      passYds: side.passYds || 0,
      rushYds: side.rushYds || 0,
      totalYds: side.totalYds || 0,
      cmp: side.cmp || 0,
      att: side.att || 0,
      cmpPct: side.cmpPct || 0,
      sacks: side.sacks || 0,
      sacksAgainst: side.sacksAgainst || 0,
      turnovers: side.turnovers || 0,
      players: players
    };
  }

  function compactBox(box) {
    if (!box || typeof box !== "object") return null;
    return { home: compactBoxSide(box.home), away: compactBoxSide(box.away) };
  }

  function compactStatRows(rows) {
    return (rows || []).map(function (row) {
      if (!row) return null;
      return {
        id: row.id || row.playerId || null,
        name: row.name || "",
        pos: row.pos || "",
        passYd: num(row.passYd),
        rushYd: num(row.rushYd),
        recYd: num(row.recYd),
        td: num(row.td)
      };
    }).filter(function (row) {
      return row && (row.passYd || row.rushYd || row.recYd || row.td);
    });
  }

  function compactPlayLog(log) {
    return (log || []).slice(0, 18).map(function (row) {
      if (!row) return null;
      return {
        q: row.q || null,
        clock: row.clock || "",
        team: row.team || "",
        tag: row.tag || "",
        text: String(row.text || "").slice(0, 140),
        score: row.score || ""
      };
    }).filter(Boolean);
  }

  function compactGame(g) {
    if (!g || typeof g !== "object") return g;
    var out = {
      home: g.home,
      away: g.away,
      played: !!g.played,
      hs: g.hs,
      as: g.as
    };
    if (g.live) out.live = true;
    if (g.overtime) out.overtime = true;
    if (g.playoff) out.playoff = true;
    if (g.round) out.round = g.round;
    if (g.week) out.week = g.week;
    if (g.seedH != null) out.seedH = g.seedH;
    if (g.seedA != null) out.seedA = g.seedA;
    if (g.winner) out.winner = g.winner;
    if (g.loser) out.loser = g.loser;
    if (g.emptyRosters) out.emptyRosters = true;
    if (g.coachCalls) out.coachCalls = g.coachCalls;
    if (g.totals) out.totals = g.totals;
    if (g.attribution) out.attribution = g.attribution;
    if (g.stadium) out.stadium = g.stadium;
    if (g.injuries) {
      out.injuries = (g.injuries || []).slice(0, 8).map(function (ev) {
        if (!ev) return null;
        return {
          playerId: ev.playerId || ev.id || null,
          team: ev.team || ev.side || null,
          injury: ev.injury || ev.type || null,
          gamesOut: ev.gamesOut || ev.games || null,
          name: ev.name || null
        };
      }).filter(Boolean);
    }
    if (g.box) out.box = compactBox(g.box);
    if (g.statRows) out.statRows = compactStatRows(g.statRows);
    if (g.playLog) out.playLog = compactPlayLog(g.playLog);
    return out;
  }

  function compactSchedule(schedule) {
    return (schedule || []).map(function (week) {
      return (week || []).map(compactGame);
    });
  }

  function compactPlayoffs(playoffs) {
    if (!playoffs || typeof playoffs !== "object") return playoffs || null;
    var out = { year: playoffs.year, results: playoffs.results || null };
    if (playoffs.championship) out.championship = compactGame(playoffs.championship);
    if (playoffs.conferences) {
      out.conferences = {};
      Object.keys(playoffs.conferences).forEach(function (conf) {
        var row = playoffs.conferences[conf] || {};
        out.conferences[conf] = {
          seeds: row.seeds || [],
          wildcard: (row.wildcard || []).map(compactGame),
          divisional: (row.divisional || []).map(compactGame),
          conference: row.conference ? compactGame(row.conference) : null,
          champion: row.champion || null
        };
      });
    }
    return out;
  }

  function compactPlayerStats(stats) {
    var out = {};
    Object.keys(stats || {}).forEach(function (pid) {
      var src = stats[pid];
      if (!src || typeof src !== "object") return;
      var row = {};
      STAT_KEEP.forEach(function (k) {
        if (src[k] == null || src[k] === "") return;
        if (typeof src[k] === "number" && !src[k] && k !== "season") return;
        row[k] = src[k];
      });
      if (row.passYds == null && src.passing_yards) row.passYds = src.passing_yards;
      if (row.passAtt == null && src.attempts) row.passAtt = src.attempts;
      if (row.passCmp == null && src.completions) row.passCmp = src.completions;
      if (row.passTd == null && src.passing_tds) row.passTd = src.passing_tds;
      if (row.passInt == null && src.passing_interceptions) row.passInt = src.passing_interceptions;
      if (row.rushYds == null && src.rushing_yards) row.rushYds = src.rushing_yards;
      if (row.rushAtt == null && src.carries) row.rushAtt = src.carries;
      if (row.rushTd == null && src.rushing_tds) row.rushTd = src.rushing_tds;
      if (row.rec == null && src.receptions) row.rec = src.receptions;
      if (row.recYds == null && src.receiving_yards) row.recYds = src.receiving_yards;
      if (row.recTd == null && src.receiving_tds) row.recTd = src.receiving_tds;
      if (row.sacks == null && src.def_sacks) row.sacks = src.def_sacks;
      if (row.int == null && src.def_interceptions) row.int = src.def_interceptions;
      if (Object.keys(row).length) out[pid] = row;
    });
    return out;
  }

  function capList(list, n) {
    if (!Array.isArray(list)) return list;
    return list.length > n ? list.slice(-n) : list;
  }

  function compactState(state) {
    if (!state || typeof state !== "object") return state;
    var out = {};
    Object.keys(state).forEach(function (k) {
      if (LIVE_KEYS[k]) return;
      out[k] = state[k];
    });
    out.schedule = compactSchedule(state.schedule);
    if (state.playoffs) out.playoffs = compactPlayoffs(state.playoffs);
    if (state.playerStats) out.playerStats = compactPlayerStats(state.playerStats);
    if (state.lastWatchedGame) out.lastWatchedGame = compactGame(state.lastWatchedGame);
    if (state.lastSeasonGames) {
      out.lastSeasonGames = (state.lastSeasonGames || []).map(function (g) {
        return { week: g.week || 0, home: g.home, away: g.away, hs: g.hs, as: g.as, played: true };
      });
    }
    out.transactions = capList(state.transactions, 80);
    out.cpuLog = capList(state.cpuLog, 40);
    if (Array.isArray(state.leagueNews)) out.leagueNews = state.leagueNews.slice(0, 40);
    if (Array.isArray(state.recordBook)) out.recordBook = capList(state.recordBook, 40);
    delete out.saveTrim;
    delete out.syscheck;
    return out;
  }

  function compactPayload(payload) {
    if (!payload) return payload;
    if (payload.state) {
      return {
        version: payload.version,
        savedAt: payload.savedAt || Date.now(),
        state: compactState(payload.state),
        ui: payload.ui || null
      };
    }
    return compactState(payload);
  }

  function prunePayload(payload) {
    var next = compactPayload(payload);
    var st = next.state || next;
    (st.schedule || []).forEach(function (week) {
      (week || []).forEach(function (g) {
        if (!g) return;
        delete g.box;
        delete g.statRows;
        delete g.injuries;
        delete g.attribution;
        delete g.stadium;
      });
    });
    if (st.lastWatchedGame) {
      delete st.lastWatchedGame.box;
      delete st.lastWatchedGame.statRows;
    }
    st.transactions = capList(st.transactions, 24);
    st.cpuLog = capList(st.cpuLog, 12);
    if (Array.isArray(st.leagueNews)) st.leagueNews = st.leagueNews.slice(0, 12);
    st.seasonHistory = capList(st.seasonHistory, 12);
    return next;
  }

  function measureSections(payload) {
    var parsed = typeof payload === "string" ? parseSave(payload) : payload;
    var st = parsed && parsed.state ? parsed.state : parsed || {};
    var sections = {};
    Object.keys(st).forEach(function (k) {
      try { sections[k] = JSON.stringify(st[k]).length; } catch (e) { sections[k] = -1; }
    });
    var total = 0;
    try { total = JSON.stringify(parsed || payload).length; } catch (e) { total = -1; }
    return { total: total, sections: sections };
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    var factory = idbFactory();
    if (!factory) {
      dbPromise = Promise.resolve(null);
      return dbPromise;
    }
    dbPromise = new Promise(function (resolve) {
      var req;
      try { req = factory.open(DB_NAME, 1); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
    });
    return dbPromise;
  }

  function idbGet(key) {
    return openDb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE, "readonly");
          var req = tx.objectStore(STORE).get(key);
          req.onsuccess = function () { resolve(req.result == null ? null : req.result); };
          req.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    });
  }

  function idbPut(key, value) {
    return openDb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve, reject) {
        try {
          var tx = db.transaction(STORE, "readwrite");
          tx.objectStore(STORE).put(value, key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { reject(tx.error || new Error("idb put failed")); };
          tx.onabort = function () { reject(tx.error || new Error("idb put aborted")); };
        } catch (e) { reject(e); }
      });
    });
  }

  function openBackupDb() {
    if (backupPromise) return backupPromise;
    var factory = idbFactory();
    if (!factory) {
      backupPromise = Promise.resolve(null);
      return backupPromise;
    }
    backupPromise = new Promise(function (resolve) {
      var req;
      try { req = factory.open(BACKUP_DB, 1); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(BACKUP_STORE)) db.createObjectStore(BACKUP_STORE, { keyPath: "key" });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
    });
    return backupPromise;
  }

  function readBackup(key) {
    return openBackupDb().then(function (db) {
      if (!db || !db.objectStoreNames.contains(BACKUP_STORE)) return null;
      return new Promise(function (resolve) {
        try {
          var req = db.transaction(BACKUP_STORE, "readonly").objectStore(BACKUP_STORE).get(key);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    });
  }

  function deleteBackup(key) {
    return openBackupDb().then(function (db) {
      if (!db || !db.objectStoreNames.contains(BACKUP_STORE)) return false;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(BACKUP_STORE, "readwrite");
          tx.objectStore(BACKUP_STORE).delete(key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    });
  }

  function idbDel(key) {
    return openDb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE, "readwrite");
          tx.objectStore(STORE).delete(key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    });
  }

  function readLocal(key) {
    var store = ls();
    if (!store) return null;
    try { return store.getItem(key); } catch (e) { return null; }
  }

  function writeLocal(key, value) {
    var store = ls();
    if (!store) return false;
    store.setItem(key, value);
    return true;
  }

  function removeLocal(key) {
    var store = ls();
    if (!store) return;
    try { store.removeItem(key); } catch (e) {}
  }

  function localFullSave(slot) {
    var key = slotKey(slot);
    var raw = readLocal(key);
    if (raw && !isPointer(raw) && parseSave(raw)) return raw;
    if (slot === 1) {
      for (var i = 0; i < LEGACY.length; i++) {
        raw = readLocal(LEGACY[i]);
        if (raw && parseSave(raw)) return raw;
      }
    }
    return null;
  }

  function cleanupOrphans() {
    var store = ls();
    if (!store) return [];
    var keep = {};
    keep[STORAGE] = 1;
    keep[SLOT_ACTIVE] = 1;
    keep[STORAGE + "-slot-2"] = 1;
    keep[STORAGE + "-slot-3"] = 1;
    var removed = [];
    var keys = [];
    try {
      for (var i = 0; i < store.length; i++) keys.push(store.key(i));
    } catch (e) { return removed; }
    keys.forEach(function (key) {
      if (!key) return;
      if (keep[key]) return;
      var ours = key.indexOf("afa-gm-franchise-builder-v0") === 0;
      if (!ours) return;
      try { store.removeItem(key); removed.push(key); } catch (e) {}
    });
    return removed;
  }

  function remember(slot, raw) {
    cache[slotKey(slot)] = raw;
  }

  function readRaw(slot) {
    var key = slotKey(slot);
    if (cache[key] && parseSave(cache[key])) return cache[key];
    var local = readLocal(key);
    if (local && !isPointer(local) && parseSave(local)) return local;
    if ((slot | 0) === 1) {
      for (var i = 0; i < LEGACY.length; i++) {
        var legacy = readLocal(LEGACY[i]);
        if (legacy && parseSave(legacy)) return legacy;
      }
    }
    return cache[key] || null;
  }

  function writePointer(slot, raw) {
    var parsed = parseSave(raw);
    if (!parsed) return;
    try { writeLocal(slotKey(slot), pointerFor(slot, parsed)); } catch (e) {}
  }

  function writeOnce(slot, raw, opts) {
    opts = opts || {};
    var key = slotKey(slot);
    remember(slot, raw);
    return idbPut(key, raw).then(function (ok) {
      if (!ok) throw new Error("idb unavailable");
      return idbGet(key).then(function (back) {
        if (back !== raw) throw new Error("idb verify failed");
        writePointer(slot, raw);
        return true;
      });
    }).catch(function () {
      try {
        writeLocal(key, raw);
        return true;
      } catch (e) {
        if (opts.retried) return false;
        var parsed = parseSave(raw);
        if (!parsed) return false;
        var pruned = JSON.stringify(prunePayload(parsed));
        return writeOnce(slot, pruned, { retried: true, quiet: opts.quiet });
      }
    });
  }

  function writeRaw(slot, raw, opts) {
    remember(slot, raw);
    pending = pending.then(function () { return writeOnce(slot, raw, opts); }, function () { return writeOnce(slot, raw, opts); });
    return pending;
  }

  function migrateSlot(slot) {
    var key = slotKey(slot);
    return Promise.all([idbGet(key), readBackup(key)]).then(function (pair) {
      var canonical = pair[0] && parseSave(pair[0]) ? pair[0] : null;
      var backup = pair[1] && pair[1].raw && parseSave(pair[1].raw) ? pair[1] : null;
      var local = localFullSave(slot);
      var candidates = [];
      if (canonical) candidates.push({ source: "canonical", raw: canonical, at: savedAtOf(canonical) });
      if (backup) candidates.push({ source: "backup", raw: backup.raw, at: savedAtOf(backup.raw, backup.savedAt) });
      if (local) candidates.push({ source: "local", raw: local, at: savedAtOf(local) });
      if (!candidates.length) return null;
      candidates.sort(function (a, b) { return b.at - a.at; });
      var winner = candidates[0];
      var compact = JSON.stringify(compactPayload(parseSave(winner.raw)));
      remember(slot, compact);

      function retireOldCopies(verifiedRaw) {
        if (!savesMatch(verifiedRaw, winner.raw) && !savesMatch(verifiedRaw, compact)) return false;
        writePointer(slot, verifiedRaw);
        if (slot === 1) LEGACY.forEach(removeLocal);
        if (backup) return deleteBackup(key).then(function () { return true; });
        return true;
      }

      if (canonical && winner.source === "canonical" && savesMatch(canonical, compact)) {
        return Promise.resolve(retireOldCopies(canonical)).then(function () { return canonical; });
      }

      return idbPut(key, compact).then(function (ok) {
        if (!ok) {
          remember(slot, winner.raw);
          return winner.raw;
        }
        return idbGet(key).then(function (back) {
          if (!back || !savesMatch(back, winner.raw)) {
            remember(slot, winner.raw);
            return winner.raw;
          }
          return Promise.resolve(retireOldCopies(back)).then(function () { return back; });
        });
      }).catch(function () {
        remember(slot, winner.raw);
        return winner.raw;
      });
    });
  }

  function hydrate() {
    cleanupOrphans();
    var chain = Promise.resolve();
    for (var slot = 1; slot <= SLOT_COUNT; slot++) {
      (function (n) {
        chain = chain.then(function () { return migrateSlot(n); });
      })(slot);
    }
    return chain.then(function () { return true; }).catch(function () { return false; });
  }

  function removeSlot(slot) {
    var key = slotKey(slot);
    delete cache[key];
    removeLocal(key);
    return idbDel(key).then(function () { return deleteBackup(key); });
  }

  function summaryFromRaw(raw) {
    if (!raw) return null;
    if (isPointer(raw)) {
      try { return JSON.parse(raw); } catch (e) { return null; }
    }
    var parsed = parseSave(raw);
    if (!parsed) return null;
    var st = parsed.state || {};
    return {
      week: st.week || 1,
      seasonDone: !!st.seasonDone,
      userTeamId: st.userTeamId || null,
      mode: st.mode || null,
      phase: st.phase || null
    };
  }

  function flush() { return pending; }

  root.AFASaveStore = {
    STORAGE: STORAGE,
    SLOT_COUNT: SLOT_COUNT,
    slotKey: slotKey,
    compactPayload: compactPayload,
    compactGame: compactGame,
    compactPlayerStats: compactPlayerStats,
    prunePayload: prunePayload,
    measureSections: measureSections,
    parseSave: parseSave,
    isPointer: isPointer,
    pointerFor: pointerFor,
    hydrate: hydrate,
    readRaw: readRaw,
    writeRaw: writeRaw,
    removeSlot: removeSlot,
    cleanupOrphans: cleanupOrphans,
    summaryFromRaw: summaryFromRaw,
    flush: flush,
    cacheRaw: function (slot) { return cache[slotKey(slot)] || null; }
  };
})(typeof window !== "undefined" ? window : globalThis);
