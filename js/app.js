/* GM Franchise Builder — AFA prototype v0.1 */
(function () {
  const STORAGE = "afa-gm-franchise-builder-v029";
  const SLOT_ACTIVE = STORAGE + "-active-slot";
  const SLOT_COUNT = 3;
  let activeSlot = 1;
  function slotKey(slot) {
    const n = Math.max(1, Math.min(SLOT_COUNT, slot | 0));
    return n === 1 ? STORAGE : STORAGE + "-slot-" + n;
  }
  function readActiveSlot() {
    try {
      const n = Number(localStorage.getItem(SLOT_ACTIVE) || 1);
      activeSlot = n >= 1 && n <= SLOT_COUNT ? n : 1;
    } catch (e) { activeSlot = 1; }
    return activeSlot;
  }
  function writeActiveSlot(slot) {
    activeSlot = Math.max(1, Math.min(SLOT_COUNT, slot | 0));
    try { localStorage.setItem(SLOT_ACTIVE, String(activeSlot)); } catch (e) {}
  }
  const SEASON_WEEKS = 18; // NFL: 17 games + 1 bye
  const GAMES_PER_TEAM = 17;
  const BYE_WEEK_MIN = 5;
  const BYE_WEEK_MAX = 14;
  const LEGACY_STORAGE = ["afa-gm-franchise-builder-v028", "afa-gm-franchise-builder-v027", "afa-gm-franchise-builder-v026", "afa-gm-franchise-builder-v025", "afa-gm-franchise-builder-v024", "afa-gm-franchise-builder-v023", "afa-gm-franchise-builder-v022", "afa-gm-franchise-builder-v021"];
  const AFA_CAP = (window.AFABridge && window.AFABridge.AFA_CAP) || 279200000;
  const { TEAMS, COACHES, PLAYERS, DIVISIONS, POSITIONS, POS_GROUPS, POS_NEED,
    ROUNDS, TOTAL_PICKS, teamById, coachById, playerById, displayName } = window.AFA;

  let state;
  let bootTimer = null;
  let clockTimer = null;
  let clockLeft = 15;
  let lastClockPick = -1;
  let draftOpenTimer = null;
  let draftRunning = false;
  let lastPickRefuse = null;
  let lastPickKeeperId = null;
  let proClashIds = null;
  const CLOCK_PRESETS = [
    { label: "15s", sec: 15 },
    { label: "30s", sec: 30 },
    { label: "1m", sec: 60 },
    { label: "2m", sec: 120 },
    { label: "3m", sec: 180 },
    { label: "4m", sec: 240 },
    { label: "5m", sec: 300 },
    { label: "6m", sec: 360 },
    { label: "7m", sec: 420 },
    { label: "8m", sec: 480 },
    { label: "9m", sec: 540 },
    { label: "10m", sec: 600 },
    { label: "No limit", sec: 0 }
  ];

  const ui = {
    selectedTeam: null,
    selectedCoach: null,
    selectedPlayer: null,
    posFilter: "ALL",
    query: "",
    hubTab: "home",
    tradeLeft: null,
    tradeRight: null,
    offer: [],
    ask: [],
    offerPicks: [],
    askPicks: [],
    draftIntro: true,
    draftTab: "board",
    boardSort: { key: "ovr", dir: "desc" },
    draftViewTeam: null,
    lineupSide: "offense",
    formation: "11",
    defFormation: "base43",
    stFormation: "fg",
    replayView: "aerial",
    tableSort: {},
    slateWeek: null,
    liveCursor: null,
    livePaused: true,
    liveTab: "live"
  };

  function freshState() {
    return {
      version: "0.1.62",
      phase: "menu",
      mode: null,
      userTeamId: null,
      coachAssign: {},
      desks: {},
      draftOrder: [],
      draftPick: 0,
      board: PLAYERS.map((p) => p.id),
      picks: [],
      rosters: Object.fromEntries(TEAMS.map((t) => [t.id, []])),
      fa: [],
      week: 1,
      schedule: [],
      seasonDone: false,
      draftIntroSeen: false,
      seasonStarted: false,
      clockLimit: 0,
      clockPaused: true,
      seasonYear: 2027,
      draftYear: 2027,
      ownedPicks: [],
      collegeDraft: null,
      collegeDrafted: [],
      playerStats: {},
      gradingNorms: null,
      teamIR: {},
      salaryCap: AFA_CAP,
      useStatGrades: true,
      lastSeasonGames: [],
      seasonHistory: [],
      hooks: { stadiums: null, dynasty: null, gameday: null },
      stadiums: null,
      dynasty: null,
      philosophy: {},
      teamBranding: {},
      chemistry: {},
      gamePlans: {},
      lastWatchedGame: null,
      playoffs: null,
      coachPool: null,
      liveDataEffects: false,
      realWorldStatus: window.AFARealStatus ? AFARealStatus.blank() : { enabled: false, scope: null, holds: {}, form: null },
      playerState: {},
      transactions: [],
      offseason: { stage: 0, faOpen: false, cutsConfirmed: false },
      leagueSettings: window.AFALeagueSettings ? AFALeagueSettings.defaults() : { preset: "win-now", seed: 2027 },
      weeklyPlan: { focus: "balanced", rest: false, week: 0 },
      roles: {},
      practiceSquad: {},
      waivers: [],
      compPicks: [],
      untouchables: {},
      tradeBlock: {},
      cpuLog: [],
      recordBook: [],
      ownerGoals: {},
      onboarding: { seen: false, skipped: false },
      compareIds: [],
      lastRosterMove: null,
      gameDayInactive: {},
      pendingShare: null,
      pickOwnerOverride: {},
      faLost: {},
      faSigned: {}
    };
  }

  function snapshotUi() {
    return {
      selectedTeam: ui.selectedTeam,
      selectedCoach: ui.selectedCoach,
      selectedPlayer: ui.selectedPlayer,
      posFilter: ui.posFilter,
      query: ui.query,
      hubTab: ui.hubTab,
      tradeLeft: ui.tradeLeft,
      tradeRight: ui.tradeRight,
      offer: (ui.offer || []).slice(),
      ask: (ui.ask || []).slice(),
      offerPicks: (ui.offerPicks || []).slice(),
      askPicks: (ui.askPicks || []).slice(),
      draftIntro: ui.draftIntro,
      draftTab: ui.draftTab,
      boardSort: ui.boardSort || { key: "ovr", dir: "desc" },
      tableSort: window.AFASort ? AFASort.snapshot() : (ui.tableSort || {}),
      draftViewTeam: ui.draftViewTeam,
      lineupSide: ui.lineupSide,
      formation: ui.formation || "11",
      defFormation: ui.defFormation || "base43",
      stFormation: ui.stFormation || "fg",
      replayView: ui.replayView || "aerial",
      viewTeamId: ui.viewTeamId || null,
      slateWeek: ui.slateWeek || null
    };
  }

  function applyUiSnapshot(snap) {
    if (!snap || typeof snap !== "object") return;
    Object.keys(snap).forEach((k) => {
      if (k in ui) ui[k] = snap[k];
    });
    if (window.AFASort && snap.tableSort) AFASort.restore(snap.tableSort);
    if (window.AFASort && snap.boardSort && snap.boardSort.key) AFASort.set("draft-pool", snap.boardSort.key, snap.boardSort.dir);
  }

  function captureActivePhase() {
    const active = document.querySelector(".screen.active");
    if (!active || !active.id || active.id.indexOf("screen-") !== 0) return;
    const id = active.id.slice("screen-".length);
    if (!id || id === "boot" || id === "directory" || id === "scouting") return;
    // Keep the league phase if you glanced at the menu. Saving from the menu
    // must not turn a hub or draft save into a menu-only save.
    if (id === "menu" || id === "mode" || id === "story") {
      if (draftInProgress()) {
        state.phase = "draft";
        return;
      }
      if (state.phase === "hub" || state.seasonStarted) {
        state.phase = "hub";
        return;
      }
    }
    state.phase = id;
  }

  /* v0.1.21 HARD RULE: one NFL player can exist in exactly one place.
   * Identity = Sleeper player_id when known, else GMFB id. Order of ownership: user club first,
   * then other clubs (fixed TEAMS order), then FA, then draft board. Later copies are dropped (never cloned). */
  function playerKey(id) {
    const p = playerById(id);
    if (!p) return "g:" + id;
    if (p.sleeperId) return "s:" + String(p.sleeperId);
    if (p.espnId) return "e:" + String(p.espnId);
    return "g:" + id;
  }
  /* One person, one place. Priority: user club, other clubs, free agency, draft board.
   * Sleeper id, ESPN id, verified listing aliases, or the same name+position+college.
   * Distinct people who only share a name stay. Pick history drops a later selection of
   * someone already picked; it does not erase a player who was later traded. */
  function enforceUniquePlayers() {
    if (!state || !state.rosters || !window.AFADraft) return 0;
    const kept = [];
    let fixed = 0;
    const apply = (ids) => {
      const r = AFADraft.dedupeIds(ids, playerById, kept);
      fixed += r.removed;
      return r.ids;
    };
    const order = TEAMS.map((t) => t.id).sort((a, b) => (a === state.userTeamId ? -1 : b === state.userTeamId ? 1 : 0));
    order.forEach((tid) => { if (Array.isArray(state.rosters[tid])) state.rosters[tid] = apply(state.rosters[tid]); });
    Object.keys(state.rosters).forEach((tid) => {
      if (order.indexOf(tid) < 0 && Array.isArray(state.rosters[tid])) state.rosters[tid] = apply(state.rosters[tid]);
    });
    if (Array.isArray(state.fa)) state.fa = apply(state.fa);
    if (Array.isArray(state.board)) state.board = apply(state.board);
    if (state.collegeDraft && Array.isArray(state.collegeDraft.board)) state.collegeDraft.board = apply(state.collegeDraft.board);
    const pickKept = [];
    if (Array.isArray(state.picks)) {
      state.picks = state.picks.filter((pk) => {
        if (!pk) return false;
        const p = playerById(pk.playerId) || { id: pk.playerId };
        if (AFADraft.clashesWithAny(p, pickKept)) { fixed++; return false; }
        pickKept.push(p);
        return true;
      });
    }
    if (Array.isArray(state.collegeDrafted)) {
      const draftedKept = [];
      const hist = AFADraft.dedupeIds(state.collegeDrafted, playerById, draftedKept);
      state.collegeDrafted = hist.ids;
      fixed += hist.removed;
    }
    if (state.sleeperImport && Array.isArray(state.sleeperImport.ids)) {
      const importKept = [];
      const r = AFADraft.dedupeIds(state.sleeperImport.ids, playerById, importKept);
      state.sleeperImport.ids = r.ids;
      fixed += r.removed;
    }
    if (fixed) { state.dupFixes = (state.dupFixes || 0) + fixed; console.warn("AFA: removed " + fixed + " duplicate player entries"); }
    return fixed;
  }
  function isOwned(id) {
    if (!window.AFADraft) {
      const k = playerKey(id);
      return Object.values(state.rosters || {}).some((r) => Array.isArray(r) && r.some((x) => playerKey(x) === k));
    }
    const p = playerById(id) || { id: id };
    const owned = [];
    Object.keys(state.rosters || {}).forEach((tid) => {
      (state.rosters[tid] || []).forEach((x) => { const q = playerById(x); if (q) owned.push(q); });
    });
    return AFADraft.clashesWithAny(p, owned);
  }
  const APP_VERSION = (window.AFA_BRAND && window.AFA_BRAND.VERSION) || "0.1.62";
  const SAVE_DB_NAME = "afa-franchise-save-backup-v1";
  const SAVE_DB_STORE = "slots";
  let saveDbPromise = null;
  let saveWriteQueue = Promise.resolve();
  let saveFallbackSequence = 0;
  let saveFallbackNoticeShown = false;
  let saveFallbackFailureNoticeShown = false;
  let lastSaveAt = 0;
  let saveTimer = null;
  let saveQueued = false;

  function openSaveDatabase() {
    if (!window.indexedDB) return Promise.reject(new Error("IndexedDB is unavailable"));
    if (!saveDbPromise) {
      saveDbPromise = new Promise((resolve, reject) => {
        let request;
        try { request = window.indexedDB.open(SAVE_DB_NAME, 1); }
        catch (e) { reject(e); return; }
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(SAVE_DB_STORE)) db.createObjectStore(SAVE_DB_STORE, { keyPath: "key" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("Could not open browser save storage"));
        request.onblocked = () => reject(new Error("Browser save storage is blocked"));
      }).catch((e) => { saveDbPromise = null; throw e; });
    }
    return saveDbPromise;
  }

  function readFallbackSave(key) {
    return openSaveDatabase().then((db) => new Promise((resolve, reject) => {
      let request;
      try { request = db.transaction(SAVE_DB_STORE, "readonly").objectStore(SAVE_DB_STORE).get(key); }
      catch (e) { reject(e); return; }
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("Could not read browser save backup"));
    }));
  }

  function writeFallbackSave(key, raw, savedAt) {
    const write = saveWriteQueue.catch(() => {}).then(() => openSaveDatabase()).then((db) => new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(SAVE_DB_STORE, "readwrite");
        tx.objectStore(SAVE_DB_STORE).put({ key: key, raw: raw, savedAt: savedAt });
      } catch (e) { reject(e); return; }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error("Could not write browser save backup"));
      tx.onabort = () => reject(tx.error || new Error("Browser save backup was interrupted"));
    }));
    saveWriteQueue = write;
    return write;
  }

  function storedSaveTime(raw) {
    try { const parsed = JSON.parse(raw); return Number(parsed && parsed.savedAt) || 0; } catch (e) { return 0; }
  }

  function usableSave(raw) {
    try {
      const parsed = JSON.parse(raw);
      const savedState = parsed && parsed.state && parsed.version ? parsed.state : parsed;
      return !!(savedState && /^0\.1(\.\d+)?$/.test(String(savedState.version || parsed.version || "")));
    } catch (e) { return false; }
  }

  function save(opts) {
    const immediate = !opts || opts.immediate !== false;
    if (!immediate) {
      saveQueued = true;
      if (saveTimer) return;
      saveTimer = setTimeout(() => { saveTimer = null; if (saveQueued) save({ immediate: true }); }, 500);
      return true;
    }
    saveQueued = false;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try {
      enforceUniquePlayers();
      captureActivePhase();
      state.version = APP_VERSION;
      try { captureRatingDeltas(); } catch (e) { /* ratings stay anchored */ }
      try {
        if (window.AFASeasonIntegrity) state.playerState = AFASeasonIntegrity.capturePlayerState(allPlayersList());
      } catch (e) { /* player state stays on the live objects */ }
      lastSaveAt = Math.max(Date.now(), lastSaveAt + 1);
      const payload = {
        version: APP_VERSION,
        savedAt: lastSaveAt,
        state: state,
        ui: snapshotUi()
      };
      // v0.1.45: full play-by-play (~2 MB a game) and replay timelines are rebuilt on
      // demand, so they never go into localStorage. Before this, one simulated week
      // pushed the save past the browser quota and every later save silently failed,
      // so a reload jumped back to the last good save (week 1).
      const user = state.userTeamId;
      const levels = [
        function (k, v) { return k === "pbp" || k === "timeline" ? undefined : v; },
        function (k, v) {
          if (k === "pbp" || k === "timeline") return undefined;
          if ((k === "box" || k === "statRows") && this && this.home && this.home !== user && this.away !== user) return undefined;
          return v;
        },
        function (k, v) { return k === "pbp" || k === "timeline" || k === "box" || k === "statRows" ? undefined : v; }
      ];
      let saved = false;
      let lastErr = null;
      let fallbackRaw = null;
      let trimLevel = 0;
      for (let i = 0; i < levels.length && !saved; i++) {
        const lvl = levels[i];
        try {
          state.saveTrim = i;
          const raw = JSON.stringify(payload, function (k, v) { return lvl.call(this, k, v); });
          if (!fallbackRaw) { fallbackRaw = raw; trimLevel = i; }
          localStorage.setItem(slotKey(activeSlot), raw);
          saved = true;
          state.saveTrim = i;
        } catch (e) { lastErr = e; }
      }
      if (!saved) {
        console.warn("AFA local save storage is full; trying browser database backup", lastErr);
        if (!fallbackRaw) throw lastErr || new Error("Could not serialize save data");
        const sequence = ++saveFallbackSequence;
        const saveKey = slotKey(activeSlot);
        const manual = !!(opts && opts.manual);
        const spot = opts && opts.manualSpot ? opts.manualSpot : describeSaveSpot();
        writeFallbackSave(saveKey, fallbackRaw, payload.savedAt).then(() => {
          if (sequence !== saveFallbackSequence) return;
          if (manual) toast("Saved exactly here — " + spot + " (browser database backup).");
          else if (!saveFallbackNoticeShown) {
            saveFallbackNoticeShown = true;
            toast("Local storage is full; franchise progress is saved in the browser database.");
          }
        }).catch((e) => {
          console.warn("AFA browser database save failed", e);
          if (sequence === saveFallbackSequence && (manual || !saveFallbackFailureNoticeShown)) {
            if (!manual) saveFallbackFailureNoticeShown = true;
            toast("Save failed: browser storage is full or unavailable. Keep this page open and free device storage before retrying.");
          }
        });
        state.saveTrim = trimLevel;
        return "pending";
      }
      saveFallbackSequence++;
      return true;
    } catch (e) { console.warn("AFA save error", e); }
    return false;
  }

  async function load() {
    try {
      readActiveSlot();
      const key = slotKey(activeSlot);
      let localRaw = null;
      try { localRaw = localStorage.getItem(key); } catch (e) { /* continue with IndexedDB */ }
      let raw = usableSave(localRaw) ? localRaw : null;
      let fallback = null;
      try { fallback = await readFallbackSave(key); } catch (e) { /* localStorage remains the fallback */ }
      if (fallback && usableSave(fallback.raw) && Number(fallback.savedAt || storedSaveTime(fallback.raw)) > storedSaveTime(raw)) {
        raw = fallback.raw;
        try { localStorage.setItem(key, raw); } catch (e) { /* recovered save remains in IndexedDB */ }
      }
      if (!raw && activeSlot === 1) {
        for (const k of LEGACY_STORAGE) {
          try {
            const legacy = localStorage.getItem(k);
            if (usableSave(legacy)) { raw = legacy; break; }
          } catch (e) { /* try the next legacy key */ }
        }
      }
      if (!raw) return false;
      lastSaveAt = Math.max(lastSaveAt, storedSaveTime(raw), Number(fallback && fallback.savedAt) || 0);
      const parsed = JSON.parse(raw);
      if (!parsed) return false;
      let savedState = null;
      let savedUi = null;
      if (parsed.state && parsed.version) {
        savedState = parsed.state;
        savedUi = parsed.ui || null;
      } else if (parsed.version) {
        savedState = parsed; // legacy flat saves
      } else {
        return false;
      }
      const ver = savedState.version || parsed.version;
      if (!/^0\.1(\.\d+)?$/.test(String(ver || ""))) return false;
      state = Object.assign(freshState(), savedState);
      state.version = APP_VERSION;
      try { normalizeDraftLabels(); } catch (e) { console.warn("draft label migrate", e); }
      if (!state.playerStats) state.playerStats = {};
      if (!Array.isArray(state.seasonHistory)) state.seasonHistory = [];
      if (!state.teamIR) state.teamIR = {};
      if (!state.salaryCap) state.salaryCap = AFA_CAP;
      if (typeof state.useStatGrades !== "boolean") state.useStatGrades = true;
      if (!state.hooks) state.hooks = { stadiums: null, dynasty: null, gameday: null };
      if (!state.philosophy) state.philosophy = {};
      if (!state.teamBranding || typeof state.teamBranding !== "object") state.teamBranding = {};
      if (!state.chemistry) state.chemistry = {};
      if (!state.gamePlans) state.gamePlans = {};
      if (!state.trainingFocus) state.trainingFocus = {};
      if (!state.morale) state.morale = {};
      if (!state.offseason) state.offseason = { stage: 0, faOpen: false, cutsConfirmed: false };
      if (!state.playerState || typeof state.playerState !== "object") state.playerState = {};
      if (!Array.isArray(state.transactions)) state.transactions = [];
      if (window.AFALeagueSettings) state.leagueSettings = AFALeagueSettings.normalize(state.leagueSettings || AFALeagueSettings.defaults());
      if (window.AFAPhase5) AFAPhase5.defaults(state);
      if (!state.pickOwnerOverride) state.pickOwnerOverride = {};
      if (window.AFASeasonIntegrity) state.deadCap = AFASeasonIntegrity.migrateDeadCap(state.deadCap);
      if (state.gradingNorms && window.AFAGrading) {
        try { window.AFAGrading.importNorms(state.gradingNorms); } catch (e) {}
      }
      try { seedGradesAndContracts(false); } catch (e) { console.warn("seed migrate", e); }
      try { restoreRatingDeltas(); } catch (e) { console.warn("rating deltas", e); }
      try { restorePlayerState(); } catch (e) { console.warn("player state", e); }
      try { ensureStadiums(); } catch (e) { console.warn("stadiums migrate", e); }
      try { ensureDynasty(); } catch (e) { console.warn("dynasty migrate", e); }
      if (typeof state.clockLimit !== "number") state.clockLimit = 15;
      if (typeof state.clockPaused !== "boolean") state.clockPaused = state.clockLimit === 0;
      if (typeof state.liveDataEffects !== "boolean") state.liveDataEffects = false;
      if (window.AFAFranchise) AFAFranchise.defaults(state);
      if (window.AFARealStatus) AFARealStatus.migrate(state);
      else if (!state.realWorldStatus) state.realWorldStatus = { enabled: false, scope: null, holds: {}, form: null };
      if (typeof savedState.seasonStarted !== "boolean") {
        // Week 1 after a founding draft still counts as draft era so Draft Room stays available
        state.seasonStarted = !!(state.seasonDone || ((state.week | 0) > 1));
      }
      clockLeft = state.clockLimit || 0;
      applyUiSnapshot(savedUi);
      if (!Array.isArray(ui.offerPicks)) ui.offerPicks = [];
      if (!Array.isArray(ui.askPicks)) ui.askPicks = [];
      if (state.phase === "hub" || state.seasonStarted) ensurePicks();
      try { rehydrateGeneratedClasses(); } catch (e) { console.warn("generated class", e); }
      try { restorePlayerState(); } catch (e) { console.warn("player state", e); }
      try { dropRetiredFromLeague(); } catch (e) { console.warn("retired sweep", e); }
      try { enforceUniquePlayers(); } catch (e) { console.warn("dedupe", e); }
      return true;
    } catch (e) {
      return false;
    }
  }

  function describeSaveSpot() {
    const phase = state.phase || "menu";
    if (phase === "coaches") {
      const n = Object.keys(state.coachAssign || {}).filter((k) => state.coachAssign[k]).length;
      return "Coach desk · " + n + "/32 hired";
    }
    if (phase === "draft") {
      const tab = ui.draftTab || "board";
      if (state.draftIntroSeen === false) return "Draft intro";
      return "Draft · " + spotLabel(Math.min((state.draftPick || 0) + 1, TOTAL_PICKS));
    }
    if (phase === "hub") return "Season hub · week " + (state.week || 1) + " · " + (ui.hubTab || "standings");
    if (phase === "story") return "Story";
    if (phase === "mode") return "Mode select";
    return "Main menu";
  }

  function manualSave() {
    const spot = describeSaveSpot();
    const result = save({ manual: true, manualSpot: spot });
    if (window.AFAFeedback) AFAFeedback.tone(620, 0.07);
    const fab = $("btn-save-anywhere");
    if (fab) {
      fab.classList.remove("flash");
      void fab.offsetWidth;
      fab.classList.add("flash");
    }
    if (result === true) toast("Saved exactly here — " + spot);
    else if (result === false) toast("Save failed: browser storage is full or unavailable. Keep this page open and free device storage before retrying.");
  }

  function hasProgress() {
    return !!(state && (state.mode || state.phase === "story" || Object.keys(state.coachAssign || {}).length || (state.picks || []).length || state.phase === "hub"));
  }

  function draftInProgress() {
    if (!state) return false;
    if (!(state.draftOrder || []).length) return false;
    if ((state.draftPick | 0) >= TOTAL_PICKS) return false;
    return true;
  }

  function draftEraOpen() {
    return !!(state && (state.draftOrder || []).length && !state.seasonStarted);
  }

  function goDraftRoom() {
    if (!draftEraOpen()) {
      toast("Founding draft isn't open.");
      updateDraftRoomFab();
      syncHubDraftTab();
      return;
    }
    if (state.draftIntroSeen) ui.draftIntro = false;
    ui.draftTab = "board";
    state.phase = "draft";
    if (draftInProgress()) {
      renderDraft();
    } else {
      // Picks finished — open review board (season hub is one click away)
      renderDraftReview();
    }
    updateDraftRoomFab();
    syncHubDraftTab();
    toast("Back in the draft room.");
  }

  function updateDraftRoomFab() {
    const fab = $("btn-draft-room");
    if (!fab) return;
    const open = draftEraOpen();
    const onDraft = !!document.querySelector("#screen-draft.active");
    // Hide while already in the draft room so it can't cover Sim / Auto-pick
    fab.hidden = !open || onDraft;
    if (!open || onDraft) return;
    fab.textContent = "Draft Room";
    fab.title = "Return to the draft room / board";
  }

  function syncHubDraftTab() {
    const btn = $("btn-hub-draft-room");
    if (!btn) return;
    const show = draftEraOpen();
    btn.hidden = !show;
    if (show) {
      btn.onclick = goDraftRoom;
      // Keep it visually first: already first in HTML
      btn.classList.add("btn-draft-tab");
    }
  }

  function $(id) { return document.getElementById(id); }

  const CLUB_STATE = {
    prov: "Rhode Island", hart: "Connecticut", alb: "New York", syr: "New York",
    sav: "Georgia", chs: "South Carolina", wilm: "North Carolina", ral: "North Carolina",
    ash: "North Carolina", knx: "Tennessee", bir: "Alabama", mob: "Alabama",
    lou: "Kentucky", lex: "Kentucky", gso: "North Carolina", roc: "New York",
    spk: "Washington", eug: "Oregon", boi: "Idaho", anc: "Alaska",
    tuc: "Arizona", sfe: "New Mexico", elp: "Texas", ren: "Nevada",
    cos: "Colorado", bil: "Montana", far: "North Dakota", sxf: "South Dakota",
    fre: "California", bak: "California", oma: "Nebraska", dsm: "Iowa"
  };

  function updateClubBar() {
    const bar = $("club-bar");
    if (!bar) return;
    const active = document.querySelector(".screen.active");
    const screenId = active && active.id;
    const hideOn = { "screen-boot": 1, "screen-menu": 1, "screen-mode": 1, "screen-story": 1 };
    const id = (ui && (ui.viewTeamId || (state && state.userTeamId))) || (state && state.userTeamId) || null;
    const team = id && typeof teamById === "function" ? teamById(id) : null;
    if (!team || !screenId || hideOn[screenId]) { bar.hidden = true; return; }
    bar.hidden = false;
    const name = $("club-bar-name");
    const place = $("club-bar-place");
    const recEl = $("club-bar-rec");
    const logo = $("club-bar-logo");
    if (name) name.textContent = team.city + " " + team.nick;
    if (place) place.textContent = team.city + (CLUB_STATE[team.id] ? ", " + CLUB_STATE[team.id] : "");
    let rec = { w: 0, l: 0, t: 0 };
    try { rec = (records()[team.id]) || rec; } catch (e) {}
    if (recEl) recEl.textContent = rec.w + "–" + rec.l + (rec.t ? "–" + rec.t : "");
    if (logo) {
      if (team.logo) { logo.src = teamLogoSrc(team); logo.alt = ""; logo.hidden = false; }
      else logo.hidden = true;
    }
  }

  function syncTeamTheme() {
    if (!window.AFATheme) return;
    const id = (ui && (ui.viewTeamId || (state && state.userTeamId))) || null;
    const team = id ? teamById(id) : null;
    if (!team || !team.primary || !team.secondary || !team.logo) { AFATheme.apply(null); return; }
    const custom = teamBrand(team.id);
    AFATheme.apply(Object.assign({}, team, {
      primary: brandColor(team, "primary"),
      secondary: brandColor(team, "secondary"),
      logoData: safeBrandLogo(custom.logoData)
    }));
  }

  function showScreen(id) {
    document.querySelectorAll(".screen").forEach((el) => el.classList.remove("active"));
    const sc = $("screen-" + id);
    if (sc) {
      sc.classList.add("active");
      sc.scrollTop = 0;
      const ws = sc.querySelector(".workspace");
      if (ws) ws.scrollTop = 0;
    }
    ["boot","menu","mode","story","coaches","draft","hub","directory","scouting"].forEach((name) => {
      document.body.classList.toggle("screen-" + name + "-active", name === id);
    });
    if (window.AFAFeedback) {
      try { AFAFeedback.apply(); AFAFeedback.tone(480, 0.05); } catch (e) {}
    }
    if (window.AFAMobileUnpinScout) { try { window.AFAMobileUnpinScout(); } catch (e) {} }
    if (window.AFAMobile && typeof window.AFAMobile.resetScreenScroll === "function") {
      try { window.AFAMobile.resetScreenScroll(id); } catch (_) {}
    }
    updateDraftRoomFab();
    syncTeamTheme();
    try { updateClubBar(); } catch (e) {}
    if (window.AFANewsTicker && AFANewsTicker.onScreen) {
      try { AFANewsTicker.onScreen(); } catch (e) {}
    }
  }

  function toast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.style.pointerEvents = "none";
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
    clearTimeout(el._toastTimer);
    el._toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function ovrClass(n) {
    if (n >= 94) return "ovr elite";
    if (n >= 88) return "ovr star";
    return "ovr good";
  }

  function jerseyNum(p) {
    if (!p || p.number == null || p.number === "") return "—";
    const n = Number(p.number);
    if (!Number.isFinite(n)) return "—";
    return String(n);
  }

  function attrTone(n) {
    if (n >= 90) return "ovr elite";
    if (n >= 80) return "ovr star";
    if (n >= 70) return "ovr good";
    return "";
  }

  function ensureScout(player) {
    if (!player) return null;
    if (player.scout && player.scout.schema === 4) return player;
    if (window.AFA && typeof window.AFA.enrichPlayer === "function") return window.AFA.enrichPlayer(player);
    return player;
  }

  function scoutClub(player) {
    if (!player || !state || !state.rosters) return null;
    const tid = Object.keys(state.rosters).find((id) => (state.rosters[id] || []).indexOf(player.id) >= 0);
    return tid ? teamById(tid) : null;
  }

  function scoutPrimary(player) {
    const club = scoutClub(player);
    return (club && club.primary) || "#1a2430";
  }

  function scoutSecondary(player) {
    const club = scoutClub(player);
    return (club && club.secondary) || "#f3d58a";
  }

  function scoutCardHtml(player) {
    player = ensureScout(player);
    if (!player || !player.scout) return "";
    const s = player.scout;
    const madden = (player.externalRatings && player.externalRatings.madden) || (window.AFARatings && AFARatings.lookup ? AFARatings.lookup(player) : null);
    const basis = player.ratingBasis === "madden-nfl27-ea" || player.ratingBasis === "madden-nfl27-list" ? "Madden NFL 27"
      : player.ratingBasis === "madden-scale-estimate" ? "Madden-scale estimate, not on EA list"
      : player.ratingBasis === "madden-rookie-estimate" ? "Rookie projection, Madden-style curve" : "AFA pool";
    return `
      <div class="scout-card-top">
        ${s.face}
        <div class="scout-id">
          <h3 class="name">${player.name}</h3>
          <div class="meta">#${jerseyNum(player)} · ${player.pos} · Age ${player.age}${player.college ? " · " + player.college : ""}</div>
          <div class="scout-grades">
            <div class="scout-grade madden"><span class="g-label">Madden NFL 27</span><span class="g-val">${madden ? madden.ovr : "—"}</span><span class="g-sub">${madden ? "EA Sports" : "Not on EA list"}</span></div>
            <div class="scout-grade gmfb"><span class="g-label">AFA overall</span><span class="g-val">${player.ovr}</span><span class="g-sub">${basis}</span></div>
            ${player.grade && player.grade.statRating != null ? `<div class="scout-grade afa"><span class="g-label">Stat grade</span><span class="g-val">${player.grade.overall}</span><span class="g-sub">from season stats</span></div>` : ""}
          </div>
        </div>
      </div>
      <div class="scout-body">
        <div class="scout-vitals">
          <span><b>HT</b> ${player.height || "—"}</span>
          <span><b>WT</b> ${player.weight || "—"} lbs</span>
          <span><b>Hand</b> ${player.hand || "—"}</span>
          <span><b>College</b> ${player.college || "—"}</span>
        </div>
        ${cultureFitLine(player)}
        ${playerDraftLine(player) ? `<p class="help">${playerDraftLine(player)}</p>` : ""}
        ${window.AFA && AFA.sleeperHtml ? AFA.sleeperHtml(player) : ""}
        <p class="help">${madden ? "Madden NFL 27" + (madden.iteration ? " · " + madden.iteration : "") + "." : (player.ratingBasis === "madden-rookie-estimate" ? "Projected rookie rating on a Madden-style draft curve. Not an EA number." : "Not on EA's Madden 27 list. The overall is a Madden-scale estimate.")}</p>
        ${window.AFACareersUI ? `<div class="scout-section-label">NFL career</div>${AFACareersUI.statsHtml(player.id)}` : ""}

      </div>`;
  }

  let scoutHideTimer = null;
  function scrollSnapshots() {
    const els = [];
    const add = (el) => { if (el && els.indexOf(el) < 0) els.push(el); };
    add(document.scrollingElement);
    add(document.documentElement);
    add(document.body);
    document.querySelectorAll(".pool-scroll, .workspace, .screen.active, #draft-workspace, #hub-body, .apt-vp").forEach(add);
    return els.map((el) => ({ el: el, top: el.scrollTop, left: el.scrollLeft }));
  }
  function restoreScrollSnapshots(snaps) {
    (snaps || []).forEach((snap) => {
      if (!snap.el) return;
      if (snap.el.scrollTop !== snap.top) snap.el.scrollTop = snap.top;
      if (snap.el.scrollLeft !== snap.left) snap.el.scrollLeft = snap.left;
    });
  }
  function placeScoutCard(card, clientX, clientY) {
    // Mobile uses CSS modal centering — don't fight it with inline coords
    const mobile = (window.matchMedia && window.matchMedia("(max-width: 900px)").matches) ||
      (window.AFAMobile && window.AFAMobile.isMobile && window.AFAMobile.isMobile());
    if (mobile) {
      card.style.left = "";
      card.style.top = "";
      card.style.right = "";
      card.style.bottom = "";
      return;
    }
    const pad = 14;
    const w = card.offsetWidth || 360;
    const h = card.offsetHeight || 420;
    let left = clientX + 18;
    let top = clientY + 18;
    if (left + w > window.innerWidth - pad) left = clientX - w - 16;
    if (top + h > window.innerHeight - pad) top = window.innerHeight - h - pad;
    if (left < pad) left = pad;
    if (top < pad) top = pad;
    card.style.left = left + "px";
    card.style.top = top + "px";
  }

  function showScoutCard(player, evt) {
    const card = $("scout-card");
    if (!card || !player) return;
    clearTimeout(scoutHideTimer);
    card.innerHTML = scoutCardHtml(player);
    const mobile = (window.matchMedia && window.matchMedia("(max-width: 900px)").matches) ||
      (window.AFAMobile && window.AFAMobile.isMobile && window.AFAMobile.isMobile());
    if (mobile) {
      const close = document.createElement("button");
      close.type = "button";
      close.className = "scout-close";
      close.setAttribute("aria-label", "Close scout card");
      close.textContent = "×";
      close.onclick = (e) => { e.preventDefault(); e.stopPropagation(); hideScoutCard(0); card.classList.remove("pinned"); document.getElementById("scout-backdrop")?.classList.remove("show"); };
      card.insertBefore(close, card.firstChild);
      document.getElementById("scout-backdrop")?.classList.add("show");
    }
    const cx = (evt && evt.clientX != null) ? evt.clientX : window.innerWidth / 2;
    const cy = (evt && evt.clientY != null) ? evt.clientY : window.innerHeight / 2;
    const snaps = scrollSnapshots();
    card.style.top = Math.max(8, cy + 12) + "px";
    card.style.left = Math.max(8, cx + 12) + "px";
    card.hidden = false;
    card.classList.add("show");
    card.querySelectorAll("button, a").forEach((el) => { el.tabIndex = -1; });
    placeScoutCard(card, cx, cy);
    restoreScrollSnapshots(snaps);
    requestAnimationFrame(() => {
      placeScoutCard(card, cx, cy);
      restoreScrollSnapshots(snaps);
    });
  }

  function moveScoutCard(evt) {
    const card = $("scout-card");
    if (!card || card.hidden) return;
    placeScoutCard(card, evt.clientX, evt.clientY);
  }

  function hideScoutCard(delay) {
    const card = $("scout-card");
    if (!card) return;
    clearTimeout(scoutHideTimer);
    scoutHideTimer = setTimeout(() => {
      card.classList.remove("show", "pinned");
      card.hidden = true;
      document.getElementById("scout-backdrop")?.classList.remove("show");
    }, delay == null ? 80 : delay);
  }

  function bindScoutHover(rootEl) {
    if (!rootEl) return;
    const touchy = (window.matchMedia && window.matchMedia("(hover: none), (pointer: coarse)").matches) || ("ontouchstart" in window);
    rootEl.querySelectorAll("[data-pid], [data-scout]").forEach((el) => {
      if (el._scoutBound) return;
      el._scoutBound = true;
      const pid = el.getAttribute("data-pid") || el.getAttribute("data-scout");
      el.addEventListener("mouseenter", (e) => {
        if (touchy) return;
        const p = playerById(pid);
        if (!p) return;
        el.classList.add("scout-hot");
        showScoutCard(p, e);
      });
      el.addEventListener("mousemove", (e) => { if (!touchy) moveScoutCard(e); });
      el.addEventListener("mouseleave", () => {
        if (touchy) return;
        el.classList.remove("scout-hot");
        hideScoutCard();
      });
      if (touchy) {
        el.addEventListener("click", (e) => {
          if (e.target.closest && e.target.closest("button, a, input, select, label, .btn")) return;
          if (el.closest(".apt-row, .apt-modal")) return; // Players tab opens the full profile instead
          const p = playerById(pid);
          if (!p) return;
          const card = $("scout-card");
          showScoutCard(p, e);
          if (card) card.classList.add("pinned");
        });
      }
    });
  }

  function logoImg(team, size) {
    const cls = "logo" + (size === "lg" ? " lg" : size === "sm" ? " sm" : "");
    return '<img class="' + cls + '" data-peek-team="' + team.id + '" src="' + teamLogoSrc(team) + '" alt="' + displayName(team) +
      '" loading="lazy" decoding="async" width="40" height="40" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'grid\'">' +
      '<div class="' + cls + ' fallback" data-peek-team="' + team.id + '" style="display:none;background:' + team.primary + '">' + team.abbr + '</div>';
  }

  function teamBrand(teamId) {
    return state && state.teamBranding && state.teamBranding[teamId] && typeof state.teamBranding[teamId] === "object" ? state.teamBranding[teamId] : {};
  }
  function brandColor(team, key) {
    const value = teamBrand(team.id)[key];
    return /^#[0-9a-fA-F]{6}$/.test(String(value || "")) ? value : team[key];
  }
  function safeBrandLogo(value) {
    const data = String(value || "");
    return data.length <= 180000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data) ? data : "";
  }
  function teamLogoSrc(team) {
    return safeBrandLogo(teamBrand(team.id).logoData) || ("logos/" + team.logo);
  }
  function renderBrandingHTML(team) {
    const primary = brandColor(team, "primary");
    const secondary = brandColor(team, "secondary");
    const uploaded = !!safeBrandLogo(teamBrand(team.id).logoData);
    return `<div class="brand-editor">
      <header class="brand-editor-head"><div><p class="eyebrow">Franchise identity</p><h1>Branding Studio</h1><p>Make ${displayName(team)} yours. Your palette and logo are saved with this franchise.</p></div>
        <div class="brand-identity-preview" style="--preview-primary:${primary};--preview-secondary:${secondary}"><img id="brand-preview-logo" src="${teamLogoSrc(team)}" alt="${displayName(team)} logo"><strong>${displayName(team)}</strong><span>${team.abbr} · CLUB IDENTITY</span></div>
      </header>
      <div class="brand-editor-grid">
        <section class="panel brand-editor-panel"><div class="panel-h"><strong>Color palette</strong><span>Live preview</span></div><div class="panel-b">
          <p class="help">Choose the primary and secondary colors used for this team throughout the hub.</p>
          <label class="brand-color-control"><span><strong>Primary</strong><small>Main identity color</small></span><input id="brand-color-primary" type="color" value="${primary}" aria-label="Primary team color"></label>
          <label class="brand-color-control"><span><strong>Secondary</strong><small>Supporting color</small></span><input id="brand-color-secondary" type="color" value="${secondary}" aria-label="Secondary team color"></label>
          <div class="brand-swatches"><span style="background:${primary}"></span><span style="background:${secondary}"></span><em>Preview palette</em></div>
        </div></section>
        <section class="panel brand-editor-panel"><div class="panel-h"><strong>Team logo</strong><span>${uploaded ? "Custom logo active" : "Original logo"}</span></div><div class="panel-b">
          <div class="brand-upload-preview"><img id="brand-upload-preview" src="${teamLogoSrc(team)}" alt="Current team logo"><div><strong>${uploaded ? "Custom logo" : "Official club mark"}</strong><p class="help">PNG, JPEG, or WebP. The image is resized for the game and saved with your franchise.</p></div></div>
          <input id="brand-logo-file" class="brand-file-input" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload a custom team logo"><label class="btn brand-upload-label" for="brand-logo-file">Upload custom logo</label>
          <button class="btn btn-ghost" id="brand-reset" type="button">Restore original branding</button>
        </div></section>
      </div>
      <p class="brand-save-note" role="status">Changes save automatically to this franchise. Other teams keep their own identity.</p>
    </div>`;
  }
  function bindBrandingEvents(team) {
    const primary = $("brand-color-primary");
    const secondary = $("brand-color-secondary");
    function setColor(key, input) {
      if (!input || !/^#[0-9a-fA-F]{6}$/.test(input.value)) return;
      state.teamBranding = state.teamBranding || {};
      state.teamBranding[team.id] = Object.assign({}, teamBrand(team.id), { [key]: input.value.toUpperCase() });
      syncTeamTheme();
      const preview = document.querySelector(".brand-identity-preview");
      if (preview) preview.style.setProperty(key === "primary" ? "--preview-primary" : "--preview-secondary", input.value);
      const swatches = document.querySelectorAll(".brand-swatches span");
      if (swatches[key === "primary" ? 0 : 1]) swatches[key === "primary" ? 0 : 1].style.background = input.value;
      save({ immediate: false });
    }
    if (primary) primary.addEventListener("input", () => setColor("primary", primary));
    if (secondary) secondary.addEventListener("input", () => setColor("secondary", secondary));
    const fileInput = $("brand-logo-file");
    if (fileInput) fileInput.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) { toast("Choose a PNG, JPEG, or WebP under 5 MB."); fileInput.value = ""; return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const canvas = document.createElement("canvas"); canvas.width = 128; canvas.height = 128;
        const ctx = canvas.getContext("2d");
        const scale = Math.min(128 / img.naturalWidth, 128 / img.naturalHeight);
        const w = Math.max(1, Math.round(img.naturalWidth * scale)); const h = Math.max(1, Math.round(img.naturalHeight * scale));
        ctx.clearRect(0, 0, 128, 128); ctx.drawImage(img, (128 - w) / 2, (128 - h) / 2, w, h);
        const logoData = safeBrandLogo(canvas.toDataURL("image/png"));
        if (!logoData) { toast("That logo is too detailed to save. Try a simpler or smaller image."); return; }
        state.teamBranding = state.teamBranding || {};
        state.teamBranding[team.id] = Object.assign({}, teamBrand(team.id), { logoData });
        save(); renderHub(); toast("Custom team logo saved.");
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast("That image could not be opened."); };
      img.src = url;
    });
    const reset = $("brand-reset");
    if (reset) reset.onclick = () => {
      if (state.teamBranding) delete state.teamBranding[team.id];
      save(); renderHub(); toast("Original team branding restored.");
    };
  }

  function clubRecordLabel(teamId) {
    const r = (typeof records === "function" ? records()[teamId] : null) || { w: 0, l: 0, t: 0 };
    return "(" + r.w + "-" + r.l + (r.t ? "-" + r.t : "") + ")";
  }

  function keyPlayersFor(teamId) {
    return rosterOf(teamId).slice().sort((a, b) => (Number(b.ovr) || 0) - (Number(a.ovr) || 0)).slice(0, 5);
  }

  function hideTeamPeek() {
    const el = document.getElementById("team-peek");
    if (el) el.hidden = true;
  }

  function showTeamPeek(teamId, anchor) {
    const team = teamById(teamId);
    if (!team) return;
    let el = document.getElementById("team-peek");
    if (!el) {
      el = document.createElement("div");
      el.id = "team-peek";
      el.className = "team-peek";
      el.hidden = true;
      document.body.appendChild(el);
    }
    const keys = keyPlayersFor(teamId);
    const rec = clubRecordLabel(teamId);
    el.innerHTML = `<div class="team-peek-h">${logoImg(team, "sm")}<div><strong>${esc(displayName(team))}</strong><div class="help">${esc(team.city || "")} · ${rec}</div></div></div>
      <ol>${keys.map((p) => `<li><b>${esc(p.name)}</b> <span>${esc(p.pos || "")}</span> <span class="help">${p.ovr != null ? p.ovr : "—"}</span></li>`).join("") || "<li>No players on this roster yet.</li>"}</ol>
      <button type="button" class="btn btn-sm btn-primary" data-peek-open="${team.id}">Open roster</button>
      <p class="help">Ratings shown are the club's current AFA ratings.</p>`;
    el.hidden = false;
    const rect = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 12, bottom: 80, width: 0 };
    const wide = window.innerWidth >= 900;
    el.style.left = wide ? Math.max(8, Math.min(window.innerWidth - 280, rect.left)) + "px" : "8px";
    el.style.right = wide ? "auto" : "8px";
    el.style.top = wide ? Math.min(window.innerHeight - 220, rect.bottom + 6) + "px" : "auto";
    el.style.bottom = wide ? "auto" : "108px";
  }

  function openTeamRoster(teamId) {
    if (!teamById(teamId)) return;
    hideTeamPeek();
    ui.viewTeamId = teamId;
    ui.hubTab = "roster";
    renderHub();
  }

  function bindTeamPeek() {
    if (document.body.dataset.peekBound) return;
    document.body.dataset.peekBound = "1";
    let pressTimer = 0;
    let pressed = null;
    document.addEventListener("pointerover", (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      const hit = e.target.closest && e.target.closest("[data-peek-team]");
      if (hit) showTeamPeek(hit.getAttribute("data-peek-team"), hit);
    });
    document.addEventListener("pointerout", (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      const next = e.relatedTarget && e.relatedTarget.closest && (e.relatedTarget.closest("[data-peek-team]") || e.relatedTarget.closest("#team-peek"));
      if (!next) hideTeamPeek();
    });
    document.addEventListener("pointerdown", (e) => {
      const open = e.target.closest && e.target.closest("[data-peek-open]");
      if (open) return;
      const hit = e.target.closest && e.target.closest("[data-peek-team]");
      if (!hit || (e.pointerType === "mouse")) return;
      pressed = hit;
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => {
        showTeamPeek(hit.getAttribute("data-peek-team"), hit);
        pressed = null;
      }, 420);
    });
    document.addEventListener("pointerup", () => { clearTimeout(pressTimer); });
    document.addEventListener("click", (e) => {
      const open = e.target.closest && e.target.closest("[data-peek-open]");
      if (open) {
        e.preventDefault();
        openTeamRoster(open.getAttribute("data-peek-open"));
        return;
      }
      const hit = e.target.closest && e.target.closest("[data-peek-team]");
      if (!hit) {
        if (!(e.target.closest && e.target.closest("#team-peek"))) hideTeamPeek();
        return;
      }
      if (e.target.closest("select, button, a, input")) return;
      e.preventDefault();
      const id = hit.getAttribute("data-peek-team");
      const peek = document.getElementById("team-peek");
      const touch = window.matchMedia && window.matchMedia("(hover: none)").matches;
      if (touch && (!peek || peek.hidden)) showTeamPeek(id, hit);
      else openTeamRoster(id);
    });
  }

  function shuffle(arr, rng) {
    const rand = rng || Math.random;
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) || 1;
  }

  function rngFrom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function resumePhase() {
    ui.draftIntro = !state.draftIntroSeen;
    if (draftInProgress()) {
      state.phase = "draft";
      ui.draftTab = ui.draftTab || "board";
      renderDraft();
      updateDraftRoomFab();
      syncHubDraftTab();
      return;
    }
    if (draftEraOpen() && (state.draftPick | 0) >= TOTAL_PICKS) {
      // Recover from the old stuck complete screen
      enterSeasonHub();
      return;
    }
    const p = state.phase || "menu";
    if (p === "mode") renderMode();
    else if (p === "story") renderStory();
    else if (p === "coaches") renderCoaches();
    else if (p === "draft") renderDraft();
    else if (p === "hub") renderHub();
    else renderMenu();
    updateDraftRoomFab();
  }

  /* ---------- BOOT / MENU ---------- */
  function startBoot() {
    showScreen("boot");
    const go = () => {
      clearTimeout(bootTimer);
      bootTimer = null;
      renderMenu();
    };
    bootTimer = setTimeout(go, 5000);
    $("screen-boot").onclick = go;
  }

  function openDirectory() {
    showScreen("directory");
    const mount = () => { if (window.AFADirectory) AFADirectory.mount($("directory-root")); };
    if (window.AFALazy && AFALazy.workspace) AFALazy.workspace().then(mount).catch(() => mount());
    else mount();
  }
  function openScouting() {
    showScreen("scouting");
    const mount = () => { if (window.AFAScouting) AFAScouting.mount($("scouting-root")); };
    if (window.AFALazy && AFALazy.workspace) AFALazy.workspace().then(mount).catch(() => mount());
    else mount();
  }

  function slotSummary(slot) {
    try {
      const raw = localStorage.getItem(slotKey(slot));
      if (!raw) return "Empty";
      const parsed = JSON.parse(raw);
      const saved = parsed && parsed.state ? parsed.state : parsed;
      const team = saved && saved.userTeamId ? teamById(saved.userTeamId) : null;
      const week = saved && saved.seasonDone ? "Season final" : ("Week " + ((saved && saved.week) || 1));
      const label = team ? displayName(team) : (saved && saved.mode === "all32" ? "All 32 clubs" : "Saved league");
      return label + " · " + week;
    } catch (e) { return "Unreadable save"; }
  }

  function renderSaveSlots() {
    const mount = $("save-slots");
    if (!mount) return;
    readActiveSlot();
    mount.innerHTML = `<p class="help">Slot 1 keeps your original league. Slots 2 and 3 are separate saves.</p>
      <div class="slot-grid">${[1, 2, 3].map((n) => `<button type="button" class="btn ${n === activeSlot ? "btn-primary" : ""}" data-slot="${n}">Slot ${n}<span>${esc(slotSummary(n))}</span></button>`).join("")}</div>
      <div class="btn-row">
        <button type="button" class="btn" id="btn-backup-save">Backup current slot</button>
        <label class="btn" for="restore-save">Restore backup</label>
        <input id="restore-save" type="file" accept="application/json,.json" hidden>
        <button type="button" class="btn" data-mute-toggle>Mute</button>
      </div>`;
    mount.querySelectorAll("[data-slot]").forEach((btn) => {
      btn.onclick = () => switchSaveSlot(Number(btn.getAttribute("data-slot")));
    });
    const backup = $("btn-backup-save");
    if (backup) backup.onclick = backupCurrentSlot;
    const restore = $("restore-save");
    if (restore) restore.onchange = () => restoreBackupFile(restore.files && restore.files[0]);
    if (window.AFAFeedback) AFAFeedback.bind();
  }

  let saveSlotSwitchQueue = Promise.resolve();
  function switchSaveSlot(slot) {
    const next = Math.max(1, Math.min(SLOT_COUNT, slot | 0));
    saveSlotSwitchQueue = saveSlotSwitchQueue.catch(() => {}).then(async () => {
      if (next === activeSlot) return;
      if (hasProgress() || localStorage.getItem(slotKey(activeSlot))) save();
      writeActiveSlot(next);
      if (!(await load())) {
        state = freshState();
        try { seedGradesAndContracts(true); } catch (e) {}
      }
      toast("Now using save slot " + activeSlot + ".");
      renderMenu();
    });
    return saveSlotSwitchQueue;
  }

  async function backupCurrentSlot() {
    save();
    await saveWriteQueue.catch(() => {});
    let raw = null;
    try { raw = localStorage.getItem(slotKey(activeSlot)); } catch (e) { /* try IndexedDB */ }
    try {
      const fallback = await readFallbackSave(slotKey(activeSlot));
      if (fallback && usableSave(fallback.raw) && storedSaveTime(fallback.raw) > storedSaveTime(raw)) raw = fallback.raw;
    } catch (e) { /* an existing local save can still be exported */ }
    if (!raw) { toast("This slot is empty."); return; }
    const blob = new Blob([raw], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "afa-slot-" + activeSlot + "-v029.json";
    link.click();
    toast("Backup downloaded for slot " + activeSlot + ".");
  }

  function restoreBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const saved = parsed && parsed.state ? parsed : (parsed && parsed.version ? { version: parsed.version, state: parsed } : null);
        if (!saved || !saved.state) throw new Error("bad file");
        localStorage.setItem(slotKey(activeSlot), JSON.stringify(saved.state ? saved : parsed));
        if (!(await load())) throw new Error("could not load");
        toast("Restored backup into slot " + activeSlot + ".");
        renderMenu();
      } catch (e) {
        toast("That file is not an AFA save.");
      }
    };
    reader.readAsText(file);
  }

  function renderMenu() {
    showScreen("menu");
    const cont = $("btn-continue");
    const mid = draftInProgress();
    const show = hasProgress() && (state.phase !== "menu" || mid);
    cont.style.display = show ? "inline-flex" : "none";
    cont.textContent = mid ? "Return to Draft" : "Continue";
    renderSaveSlots();
    updateDraftRoomFab();
  }

  function confirmNewStory() {
    if (hasProgress() && state.phase !== "menu") {
      if (!window.confirm("Start a new AFA story? This replaces your saved league.")) return;
    }
    state = freshState();
    save();
    renderMode();
  }

  function renderMode() {
    state.phase = "mode";
    save();
    showScreen("mode");
    $("franchise-picker").style.display = "none";
    fetch("data/nfl-availability.json").then((r) => r.ok ? r.json() : null).then((data) => {
      if (data) window.AFA_NFL_AVAIL = data;
    }).catch(() => {});
  }

  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function applyNewRealStatus() {
    const box = $("opt-real-avail");
    const on = !!(box && box.checked);
    if (!window.AFARealStatus) {
      state.realWorldStatus = { enabled: false, scope: null, holds: {}, form: null };
      return;
    }
    const result = AFARealStatus.enableNew(state, (window.AFA && AFA.PLAYERS) || [], window.AFA_NFL_AVAIL || null, [], on);
    if (on && !result.applied) toast("Verified availability was not loaded, so this new franchise does not use that overlay.");
  }

  function chooseAll32() {
    state.mode = "all32";
    applyNewRealStatus();
    state.sleeperImport = null;
    state.userTeamId = null;
    ui.viewTeamId = null;
    syncTeamTheme();
    state.desks = Object.fromEntries(TEAMS.map((t) => [t.id, "manual"]));
    save();
    renderStory();
  }

  // Live Sleeper import (read-only GETs to api.sleeper.app). The bundled
  // AFA_SLEEPER_LEAGUES file is only the fallback when the network is down.
  let sleeperIdIndex = null;
  function poolIdForSleeper(sid) {
    if (!sleeperIdIndex) {
      sleeperIdIndex = Object.create(null);
      (PLAYERS || []).forEach((p) => { if (p && p.sleeperId != null) sleeperIdIndex[String(p.sleeperId)] = p.id; });
    }
    return sleeperIdIndex[String(sid)] || (playerById("nfl_" + sid) ? "nfl_" + sid : null);
  }
  function liveImportLeague(key) {
    const LG = (window.AFA_SLEEPER_LEAGUES && window.AFA_SLEEPER_LEAGUES.leagues) || {};
    const L = LG[key];
    if (!L) return Promise.resolve(null);
    if (!ui.importLive) ui.importLive = {};
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 8000);
    const opts = Object.assign({ cache: "no-store" }, ctl ? { signal: ctl.signal } : {});
    const get = (u) => fetch(u, opts).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });
    return Promise.all([
      get("https://api.sleeper.app/v1/league/" + encodeURIComponent(L.leagueId) + "/rosters"),
      get("https://api.sleeper.app/v1/state/nfl").catch(() => null)
    ]).then(([rosters, nflState]) => {
      clearTimeout(timer);
      const mine = (rosters || []).find((r) => Number(r.roster_id) === Number(L.rosterId));
      if (!mine || !Array.isArray(mine.players)) throw new Error("roster " + L.rosterId + " not found");
      const ids = [];
      const skipped = [];
      mine.players.forEach((sid) => {
        const id = poolIdForSleeper(sid);
        if (id && ids.indexOf(id) < 0) ids.push(id);
        else if (!id) skipped.push({ sid: String(sid), name: /^[A-Z]{2,3}$/.test(String(sid)) ? sid + " D/ST" : "Sleeper id " + sid, why: /^[A-Z]{2,3}$/.test(String(sid)) ? "team defense (not a person)" : "not in GMFB NFL pool" });
      });
      const live = { ids, skipped, fetchedAt: new Date().toISOString(), week: nflState && nflState.week != null ? nflState.week : null, season: nflState && nflState.season, live: true };
      ui.importLive[key] = live;
      return live;
    }).catch((e) => {
      clearTimeout(timer);
      console.warn("Sleeper live import unavailable, using bundled snapshot", e && e.message);
      ui.importLive[key] = { failed: true };
      return null;
    });
  }
  function importSource(key) {
    const LG = (window.AFA_SLEEPER_LEAGUES && window.AFA_SLEEPER_LEAGUES.leagues) || {};
    const L = LG[key];
    if (!L) return null;
    const live = ui.importLive && ui.importLive[key];
    if (live && !live.failed && live.ids) return Object.assign({}, L, { ids: live.ids, skipped: live.skipped, asOf: "Live from Sleeper" + (live.week != null ? " · NFL week " + live.week : "") + " · " + live.fetchedAt.slice(0, 16).replace("T", " ") + " UTC", live: true });
    return Object.assign({}, L, { asOf: "Bundled snapshot " + String(window.AFA_SLEEPER_LEAGUES.meta.fetchedAt).slice(0, 10) + (live && live.failed ? " (Sleeper unreachable)" : live ? "" : " (checking Sleeper…)"), live: false });
  }

  function openFranchisePicker() {
    const box = $("franchise-picker");
    box.style.display = "block";
    const mode = $("screen-mode");
    if (mode) mode.scrollTop = 0;
    const LG = (window.AFA_SLEEPER_LEAGUES && window.AFA_SLEEPER_LEAGUES.leagues) || {};
    const imp = ui.importKey || "";
    const impBtn = (k, lab, sub) => `<button type="button" class="import-opt${imp === k ? " on" : ""}" data-import="${k}"><b>${lab}</b><span>${sub}</span></button>`;
    box.innerHTML = `<div class="import-panel">
        <p class="eyebrow">Optional · Bring your Sleeper team</p>
        <div class="import-row">
          ${impBtn("", "Standard draft", "Founding draft from scratch")}
          ${LG.ogffl ? impBtn("ogffl", "Import OGFFL", esc(LG.ogffl.teamName) + " · " + importSource("ogffl").ids.length + " players") : ""}
          ${LG.dd ? impBtn("dd", "Import Dynasty Domination", esc(LG.dd.teamName) + " · " + importSource("dd").ids.length + " players") : ""}
        </div>
        <p class="help">${imp && LG[imp] ? (() => { const S = importSource(imp); const skipped = S.skipped.length ? " Skipped: " + S.skipped.map((x) => esc(x.name)).join(", ") + "." : ""; return `Your ${esc(S.league)} roster becomes your club's core: your first ${S.ids.length} founding-draft picks lock them in (keeper rounds). No player can land on two teams.${skipped}`; })() : "Pick an import to play with your fantasy roster, or keep the standard draft."}</p>
        ${imp && LG[imp] ? `<div class="import-row import-after" role="radiogroup" aria-label="After your imported players">
          <button type="button" class="import-opt${ui.importAfter === "manual" ? " on" : ""}" data-import-after="manual"><b>Draft the rest myself</b><span>Your keepers lock in, then you make your remaining picks</span></button>
          <button type="button" class="import-opt${ui.importAfter !== "manual" ? " on" : ""}" data-import-after="sim"><b>Simulate my remaining picks</b><span>Your keepers lock in, then the CPU fills your roster</span></button>
        </div>` : ""}
      </div>
      <p class="eyebrow">Choose your franchise</p>
      <div class="team-assign-grid">
        ${TEAMS.map((t) => `
          <div class="team-slot" data-pick-team="${t.id}">
            ${logoImg(t)}
            <div class="slot-meta">
              <div class="nick">${t.nick}</div>
              <div class="city">${t.city} · ${t.division}</div>
            </div>
          </div>`).join("")}
      </div>`;
    box.querySelectorAll("[data-import]").forEach((el) => {
      el.onclick = () => {
        const k = el.getAttribute("data-import");
        ui.importKey = k;
        if (k && ui.importLive) delete ui.importLive[k];
        openFranchisePicker();
        if (k) liveImportLeague(k).then(() => { if (ui.importKey === k && $("franchise-picker").style.display !== "none") openFranchisePicker(); });
      };
    });
    box.querySelectorAll("[data-import-after]").forEach((el) => {
      el.onclick = () => { ui.importAfter = el.getAttribute("data-import-after"); openFranchisePicker(); };
    });
    box.querySelectorAll("[data-pick-team]").forEach((el) => {
      el.onclick = () => chooseSingle(el.getAttribute("data-pick-team"));
    });
  }

  function chooseSingle(teamId) {
    state.mode = "single";
    state.userTeamId = teamId;
    state.desks = Object.fromEntries(TEAMS.map((t) => [t.id, t.id === teamId ? "manual" : "auto"]));
    ui.selectedTeam = teamId;
    ui.draftViewTeam = teamId;
    ui.viewTeamId = teamId;
    syncTeamTheme();
    const LG = (window.AFA_SLEEPER_LEAGUES && window.AFA_SLEEPER_LEAGUES.leagues) || {};
    const L = ui.importKey && LG[ui.importKey] ? importSource(ui.importKey) : null;
    applyNewRealStatus();
    const imported = L && window.AFARealStatus
      ? AFARealStatus.retainImportIds(L.ids, playerById)
      : null;
    state.sleeperImport = L ? {
      key: L.key,
      league: L.league,
      teamName: L.teamName,
      ids: imported ? imported.ids : L.ids.filter((id) => playerById(id)),
      skipped: L.skipped.length,
      asOf: L.asOf,
      live: !!L.live,
      afterKeepers: ui.importAfter === "manual" ? "manual" : "sim"
    } : null;
    save();
    toast(L ? "Imported " + state.sleeperImport.ids.length + " " + L.league + " players to the " + displayName(teamById(teamId)) + "." : "You run the " + displayName(teamById(teamId)) + ". CPU handles the other 31.");
    renderStory();
  }

  function ensureSingleDesks() {
    if (state.mode !== "single" || !state.userTeamId) return;
    // Fantasy import: the whole founding draft auto-assigns (imported core locked first, then every club fills)
    state.desks = Object.fromEntries(TEAMS.map((t) => [t.id, t.id === state.userTeamId && !(state.sleeperImport && state.sleeperImport.afterKeepers !== "manual" && state.phase === "draft" && state.draftPick < TOTAL_PICKS) ? "manual" : "auto"]));
  }

  /* ---------- STORY ---------- */
  function renderStory() {
    state.phase = "story";
    save();
    showScreen("story");
  }

  function continueFromStory() {
    renderCoaches();
  }

  /* ---------- COACHES ---------- */
  function assignedCount() {
    return Object.keys(state.coachAssign).filter((k) => state.coachAssign[k]).length;
  }

  function availableCoaches() {
    const used = new Set(Object.values(state.coachAssign));
    return COACHES.filter((c) => !used.has(c.id)).sort((a, b) => b.ovr - a.ovr);
  }

  function openTeams() {
    return TEAMS.filter((t) => !state.coachAssign[t.id]);
  }

  function hiredPairs() {
    return TEAMS.filter((t) => state.coachAssign[t.id]).map((t) => ({
      team: t,
      coach: coachById(state.coachAssign[t.id])
    }));
  }

  function renderCoaches() {
    state.phase = "coaches";
    save();
    showScreen("coaches");
    const hired = assignedCount();
    const openRaw = openTeams();
    const single = state.mode === "single" && state.userTeamId;
    const userHired = single && !!state.coachAssign[state.userTeamId];
    // In single-player mode the user's own desk is always the active target
    // until that hire is made. A stale selectedTeam must never send the coach
    // they picked (e.g. Sean McVay) to a different club.
    if (single && !userHired) {
      ui.selectedTeam = state.userTeamId;
    }
    // Put the player's club first so the "do this now" desk is never buried under the other 31
    const open = openRaw.slice().sort((a, b) => {
      if (!single) return 0;
      if (a.id === state.userTeamId) return -1;
      if (b.id === state.userTeamId) return 1;
      return 0;
    });
    const free = availableCoaches();
    const selTeam = ui.selectedTeam ? teamById(ui.selectedTeam) : null;
    const help = $("coach-help");
    if (help) {
      if (single) {
        const club = displayName(teamById(state.userTeamId));
        if (!userHired) {
          help.innerHTML = "<strong>Step 1 of 3 — Hire your head coach</strong> for <strong>" + club + "</strong> (highlighted as Your club). Select a coach on the right and tap <strong>Hire</strong>. The other open desks are CPU/other clubs — optional.";
        } else if (hired < 32) {
          help.innerHTML = "<strong>Step 2 of 3 — Fill the other clubs</strong>. Your " + club + " desk is set. Hire more yourself, tap <strong>Assist</strong> for one pick, or <strong>Sim other 31</strong> to auto-fill every remaining desk.";
        } else {
          help.innerHTML = "<strong>Step 3 of 3 — Lock hires</strong>. All 32 desks are filled. Tap <strong>Lock hires · go to draft</strong> (or Next) to open the AFA Draft.";
        }
      } else {
        help.innerHTML = hired < 32
          ? "<strong>Commissioner mode:</strong> pick any open club, then Hire a 2026 NFL head coach. Or tap <strong>Simulate</strong> / <strong>Assist</strong> to auto-fill. When every desk is filled, <strong>Lock hires · go to draft</strong>."
          : "<strong>Step 3 — Lock hires.</strong> All 32 desks are filled. Go to the AFA Draft.";
      }
    }
    // Progress accents on the 3-step strip (visual + not color-only: data-state text via CSS ::)
    const steps = $("coach-steps");
    if (steps) {
      const s1 = !single ? (hired > 0) : userHired;
      const s2 = hired >= 32 || (single && userHired && hired > 1) || (!single && hired >= 16);
      const s3 = hired >= 32;
      steps.querySelectorAll(".coach-step").forEach((el) => {
        const n = el.getAttribute("data-step");
        let st = "todo";
        if (n === "1") st = s1 ? "done" : "current";
        else if (n === "2") st = s3 ? "done" : (s1 ? "current" : "todo");
        else if (n === "3") st = s3 ? "current" : "todo";
        el.setAttribute("data-state", st);
        el.setAttribute("aria-current", st === "current" ? "step" : "false");
      });
    }
    const clubsHint = $("open-clubs-hint");
    if (clubsHint) {
      clubsHint.hidden = !single;
      if (single && userHired) {
        clubsHint.innerHTML = "Your club already has a head coach. Remaining desks are <span class=\"badge-cpu\">Other club</span> — hire them yourself or use <strong>Sim other 31</strong>.";
      } else if (single) {
        clubsHint.innerHTML = "Start with <span class=\"badge-yours\">Your club</span>. Other open desks are <span class=\"badge-cpu\">Other club</span> (CPU unless you hire them).";
      }
    }
    $("coach-count").textContent = hired + " / 32 hired";
    $("coach-count").setAttribute("aria-label", hired + " of 32 head coaches hired");
    if ($("open-team-count")) $("open-team-count").textContent = open.length + " left";
    if ($("open-coach-count")) $("open-coach-count").textContent = free.length + " available";

    const strip = $("hired-strip");
    if (strip) {
      const pairs = hiredPairs();
      if (!pairs.length) {
        strip.hidden = true;
        strip.innerHTML = "";
      } else {
        strip.hidden = false;
        strip.innerHTML = pairs.map(({ team: t, coach: c }) => {
          const yours = single && t.id === state.userTeamId;
          const label = (yours ? "Your club: " : "Other club: ") + t.nick + " hired " + (c ? c.name : "?") + ". Activate to reopen this desk.";
          return `<button type="button" class="hired-chip${yours ? " yours" : ""}" role="listitem" aria-label="${label}">${logoImg(t, "sm")}<span><strong>${t.nick}</strong> · ${c ? c.name : "?"}${yours ? ' <em class="chip-tag">You</em>' : ""}</span></button>`;
        }).join("");
        strip.querySelectorAll(".hired-chip").forEach((el, i) => {
          el.onclick = () => {
            const tid = pairs[i].team.id;
            if (single && tid === state.userTeamId) {
              const cur = pairs[i].coach;
              if (typeof window.confirm === "function" && !window.confirm("Release " + (cur ? cur.name : "your head coach") + " from " + displayName(pairs[i].team) + "?")) return;
            }
            delete state.coachAssign[tid];
            if (state.dynasty && state.dynasty.coaches) delete state.dynasty.coaches[tid];
            ui.selectedTeam = tid;
            ui.selectedCoach = null;
            save();
            toast(displayName(pairs[i].team) + " back in the open bank");
            renderCoaches();
          };
        });
      }
    }

    if (ui.selectedTeam && state.coachAssign[ui.selectedTeam]) {
      ui.selectedTeam = open[0] ? open[0].id : null;
    }

    const grid = $("team-assign-grid");
    grid.innerHTML = open.map((t) => {
      const isYours = single && t.id === state.userTeamId;
      const sel = ui.selectedTeam === t.id ? " selected" : "";
      const yours = isYours ? " yours" : " cpu";
      const badge = isYours
        ? '<span class="slot-badge badge-yours">Your club</span>'
        : '<span class="slot-badge badge-cpu">Other club</span>';
      const who = isYours ? "Hire your head coach here first" : "Optional — CPU fills if you Sim";
      const aria = (isYours ? "Your club: " : "Other club: ") + displayName(t) + (ui.selectedTeam === t.id ? ", selected" : "");
      return `<div class="team-slot${sel}${yours}" data-team="${t.id}" role="option" tabindex="0" aria-selected="${ui.selectedTeam === t.id ? "true" : "false"}" aria-label="${aria}">
        ${logoImg(t)}
        <div class="slot-meta">
          <div class="nick">${t.nick}</div>
          <div class="city">${t.city}</div>
          ${badge}
          <div class="who">${who}</div>
        </div>
      </div>`;
    }).join("") || `<p class="help" role="status">Every club has a head coach. The AFA Draft opens automatically.</p>`;
    grid.querySelectorAll("[data-team]").forEach((el) => {
      const activate = () => {
        const tid = el.getAttribute("data-team");
        if (single && !userHired && tid !== state.userTeamId) {
          toast("Hire your own club first — your desk is highlighted.");
          ui.selectedTeam = state.userTeamId;
          renderCoaches();
          return;
        }
        ui.selectedTeam = tid;
        renderCoaches();
      };
      el.onclick = activate;
      el.onkeydown = (ev) => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); activate(); }
      };
    });

    const hireTarget = selTeam ? displayName(selTeam) : "the selected club";
    const list = $("coach-list");
    list.innerHTML = free.map((c) => {
      const rec = ui.selectedCoach === c.id ? " selected" : "";
      const hireLabel = "Hire " + c.name + " for " + hireTarget + ", overall " + c.ovr;
      return `<div class="coach-row${rec}" data-coach="${c.id}" role="listitem" aria-label="${c.name}, overall ${c.ovr}, ${c.prev}, ${c.style}">
        <div class="${ovrClass(c.ovr)}" aria-hidden="true">${c.ovr}</div>
        <div>
          <div class="name">${c.name}</div>
          <div class="prev">${c.prev} · ${c.style}</div>
        </div>
        <button class="btn btn-sm btn-hire" type="button" data-hire="${c.id}" aria-label="${hireLabel}">Hire</button>
      </div>`;
    }).join("") || `<p class="help" role="status">Every 2026 NFL head coach has a desk.</p>`;
    list.querySelectorAll("[data-coach]").forEach((el) => {
      el.onclick = (ev) => {
        if (ev.target.closest("[data-hire]")) return;
        ui.selectedCoach = el.getAttribute("data-coach");
        // Selecting a coach only highlights him. Hiring happens from the
        // explicit Hire button so a click can never send him to a stale desk.
        renderCoaches();
      };
    });
    list.querySelectorAll("[data-hire]").forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        ui.selectedCoach = el.getAttribute("data-hire");
        if (!ui.selectedTeam) {
          toast(single && !userHired ? "Select your club first (highlighted Your club), then Hire." : "Select an open club first, then hire.");
          renderCoaches();
          return;
        }
        tryAssign();
      };
    });

    const lockBtn = $("btn-lock-coaches");
    if (lockBtn) {
      lockBtn.disabled = hired < 32;
      lockBtn.setAttribute("aria-disabled", hired < 32 ? "true" : "false");
    }
    const sim = $("btn-sim-coaches");
    const note = $("coach-footer-note");
    if (sim) {
      const done = hired >= 32;
      const othersOpen = single ? TEAMS.filter((t) => t.id !== state.userTeamId && !state.coachAssign[t.id]).length : open.length;
      sim.disabled = false;
      if (done) {
        sim.textContent = "Next · go to draft";
        sim.classList.add("next");
        sim.setAttribute("data-mode", "next");
        sim.setAttribute("aria-label", "All coaches hired. Go to the AFA Draft");
      } else if (single) {
        sim.textContent = !userHired ? "Hire your coach first" : (othersOpen ? "Simulate the other 31" : "Simulate");
        sim.classList.remove("next");
        sim.setAttribute("data-mode", "sim");
        if (!othersOpen && !state.coachAssign[state.userTeamId]) sim.textContent = "Simulate";
        sim.setAttribute("aria-label", !userHired
          ? "Hire your head coach first, then simulate the other clubs"
          : othersOpen
            ? "Simulate: auto-hire head coaches for the other " + othersOpen + " open clubs"
            : "Simulate remaining coach hires");
      } else {
        sim.textContent = "Simulate";
        sim.classList.remove("next");
        sim.setAttribute("data-mode", "sim");
        sim.setAttribute("aria-label", "Simulate: auto-hire head coaches for every remaining open club");
      }
      if (note) {
        if (done) note.textContent = "All 32 desks are filled — opening the AFA Draft…";
        else if (single && !userHired) note.textContent = "Tip: hire your head coach first, then simulate the other 31, or hire every desk yourself.";
        else if (single) note.textContent = "Your desk is set. Simulate the other 31 fills every remaining open sideline, then you can lock hires.";
        else note.textContent = "Simulate fills every remaining open sideline with the best available 2026 HCs.";
      }
      if (done) maybeAutoStartDraft();
    }
  }

  function coachFooterAction() {
    if (assignedCount() >= 32) {
      lockCoaches();
      return;
    }
    if (state.mode === "single" && state.userTeamId && !state.coachAssign[state.userTeamId]) {
      ui.selectedTeam = state.userTeamId;
      toast("Hire your head coach first — then simulate the other 31.");
      renderCoaches();
      return;
    }
    simulateCoaches();
  }

  function tryAssign() {
    if (!ui.selectedTeam || !ui.selectedCoach) return;
    if (state.mode === "single" && state.userTeamId) {
      if (!state.coachAssign[state.userTeamId]) {
        ui.selectedTeam = state.userTeamId;
      } else if (ui.selectedTeam === state.userTeamId) {
        toast("Your head coach is already set. Fire him from the Dynasty tab to open a search.");
        return;
      }
    }
    const hiredTeam = ui.selectedTeam;
    const already = Object.entries(state.coachAssign).find(([, cid]) => cid === ui.selectedCoach);
    if (already && state.mode === "single" && already[0] === state.userTeamId && hiredTeam !== state.userTeamId) {
      toast("Your head coach is under contract. Fire him first to make a change.");
      return;
    }
    if (already && already[0] !== ui.selectedTeam) delete state.coachAssign[already[0]];
    state.coachAssign[ui.selectedTeam] = ui.selectedCoach;
    syncCoachToDynasty(ui.selectedTeam, ui.selectedCoach);
    toast(coachById(ui.selectedCoach).name + " → " + displayName(teamById(ui.selectedTeam)));
    ui.selectedCoach = null;
    // Single franchise: once your HC is signed, auto-fill the other 31 and jump to the draft open
    if (state.mode === "single" && state.userTeamId && hiredTeam === state.userTeamId) {
      autoCoaches(true);
      save();
      if (assignedCount() >= 32) {
        toast("Sidelines set — opening the AFA Draft.");
        setTimeout(() => { if (state.phase === "coaches") lockCoaches(); }, 450);
        return;
      }
    }
    const next = TEAMS.find((t) => !state.coachAssign[t.id]);
    ui.selectedTeam = next ? next.id : ui.selectedTeam;
    save();
    renderCoaches();
    maybeAutoStartDraft();
  }

  function unassignSelected() {
    const entries = Object.entries(state.coachAssign || {});
    if (!entries.length) { toast("Nothing to undo yet."); return; }
    let tid = ui.selectedTeam && state.coachAssign[ui.selectedTeam] ? ui.selectedTeam : null;
    if (!tid) tid = entries[entries.length - 1][0];
    if (state.mode === "single" && tid === state.userTeamId) {
      toast("Your head coach is locked in. Use Fire head coach in the Dynasty tab to make a change.");
      return;
    }
    const c = coachById(state.coachAssign[tid]);
    delete state.coachAssign[tid];
    if (state.dynasty && state.dynasty.coaches) delete state.dynasty.coaches[tid];
    ui.selectedTeam = tid;
    ui.selectedCoach = null;
    save();
    toast("Undid " + (c ? c.name : "hire") + " on " + displayName(teamById(tid)));
    renderCoaches();
  }

  function simulateCoaches() {
    if (state.mode === "single" && state.userTeamId && !state.coachAssign[state.userTeamId]) {
      ui.selectedTeam = state.userTeamId;
      toast("Hire your head coach first — then simulate the other 31.");
      renderCoaches();
      return;
    }
    autoCoaches();
  }

  function assistCoach() {
    // Never overwrite an existing hire (fixes HC lock vs dynasty card drift)
    if (state.mode === "single" && state.userTeamId && !state.coachAssign[state.userTeamId]) {
      ui.selectedTeam = state.userTeamId;
    } else if (!ui.selectedTeam || state.coachAssign[ui.selectedTeam]) {
      const open = TEAMS.find((t) => !state.coachAssign[t.id]);
      if (!open) { toast("Every sideline already has a head coach."); return; }
      ui.selectedTeam = open.id;
    }
    const best = availableCoaches()[0];
    if (!best) { toast("No coaches left."); return; }
    ui.selectedCoach = best.id;
    tryAssign();
  }

  function autoCoaches(quiet) {
    let empty = TEAMS.filter((t) => !state.coachAssign[t.id]);
    if (state.mode === "single" && state.userTeamId) {
      empty = empty.filter((t) => t.id !== state.userTeamId);
    }
    const free = availableCoaches();
    const desks = shuffle(empty);
    let filled = 0;
    desks.forEach((t, i) => {
      if (free[i]) {
        state.coachAssign[t.id] = free[i].id;
        syncCoachToDynasty(t.id, free[i].id);
        filled += 1;
      }
    });
    save();
    if (!quiet) {
      if (state.mode === "single" && state.userTeamId && !state.coachAssign[state.userTeamId]) {
        ui.selectedTeam = state.userTeamId;
        toast(filled ? ("CPU hired " + filled + " coaches. Your desk is still open.") : "No desks left to sim.");
      } else {
        toast(filled ? ("CPU filled " + filled + " sideline" + (filled === 1 ? "" : "s") + ".") : "Nothing left to simulate.");
      }
      renderCoaches();
      maybeAutoStartDraft();
    }
  }

  function maybeAutoStartDraft() {
    if (state.phase !== "coaches") return;
    if (assignedCount() < 32) return;
    if (maybeAutoStartDraft._pending) return;
    maybeAutoStartDraft._pending = true;
    toast("All desks filled — opening the AFA Draft.");
    setTimeout(() => {
      maybeAutoStartDraft._pending = false;
      if (state.phase === "coaches" && assignedCount() >= 32) lockCoaches();
    }, 500);
  }

  function lockCoaches() {
    if (assignedCount() < 32) { toast("Every team needs a head coach."); return; }
    // Freeze hires into dynasty so the HC card matches coachAssign on first hub entry
    if (!state.dynasty) state.dynasty = { lastYear: null, coaches: {}, teams: {} };
    if (!state.dynasty.coaches) state.dynasty.coaches = {};
    if (!state.dynasty.teams) state.dynasty.teams = {};
    TEAMS.forEach((t) => {
      if (!state.dynasty.teams[t.id] && window.AFADynasty) {
        state.dynasty.teams[t.id] = AFADynasty.newFranchise({ teamId: t.id });
      }
      if (state.coachAssign[t.id]) syncCoachToDynasty(t.id, state.coachAssign[t.id]);
    });
    beginDraft();
  }

  function foundingTradeHTML(team) {
    if (!window.AFAPhase5 || !state.userTeamId || !team || team.id !== state.userTeamId) return "";
    if (state.draftPick >= TOTAL_PICKS) return "";
    if (snakeTeamId(state.draftPick) !== state.userTeamId) return "";
    const cpuOverall = Math.min(TOTAL_PICKS, state.draftPick + 9);
    const cpuTeam = teamById(snakeTeamId(cpuOverall - 1));
    const offer = AFAPhase5.draftTradeOffer({ userOverall: state.draftPick + 1, cpuOverall: cpuOverall, cpuTeamId: cpuTeam && cpuTeam.id });
    if (!offer) return "";
    state.pendingDraftTrade = offer;
    return `<div class="panel" style="margin-top:8px"><div class="panel-b"><p class="help">${esc(offer.text)}</p><div class="btn-row"><button type="button" class="btn btn-sm" id="btn-accept-draft-trade">Accept trade down</button><button type="button" class="btn btn-sm" id="btn-decline-draft-trade">Keep the pick</button></div></div></div>`;
  }

  function acceptDraftTrade() {
    const offer = state.pendingDraftTrade;
    if (!offer || !state.draftOrder) return;
    const userIdx = state.draftPick;
    const cpuIdx = (offer.giveOverall || 0) - 1;
    if (cpuIdx <= userIdx || cpuIdx >= state.draftOrder.length * 53) { toast("That draft trade is no longer open."); return; }
    const a = snakeTeamId(userIdx);
    const b = snakeTeamId(cpuIdx);
    if (!state.pickOwnerOverride) state.pickOwnerOverride = {};
    state.pickOwnerOverride[userIdx] = b;
    state.pickOwnerOverride[cpuIdx] = a;
    logTransaction("draft-trade", offer.text);
    state.pendingDraftTrade = null;
    save();
    toast("Draft-day trade accepted. Simulated pick swap.");
    renderDraft();
  }

  /* ---------- DRAFT ---------- */
  function beginDraft() {
    state.phase = "draft";
    state.seasonStarted = false;
    state.draftPick = 0;
    state.picks = [];
    state.board = PLAYERS.map((p) => p.id);
    state.rosters = Object.fromEntries(TEAMS.map((t) => [t.id, []]));
    const draftSeed = hashStr("draft-order:" + ((state.leagueSettings && state.leagueSettings.seed) || 2027));
    state.draftOrder = shuffle(TEAMS.map((t) => t.id), rngFrom(draftSeed));
    state.pickOwnerOverride = {};
    state.draftIntroSeen = false;
    ui.draftIntro = true;
    if (state.mode === "single" && state.userTeamId) {
      ensureSingleDesks();
      ui.draftViewTeam = state.userTeamId;
    } else if (!state.desks || Object.keys(state.desks).length !== 32) {
      state.desks = Object.fromEntries(TEAMS.map((t) => [t.id, "manual"]));
    }
    save();
    renderDraft();
  }

  function enterDraftRoom() {
    clearDraftOpenTimer();
    state.draftIntroSeen = true;
    ui.draftIntro = false;
    save();
    renderDraft();
    processAutoRun();
  }

  function snakeTeamId(pickIndex) {
    if (state.pickOwnerOverride && state.pickOwnerOverride[pickIndex]) return state.pickOwnerOverride[pickIndex];
    const pos = pickIndex % 32;
    const round = Math.floor(pickIndex / 32);
    const order = state.draftOrder;
    if (!order.length) return TEAMS[pos].id;
    return round % 2 === 0 ? order[pos] : order[31 - pos];
  }

  function currentDraftTeam() { return teamById(snakeTeamId(state.draftPick)); }

  function rosterOf(teamId) {
    return (state.rosters[teamId] || []).map(playerById).filter(Boolean);
  }

  function realHoldBlocks(p) {
    return !!(window.AFARealStatus && state.realWorldStatus && AFARealStatus.blocks(state.realWorldStatus, p));
  }

  function healthyRoster(teamId) {
    return rosterOf(teamId).filter((p) => !realHoldBlocks(p));
  }

  function posCounts(teamId) {
    const c = {};
    rosterOf(teamId).forEach((p) => { c[p.pos] = (c[p.pos] || 0) + 1; });
    return c;
  }

  function healthyCounts(teamId) {
    const c = {};
    healthyRoster(teamId).forEach((p) => { c[p.pos] = (c[p.pos] || 0) + 1; });
    return c;
  }
  function needsList(teamId) {
    const counts = healthyCounts(teamId);
    if (!window.AFADraft) return POS_NEED.filter((pos) => !counts[pos]);
    return AFADraft.rosterPhase(counts).starterHoles;
  }
  function depthNeedsList(teamId) {
    if (!window.AFADraft) return [];
    return AFADraft.rosterPhase(healthyCounts(teamId)).depthHoles;
  }

  // Targets live in js/draft-engine.js (starter coverage, then depth, then best player).
  const STARTER_NEED = window.AFADraft ? AFADraft.STARTER_NEED : { QB: 1, RB: 1, WR: 2, TE: 1, OT: 2, OG: 2, C: 1, DE: 2, DT: 2, LB: 3, CB: 2, S: 2, K: 1, P: 1 };
  const DEPTH_NEED = window.AFADraft ? AFADraft.DEPTH_NEED : { QB: 2, RB: 3, WR: 5, TE: 2, OT: 3, OG: 3, C: 2, DE: 4, DT: 3, LB: 5, CB: 4, S: 3, K: 1, P: 1 };
  const POS_PREMIUM = window.AFADraft ? AFADraft.POS_PREMIUM : { QB: 1.22, OT: 1.18, DE: 1.16, CB: 1.14, WR: 1.12, DT: 1.08, TE: 1.06, OG: 1.05, C: 1.05, LB: 1.04, S: 1.03, RB: 0.86, K: 0.35, P: 0.32 };

  function draftRound() {
    return window.AFADraft ? AFADraft.pickSpot((state.draftPick || 0) + 1, 32).round : Math.floor((state.draftPick || 0) / 32) + 1;
  }

  function spotLabel(overall) {
    if (window.AFADraft) return AFADraft.pickSpotLabel(overall, 32);
    var n = Math.floor(Number(overall)) || 1;
    return "Round " + Math.ceil(n / 32) + ", Pick " + (((n - 1) % 32) + 1) + " (" + n + " overall)";
  }

  function recordOverall(pk) {
    if (!pk) return 0;
    if (pk.overall != null) return Number(pk.overall);
    if (pk.pickInRound == null && pk.pick != null) return Number(pk.pick);
    if (pk.round && pk.pickInRound != null) return (Number(pk.round) - 1) * 32 + Number(pk.pickInRound);
    return Number(pk.pick) || 0;
  }

  function normalizeDraftLabels() {
    if (!window.AFADraft) return;
    function walk(list) { (list || []).forEach(function (pk) { AFADraft.normalizePickRecord(pk, 32); }); }
    walk(state.picks);
    if (state.collegeDraft) walk(state.collegeDraft.picks);
    if (state.lastCollegeDraft) walk(state.lastCollegeDraft.picks);
  }

  function playerDraftLine(player) {
    if (!player || !player.id) return "";
    var found = (state.picks || []).filter(function (pk) { return pk && pk.playerId === player.id; })[0];
    if (found) return "Founding draft · " + spotLabel(recordOverall(found));
    var pools = [];
    if (state.collegeDraft && state.collegeDraft.picks) pools.push(state.collegeDraft.picks);
    if (state.lastCollegeDraft && state.lastCollegeDraft.picks) pools.push(state.lastCollegeDraft.picks);
    for (var i = 0; i < pools.length; i++) {
      var hit = pools[i].filter(function (pk) { return pk && pk.playerId === player.id; })[0];
      if (hit) {
        var year = i === 0 && state.collegeDraft ? state.collegeDraft.year : state.lastCollegeDraft.year;
        return (year || "College") + " college scouting · " + spotLabel(recordOverall(hit));
      }
    }
    return "";
  }

  function rosterPhase(teamId) {
    const counts = posCounts(teamId);
    if (window.AFADraft) return AFADraft.rosterPhase(counts);
    let startersFilled = 0;
    let startersTotal = 0;
    Object.keys(STARTER_NEED).forEach((pos) => {
      startersTotal += STARTER_NEED[pos];
      startersFilled += Math.min(counts[pos] || 0, STARTER_NEED[pos]);
    });
    return { counts, startersFilled, startersTotal, holes: startersTotal - startersFilled, starterHoles: [], depthHoles: [] };
  }

  function schemeContext(teamId) {
    const C = window.AFACoaches;
    const co = state.dynasty && state.dynasty.coaches && state.dynasty.coaches[teamId];
    if (!C || !co || !C.OFF_SCHEMES[co.offScheme] || !C.DEF_SCHEMES[co.defScheme]) return null;
    return {
      offScheme: co.offScheme,
      defScheme: co.defScheme,
      offKeys: C.OFF_SCHEMES[co.offScheme].keys,
      defKeys: C.DEF_SCHEMES[co.defScheme].keys
    };
  }

  function scorePlayerForTeam(player, teamId) {
    const roster = rosterOf(teamId);
    if (!window.AFADraft) return player ? player.ovr : 0;
    return AFADraft.scorePlayer(player, {
      counts: posCounts(teamId),
      round: draftRound(),
      scheme: schemeContext(teamId),
      roster: roster
    });
  }

  /* v0.1.21 Sleeper import (keeper rounds): Jordan's imported fantasy roster is reserved for his club;
   * his first N founding-draft picks lock those players in, CPU clubs never take them, and the rest of
   * the 53 rounds fill normally so all 32 rosters stay realistic and no player is duplicated. */
  function importReserved() { return (state.sleeperImport && state.sleeperImport.ids) || []; }
  function pendingKeepers() {
    const r = importReserved(); if (!r.length) return [];
    const onBoard = new Set(state.board);
    return r.filter((id) => onBoard.has(id)).map(playerById).filter(Boolean).sort((a, b) => b.ovr - a.ovr);
  }
  function draftStrategy(teamId) {
    const club = window.AFACultures && AFACultures.culture(teamId);
    if (!club) return "balanced";
    if (club.philosophy === "Analytics driven") return "analytics";
    if (club.owner === "Win-now" || club.patience === "Short") return "win-now";
    if (club.owner === "Patient" || club.patience === "Long") return "patient";
    return "balanced";
  }

  function recommendPlayer(teamId) {
    const isUser = state.sleeperImport && teamId === state.userTeamId;
    if (isUser) { const k = pendingKeepers(); if (k.length) return k[0]; }
    const reserved = !isUser && state.sleeperImport ? new Set(importReserved()) : null;
    const pool = [];
    for (let i = 0; i < state.board.length; i++) {
      if (reserved && reserved.has(state.board[i])) continue;
      const p = playerById(state.board[i]);
      if (p) pool.push(p);
    }
    if (!pool.length || !window.AFADraft) return pool[0] || null;
    const league = {};
    TEAMS.forEach((t) => { league[t.id] = healthyRoster(t.id); });
    return AFADraft.recommend({
      board: pool,
      roster: healthyRoster(teamId),
      requirementRoster: rosterOf(teamId),
      rosterLimit: ROUNDS,
      teamId: teamId,
      pickIndex: state.draftPick,
      scheme: schemeContext(teamId),
      strategy: draftStrategy(teamId),
      leagueRosters: league,
      availabilityFactor: (p) => realHoldBlocks(p) ? 0.45 : 1,
      seed: (state.leagueSettings && state.leagueSettings.seed) || 2027
    });
  }

  function makePick(teamId, playerId, quiet) {
    lastPickRefuse = null;
    lastPickKeeperId = null;
    if (!window.AFADraft) return false;
    const keepers = (state.sleeperImport && teamId === state.userTeamId) ? pendingKeepers() : [];
    const res = AFADraft.commitPick({
      draftPick: state.draftPick,
      board: state.board,
      rosters: state.rosters,
      picks: state.picks
    }, {
      teamId: teamId,
      playerId: playerId,
      expectedTeamId: snakeTeamId(state.draftPick),
      totalPicks: TOTAL_PICKS,
      requiredPlayerId: keepers.length ? keepers[0].id : null,
      blockedIds: (state.sleeperImport && teamId !== state.userTeamId) ? importReserved() : null,
      lookup: playerById
    });
    lastPickRefuse = res.reason;
    lastPickKeeperId = res.keeperId || null;
    if (res.reason === "owned" && res.draft) state.board = res.draft.board;
    if (!res.ok) return false;
    ui.query = "";
    const searchBox = $("search-players");
    if (searchBox) searchBox.value = "";
    if (res.reason !== "idempotent") {
      state.board = res.draft.board;
      state.rosters = res.draft.rosters;
      state.picks = res.draft.picks;
      state.draftPick = res.draft.draftPick;
    }
    if (!quiet) {
      save();
      const made = state.picks && state.picks[state.picks.length - 1];
      if (made && window.AFAFranchise) {
        const who = playerById(made.playerId);
        state.leagueNews = state.leagueNews || [];
        state.leagueNews.unshift(AFAFranchise.headline({
          kind: "draft",
          week: state.week,
          text: displayName(teamById(made.teamId)) + " select " + (who ? who.name : "a player") + ". " + spotLabel(recordOverall(made)) + ". Simulated AFA draft."
        }));
        state.leagueNews = state.leagueNews.slice(0, 40);
      }
    }
    return true;
  }

  function aiPick(teamId, quiet) {
    const rec = recommendPlayer(teamId);
    if (!rec) return false;
    return makePick(teamId, rec.id, quiet);
  }

  function finishDraftLoop() {
    save();
    if (state.draftPick >= TOTAL_PICKS) {
      lockDraft();
      return;
    }
    renderDraft();
  }

  function processAutoRun() {
    if (draftRunning) return;
    draftRunning = true;
    try {
      let guard = 0;
      while (state.draftPick < TOTAL_PICKS && guard++ < TOTAL_PICKS + 2) {
        const tid = snakeTeamId(state.draftPick);
        if (state.sleeperImport && tid === state.userTeamId && pendingKeepers().length) { if (!aiPick(tid, true)) break; continue; }
        if ((state.desks[tid] || "manual") !== "auto") break;
        if (!aiPick(tid, true)) break;
      }
      finishDraftLoop();
    } finally { draftRunning = false; }
  }

  function setDeskMode(teamId, mode) {
    if (state.mode === "single" && state.userTeamId && teamId !== state.userTeamId) {
      toast("CPU clubs stay on Auto in single-franchise mode.");
      ensureSingleDesks();
      save();
      processAutoRun();
      return;
    }
    state.desks[teamId] = mode;
    if (state.mode === "single" && state.userTeamId) {
      // keep the other 31 locked to auto
      TEAMS.forEach((t) => {
        if (t.id !== state.userTeamId) state.desks[t.id] = "auto";
      });
    }
    save();
    if (mode === "auto") processAutoRun();
    else renderDraft();
  }

  function setAllDesks(mode, exceptUser) {
    TEAMS.forEach((t) => {
      if (exceptUser && t.id === state.userTeamId) return;
      state.desks[t.id] = mode;
    });
    save();
    processAutoRun();
  }

  function autoCompleteDraft() {
    if (draftRunning) return;
    draftRunning = true;
    try {
      toast("Simulating the rest of the founding draft…");
      let guard = 0;
      while (state.draftPick < TOTAL_PICKS && guard++ < TOTAL_PICKS + 2) {
        const tid = snakeTeamId(state.draftPick);
        if (!aiPick(tid, true)) break;
      }
      finishDraftLoop();
    } finally { draftRunning = false; }
  }

  function simDraftRound() {
    if (draftRunning) return;
    draftRunning = true;
    try {
      const target = Math.min(TOTAL_PICKS, (Math.floor((state.draftPick || 0) / 32) + 1) * 32);
      let guard = 0;
      while (state.draftPick < target && guard++ < 40) {
        const tid = snakeTeamId(state.draftPick);
        if (!aiPick(tid, true)) break;
      }
      finishDraftLoop();
    } finally { draftRunning = false; }
  }

  function simDraftRemaining() {
    if (!window.confirm("Simulate every remaining pick? This finishes the founding draft.")) return;
    // Big Sim Draft: fill every remaining pick for every club
    if (state.mode === "single" && state.userTeamId) {
      TEAMS.forEach((t) => { state.desks[t.id] = "auto"; });
    } else {
      TEAMS.forEach((t) => { state.desks[t.id] = "auto"; });
    }
    autoCompleteDraft();
  }

  function simToManual() {
    if (draftRunning) return;
    draftRunning = true;
    try {
      let guard = 0;
      while (state.draftPick < TOTAL_PICKS && guard++ < TOTAL_PICKS + 2) {
        const tid = snakeTeamId(state.draftPick);
        if ((state.desks[tid] || "manual") !== "auto") break;
        if (!aiPick(tid, true)) break;
      }
      finishDraftLoop();
    } finally { draftRunning = false; }
  }

  function showPickCard(team, player, grade, label) {
    const host = $("rec-box");
    if (!host || !player) return;
    const card = document.createElement("div");
    card.className = "pick-reveal";
    card.style.borderColor = team.primary || "";
    card.innerHTML = `<p class="eyebrow">The pick is in</p><h3>${player.name}</h3><p>${label || ""}</p><p>${displayName(team)} · ${player.pos} · ${player.ovr}</p><p class="help">${grade ? grade.blurb : "Simulated draft grade."}</p>`;
    host.prepend(card);
  }

  function userDraft(playerId) {
    if (draftRunning) return;
    if (state.draftPick >= TOTAL_PICKS) return;
    const team = currentDraftTeam();
    if (state.mode === "single" && state.userTeamId && team.id !== state.userTeamId) {
      toast("That's a CPU pick. Wait for your club, or hit Simulate to your pick.");
      return;
    }
    if (!makePick(team.id, playerId)) {
      if (lastPickRefuse === "keeper") {
        const k = playerById(lastPickKeeperId);
        toast(k ? ("Keeper round — next imported player is " + k.name + ". That pick was not changed.") : "Keeper round — that player isn't the next imported player.");
      } else toast("Can't draft that player.");
      return;
    }
    const pickedId = state.picks.length ? state.picks[state.picks.length - 1].playerId : playerId;
    const p = playerById(pickedId);
    const made = state.picks.length ? state.picks[state.picks.length - 1] : null;
    const label = made ? spotLabel(recordOverall(made)) : "";
    const grade = window.AFAFranchise ? AFAFranchise.gradePick(p, null) : null;
    if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) {} }
    toast("The pick is in. " + label + ". " + displayName(team) + " select " + (p ? p.name : "a player") + (grade ? ". " + grade.blurb : ""));
    showPickCard(team, p, grade, label);
    processAutoRun();
  }

  function lockDraft() {
    clearInterval(clockTimer);
    clearDraftOpenTimer();
    if (!state.schedule || !state.schedule.length) {
      state.fa = (state.board || []).slice();
      state.board = [];
      state.week = 1;
      state.seasonDone = false;
      state.schedule = generateSchedule();
    }
    state.draftIntroSeen = true;
    ui.draftIntro = false;
    ensurePicks();
    ui.tradeLeft = state.userTeamId || TEAMS[0].id;
    ui.tradeRight = TEAMS.find((t) => t.id !== ui.tradeLeft).id;
    // Show draft summary charts, then auto-advance to hub
    showDraftComplete();
  }

  function showDraftComplete() {
    clearDraftOpenTimer();
    state.phase = "draft";
    showScreen("draft");
    const intro = $("draft-intro");
    const board = $("draft-board");
    const done = $("draft-complete");
    if (intro) intro.hidden = true;
    if (board) board.hidden = true;
    if (done) {
      done.hidden = false;
      done.style.pointerEvents = "auto";
      done.style.zIndex = "80";
    }
    $("screen-draft").classList.remove("draft-open-active");
    const lede = $("draft-complete-lede");
    if (lede) lede.textContent = "All " + TOTAL_PICKS + " picks are in. Continue to the season hub, or review the board.";
    const charts = $("draft-complete-charts");
    if (charts) {
      const tid = state.userTeamId || TEAMS[0].id;
      charts.innerHTML = draftPosBreakdown(tid) + '<div class="chart-panel" style="margin-top:10px"><div class="panel-h"><strong>Positional strength</strong></div><div class="chart-body">' + svgPosBars(tid, { width: 380 }) + '</div></div>';
    }
    const stay = $("btn-draft-complete-review");
    if (stay) {
      stay.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        renderDraftReview();
      };
    }
    const hub = $("btn-draft-complete-hub");
    if (hub) {
      hub.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        enterSeasonHub();
      };
    }
    // Auto-advance so you can't get stuck here
    clearTimeout(showDraftComplete._auto);
    showDraftComplete._auto = setTimeout(() => {
      if ($("draft-complete") && !$("draft-complete").hidden) enterSeasonHub();
    }, 12000);
  }

  function renderDraftReview() {
    state.phase = "draft";
    state.draftIntroSeen = true;
    showScreen("draft");
    const intro = $("draft-intro");
    const board = $("draft-board");
    const done = $("draft-complete");
    if (intro) intro.hidden = true;
    if (done) done.hidden = true;
    if (board) board.hidden = false;
    $("screen-draft").classList.remove("draft-open-active");
    // Keep pick feed / roster tabs available after the last pick
    const lastTeam = state.picks.length ? teamById(state.picks[state.picks.length - 1].teamId) : TEAMS[0];
    $("draft-status").innerHTML = `
      <div class="on-clock">
        ${logoImg(lastTeam || TEAMS[0], "lg")}
        <div>
          <div class="clk-label">Draft complete</div>
          <div class="nick" style="font-family:var(--display);font-size:22px;text-transform:uppercase">Founding class locked</div>
          <div class="city" style="color:var(--muted)">${TOTAL_PICKS} picks · review rosters, then continue</div>
        </div>
      </div>
      <div class="btn-row" style="justify-content:flex-end">
        <button class="btn btn-primary" id="btn-draft-review-hub">Continue to season hub</button>
      </div>`;
    const go = $("btn-draft-review-hub");
    if (go) go.onclick = enterSeasonHub;
    $("rec-box").innerHTML = `<p class="help">Founding draft is finished. Use Drafted / Depth / Lineup to scout clubs, then continue to the season hub.</p>
      <div class="btn-row" style="justify-content:flex-start;margin-top:10px">
        <button class="btn btn-primary" id="btn-draft-review-hub-2">Continue to season hub</button>
      </div>`;
    const go2 = $("btn-draft-review-hub-2");
    if (go2) go2.onclick = enterSeasonHub;
    // Player pool: show remaining FA only (read-only)
    $("player-body").innerHTML = (state.fa || []).slice(0, 40).map((id) => {
      const p = playerById(id);
      if (!p) return "";
      return `<tr class="dim"><td class="${ovrClass(p.ovr)}">${p.ovr}</td><td>${p.name}</td><td><span class="pos-pill pos-${p.pos}">${p.pos}</span></td><td>${p.age}</td></tr>`;
    }).join("") || `<tr><td colspan="4" class="help">Board is empty — every prospect was drafted.</td></tr>`;
    const feed = (state.picks || []).slice().reverse().slice(0, 24).map((pk) => {
      const t = teamById(pk.teamId);
      const p = playerById(pk.playerId);
      return `<div class="pick-row"><span>${spotLabel(recordOverall(pk))}</span> ${logoImg(t, "sm")} <strong>${displayName(t)}</strong> — ${p ? p.name : "?"} <span class="pos-pill pos-${p ? p.pos : "QB"}">${p ? p.pos : ""}</span></div>`;
    }).join("");
    $("pick-feed").innerHTML = feed || `<p class="help">No picks recorded.</p>`;
    syncDraftNav();
    renderDraftRosterTabs();
    updateDraftRoomFab();
    syncHubDraftTab();
  }

  function enterSeasonHub() {
    clearInterval(clockTimer);
    if (!state.schedule || !state.schedule.length) {
      state.fa = (state.board || state.fa || []).slice();
      state.board = [];
      state.week = 1;
      state.seasonDone = false;
      state.schedule = generateSchedule();
    }
    state.seasonStarted = true;
    ensurePicks();
    state.phase = "hub";
    ui.hubTab = "home";
    if (state.userTeamId) ui.viewTeamId = state.userTeamId;
    save();
    toast("Season hub unlocked — League Home is live.");
    updateDraftRoomFab();
    syncHubDraftTab();
    renderHub();
  }

  function formatClock(sec) {
    if (state.clockLimit === 0) return "∞";
    const s = Math.max(0, sec | 0);
    if (state.clockLimit >= 60 || s >= 60) {
      const m = Math.floor(s / 60);
      const r = s % 60;
      return m + ":" + String(r).padStart(2, "0");
    }
    return String(s);
  }

  function syncClockFace() {
    const el = $("pick-clock");
    if (!el) return;
    el.textContent = formatClock(clockLeft);
    el.classList.toggle("paused", !!state.clockPaused || state.clockLimit === 0);
    el.classList.toggle("nolimit", state.clockLimit === 0);
    el.title = state.clockLimit === 0
      ? "No time limit"
      : (state.clockPaused ? "Paused" : "Pick clock");
  }

  function stopClockTick() {
    clearInterval(clockTimer);
    clockTimer = null;
  }

  function startClock() {
    const limit = state.clockLimit | 0;
    if (lastClockPick !== state.draftPick) {
      lastClockPick = state.draftPick;
      clockLeft = limit;
      // keep pause state as user set; no-limit stays "paused mode" for countdown
    }
    stopClockTick();
    syncClockFace();
    if (limit === 0 || state.clockPaused) return;
    clockTimer = setInterval(() => {
      if (state.clockPaused || state.clockLimit === 0) return;
      clockLeft = Math.max(0, clockLeft - 1);
      syncClockFace();
      if (clockLeft <= 0) {
        stopClockTick();
        // soft expire — stay on pick; player can still draft
        const badge = $("clock-status");
        if (badge) badge.textContent = "Time's up — still pick";
      }
    }, 1000);
  }

  function toggleClockPause() {
    if (state.clockLimit === 0) {
      toast("No-limit mode is already untimed. Pick a clock length to use Pause.");
      return;
    }
    state.clockPaused = !state.clockPaused;
    save();
    if (state.clockPaused) {
      stopClockTick();
      toast("Pick clock paused.");
    } else {
      toast("Pick clock running.");
    }
    startClock();
    renderDraftClockControlsOnly();
  }

  function setClockLimit(sec) {
    const n = Number(sec);
    state.clockLimit = n;
    state.clockPaused = n === 0 ? true : false;
    clockLeft = n;
    lastClockPick = -1; // force reset face for current pick
    save();
    toast(n === 0 ? "No time limit — draft at your pace." : ("Pick clock set to " + formatClock(n) + "."));
    startClock();
    renderDraft();
  }

  function renderDraftClockControlsOnly() {
    const pause = $("btn-clock-pause");
    const status = $("clock-status");
    if (pause) {
      const nolimit = state.clockLimit === 0;
      pause.disabled = nolimit;
      pause.textContent = nolimit ? "No limit" : (state.clockPaused ? "Resume" : "Pause");
      pause.classList.toggle("on", !!state.clockPaused && !nolimit);
    }
    if (status) {
      status.textContent = state.clockLimit === 0
        ? "Untimed"
        : (state.clockPaused ? "Paused" : "Live");
    }
    syncClockFace();
  }



  /* ---------- v0.1.14 grading / cap / injury helpers (bridge-backed) ---------- */
  function allPlayersList() {
    const seen = new Set();
    const out = [];
    (PLAYERS || []).forEach((p) => { if (p && p.id && !seen.has(p.id)) { seen.add(p.id); out.push(p); } });
    Object.keys(state.rosters || {}).forEach((tid) => {
      (state.rosters[tid] || []).forEach((id) => {
        const p = playerById(id);
        if (p && !seen.has(p.id)) { seen.add(p.id); out.push(p); }
      });
    });
    (state.fa || []).forEach((id) => {
      const p = playerById(id);
      if (p && !seen.has(p.id)) { seen.add(p.id); out.push(p); }
    });
    return out;
  }

  function sourcedMadden(p) {
    return window.AFARatings && AFARatings.lookup ? AFARatings.lookup(p) : null;
  }

  // Player objects are rebuilt from the data files on every load. Simulated
  // progression since the Madden anchor is saved as small deltas so it survives
  // a reload: ovr = anchor + delta, ovrBase (this season's anchor) = anchor + baseDelta.
  function captureRatingDeltas() {
    const d = {};
    allPlayersList().forEach((p) => {
      if (!p || p.maddenAnchor == null) return;
      const a = (p.ovr | 0) - p.maddenAnchor;
      const b = (p.ovrBase == null ? p.maddenAnchor : p.ovrBase) - p.maddenAnchor;
      const c = p.ovrPreInjury != null ? (p.ovrPreInjury | 0) - p.maddenAnchor : null;
      if (a || b || c != null) d[p.id] = c != null ? [a, b, c] : [a, b];
    });
    state.ratingDeltas = d;
  }
  function restorePlayerState() {
    if (!window.AFASeasonIntegrity) return;
    AFASeasonIntegrity.applyPlayerState(playerById, state.playerState || {});
  }

  function dropRetiredFromLeague() {
    TEAMS.forEach((t) => {
      state.rosters[t.id] = (state.rosters[t.id] || []).filter((id) => {
        const p = playerById(id);
        return !(p && p.retired);
      });
    });
    state.fa = (state.fa || []).filter((id) => {
      const p = playerById(id);
      return !(p && p.retired);
    });
  }

  function logTransaction(kind, text) {
    if (!state.transactions) state.transactions = [];
    state.transactions.push({ at: Date.now(), year: state.seasonYear, week: state.week, kind: kind, text: text, simulated: true });
    if (state.transactions.length > 80) state.transactions = state.transactions.slice(-80);
  }

  function restoreRatingDeltas() {
    const d = state.ratingDeltas;
    if (!d) return;
    Object.keys(d).forEach((id) => {
      const p = playerById(id);
      if (!p || p.maddenAnchor == null || !Array.isArray(d[id])) return;
      p.ovr = Math.max(40, Math.min(99, p.maddenAnchor + (d[id][0] | 0)));
      p.ovrBase = Math.max(40, Math.min(99, p.maddenAnchor + (d[id][1] | 0)));
      // injury dips are temporary: keep the pre-injury number across a reload
      if (d[id].length > 2 && d[id][2] != null) p.ovrPreInjury = Math.max(40, Math.min(99, p.maddenAnchor + (d[id][2] | 0)));
    });
  }

  function seedGradesAndContracts(force) {
    const statsPack = window.AFA_STATS_2025 || {};
    const G = window.AFAGrading;
    const vet = (window.AFABridge && window.AFABridge.veteranContractFor) || null;
    allPlayersList().forEach((p) => {
      const fresh = !!force;
      // v0.1.45: every load and every new franchise re-anchors the overall to the
      // sourced Madden NFL 27 number (or a labeled Madden-scale estimate when EA
      // has no page for the player). Player objects are not part of the save, so
      // this is what an existing save shows on reload. Rosters, records, picks,
      // trades and stats are untouched.
      if (window.AFARatings && AFARatings.anchor && !p.prospect && !p.fictional) AFARatings.anchor(p);
      else if (p.ovrBase == null) p.ovrBase = p.ovr;
      if (G && (fresh || !p.grade)) {
        const lines = statsPack[p.id] || [];
        const prior = p.ovrBase != null ? p.ovrBase : p.ovr;
        let g = G.gradePlayer({ pos: p.pos, age: p.age, ovr: prior }, lines, { applyAge: false });
        if ((p.pos === "K" || p.pos === "P") && g && g.statRating != null && g.confidence >= 0.35) {
          const blended = Math.round(0.25 * prior + 0.75 * g.statRating);
          g = Object.assign({}, g, { overall: Math.max(40, Math.min(99, blended)), explanation: (g.explanation || "") + " K/P stat lean applied." });
        }
        // The counting-stat grade is informational only. It never replaces the overall.
        p.grade = g;
      }
      if (!p.contract) p.contract = vet ? vet(p) : { apy: 1500000, capHit: 1500000, yearsRemaining: 2, kind: "veteran-founding" };
    });
  }

  function attachRookieContract(player, overallPick, year) {
    const RS = window.AFASystems && window.AFASystems.rookieScale;
    if (!RS || !player) return;
    const raw = RS.rookieContract(overallPick, year || state.draftYear || 2027, { afaCap: state.salaryCap || AFA_CAP });
    player.contract = {
      apy: raw.apy,
      capHit: raw.capHit || (raw.yearlyCapHits && raw.yearlyCapHits[0]) || raw.apy,
      yearsRemaining: raw.yearsRemaining || raw.years || 4,
      totalValue: raw.totalValue,
      signingBonus: raw.signingBonus,
      overallPick: raw.overallPick,
      kind: "rookie-scale",
      fifthYearOptionEligible: !!raw.fifthYearOptionEligible,
      slotStatus: raw.slotStatus
    };
  }

  function teamDead(teamId) {
    const bag = state.deadCap && state.deadCap[teamId];
    if (!bag) return 0;
    if (window.AFASeasonIntegrity) return AFASeasonIntegrity.teamDeadTotal(bag);
    return Object.keys(bag).reduce((sum, key) => sum + (Number(bag[key]) || 0), 0);
  }

  function teamCapHit(teamId) {
    return rosterOf(teamId).reduce((s, p) => s + ((p.contract && Number(p.contract.capHit)) || 0), 0) + teamDead(teamId);
  }

  function formatMoney(n) {
    return (window.AFABridge && window.AFABridge.formatMoney) ? window.AFABridge.formatMoney(n) : ("$" + n);
  }

  function gradeDeltaBadge(p) {
    return (window.AFABridge && window.AFABridge.gradeDeltaBadge) ? window.AFABridge.gradeDeltaBadge(p) : "";
  }

  function ensureTeamIR(teamId) {
    if (!state.teamIR) state.teamIR = {};
    if (!state.teamIR[teamId]) state.teamIR[teamId] = { designationsUsed: 0, playerReturns: {} };
    return state.teamIR[teamId];
  }

  function leagueMath() {
    return window.AFALeagueSettings ? AFALeagueSettings.normalize(state.leagueSettings || AFALeagueSettings.defaults()) : { difficulty: 1, injuryRate: 1, tradeGreed: 1, capGrowth: 1.05, developmentSpeed: 1, simSpeed: 1, seed: 2027 };
  }

  function activeRosterForSim(teamId) {
    let roster = rosterOf(teamId).filter((p) => !p.onIR && !(p.currentInjury && p.currentInjury.out) && !realHoldBlocks(p));
    if (window.AFAPhase5) {
      const inactive = (state.gameDayInactive && state.gameDayInactive[teamId]) || [];
      roster = AFAPhase5.activesFor(roster, inactive).active;
      if (teamId === state.userTeamId) roster = AFAPhase5.applyGameplanToRoster(roster, state.weeklyPlan, teamId, state.userTeamId).filter((p) => !p.inactive);
    }
    return roster;
  }

  function playerEffectiveOvr(p) {
    if (!p) return 60;
    if (p.onIR) return 0;
    return p.ovr || 60;
  }

  /* ---------- v0.1.20 mobile/PWA + v0.1.18 schedule / coaches / playoffs / picks / schedule / coaches ---------- */
  function ensureStadiums() {
    if (!window.AFAStadiums) return null;
    if (!state.stadiums) state.stadiums = AFAStadiums.initLeague(TEAMS.map((t) => t.id));
    TEAMS.forEach((t) => {
      if (!state.stadiums[t.id]) state.stadiums[t.id] = AFAStadiums.defaultStadium(t.id);
      const st = state.stadiums[t.id];
      if (st && !st.namingRights && (!st.name || st.name === "AFA Field" || st.name === displayName(t))) {
        st.name = AFAStadiums.parkName ? AFAStadiums.parkName(t.id) : st.name;
      }
    });
    if (typeof AFAStadiums.registerLeague === "function") AFAStadiums.registerLeague(state.stadiums);
    if (window.AFABridge && window.AFABridge.hooks) window.AFABridge.hooks.stadiums = AFAStadiums;
    return state.stadiums;
  }

  function ensureDynasty() {
    if (!window.AFADynasty || !window.AFACoaches) return null;
    if (!state.dynasty) state.dynasty = { lastYear: null, coaches: {}, teams: {} };
    ensureCoachPool(false);
    TEAMS.forEach((t) => {
      if (!state.dynasty.teams[t.id]) state.dynasty.teams[t.id] = AFADynasty.newFranchise({ teamId: t.id });
      if (state.coachAssign[t.id]) {
        // coachAssign wins — keep dynasty card locked to the hired HC
        syncCoachToDynasty(t.id, state.coachAssign[t.id]);
      } else if (state.dynasty.coaches[t.id]) {
        state.coachAssign[t.id] = state.dynasty.coaches[t.id].id;
      }
    });
    if (window.AFABridge && window.AFABridge.hooks) window.AFABridge.hooks.dynasty = AFADynasty;
    return state.dynasty;
  }


  function syncCoachToDynasty(teamId, coachIdOrObj) {
    if (!window.AFACoaches) return null;
    if (!state.dynasty) state.dynasty = { lastYear: null, coaches: {}, teams: {} };
    if (!state.dynasty.coaches) state.dynasty.coaches = {};
    let base = null;
    if (coachIdOrObj && typeof coachIdOrObj === "object") base = coachIdOrObj;
    else {
      const id = coachIdOrObj || state.coachAssign[teamId];
      base = coachById(id) || (state.coachPool || []).find((c) => c.id === id);
    }
    if (!base) return null;
    const existing = state.dynasty.coaches[teamId];
    // Preserve progression if same id
    if (existing && existing.id === base.id) {
      state.coachAssign[teamId] = existing.id;
      return existing;
    }
    const hiredId = base.id;
    const created = base.skills ? base : AFACoaches.createCoach(base, { seed: hashStr(teamId + ":" + (hiredId || base.name)) });
    // Preserve the hired id on both sides so dynasty card can't drift from coachAssign
    if (hiredId) created.id = hiredId;
    state.dynasty.coaches[teamId] = created;
    if (hiredId) state.coachAssign[teamId] = hiredId;
    else if (created.id) state.coachAssign[teamId] = created.id;
    return created;
  }

  function dynCoach(id) { return state.dynasty && state.dynasty.coaches[id]; }

  function ensureCoachPool(force) {
    if (!window.AFACoaches || typeof AFACoaches.generateCoachPool !== "function") return [];
    if (!state.coachPool || force) {
      state.coachPool = AFACoaches.generateCoachPool(28, hashStr("pool:" + (state.seasonYear || 2026)));
    }
    return state.coachPool;
  }

  function winPctOf(rec) {
    const gp = (rec.w || 0) + (rec.l || 0) + (rec.t || 0);
    return gp ? (rec.w + rec.t * 0.5) / gp : 0;
  }

  function teamSortKey(id, rec) {
    const r = rec[id] || { w: 0, l: 0, t: 0, pf: 0, pa: 0 };
    return { id, wp: winPctOf(r), w: r.w, diff: (r.pf || 0) - (r.pa || 0), pf: r.pf || 0 };
  }

  function compareSeeds(a, b) {
    if (b.wp !== a.wp) return b.wp - a.wp;
    if (b.w !== a.w) return b.w - a.w;
    if (b.diff !== a.diff) return b.diff - a.diff;
    return b.pf - a.pf;
  }

  /** Build 7 seeds/conference: 4 division winners (1–4) + 3 wild cards (5–7). #1 bye. */
  function buildConferenceSeeds(conf, rec) {
    const divWinners = [];
    const rest = [];
    (DIVISIONS[conf] || []).forEach((div) => {
      const clubs = TEAMS.filter((t) => t.conference === conf && t.division === div).map((t) => teamSortKey(t.id, rec));
      clubs.sort(compareSeeds);
      if (clubs[0]) divWinners.push(Object.assign({ division: div, divWinner: true }, clubs[0]));
      clubs.slice(1).forEach((c) => rest.push(Object.assign({ division: div, divWinner: false }, c)));
    });
    divWinners.sort(compareSeeds);
    rest.sort(compareSeeds);
    const wild = rest.slice(0, 3);
    const seeds = divWinners.concat(wild).map((s, i) => Object.assign({}, s, { seed: i + 1 }));
    return seeds;
  }

  function playoffResult(teamId) {
    if (state.playoffs && state.playoffs.results && state.playoffs.results[teamId]) return state.playoffs.results[teamId];
    return "none";
  }

  function simPlayoffGame(homeId, awayId, tag) {
    const g = { home: homeId, away: awayId, played: false, playoff: true, round: tag };
    simGame(g, { timeline: false, injuries: false, playoff: true });
    return g;
  }

  function advanceBracketGame(g) {
    if (!g.played) {
      const played = simPlayoffGame(g.home, g.away, g.round || "playoff");
      Object.assign(g, played);
    }
    if (g.hs == null || g.as == null) { g.hs = g.hs || 0; g.as = g.as || 0; }
    if (g.hs === g.as) {
      // Playoffs cannot tie — home gets OT edge for bookkeeping
      g.hs = (g.hs || 0) + 3; g.overtime = true;
    }
    // NFL-plausible margin soft-cap (compress blowouts toward ~10–21)
    let margin = Math.abs(g.hs - g.as);
    if (margin > 21) {
      const winnerHome = g.hs > g.as;
      const keep = 10 + Math.round((margin - 21) * 0.2); // ~10..18 NFL-ish
      const capped = Math.min(keep, 18);
      const mid = Math.round((g.hs + g.as) / 2);
      // Also gently pull totals toward ~45 if absurd
      let m2 = mid;
      if (g.hs + g.as > 70) m2 = Math.round(m2 * 0.85 + 22.5 * 0.15);
      if (winnerHome) { g.hs = m2 + Math.ceil(capped / 2); g.as = m2 - Math.floor(capped / 2); }
      else { g.as = m2 + Math.ceil(capped / 2); g.hs = m2 - Math.floor(capped / 2); }
      g.marginCapped = true;
    }
    g.winner = g.hs > g.as ? g.home : g.away;
    g.loser = g.winner === g.home ? g.away : g.home;
    g.played = true;
    return g;
  }

  /** Run full postseason after regular season. Mutates state.playoffs + feeds stadium/dynasty via playoffResult. */
  function runPlayoffs() {
    const rec = records();
    const results = {};
    TEAMS.forEach((t) => { results[t.id] = "none"; });
    const conferences = {};
    ["Eastern", "Western"].forEach((conf) => {
      const seeds = buildConferenceSeeds(conf, rec);
      seeds.forEach((s) => { results[s.id] = "wildcard"; }); // made field; refined as they lose/win
      // #1 bye; WC: 2v7, 3v6, 4v5 (higher seed hosts)
      const byId = {}; seeds.forEach((s) => { byId[s.seed] = s; });
      const wc = [
        { round: "wildcard", home: byId[2].id, away: byId[7].id, seedH: 2, seedA: 7 },
        { round: "wildcard", home: byId[3].id, away: byId[6].id, seedH: 3, seedA: 6 },
        { round: "wildcard", home: byId[4].id, away: byId[5].id, seedH: 4, seedA: 5 }
      ].map((g) => advanceBracketGame(Object.assign({}, g)));
      wc.forEach((g) => { results[g.loser] = "wildcard"; });
      const still = [byId[1].id].concat(wc.map((g) => g.winner));
      // Divisional: #1 vs lowest remaining seed; other two by seed
      const seedOf = (id) => (seeds.find((s) => s.id === id) || {}).seed || 99;
      still.sort((a, b) => seedOf(a) - seedOf(b));
      const low = still[still.length - 1];
      const top = still[0];
      const mid = still.filter((id) => id !== top && id !== low).sort((a, b) => seedOf(a) - seedOf(b));
      const divisional = [
        { round: "divisional", home: top, away: low, seedH: seedOf(top), seedA: seedOf(low) },
        { round: "divisional", home: mid[0], away: mid[1], seedH: seedOf(mid[0]), seedA: seedOf(mid[1]) }
      ].map((g) => advanceBracketGame(Object.assign({}, g)));
      divisional.forEach((g) => { results[g.loser] = "divisional"; });
      const confFinalists = divisional.map((g) => g.winner).sort((a, b) => seedOf(a) - seedOf(b));
      const conference = advanceBracketGame({
        round: "conference", home: confFinalists[0], away: confFinalists[1],
        seedH: seedOf(confFinalists[0]), seedA: seedOf(confFinalists[1])
      });
      results[conference.loser] = "conference";
      results[conference.winner] = "conference"; // bump to champion after title
      conferences[conf] = { seeds, wildcard: wc, divisional, conference, champion: conference.winner };
    });
    const east = conferences.Eastern.champion;
    const west = conferences.Western.champion;
    // Championship: better regular-season record hosts
    const host = compareSeeds(teamSortKey(east, rec), teamSortKey(west, rec)) <= 0 ? east : west;
    const visitor = host === east ? west : east;
    const championship = advanceBracketGame({ round: "championship", home: host, away: visitor });
    results[championship.loser] = "conference";
    results[championship.winner] = "champion";
    state.playoffs = {
      year: state.seasonYear,
      conferences,
      championship,
      results
    };
    // Stadium playoff bumps for home playoff games already via recordHomeGame if hooked; apply end flags later
    return state.playoffs;
  }


  /** Rebuild FA from anyone not on a roster, then fill each club toward 53 by positional need. */
  function rebuildFreeAgency() {
    const owned = [];
    TEAMS.forEach((t) => (state.rosters[t.id] || []).forEach((id) => { const p = playerById(id); if (p) owned.push(p); }));
    const pool = allPlayersList().filter((p) => p && !p.retired && !(window.AFADraft && AFADraft.clashesWithAny(p, owned)));
    const kept = owned.slice();
    if (window.AFADraft) {
      const r = AFADraft.dedupeIds(pool.map((p) => p.id), playerById, kept);
      state.fa = r.ids;
    } else {
      const taken = new Set(owned.map((p) => p.id));
      state.fa = pool.filter((p) => !taken.has(p.id)).map((p) => p.id);
    }
    return state.fa.length;
  }

  function refillRostersFromFA() {
    rebuildFreeAgency();
    const order = TEAMS.map((t) => t.id);
    const seed = hashStr("refill:" + (state.seasonYear || 2027) + ":" + (state.week || 1));
    order.sort((a, b) => hashStr(a + ":" + seed) - hashStr(b + ":" + seed));
    order.forEach((tid) => {
      const t = teamById(tid);
      let roster = (state.rosters[t.id] || []).slice();
      let n = 0;
      while (roster.length < 53 && n++ < 80) {
        const mine = roster.map(playerById).filter(Boolean);
        const owned = mine.slice();
        TEAMS.forEach((tm) => {
          if (tm.id === t.id) return;
          (state.rosters[tm.id] || []).forEach((id) => { const p = playerById(id); if (p) owned.push(p); });
        });
        const faPlayers = (state.fa || []).map(playerById).filter((p) => p && !p.retired && !(window.AFADraft && AFADraft.clashesWithAny(p, owned)));
        const affordable = faPlayers.filter((p) => {
          const hit = (p.contract && Number(p.contract.capHit)) || 1500000;
          return teamCapHit(t.id) + hit <= (state.salaryCap || AFA_CAP);
        });
        const pick = window.AFADraft ? AFADraft.pickFreeAgent(mine, affordable) : affordable[0];
        if (!pick) break;
        roster.push(pick.id);
        state.rosters[t.id] = roster;
        state.fa = (state.fa || []).filter((id) => {
          if (id === pick.id) return false;
          const p = playerById(id);
          return !(p && window.AFADraft && AFADraft.peopleClash(p, pick));
        });
        if (!pick.contract) {
          try {
            if (window.AFABridge && AFABridge.veteranContractFor) pick.contract = AFABridge.veteranContractFor(pick, state.seasonYear || 2026);
          } catch (e) {}
        }
        logTransaction("sign", displayName(t) + " signed " + pick.name + " in the simulated refill.");
      }
      state.rosters[t.id] = roster;
    });
  }

  function beginOffseasonRollover() {
    if (state.offseasonRolloverYear === state.seasonYear) return;
    state.offseasonRolloverYear = state.seasonYear;
    state.offseason = { stage: 0, faOpen: false, cutsConfirmed: false, resignDone: false };
    if (window.AFASeasonIntegrity) {
      state.deadCap = AFASeasonIntegrity.migrateDeadCap(state.deadCap);
      AFASeasonIntegrity.amortizeDeadCap(state);
      const expired = AFASeasonIntegrity.decrementContracts(allPlayersList());
      state.expiringIds = expired.map((p) => p.id);
      state.salaryCap = AFASeasonIntegrity.growCap(state.salaryCap || AFA_CAP, state.leagueSettings && state.leagueSettings.capGrowth);
    }
    if (window.AFAPhase5) {
      TEAMS.forEach((t) => {
        const picks = AFAPhase5.compPicksFor((state.faLost && state.faLost[t.id]) || 0, (state.faSigned && state.faSigned[t.id]) || 0, t.id, (state.draftYear || 2027) + 1);
        picks.forEach((pk) => {
          if (!(state.ownedPicks || []).some((row) => row.id === pk.id)) state.ownedPicks.push(pk);
          if (!(state.compPicks || []).some((row) => row.id === pk.id)) {
            if (!state.compPicks) state.compPicks = [];
            state.compPicks.push(pk);
          }
        });
      });
      state.faLost = {};
      state.faSigned = {};
    }
    if (state.morale) {
      Object.keys(state.morale).forEach((tid) => {
        state.morale[tid] = Math.round(clubMorale(tid) * 0.5 + 55 * 0.5);
      });
    }
    logTransaction("rollover", "Simulated cap is now " + formatMoney(state.salaryCap) + ". Contracts ticked down one year.");
  }

  function resignPlayer(pid) {
    const p = playerById(pid);
    const teamId = viewTeamId();
    if (!p || !p.contract) return;
    if ((state.rosters[teamId] || []).indexOf(pid) < 0) { toast("That player is not on this roster."); return; }
    const hit = teamCapHit(teamId);
    if (hit > (state.salaryCap || AFA_CAP)) { toast("Re-sign blocked — this club is over the simulated cap."); return; }
    p.contract.yearsRemaining = Math.max(2, (p.contract.yearsRemaining | 0) + 2);
    state.expiringIds = (state.expiringIds || []).filter((id) => id !== pid);
    logTransaction("resign", (teamById(teamId) ? displayName(teamById(teamId)) : "Club") + " re-signed " + p.name + ".");
    save();
    renderHub();
  }

  function advanceOffseasonStage() {
    if (!state.seasonDone) { toast("Finish the season before advancing the offseason."); return; }
    if (!state.offseason) state.offseason = { stage: 0 };
    const stages = window.AFA_OFFSEASON_STAGES || [];
    const idx = state.offseason.stage | 0;
    const current = stages[idx];
    const id = current && current.id;
    if (id === "staff" && !window.confirm("Confirm staff review? Vacant desks stay open until you hire.")) return;
    if (id === "resign" && !state.offseason.resignDone) {
      const left = (state.expiringIds || []).filter((pid) => {
        const p = playerById(pid);
        return p && p.contract && (p.contract.yearsRemaining | 0) <= 0;
      });
      if (left.length && !window.confirm("Skip remaining re-signings? Unsigned expired deals become free agents.")) return;
      releaseExpiredUnsigned();
      state.offseason.resignDone = true;
    }
    if (id === "fa") {
      if (!window.confirm("Close free agency and let clubs refill under the simulated cap?")) return;
      try { refillRostersFromFA(); } catch (e) { console.warn("fa refill", e); }
      state.offseason.faOpen = false;
    }
    if (id === "camp" && !state.offseason.cutsConfirmed) {
      if (!window.confirm("Cut every club down to 53? Dead money is charged on those cuts.")) return;
      state.offseason.cutsConfirmed = true;
    }
    state.offseason.stage = Math.min(stages.length - 1, idx + 1);
    save();
    renderHub();
  }

  function releaseExpiredUnsigned() {
    const ids = state.expiringIds || [];
    ids.forEach((id) => {
      const p = playerById(id);
      if (!p || !p.contract || (p.contract.yearsRemaining | 0) > 0) return;
      const owner = TEAMS.find((t) => (state.rosters[t.id] || []).indexOf(id) >= 0);
      if (!owner) return;
      if (owner.id !== state.userTeamId && (p.ovr || 0) >= 78 && teamCapHit(owner.id) + (Number(p.contract.capHit) || 0) <= (state.salaryCap || AFA_CAP)) {
        p.contract.yearsRemaining = 2;
        logTransaction("resign", displayName(owner) + " re-signed " + p.name + " on a simulated deal.");
        return;
      }
      state.rosters[owner.id] = (state.rosters[owner.id] || []).filter((x) => x !== id);
      if (state.fa.indexOf(id) < 0) state.fa.push(id);
      logTransaction("expire", p.name + " reached free agency after a simulated contract expired.");
    });
    state.expiringIds = [];
  }

  function clearLeagueInjuries() {
    const Inj = window.AFASystems && window.AFASystems.injuries;
    const all = [];
    TEAMS.forEach((t) => { all.push.apply(all, rosterOf(t.id)); });
    (state.fa || []).forEach((id) => { const p = playerById(id); if (p) all.push(p); });
    // Also sweep global pool so free agents don't stay stuck on IR forever
    if (window.AFA && Array.isArray(AFA.PLAYERS)) {
      AFA.PLAYERS.forEach((p) => { if (p && (p.onIR || p.currentInjury)) all.push(p); });
    }
    const seen = new Set();
    const uniq = all.filter((p) => p && p.id && !seen.has(p.id) && seen.add(p.id));
    if (!Inj || typeof Inj.clearOffseason !== "function") {
      uniq.forEach((p) => { p.onIR = false; p.currentInjury = null; delete p.ovrPreInjury; });
      TEAMS.forEach((t) => { if (state.teamIR) state.teamIR[t.id] = { designationsUsed: 0, designationsLimit: 8, playerReturns: {} }; });
      return;
    }
    TEAMS.forEach((t) => { Inj.clearOffseason(rosterOf(t.id), ensureTeamIR(t.id)); });
    Inj.clearOffseason(uniq, { designationsUsed: 0, designationsLimit: 8, playerReturns: {} });
  }

  function hireReplacementCoach(teamId, year) {
    ensureCoachPool();
    const employed = Object.values(state.dynasty.coaches || {});
    const avail = AFACoaches.availableCoaches(employed, state.coachPool);
    let next = avail[0];
    if (!next) {
      // refresh pool mid-carousel
      const extra = AFACoaches.generateCoachPool(12, hashStr("topup:" + year + ":" + teamId));
      state.coachPool = (state.coachPool || []).concat(extra);
      next = AFACoaches.availableCoaches(employed, state.coachPool)[0];
    }
    if (!next) next = AFACoaches.createCoach({ id: "hc_" + teamId + "_" + year, name: "Interim HC", ovr: 72, style: "Pro-Style" }, { seed: hashStr("rep" + teamId + year) });
    // remove from pool
    state.coachPool = (state.coachPool || []).filter((c) => c.id !== next.id);
    return next;
  }

  function dynastyEndSeason() {
    if (!window.AFADynasty) return;
    ensureDynasty();
    const year = state.seasonYear;
    if (state.dynasty.lastYear === year) return;
    const rec = records();
    TEAMS.forEach((t) => {
      const r = rec[t.id] || { w: 0, l: 0, t: 0 };
      // Work on shallow copies so AFA.PLAYERS source ages stay intact
      const roster = rosterOf(t.id).map((p) => Object.assign({}, p));
      const out = AFADynasty.endSeason(state.dynasty.teams[t.id], {
        year, wins: r.w, losses: r.l, ties: r.t,
        playoff: playoffResult(t.id),
        roster, coach: dynCoach(t.id),
        protectCoach: t.id === state.userTeamId,
        seed: hashStr(t.id + ":" + year)
      });
      state.dynasty.teams[t.id] = out.franchise;
      state.dynasty.coaches[t.id] = out.coach;
      // Write aged ovr/age onto live player objects carefully
      (out.roster || roster).forEach((aged) => {
        const live = playerById(aged.id);
        if (!live) return;
        if (aged.age != null) live.age = aged.age;
        if (aged.ovr != null) {
          const prev = live.ovr;
          // Cap year-over-year decline so league PPG stays near target after dynasty
          live.ovr = aged.ovr < prev ? Math.max(aged.ovr, prev - 1) : aged.ovr;
        }
        if (aged.pot != null) live.pot = aged.pot;
        if (aged.bust) live.bust = true;
      });
      (out.retired || []).forEach((rp) => {
        const id = (rp && rp.id) ? rp.id : rp;
        state.rosters[t.id] = (state.rosters[t.id] || []).filter((x) => x !== id);
        if (id && !state.fa.includes(id)) state.fa.push(id);
        const live = playerById(id);
        if (live) live.retired = true;
      });
      // Coach fired/retired → hire from FA coach pool (carousel)
      if (out.coachStatus === "fired" || out.coachStatus === "retired") {
        const outgoing = state.dynasty.coaches[t.id];
        if (outgoing && outgoing.id) {
          state.coachPool = (state.coachPool || []).concat([outgoing]);
        }
        if (t.id === state.userTeamId) {
          delete state.coachAssign[t.id];
          if (state.dynasty && state.dynasty.coaches) delete state.dynasty.coaches[t.id];
          toast("Your head coach is gone. Hire a replacement from the carousel.");
          return;
        }
        const next = hireReplacementCoach(t.id, year);
        syncCoachToDynasty(t.id, next);
        if (window.AFAStadiums && state.stadiums && state.stadiums[t.id] && out.coachStatus === "fired") {
          try { AFAStadiums.fanEvent(state.stadiums[t.id], "coachFired"); } catch (e) {}
        }
      }
    });
    state.dynasty.lastYear = year;
  }

  function stadiumOffseason() {
    if (!window.AFAStadiums || !state.stadiums) return;
    const rec = records();
    TEAMS.forEach((t) => {
      const r = rec[t.id] || { w: 0, l: 0, t: 0 };
      const gp = r.w + r.l + r.t || 1;
      const wp = (r.w + r.t / 2) / gp;
      const st = state.stadiums[t.id];
      if (!st) return;
      if (t.id !== state.userTeamId) AFAStadiums.cpuOffseason(st, { winPct: wp });
      AFAStadiums.endSeason(st, { winPct: wp, playoffs: playoffResult(t.id) !== "none" });
    });
  }

  function teamPhilosophy(teamId) {
    if (!state.philosophy) state.philosophy = {};
    if (!state.philosophy[teamId] && window.AFAGameDay) state.philosophy[teamId] = AFAGameDay.defaultPhilosophy();
    return state.philosophy[teamId] || (window.AFAGameDay && AFAGameDay.defaultPhilosophy()) || null;
  }
  function teamChemistry(teamId) {
    if (!state.chemistry) state.chemistry = {};
    if (!state.chemistry[teamId] && window.AFAGameDay) state.chemistry[teamId] = AFAGameDay.defaultChemistry();
    const base = state.chemistry[teamId] || (window.AFAGameDay && AFAGameDay.defaultChemistry()) || null;
    if (!base) return null;
    const chem = Object.assign({}, base);
    const nudge = Math.round((clubMorale(teamId) - 60) / 12);
    chem.continuity = Math.max(30, Math.min(85, (Number(chem.continuity) || 55) + nudge));
    return chem;
  }
  function clubMorale(teamId) {
    if (!state.morale) state.morale = {};
    if (state.morale[teamId] == null) state.morale[teamId] = 60;
    return state.morale[teamId];
  }
  function bumpMorale(teamId, delta) {
    const next = Math.max(20, Math.min(95, clubMorale(teamId) + delta));
    state.morale[teamId] = next;
    return next;
  }
  function teamGamePlan(teamId) {
    if (!state.gamePlans) state.gamePlans = {};
    if (!state.gamePlans[teamId] && window.AFAGameDay) state.gamePlans[teamId] = AFAGameDay.defaultGamePlan();
    return state.gamePlans[teamId] || (window.AFAGameDay && AFAGameDay.defaultGamePlan()) || null;
  }

  function foldStatLines(lines) {
    (lines || []).forEach((line) => {
      if (!line || !line.playerId) return;
      const st = ensurePlayerSeasonStats(line.playerId);
      st.season = state.seasonYear || state.draftYear || st.season;
      st.games = (st.games || 0) + (line.games || 1);
      Object.keys(line).forEach((k) => {
        if (k === "playerId" || k === "name" || k === "pos" || k === "number" || k === "games") return;
        if (typeof line[k] === "number") st[k] = (Number(st[k]) || 0) + line[k];
      });
      // aliases used by older accrue path
      if (line.passing_yards) st.passYds = (st.passYds || 0) + line.passing_yards;
      if (line.passing_tds) st.passTd = (st.passTd || 0) + line.passing_tds;
      if (line.passing_interceptions) st.passInt = (st.passInt || 0) + line.passing_interceptions;
      if (line.attempts) st.passAtt = (st.passAtt || 0) + line.attempts;
      if (line.completions) st.passCmp = (st.passCmp || 0) + line.completions;
      if (line.rushing_yards) st.rushYds = (st.rushYds || 0) + line.rushing_yards;
      if (line.carries) st.rushAtt = (st.rushAtt || 0) + line.carries;
      if (line.rushing_tds) st.rushTd = (st.rushTd || 0) + line.rushing_tds;
      if (line.receptions) st.rec = (st.rec || 0) + line.receptions;
      if (line.receiving_yards) st.recYds = (st.recYds || 0) + line.receiving_yards;
      if (line.receiving_tds) st.recTd = (st.recTd || 0) + line.receiving_tds;
      if (line.targets) st.targets = (st.targets || 0) + line.targets;
      if (line.def_sacks) st.sacks = (st.sacks || 0) + line.def_sacks;
      if (line.def_interceptions) st.int = (st.int || 0) + line.def_interceptions;
      if (line.tackles || line.def_tackles_solo) st.tackles = (st.tackles || 0) + (line.tackles || line.def_tackles_solo || 0);
    });
  }

  function simRosterFor(teamId) {
    const ranks = {};
    ["QB","RB","WR","TE","OT","OG","C","DE","DT","LB","CB","S","K","P"].forEach((pos) => {
      playersAtPos(teamId, pos).forEach((p, i) => { ranks[p.id] = i; });
    });
    const scale = (teamId === state.userTeamId && window.AFALeagueSettings) ? AFALeagueSettings.userOvrScale(leagueMath()) : 1;
    return activeRosterForSim(teamId).map((p) => Object.assign({}, p, {
      depthRank: ranks[p.id] != null ? ranks[p.id] : 99,
      ovr: scale === 1 ? p.ovr : Math.max(40, Math.min(99, Math.round((p.ovr || 70) * scale)))
    }));
  }

  function buildGameDaySide(teamId) {
    const t = teamById(teamId);
    return {
      id: teamId,
      name: displayName(t),
      abbr: t.abbr,
      primary: t.primary,
      secondary: t.secondary,
      roster: simRosterFor(teamId),
      philosophy: teamPhilosophy(teamId),
      chemistry: teamChemistry(teamId),
      gamePlan: teamGamePlan(teamId),
      coach: dynCoach(teamId)
    };
  }


  /* ---------- MADDEN-STYLE DEPTH / LINEUP ---------- */
  function draftFocusTeamId() {
    if (ui.draftViewTeam && teamById(ui.draftViewTeam)) return ui.draftViewTeam;
    if (state.userTeamId) return state.userTeamId;
    if (state.phase === "draft" && state.draftPick < TOTAL_PICKS) {
      try { return snakeTeamId(state.draftPick); } catch (e) { /* ignore */ }
    }
    return TEAMS[0].id;
  }

  function playersAtPos(teamId, pos) {
    const roster = rosterOf(teamId).filter((p) => p.pos === pos);
    const order = (state.depthOrders && state.depthOrders[teamId] && state.depthOrders[teamId][pos]) || [];
    const rank = {};
    order.forEach((id, i) => { rank[id] = i; });
    return roster.slice().sort((a, b) => {
      const ra = rank[a.id];
      const rb = rank[b.id];
      if (ra != null && rb != null) return ra - rb;
      if (ra != null) return -1;
      if (rb != null) return 1;
      return (b.ovr || 0) - (a.ovr || 0);
    });
  }

  function depthTeamId() {
    if (document.querySelector("#screen-draft.active")) return draftFocusTeamId();
    return viewTeamId();
  }

  function moveDepth(teamId, pos, pid, dir) {
    if (!teamId || !pos || !pid) return;
    const list = playersAtPos(teamId, pos).map((p) => p.id);
    const i = list.indexOf(pid);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    const swap = list[i];
    list[i] = list[j];
    list[j] = swap;
    if (!state.depthOrders) state.depthOrders = {};
    if (!state.depthOrders[teamId]) state.depthOrders[teamId] = {};
    state.depthOrders[teamId][pos] = list;
    save();
    if (document.querySelector("#screen-draft.active")) renderDraft();
    else renderHub();
  }

  function takeStarter(pool, used) {
    for (const p of pool) {
      if (!used.has(p.id)) {
        used.add(p.id);
        return p;
      }
    }
    return null;
  }

  function buildLineup(teamId, formationId) {
    const used = new Set();
    const pools = {};
    ["WR","RB","TE","OT","OG","C","QB","DE","DT","LB","CB","S","K","P"].forEach((pos) => {
      pools[pos] = playersAtPos(teamId, pos);
    });
    function pickFrom(pos, ord) {
      const pool = pools[pos] || [];
      const want = ord || 0;
      // Absolute depth-chart index (WR1→ord0→X): prefer pool[want] if free
      if (pool[want] && !used.has(pool[want].id)) {
        used.add(pool[want].id);
        return pool[want];
      }
      for (let i = want; i < pool.length; i++) {
        if (!used.has(pool[i].id)) { used.add(pool[i].id); return pool[i]; }
      }
      for (let i = 0; i < want; i++) {
        if (pool[i] && !used.has(pool[i].id)) { used.add(pool[i].id); return pool[i]; }
      }
      return null;
    }
    const FORMATIONS = (window.AFABridge && window.AFABridge.FORMATIONS) || {};
    const fid = formationId || ui.formation || "11";
    const form = FORMATIONS[fid] || FORMATIONS["11"] || { label: "11", slots: [] };
    const offense = (form.slots || []).map((spec) => ({
      role: spec.role,
      slot: spec.slot,
      label: spec.label || spec.slot,
      player: pickFrom(spec.from, spec.ord),
      x: spec.x,
      y: spec.y
    }));
    const DEF = (window.AFABridge && window.AFABridge.DEFENSE_FORMATIONS) || {};
    const dfid = ui.defFormation || "base43";
    const dform = DEF[dfid] || DEF.base43;
    const defense = dform ? (dform.slots || []).map((spec) => ({
      role: spec.role, slot: spec.slot, label: spec.label || spec.slot,
      player: pickFrom(spec.from, spec.ord), x: spec.x, y: spec.y
    })) : [];
    const ST = (window.AFABridge && window.AFABridge.SPECIAL_FORMATIONS) || {};
    const sfid = ui.stFormation || "fg";
    const sform = ST[sfid] || ST.fg;
    const specialField = sform ? (sform.slots || []).map((spec) => ({
      role: spec.role, slot: spec.slot, label: spec.label || spec.slot,
      player: pickFrom(spec.from, spec.ord), x: spec.x, y: spec.y
    })) : [];
    const special = [
      { role: "K", slot: "K", player: pickFrom("K", 0) },
      { role: "P", slot: "P", player: pickFrom("P", 0) }
    ];
    const starters = new Set(
      offense.concat(defense).concat(special).concat(specialField).filter((s) => s.player).map((s) => s.player.id)
    );
    const bench = rosterOf(teamId).filter((pl) => !starters.has(pl.id)).sort((a, b) => b.ovr - a.ovr);
    const validate = window.AFABridge && window.AFABridge.validateLineupGeometry;
    const defIssues = validate ? validate(defense) : [];
    const stIssues = validate ? validate(specialField) : [];
    return {
      offense, defense, special, specialField, bench,
      formation: fid,
      formLabel: form.label,
      defFormation: dfid,
      defLabel: dform && dform.label,
      stFormation: sfid,
      stLabel: sform && sform.label,
      geometryIssues: validate ? validate(offense) : [],
      defenseIssues: defIssues,
      specialIssues: stIssues
    };
  }

  function depthChartBlocks(teamId) {
    const order = [
      ["QB", 1], ["HB", "RB", 3], ["WR", 4], ["TE", 2],
      ["LT", "OT", 1], ["LG", "OG", 1], ["C", 1], ["RG", "OG", 1], ["RT", "OT", 1],
      ["LE", "DE", 1], ["DT", 2], ["RE", "DE", 1],
      ["LOLB", "LB", 1], ["MLB", "LB", 1], ["ROLB", "LB", 1],
      ["CB", 3], ["FS", "S", 1], ["SS", "S", 1],
      ["K", 1], ["P", 1]
    ];
    // Build with shared pools so LT/RT don't duplicate same OT as both #1
    const pools = {};
    POSITIONS.forEach((pos) => { pools[pos] = playersAtPos(teamId, pos).slice(); });
    const used = new Set();
    const cards = [];

    function pull(pos, count) {
      const rows = [];
      const pool = pools[pos] || [];
      let rank = 1;
      for (const pl of pool) {
        if (used.has(pl.id)) continue;
        rows.push({ rank, player: pl });
        used.add(pl.id);
        rank += 1;
        if (rows.length >= count) break;
      }
      while (rows.length < count) {
        rows.push({ rank: rows.length + 1, player: null });
      }
      return rows;
    }

    // Madden-ish labeled slots
    const slots = [
      { label: "Quarterbacks", pos: "QB", n: 2 },
      { label: "Halfbacks", pos: "RB", n: 3 },
      { label: "Wide Receivers", pos: "WR", n: 4 },
      { label: "Tight Ends", pos: "TE", n: 2 },
      { label: "Left Tackles", pos: "OT", n: 1, tag: "LT" },
      { label: "Left Guards", pos: "OG", n: 1, tag: "LG" },
      { label: "Centers", pos: "C", n: 1 },
      { label: "Right Guards", pos: "OG", n: 1, tag: "RG" },
      { label: "Right Tackles", pos: "OT", n: 1, tag: "RT" },
      { label: "Left Ends", pos: "DE", n: 1, tag: "LE" },
      { label: "Defensive Tackles", pos: "DT", n: 2 },
      { label: "Right Ends", pos: "DE", n: 1, tag: "RE" },
      { label: "Outside Linebackers", pos: "LB", n: 2, tag: "OLB" },
      { label: "Middle Linebackers", pos: "LB", n: 1, tag: "MLB" },
      { label: "Cornerbacks", pos: "CB", n: 3 },
      { label: "Free Safeties", pos: "S", n: 1, tag: "FS" },
      { label: "Strong Safeties", pos: "S", n: 1, tag: "SS" },
      { label: "Kickers", pos: "K", n: 1 },
      { label: "Punters", pos: "P", n: 1 }
    ];

    // Sequential pull so LT then RT consume OT pool in OVR order
    return slots.map((slot) => {
      const rows = pull(slot.pos, slot.n);
      return { label: slot.label, tag: slot.tag || slot.pos, rows };
    });
  }

  function draftedPicksForTeam(teamId) {
    return (state.picks || []).filter((pk) => pk.teamId === teamId);
  }

  function playerTable(screen, rows, columns, rowHtml, emptyHtml) {
    const sorted = window.AFASort ? AFASort.sort(rows, screen, columns[0][0], "desc") : rows.slice();
    const chrome = window.AFASort ? AFASort.select(screen, columns) : "";
    const thead = window.AFASort ? AFASort.head(screen, columns) : "<tr>" + columns.map((col) => `<th>${col[1]}</th>`).join("") + "</tr>";
    const pageSize = 80;
    if (!ui.tablePage) ui.tablePage = {};
    const maxPage = Math.max(0, Math.ceil(sorted.length / pageSize) - 1);
    const page = Math.max(0, Math.min(maxPage, ui.tablePage[screen] | 0));
    ui.tablePage[screen] = page;
    const slice = sorted.length > pageSize ? sorted.slice(page * pageSize, page * pageSize + pageSize) : sorted;
    const body = slice.map(rowHtml).join("") || (emptyHtml || `<tr><td colspan="${columns.length}" class="help">None.</td></tr>`);
    const pager = sorted.length > pageSize
      ? `<div class="btn-row table-pager"><button type="button" class="btn btn-sm" data-page-screen="${screen}" data-page-dir="-1" ${page <= 0 ? "disabled" : ""}>Prev</button><span class="help">${page * pageSize + 1}–${Math.min(sorted.length, (page + 1) * pageSize)} of ${sorted.length}</span><button type="button" class="btn btn-sm" data-page-screen="${screen}" data-page-dir="1" ${page >= maxPage ? "disabled" : ""}>Next</button></div>`
      : "";
    return `<div class="sortable-player-table" data-sort-screen="${screen}">${chrome}${pager}<div class="pool-scroll"><table class="player-table"><thead>${thead}</thead><tbody>${body}</tbody></table></div>${pager}</div>`;
  }

  function renderDraftedHTML(team) {
    const picks = draftedPicksForTeam(team.id);
    const items = [];
    picks.forEach((pk) => {
      const pl = playerById(pk.playerId);
      if (!pl) return;
      const overall = recordOverall(pk);
      const label = spotLabel(overall);
      items.push(Object.assign({}, pl, { round: window.AFADraft ? AFADraft.pickSpot(overall, 32).round : 1, pickNo: overall, pickLabel: label }));
    });
    const columns = [["round", "Pick"], ["pickNo", "Overall"], ["ovr", "OVR"], ["name", "Player"], ["pos", "Pos"], ["age", "Age"]];
    const table = playerTable("drafted", items, columns, (pl) => `<tr data-scout="${pl.id}" data-player-id="${pl.id}">
        <td>${pl.pickLabel}</td>
        <td>${pl.pickNo}</td>
        <td class="${ovrClass(pl.ovr)}">${pl.ovr}</td>
        <td class="name-col" data-profile="${pl.id}">${pl.name}</td>
        <td><span class="pos-pill pos-${pl.pos}">${pl.pos}</span></td>
        <td>${pl.age}</td>
      </tr>`, `<tr><td colspan="6" class="help">No picks yet for this club. Draft from the Board tab.</td></tr>`);
    return `<button type="button" class="btn btn-sm btn-primary back-to-board" data-back-board>← Draft board</button>
      <div class="madden-head">
        <h2>${displayName(team)} · Drafted</h2>
        <span class="phase-chip">${picks.length} pick${picks.length === 1 ? "" : "s"}</span>
      </div>
      <div class="panel"><div class="panel-b">${table}</div></div>`;
  }

  function renderDepthHTML(team) {
    const cards = depthChartBlocks(team.id).map((card) => {
      const body = card.rows.map((row) => {
        if (!row.player) {
          return `<div class="depth-slot empty"><span class="rank">${row.rank}</span><span>Empty</span><span>—</span></div>`;
        }
        return `<div class="depth-slot${row.rank === 1 ? " starter" : ""}" data-scout="${row.player.id}" data-player-id="${row.player.id}">
          <span class="rank">${row.rank}</span>
          <span data-profile="${row.player.id}"><span class="jersey">#${jerseyNum(row.player)}</span> ${row.player.name}</span>
          <span class="depth-move"><span class="${ovrClass(row.player.ovr)}">${row.player.ovr}</span>
            <button type="button" class="btn btn-sm" data-depth-up="${row.player.id}" data-depth-pos="${row.player.pos}">Up</button>
            <button type="button" class="btn btn-sm" data-depth-down="${row.player.id}" data-depth-pos="${row.player.pos}">Down</button>
          </span>
        </div>`;
      }).join("");
      return `<div class="depth-card"><div class="dh">${card.tag} · ${card.label}</div>${body}</div>`;
    }).join("");
    const roster = rosterOf(team.id);
    const list = playerTable("depth", roster, [["ovr", "OVR"], ["name", "Player"], ["pos", "Pos"], ["age", "Age"]], (p) => `<tr data-scout="${p.id}" data-player-id="${p.id}"><td class="${ovrClass(p.ovr)}">${p.ovr}</td><td class="name-col" data-profile="${p.id}"><span class="jersey">#${jerseyNum(p)}</span> ${p.name}</td><td><span class="pos-pill pos-${p.pos}">${p.pos}</span></td><td>${p.age}</td></tr>`, `<tr><td colspan="4" class="help">No players on this roster.</td></tr>`);
    return `<button type="button" class="btn btn-sm btn-primary back-to-board" data-back-board>← Draft board</button>
      <div class="madden-head">
        <h2>${displayName(team)} · Depth Chart</h2>
        <span class="help">Starters stay in the chart. The list under it sorts the same roster.</span>
      </div>
      <div class="depth-madden">${cards}</div>
      <div class="panel" style="margin-top:12px"><div class="panel-b">${list}</div></div>`;
  }

  function fieldSlotHTML(slot) {
    const lab = slot.label || slot.slot;
    if (!slot.player) {
      return `<div class="field-slot open" style="left:${slot.x}%;top:${slot.y}%" data-slot="${slot.slot}" data-role="${slot.role || ""}" data-x="${slot.x}" data-y="${slot.y}">
        <span class="role">${lab}</span>
        <span class="nm">Open</span>
      </div>`;
    }
    return `<div class="field-slot" style="left:${slot.x}%;top:${slot.y}%" data-scout="${slot.player.id}" data-profile="${slot.player.id}" data-player-id="${slot.player.id}" data-slot="${slot.slot}" data-role="${slot.role || ""}" data-x="${slot.x}" data-y="${slot.y}" data-pid="${slot.player.id}">
      <span class="role">${lab}</span>
      <span class="nm"><span class="jersey">#${jerseyNum(slot.player)}</span> ${slot.player.name}</span>
      <span class="ov ${ovrClass(slot.player.ovr)}">${slot.player.ovr} OVR</span>
    </div>`;
  }

  function menuFormLabel(form, key) {
    const label = (form && form.label) || key || "";
    if (label === "FG unit") return "Field goal unit";
    return label;
  }

  // Depth chart editor (hub Depth Chart tab): one card per position, starters on top.
  // Drag the ⋮⋮ grip (mouse or finger) or use Up/Down. Writes state.depthOrders, the
  // same order buildLineup already uses for starters.
  const DEPTH_STARTERS = { QB: 1, RB: 1, WR: 3, TE: 1, OT: 2, OG: 2, C: 1, DE: 2, DT: 2, LB: 3, CB: 2, S: 2, K: 1, P: 1 };
  function depthEditorHTML(teamId, side) {
    const positions = side === "defense" ? ["DE", "DT", "LB", "CB", "S"] : side === "special" ? ["K", "P"] : ["QB", "RB", "WR", "TE", "OT", "OG", "C"];
    const cards = positions.map((pos) => {
      const list = playersAtPos(teamId, pos);
      const n = DEPTH_STARTERS[pos] || 1;
      const rows = list.map((p, i) => `<div class="dz-row${i < n ? " starter" : ""}${p.onIR || (p.currentInjury && p.currentInjury.gamesRemaining > 0) ? " hurt" : ""}" data-dz-pid="${p.id}" data-dz-pos="${pos}">
          <span class="dz-grip" data-drag-pid="${p.id}" data-drag-pos="${pos}" aria-label="Drag ${p.name}" title="Drag to reorder">⋮⋮</span>
          <span class="dz-rank">${i < n ? "ST" : i + 1}</span>
          <span class="dz-name" data-profile="${p.id}"><span class="jersey">#${jerseyNum(p)}</span> ${p.name}${p.onIR ? ' <span class="ir-tag">IR</span>' : ""}</span>
          <span class="${ovrClass(p.ovr)} dz-ovr">${p.ovr}</span>
          <span class="dz-btns"><button type="button" class="btn btn-sm" data-depth-up="${p.id}" data-depth-pos="${pos}" ${i === 0 ? "disabled" : ""} aria-label="Move up">▲</button><button type="button" class="btn btn-sm" data-depth-down="${p.id}" data-depth-pos="${pos}" ${i === list.length - 1 ? "disabled" : ""} aria-label="Move down">▼</button></span>
        </div>`).join("");
      return `<div class="dz-card"><div class="dz-h">${pos} <span>${n} starter${n > 1 ? "s" : ""} · ${list.length} on roster</span></div>${rows || '<div class="help">No players at this position.</div>'}</div>`;
    }).join("");
    return `<div class="dz-wrap"><p class="help">Drag ⋮⋮ or tap ▲▼ to set starters (ST) and backup order. Saved with your franchise and used for every game.</p><div class="dz-grid">${cards}</div></div>`;
  }
  function setDepthOrder(teamId, pos, pid, toIndex) {
    const list = playersAtPos(teamId, pos).map((p) => p.id);
    const i = list.indexOf(pid);
    if (i < 0) return;
    list.splice(i, 1);
    list.splice(Math.max(0, Math.min(list.length, toIndex)), 0, pid);
    if (!state.depthOrders) state.depthOrders = {};
    if (!state.depthOrders[teamId]) state.depthOrders[teamId] = {};
    state.depthOrders[teamId][pos] = list;
    save();
    if (document.querySelector("#screen-draft.active")) renderDraft(); else renderHub();
  }
  function bindDepthDrag() {
    if (document.body._dzBound) return;
    document.body._dzBound = true;
    let drag = null;
    document.body.addEventListener("pointerdown", (e) => {
      const grip = e.target.closest("[data-drag-pid]");
      if (!grip) return;
      const row = grip.closest(".dz-row");
      if (!row) return;
      e.preventDefault();
      const rect = row.getBoundingClientRect();
      const ghost = row.cloneNode(true);
      ghost.classList.add("dz-ghost");
      ghost.style.width = rect.width + "px";
      ghost.style.left = rect.left + "px";
      ghost.style.top = rect.top + "px";
      document.body.appendChild(ghost);
      row.classList.add("dz-dragging");
      drag = { pid: grip.getAttribute("data-drag-pid"), pos: grip.getAttribute("data-drag-pos"), row, ghost, dy: e.clientY - rect.top, id: e.pointerId };
      try { grip.setPointerCapture(e.pointerId); } catch (err) {}
    });
    document.body.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      e.preventDefault();
      drag.ghost.style.top = (e.clientY - drag.dy) + "px";
      document.querySelectorAll(".dz-row.dz-over").forEach((r) => r.classList.remove("dz-over"));
      drag.ghost.style.display = "none";
      const under = document.elementFromPoint(e.clientX, e.clientY);
      drag.ghost.style.display = "";
      const tgt = under && under.closest(".dz-row");
      if (tgt && tgt.getAttribute("data-dz-pos") === drag.pos && tgt !== drag.row) tgt.classList.add("dz-over");
      // edge auto-scroll so long lists work on a phone
      const sc = document.getElementById("hub-body");
      if (sc) { if (e.clientY < 90) sc.scrollBy(0, -12); else if (e.clientY > innerHeight - 90) sc.scrollBy(0, 12); }
    }, { passive: false });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      d.ghost.remove();
      d.row.classList.remove("dz-dragging");
      const over = document.querySelector(".dz-row.dz-over");
      document.querySelectorAll(".dz-row.dz-over").forEach((r) => r.classList.remove("dz-over"));
      if (!over || e.type === "pointercancel") return;
      const rows = Array.from(over.parentElement.querySelectorAll(".dz-row"));
      setDepthOrder(depthTeamId(), d.pos, d.pid, rows.indexOf(over));
    };
    document.body.addEventListener("pointerup", end);
    document.body.addEventListener("pointercancel", end);
  }

  function renderLineupHTML(team) {
    const lu = buildLineup(team.id);
    const side = ui.lineupSide === "defense" ? "defense" : (ui.lineupSide === "special" ? "special" : "offense");
    const slots = side === "defense" ? lu.defense : (side === "special" ? (lu.specialField || []) : lu.offense);
    const FORMATIONS = (window.AFABridge && window.AFABridge.FORMATIONS) || {};
    const DEF = (window.AFABridge && window.AFABridge.DEFENSE_FORMATIONS) || {};
    const ST = (window.AFABridge && window.AFABridge.SPECIAL_FORMATIONS) || {};
    let formToggle = "";
    if (side === "offense") {
      formToggle = `<div class="lineup-toggle" id="lineup-form-toggle">${Object.keys(FORMATIONS).map((k) => `<button class="btn btn-sm ${(lu.formation || "11") === k ? "on" : ""}" data-form="${k}">${menuFormLabel(FORMATIONS[k], k)}</button>`).join("")}</div>`;
    } else if (side === "defense") {
      formToggle = `<div class="lineup-toggle" id="lineup-form-toggle">${Object.keys(DEF).map((k) => `<button class="btn btn-sm ${(lu.defFormation || "base43") === k ? "on" : ""}" data-defform="${k}">${menuFormLabel(DEF[k], k)}</button>`).join("")}</div>`;
    } else {
      formToggle = `<div class="lineup-toggle" id="lineup-form-toggle">${Object.keys(ST).map((k) => `<button class="btn btn-sm ${(lu.stFormation || "fg") === k ? "on" : ""}" data-stform="${k}">${menuFormLabel(ST[k], k)}</button>`).join("")}</div>`;
    }
    const issues = side === "offense" ? lu.geometryIssues : (side === "defense" ? lu.defenseIssues : lu.specialIssues);
    const geo = (issues && issues.length) ? `<div class="geo-warn">⚠ Lineup geometry: ${issues.join("; ")}</div>` : "";
    const wrKey = side === "offense" ? `<p class="help wr-key">WR alignment · X = split end (on LOS, wide) · Z = flanker (off LOS) · SL/SR = slot · WR1→X, WR2→Z, WR3→slot</p>` : "";
    const bench = lu.bench.filter((pl) => {
      if (side === "offense") return ["QB","RB","WR","TE","OT","OG","C"].includes(pl.pos);
      return ["DE","DT","LB","CB","S"].includes(pl.pos);
    });
    const specialRows = lu.special.filter((s) => s.player).map((s) => Object.assign({}, s.player, { slot: s.slot }));
    const specialTable = playerTable("lineup-special", specialRows, [["slot", "Role"], ["ovr", "OVR"], ["name", "Player"], ["pos", "Pos"]], (pl) => `<tr data-player-id="${pl.id}"><td>${pl.slot}</td><td class="${ovrClass(pl.ovr)}">${pl.ovr}</td><td class="name-col" data-profile="${pl.id}">${pl.name}</td><td><span class="pos-pill pos-${pl.pos}">${pl.pos}</span></td></tr>`);
    const benchRows = playerTable("lineup-bench", bench, [["ovr", "OVR"], ["name", "Player"], ["pos", "Pos"], ["age", "Age"], ["depth", "Depth"]], (pl) => `<tr data-player-id="${pl.id}"><td class="${ovrClass(pl.ovr)}">${pl.ovr}</td><td class="name-col" data-profile="${pl.id}">${pl.name}</td><td><span class="pos-pill pos-${pl.pos}">${pl.pos}</span></td><td>${pl.age}</td><td><button type="button" class="btn btn-sm" data-depth-up="${pl.id}" data-depth-pos="${pl.pos}">Move up</button></td></tr>`, `<tr><td colspan="5" class="help">No bench players yet.</td></tr>`);
    return `<button type="button" class="btn btn-sm btn-primary back-to-board" data-back-board>← Draft board</button>
      <div class="madden-head">
        <h2>${displayName(team)} · Depth Chart${side === "offense" ? " · " + (lu.formLabel || lu.formation) : ""}</h2>
        <div class="lineup-toggle" id="lineup-side-toggle">
          <button class="btn btn-sm ${side === "offense" ? "on" : ""}" data-side="offense">Offense</button>
          <button class="btn btn-sm ${side === "defense" ? "on" : ""}" data-side="defense">Defense</button>
          <button class="btn btn-sm ${side === "special" ? "on" : ""}" data-side="special">Special Teams</button>
        </div>
        ${formToggle}
      </div>
      ${wrKey}${geo}
      <div class="field-wrap">
        <div class="field" data-formation="${lu.formation || "11"}">${slots.map(fieldSlotHTML).join("")}</div>
      </div>
      ${depthEditorHTML(team.id, side)}
      <p class="help" style="margin-top:12px">Special teams</p>
      ${specialTable}
      <p class="help" style="margin-top:12px">${side === "offense" ? "Offense" : "Defense"} depth / bench</p>
      ${benchRows}`;
  }

  function syncDraftNav() {
    const nav = $("draft-nav");
    if (!nav) return;
    nav.querySelectorAll("[data-draft-tab]").forEach((b) => {
      b.classList.toggle("on", b.getAttribute("data-draft-tab") === ui.draftTab);
      b.onclick = () => {
        ui.draftTab = b.getAttribute("data-draft-tab");
        renderDraft();
      };
    });
    const sel = $("draft-team-select");
    if (sel) {
      const focus = draftFocusTeamId();
      ui.draftViewTeam = focus;
      sel.innerHTML = TEAMS.map((t) =>
        `<option value="${t.id}" ${t.id === focus ? "selected" : ""}>${displayName(t)}</option>`
      ).join("");
      sel.onchange = () => {
        ui.draftViewTeam = sel.value;
        renderDraft();
      };
    }
  }

  function renderDraftRosterTabs() {
    const board = $("draft-tab-board");
    const view = $("draft-tab-view");
    if (!board || !view) return;
    const tab = ui.draftTab || "board";
    if (tab === "board") {
      board.hidden = false;
      view.hidden = true;
      view.innerHTML = "";
      return;
    }
    board.hidden = true;
    view.hidden = false;
    const team = teamById(draftFocusTeamId());
    if (tab === "drafted") view.innerHTML = renderDraftedHTML(team);
    else if (tab === "depth") view.innerHTML = renderDepthHTML(team);
    else if (tab === "lineup") {
      view.innerHTML = renderLineupHTML(team);
      const toggle = $("lineup-side-toggle");
      if (toggle) {
        toggle.querySelectorAll("[data-side]").forEach((b) => {
          b.onclick = () => {
            ui.lineupSide = b.getAttribute("data-side");
            renderDraft();
          };
        });
      }
      const ft = $("lineup-form-toggle");
      if (ft) {
        ft.querySelectorAll("[data-form]").forEach((b) => {
          b.onclick = () => { ui.formation = b.getAttribute("data-form"); renderDraft(); };
        });
        ft.querySelectorAll("[data-defform]").forEach((b) => {
          b.onclick = () => { ui.defFormation = b.getAttribute("data-defform"); renderDraft(); };
        });
        ft.querySelectorAll("[data-stform]").forEach((b) => {
          b.onclick = () => { ui.stFormation = b.getAttribute("data-stform"); renderDraft(); };
        });
      }
    }
    view.querySelectorAll("[data-back-board]").forEach((b) => {
      b.onclick = () => { ui.draftTab = "board"; renderDraft(); };
    });
    if (window.AFASort) AFASort.bind(view, () => renderDraft());
    bindScoutHover(view);
  }


  function clearDraftOpenTimer() {
    if (draftOpenTimer) {
      clearTimeout(draftOpenTimer);
      draftOpenTimer = null;
    }
  }

  function fillDraftIntroCopy() {
    const single = state.mode === "single" && state.userTeamId;
    const club = single ? displayName(teamById(state.userTeamId)) : null;
    // Hired HC from coach-assignment (state.coachAssign); never invent a name
    const hcId = single ? (state.coachAssign && state.coachAssign[state.userTeamId]) : null;
    const hc = hcId ? coachById(hcId) : null;
    const coachName = hc && hc.name ? hc.name : null;
    const eye = $("draft-intro-eyebrow");
    const title = $("draft-intro-title");
    const sub = $("draft-intro-sub");
    const lede = $("draft-intro-lede");
    const dim = $("draft-intro-dim");
    if (eye) {
      if (single && club) {
        eye.textContent = coachName
          ? ("Your franchise · " + club + " · HC " + coachName)
          : ("Your franchise · " + club);
      } else {
        eye.textContent = "Alliance Football Association";
      }
    }
    if (title) title.textContent = "DRAFT";
    if (sub) {
      sub.textContent = single
        ? ("FOUNDING SNAKE DRAFT · YOUR PICKS · " + (club || "").toUpperCase())
        : "FOUNDING SNAKE DRAFT · 32 CLUBS · " + TOTAL_PICKS.toLocaleString() + " PICKS";
    }
    if (lede) lede.textContent = "The AFA Draft is officially underway — every NFL player is a free agent.";
    if (dim) {
      if (single && club) {
        dim.textContent = coachName
          ? ("You draft for the " + club + ", led by " + coachName + ". The other 31 clubs pick themselves.")
          : ("You draft for the " + club + ". The other 31 clubs pick themselves.");
      } else {
        dim.textContent = "Every roster starts empty. The founding snake draft is live.";
      }
    }
    const ticker = $("draft-intro-ticker");
    if (ticker) {
      const bits = TEAMS.map((t) => {
        const c = coachById(state.coachAssign[t.id]);
        return displayName(t) + (c ? (" · <span>" + c.name + "</span>") : "");
      });
      ticker.innerHTML = bits.concat(bits).join("  ·  ");
    }
  }

  function startDraftOpenSequence() {
    clearDraftOpenTimer();
    const stage = $("draft-open-stage");
    const barWrap = stage ? stage.querySelector(".draft-open-progress") : null;
    if (barWrap) {
      barWrap.classList.remove("running");
      void barWrap.offsetWidth;
      barWrap.classList.add("running");
    }
    if (stage) {
      stage.onclick = () => enterDraftRoom();
      stage.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          enterDraftRoom();
        }
      };
    }
    draftOpenTimer = setTimeout(() => enterDraftRoom(), 4000);
  }

  function wireDraftIntroChrome() {
    // Kept for older bindings; open is click-to-skip + auto-advance
    const enter = $("btn-enter-draft");
    if (enter) enter.onclick = enterDraftRoom;
  }

  function hideCoachReview() { /* coach review removed from open */ }

  function renderDraft() {
    state.phase = "draft";
    showScreen("draft");
    updateDraftRoomFab();

    const intro = $("draft-intro");
    const board = $("draft-board");
    const showIntro = !state.draftIntroSeen;
    if (intro && board) {
      if (showIntro) {
        intro.hidden = false;
        board.hidden = true;
        const done = $("draft-complete");
        if (done) done.hidden = true;
        $("screen-draft").classList.add("draft-open-active");
        fillDraftIntroCopy();
        wireDraftIntroChrome();
        const stage = $("draft-open-stage");
        if (stage) {
          stage.classList.remove("replay");
          void stage.offsetWidth;
          stage.classList.add("replay");
        }
        startDraftOpenSequence();
        syncHubDraftTab();
        return;
      }
      intro.hidden = true;
      board.hidden = false;
      const done = $("draft-complete");
      if (done) done.hidden = true;
      $("screen-draft").classList.remove("draft-open-active");
      hideCoachReview();
    }

    if (state.draftPick >= TOTAL_PICKS) { lockDraft(); return; }
    syncHubDraftTab();

    const team = currentDraftTeam();
    const overall = state.draftPick + 1;
    const spot = window.AFADraft ? AFADraft.pickSpot(overall, 32) : { round: Math.floor(state.draftPick / 32) + 1, pick: (state.draftPick % 32) + 1, overall: overall };
    const label = spotLabel(overall);
    const rec = recommendPlayer(team.id);
    const desk = state.desks[team.id] || "manual";
    const roundChip = $("draft-round-chip");
    if (roundChip) roundChip.textContent = ROUNDS + " rounds · " + TOTAL_PICKS.toLocaleString() + " picks · Round " + spot.round;

    const limit = state.clockLimit | 0;
    const paused = !!state.clockPaused || limit === 0;
    $("draft-status").innerHTML = `
      <div class="on-clock">
        ${logoImg(team, "lg")}
        <div>
          <div class="clk-label">${state.mode === "single" && state.userTeamId && team.id === state.userTeamId ? "Your pick" : (state.mode === "single" ? "CPU on the clock" : "On the clock")}</div>
          <div class="nick" style="font-family:var(--display);font-size:22px;text-transform:uppercase">${displayName(team)}</div>
          <div class="city" style="color:var(--muted)">${label}</div>
        </div>
      </div>
      <div>
        <div class="eyebrow">AFA Founding Snake Draft · ${ROUNDS} rounds</div>
        <div class="desk-modes" id="desk-modes">
          ${state.mode === "single" && state.userTeamId && team.id !== state.userTeamId
            ? `<span class="phase-chip">CPU desk · Automatic</span>`
            : `<button class="btn btn-sm ${desk === "manual" ? "on" : ""}" data-desk="manual">Manual</button>
          <button class="btn btn-sm ${desk === "assisted" ? "on" : ""}" data-desk="assisted">Assisted</button>
          <button class="btn btn-sm ${desk === "auto" ? "on" : ""}" data-desk="auto">Automatic</button>`}
        </div>
      </div>
      <div class="clock-panel">
        <div class="pick-clock${paused ? " paused" : ""}${limit === 0 ? " nolimit" : ""}" id="pick-clock" title="${limit === 0 ? "No time limit" : (state.clockPaused ? "Paused" : "Pick clock")}">${formatClock(clockLeft)}</div>
        <div class="clock-actions">
          <button class="btn btn-sm ${state.clockPaused && limit !== 0 ? "on" : ""}" id="btn-clock-pause" ${limit === 0 ? "disabled" : ""}>${limit === 0 ? "No limit" : (state.clockPaused ? "Resume" : "Pause")}</button>
          <span class="clock-status" id="clock-status">${limit === 0 ? "Untimed" : (state.clockPaused ? "Paused" : "Live")}</span>
        </div>
        <div class="clock-presets" id="clock-presets" title="Pick clock length">
          ${CLOCK_PRESETS.map((opt) => `<button class="chip ${limit === opt.sec ? "on" : ""}" data-clock="${opt.sec}">${opt.label}</button>`).join("")}
        </div>
      </div>`;
    $("desk-modes").querySelectorAll("[data-desk]").forEach((b) => {
      b.onclick = () => setDeskMode(team.id, b.getAttribute("data-desk"));
    });
    const pauseBtn = $("btn-clock-pause");
    if (pauseBtn) pauseBtn.onclick = toggleClockPause;
    $("clock-presets").querySelectorAll("[data-clock]").forEach((b) => {
      b.onclick = () => setClockLimit(b.getAttribute("data-clock"));
    });

    const needs = needsList(team.id);
    const depthNeeds = depthNeedsList(team.id);
    const keeperLeft = pendingKeepers();
    $("rec-box").innerHTML = `
      <div class="rec-card">
        <div class="kicker">${keeperLeft.length && state.userTeamId === team.id ? "Imported keeper" : (desk === "assisted" ? "Recommended pick" : "Best available by need")}</div>
        ${rec ? `<h3>${rec.name}</h3>
          <div><span class="pos-pill pos-${rec.pos}">${rec.pos}</span> · <span class="${ovrClass(rec.ovr)}">${rec.ovr} OVR</span>${rec.ratingBasis === "madden-scale-estimate" ? " · Est." : ""} · Age ${rec.age}${rec.fictional ? " · Fictional" : ""}</div>` : "<p>Board is empty.</p>"}
        <div class="needs">${needs.length ? "<span class='help'>Starters open</span> " + needs.map((p) => `<span class="pos-pill pos-${p}">${p}</span>`).join("") : ""}${depthNeeds.length ? " <span class='help'>Depth</span> " + depthNeeds.slice(0, 6).map((p) => `<span class="pos-pill pos-${p}">${p}</span>`).join("") : ""}${!needs.length && !depthNeeds.length ? "<span class='help'>Starter groups filled</span>" : ""}</div>
        <div class="btn-row" style="justify-content:flex-start;margin-top:10px">
          <button class="btn btn-primary btn-sm" id="btn-take-rec" ${rec ? "" : "disabled"}>Draft ${rec ? rec.name.split(" ").slice(-1)[0] : ""}</button>
        </div>
      </div>
      <p class="help">${state.mode === "single"
        ? ("Single franchise: you only pick for " + displayName(teamById(state.userTeamId)) + ". Board is real NFL free agents after the fold. Use <strong>Simulate to your pick</strong> to fast-forward CPU selections.")
        : "Founding draft. Every prospect is a real NFL free agent. Each desk is Manual, Assisted, or Automatic. Simulate draft fills the rest."}</p>
      <div class="sim-draft-bar">
        <button class="btn btn-sim-draft" id="btn-sim-draft" title="Fill every remaining pick">Simulate draft</button>
        ${state.syscheck ? '<button type="button" class="btn" id="btn-sys-trades">Open trades</button>' : ''}
        <div class="btn-row" style="justify-content:flex-start;margin:0;gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm btn-primary" id="btn-sim-manual">${state.mode === "single" ? "Simulate to your pick" : "Simulate to the next manual desk"}</button>
          <button class="btn btn-sm" id="btn-sim-round">Simulate this round</button>
          <button class="btn btn-sm" id="btn-auto-rest">${state.mode === "single" ? "Finish my remaining picks automatically" : "Complete the draft automatically"}</button>
          ${state.mode === "single" ? "" : '<button class="btn btn-sm" id="btn-all-auto">Set remaining desks to automatic</button>'}
        </div>
        <p class="help" style="margin:6px 0 0">Founding draft is <strong>${ROUNDS} rounds</strong> (${TOTAL_PICKS} picks). Hit <strong>Simulate draft</strong> anytime to finish the board.</p>
        ${foundingTradeHTML(team)}
      </div>
    `;
    const yourTurn = !(state.mode === "single" && state.userTeamId && team.id !== state.userTeamId);
    $("btn-take-rec").onclick = () => { if (yourTurn && rec) userDraft(rec.id); };
    $("btn-take-rec").disabled = !rec || !yourTurn;
    $("btn-sim-draft").onclick = () => simDraftRemaining();
    const accTrade = $("btn-accept-draft-trade");
    if (accTrade) accTrade.onclick = acceptDraftTrade;
    const decTrade = $("btn-decline-draft-trade");
    if (decTrade) decTrade.onclick = () => { state.pendingDraftTrade = null; toast("Kept the pick."); };
    const sysTrades = $("btn-sys-trades");
    if (sysTrades) sysTrades.onclick = () => {
      state.phase = "hub";
      state.seasonStarted = true;
      state.week = 1;
      ui.hubTab = "trades";
      showScreen("hub");
      renderHub();
    };
    const simRoundBtn = $("btn-sim-round");
    if (simRoundBtn) simRoundBtn.onclick = () => simDraftRound();
    $("btn-sim-manual").onclick = () => {
      if (state.mode === "single") ensureSingleDesks();
      simToManual();
    };
    $("btn-auto-rest").onclick = () => {
      if (!window.confirm("Finish the remaining picks automatically?")) return;
      if (state.mode === "single" && state.userTeamId) {
        state.desks[state.userTeamId] = "auto";
        TEAMS.forEach((t) => { if (t.id !== state.userTeamId) state.desks[t.id] = "auto"; });
        save();
        processAutoRun();
        return;
      }
      autoCompleteDraft();
    };
    const allAuto = $("btn-all-auto");
    if (allAuto) allAuto.onclick = () => setAllDesks("auto", state.mode === "single");

    const q = (ui.query || "").toLowerCase();
    let pool = state.board.map(playerById).filter(Boolean);
    if (ui.posFilter !== "ALL") pool = pool.filter((p) => p.pos === ui.posFilter);
    if (q) pool = pool.filter((p) => p.name.toLowerCase().includes(q));
    if (window.AFASort && ui.boardSort && ui.boardSort.key) AFASort.set("draft-pool", ui.boardSort.key, ui.boardSort.dir);
    if (window.AFASort) pool = AFASort.sort(pool, "draft-pool", "ovr", "desc");
    else pool.sort((a, b) => b.ovr - a.ovr || String(a.name).localeCompare(String(b.name)) || String(a.id).localeCompare(String(b.id)));
    if (window.AFASort) ui.boardSort = Object.assign({}, AFASort.get("draft-pool", "ovr", "desc"));
    const pageSize = 80;
    if (ui.boardPage == null) ui.boardPage = 0;
    const maxPage = Math.max(0, Math.ceil(pool.length / pageSize) - 1);
    if (ui.boardPage > maxPage) ui.boardPage = maxPage;
    const pageStart = ui.boardPage * pageSize;
    const pagePool = pool.slice(pageStart, pageStart + pageSize);

    $("pos-filters").innerHTML = ["ALL"].concat(POSITIONS).map((p) =>
      `<button class="chip ${ui.posFilter === p ? "on" : ""}" data-pos="${p}">${p}</button>`
    ).join("");
    $("pos-filters").querySelectorAll("[data-pos]").forEach((b) => {
      b.onclick = () => { ui.posFilter = b.getAttribute("data-pos"); ui.boardPage = 0; renderDraft(); };
    });

    const columns = window.AFAAttrs ? AFAAttrs.COLUMNS : [["ovr", "OVR"], ["name", "Player"], ["pos", "Pos"], ["age", "Age"]];
    const resort = () => { ui.boardPage = 0; ui.boardSort = Object.assign({}, AFASort.get("draft-pool", "ovr", "desc")); renderDraft(); };
    const head = $("pool-head");
    if (head && window.AFASort) {
      head.innerHTML = AFASort.head("draft-pool", columns);
      AFASort.bind(head, resort);
    }
    const sortSelect = $("board-sort");
    if (sortSelect && window.AFASort) {
      const html = AFASort.select("draft-pool", columns);
      const hold = document.createElement("div");
      hold.innerHTML = html;
      const built = hold.querySelector("select");
      sortSelect.innerHTML = built ? built.innerHTML : "";
      sortSelect.onchange = () => {
        const parts = sortSelect.value.split(":");
        AFASort.set("draft-pool", parts[0], parts[1] === "asc" ? "asc" : "desc");
        resort();
      };
    }

    $("player-body").innerHTML = pagePool.map((p) => {
      const recRow = rec && rec.id === p.id ? " rec" : "";
      const attrs = window.AFAAttrs ? AFAAttrs.attrsFor(p) : {};
      const cells = columns.map(([key]) => {
        if (key === "ovr") return `<td class="${ovrClass(p.ovr)}">${p.ovr}</td>`;
        if (key === "name") return `<td class="name-col"><span class="jersey">#${jerseyNum(p)}</span> ${p.name}</td>`;
        if (key === "pos") return `<td><span class="pos-pill pos-${p.pos}">${p.pos}</span></td>`;
        if (key === "age") return `<td>${p.age}</td>`;
        if (!window.AFAAttrs || !AFAAttrs.shows(p, key)) return `<td class="attr-na">—</td>`;
        const sourced = attrs.sourced && attrs.sourced[key];
        const title = sourced ? "Madden NFL 27 attribute from the EA ratings page." : "Estimate. EA does not publish this as one number for this player.";
        return `<td class="${sourced ? "attr-real" : "attr-est"}" title="${title}">${attrs[key]}</td>`;
      }).join("");
      return `<tr class="${recRow}" data-pid="${p.id}" data-scout="${p.id}" data-player-id="${p.id}">${cells}</tr>`;
    }).join("") || `<tr><td colspan="${columns.length}" class="help">No players match.</td></tr>`;
    $("player-body").querySelectorAll("[data-pid]").forEach((row) => {
      row.onclick = () => {
        if (state.mode === "single" && state.userTeamId && currentDraftTeam().id !== state.userTeamId) {
          toast("CPU is on the clock. Hit Simulate to your pick.");
          return;
        }
        userDraft(row.getAttribute("data-pid"));
      };
    });
    bindScoutHover($("player-body"));
    // Rec card scout on the recommended player name only (not the Draft button)
    if (rec) {
      const recCard = $("rec-box") && $("rec-box").querySelector(".rec-card");
      if (recCard) {
        recCard.removeAttribute("data-scout");
        const h3 = recCard.querySelector("h3");
        if (h3) {
          h3.setAttribute("data-scout", rec.id);
          h3.style.cursor = "pointer";
          h3.title = "Tap for scout card";
        }
        bindScoutHover($("rec-box"));
      }
    }
    bindScoutHover($("pick-feed"));
    let pager = $("board-pager");
    if (!pager) {
      pager = document.createElement("div");
      pager.id = "board-pager";
      pager.className = "board-pager";
      const tableWrap = $("player-body") && $("player-body").closest(".table-wrap, .player-table, table");
      const host = ($("player-body") && $("player-body").parentElement) || null;
      if (host) host.appendChild(pager);
    }
    if (pager) {
      pager.innerHTML = pool.length
        ? `<button class="btn btn-sm" id="board-prev" ${ui.boardPage <= 0 ? "disabled" : ""}>Previous</button>
           <span class="help">${pageStart + 1}–${Math.min(pool.length, pageStart + pageSize)} of ${pool.length} prospects</span>
           <button class="btn btn-sm" id="board-next" ${ui.boardPage >= maxPage ? "disabled" : ""}>Next</button>`
        : "";
      const prev = $("board-prev");
      const next = $("board-next");
      if (prev) prev.onclick = () => { ui.boardPage = Math.max(0, ui.boardPage - 1); renderDraft(); };
      if (next) next.onclick = () => { ui.boardPage = Math.min(maxPage, ui.boardPage + 1); renderDraft(); };
    }

    const feed = state.picks.slice().reverse().slice(0, 24);
    $("pick-feed").innerHTML = feed.map((pk) => {
      const tm = teamById(pk.teamId);
      const pl = playerById(pk.playerId);
      return `<div class="pick-item" data-scout="${pk.playerId}" data-player-id="${pk.playerId}">
        <div class="n">${recordOverall(pk)}</div>
        ${logoImg(tm, "sm")}
        <div><strong data-profile="${pk.playerId}">${pl.name}</strong><div class="city">${spotLabel(recordOverall(pk))} · ${tm.abbr} · ${pl.pos} ${pl.ovr}</div></div>
      </div>`;
    }).join("") || `<p class="help">Picks will land here.</p>`;

    syncDraftNav();
    renderDraftRosterTabs();
    startClock();
    if (state.mode === "single") {
      ensureSingleDesks();
      const onClock = snakeTeamId(state.draftPick);
      if ((state.desks[onClock] || "manual") === "auto") {
        setTimeout(() => processAutoRun(), 30);
      }
    }
  }

  /* ---------- SCHEDULE / SIM ---------- */
  /** NFL: 18 weeks, 17 games/team, 1 bye in weeks 5–14 (2 or 4 byes/week), ~8/9 home. */
  function generateSchedule() {
    const year = state.seasonYear || 2027;
    const rng = rngFrom(hashStr("sched28b:" + year + ":" + (state.draftOrder || []).join(",")));
    const ids = TEAMS.map((t) => t.id);
    const flip = year % 2;
    const homeTarget = {};
    ids.forEach((id, i) => { homeTarget[id] = ((i + flip) % 2 === 0) ? 9 : 8; });
    const homeCount = {}; ids.forEach((id) => { homeCount[id] = 0; });

    // Bye weeks 5–14 only; each week 2 or 4 byes (even active set). 6×4 + 4×2 = 32.
    const byeSlots = [];
    for (let w = BYE_WEEK_MIN; w <= BYE_WEEK_MAX; w++) byeSlots.push(w);
    const capacity = byeSlots.map((w, i) => (i < 6 ? 4 : 2)); // first 6 → 4 byes, last 4 → 2
    // Shuffle capacity assignment across weeks
    for (let i = capacity.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = capacity[i]; capacity[i] = capacity[j]; capacity[j] = t;
    }
    const byeWeek = {}; // team -> week number
    const buckets = {}; byeSlots.forEach((w, i) => { buckets[w] = { cap: capacity[i], list: [] }; });
    const order = ids.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = order[i]; order[i] = order[j]; order[j] = t;
    }
    order.forEach((id) => {
      // Prefer emptiest relative to cap
      const slot = byeSlots.slice().sort((a, b) => (buckets[a].list.length / buckets[a].cap) - (buckets[b].list.length / buckets[b].cap)
        || buckets[a].list.length - buckets[b].list.length)[0];
      buckets[slot].list.push(id);
      byeWeek[id] = slot;
    });
    // Enforce caps exactly by moving extras
    byeSlots.forEach((w) => {
      while (buckets[w].list.length > buckets[w].cap) {
        const dest = byeSlots.find((x) => buckets[x].list.length < buckets[x].cap);
        if (!dest) break;
        const id = buckets[w].list.pop();
        buckets[dest].list.push(id);
        byeWeek[id] = dest;
      }
    });

    const meet = {}; // sorted pair -> count
    function mKey(a, b) { return a < b ? a + "|" + b : b + "|" + a; }
    function meetN(a, b) { return meet[mKey(a, b)] || 0; }
    function bump(a, b) { const k = mKey(a, b); meet[k] = (meet[k] || 0) + 1; }
    function isDiv(a, b) {
      const A = teamById(a), B = teamById(b);
      return A.conference === B.conference && A.division === B.division;
    }

    function pairWeek(active, weekNo) {
      // Multiple random-restart greedy matchings; score by novelty + home need
      let best = null, bestScore = -1e99;
      for (let attempt = 0; attempt < 40; attempt++) {
        const pool = active.slice();
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
        }
        const pairs = [];
        const left = new Set(pool);
        let score = 0;
        let stuck = false;
        while (left.size) {
          const it = left.values();
          const a = it.next().value;
          left.delete(a);
          let cand = [...left];
          // Prefer: unmet div rematch (need 2), then fresh, then any
          cand.sort((x, y) => {
            const dx = isDiv(a, x) ? (meetN(a, x) < 2 ? -2 : 2) : (meetN(a, x) === 0 ? -1 : meetN(a, x));
            const dy = isDiv(a, y) ? (meetN(a, y) < 2 ? -2 : 2) : (meetN(a, y) === 0 ? -1 : meetN(a, y));
            if (dx !== dy) return dx - dy;
            return (homeTarget[x] - homeCount[x]) - (homeTarget[y] - homeCount[y]);
          });
          // Slight noise on first few attempts
          if (attempt > 0 && cand.length > 1 && rng() < 0.35) {
            const j = Math.floor(rng() * Math.min(3, cand.length));
            const t = cand[0]; cand[0] = cand[j]; cand[j] = t;
          }
          const b = cand[0];
          if (!b) { stuck = true; break; }
          left.delete(b);
          // Home/away
          let home = a, away = b;
          const needA = homeTarget[a] - homeCount[a];
          const needB = homeTarget[b] - homeCount[b];
          if (needB > needA || (needB === needA && rng() < 0.5)) { home = b; away = a; }
          // Division rematches: alternate home if second meeting
          if (isDiv(a, b) && meetN(a, b) === 1) {
            // Flip relative to... we don't store prior home; use year parity
            if ((hashStr(a + b + year) + weekNo) % 2) { home = a; away = b; }
            else { home = b; away = a; }
          }
          pairs.push({ home, away });
          score += isDiv(a, b) && meetN(a, b) < 2 ? 5 : 0;
          score += meetN(a, b) === 0 ? 3 : (meetN(a, b) === 1 && isDiv(a, b) ? 4 : -meetN(a, b));
          score += Math.max(0, homeTarget[home] - homeCount[home]);
        }
        if (!stuck && pairs.length === active.length / 2 && score > bestScore) {
          bestScore = score; best = pairs;
        }
      }
      return best;
    }

    const schedule = Array.from({ length: SEASON_WEEKS }, () => []);
    for (let wi = 0; wi < SEASON_WEEKS; wi++) {
      const weekNo = wi + 1;
      const byes = ids.filter((id) => byeWeek[id] === weekNo);
      const active = ids.filter((id) => byeWeek[id] !== weekNo);
      if (active.length % 2) {
        // Should never happen with even bye counts — repair by moving one bye
        const donor = byes[0];
        const dest = byeSlots.find((w) => w !== weekNo && ids.filter((id) => byeWeek[id] === w).length < 4
          && ids.filter((id) => byeWeek[id] === w).length % 2 === 0);
        // simpler: swap one bye team into a week with 4 byes → make both 3? bad.
        // Move donor to a week that currently has 2 byes → becomes 3 (odd). Prefer weeks with capacity.
        // Instead drop donor from this week's bye list conceptually — force them active and pull someone else.
        // Fallback: activate one bye team (they'll play 18 — trim later). Rare.
        if (donor) {
          // find week with 2 byes and move someone from a 4-bye week... skip; make donor active
          byeWeek[donor] = BYE_WEEK_MIN; // temporary; fixed below after season? 
          // Actually remove this bye for donor and assign to a week that has room keeping even:
          const target = byeSlots.find((w) => {
            const n = ids.filter((id) => byeWeek[id] === w).length;
            return w !== weekNo && (n === 2 || n === 0);
          });
          // Just force donor active this week by clearing — reassign bye to any week with 2 byes → 3 invalid.
          // Safest repair: swap donor with an active team that already has bye elsewhere — no.
          // Keep even: move TWO teams. For now pop one bye and one from another week of size 4 to a holding...
          byes.shift();
          const rebuilt = ids.filter((id) => byeWeek[id] === weekNo && id !== donor);
          // cancel donor bye — assign new bye week with current size 2 (→3). BAD.
          // Assign donor to same week as another single move from size-4 to size-2: size-4→3, size-2→3 still odd.
          // Move 2 from a 4-bye week to a 2-bye week: 4→2, 2→4. Even!
        }
      }
      const active2 = ids.filter((id) => byeWeek[id] !== weekNo);
      // Ensure even
      let act = active2.slice();
      if (act.length % 2) {
        // Pull a bye team into active (they lose bye this week — reassign later)
        const victim = ids.find((id) => byeWeek[id] === weekNo);
        if (victim) {
          // Move victim's bye to a week where adding keeps even and within 5-14
          const dest = byeSlots.find((w) => {
            if (w === weekNo) return false;
            const n = ids.filter((x) => byeWeek[x] === w).length;
            return n === 2; // 2→3 odd... 
          });
          // Swap byes with someone playing this week who can take this bye
          const swap = act.find((id) => {
            const theirBye = byeWeek[id];
            // after swap: weekNo byes unchanged count if we swap one-for-one
            return true;
          });
          if (swap && victim) {
            const old = byeWeek[swap];
            byeWeek[swap] = weekNo;
            byeWeek[victim] = old;
            act = ids.filter((id) => byeWeek[id] !== weekNo);
          }
        }
      }
      if (act.length % 2) {
        // Last resort: sit an arbitrary extra (will fail validator — better than hang)
        act = act.slice(0, act.length - 1);
      }
      const pairs = pairWeek(act, weekNo);
      if (!pairs) {
        // Emergency circle pairing
        const arr = act.slice();
        for (let i = 0; i < arr.length; i += 2) {
          if (!arr[i + 1]) break;
          let home = arr[i], away = arr[i + 1];
          if (homeTarget[away] - homeCount[away] > homeTarget[home] - homeCount[home]) {
            home = arr[i + 1]; away = arr[i];
          }
          schedule[wi].push({ home, away, played: false, hs: null, as: null });
          homeCount[home]++; bump(home, away);
        }
      } else {
        pairs.forEach((p) => {
          schedule[wi].push({ home: p.home, away: p.away, played: false, hs: null, as: null });
          homeCount[p.home]++; bump(p.home, p.away);
        });
      }
      schedule[wi].byes = ids.filter((id) => byeWeek[id] === weekNo);
    }

    // Home/away flip pass toward exact 8/9 targets
    function recountHomes() {
      ids.forEach((id) => { homeCount[id] = 0; });
      schedule.forEach((week) => week.forEach((g) => { homeCount[g.home]++; }));
    }
    for (let pass = 0; pass < 24; pass++) {
      recountHomes();
      let flipped = 0;
      schedule.forEach((week) => {
        week.forEach((g) => {
          const needH = homeTarget[g.home] - homeCount[g.home];
          const needA = homeTarget[g.away] - homeCount[g.away];
          // Flip when home is over target and away is under (or home over and away not over)
          if (needH < 0 && needA >= 0) {
            homeCount[g.home]--; homeCount[g.away]++;
            const t = g.home; g.home = g.away; g.away = t;
            flipped++;
          }
        });
      });
      if (!flipped) break;
    }
    // Force-fix any stragglers still outside 8–9 by flipping vs a complementary partner
    recountHomes();
    ids.forEach((id) => {
      let guard = 0;
      while ((homeCount[id] < 8 || homeCount[id] > 9) && guard++ < 40) {
        let flipped = false;
        for (const week of schedule) {
          for (const g of week) {
            if (g.home !== id && g.away !== id) continue;
            if (homeCount[id] > 9 && g.home === id) {
              // give away a home
              homeCount[g.home]--; homeCount[g.away]++;
              const t = g.home; g.home = g.away; g.away = t;
              flipped = true; break;
            }
            if (homeCount[id] < 8 && g.away === id) {
              // take a home
              homeCount[g.home]--; homeCount[g.away]++;
              const t = g.home; g.home = g.away; g.away = t;
              flipped = true; break;
            }
          }
          if (flipped) break;
        }
        if (!flipped) break;
      }
    });
    recountHomes();

    return schedule;
  }

  /** Validate schedule invariants. Returns {ok, errors[]}. */
  function validateSchedule(schedule, opts) {
    opts = opts || {};
    const errors = [];
    const ids = TEAMS.map((t) => t.id);
    if (!schedule || schedule.length !== SEASON_WEEKS) {
      errors.push("expected " + SEASON_WEEKS + " weeks, got " + (schedule ? schedule.length : 0));
      return { ok: false, errors };
    }
    const gamesByTeam = {}; const homes = {}; const byeOf = {};
    ids.forEach((id) => { gamesByTeam[id] = 0; homes[id] = 0; });
    schedule.forEach((week, wi) => {
      const weekNo = wi + 1;
      const playing = new Set();
      const byes = week.byes || [];
      if (byes.length % 2 !== 0) errors.push("odd bye count week " + weekNo);
      byes.forEach((id) => {
        if (byeOf[id] != null) errors.push(id + " has multiple byes");
        byeOf[id] = weekNo;
        if (weekNo < BYE_WEEK_MIN || weekNo > BYE_WEEK_MAX) errors.push(id + " bye outside 5-14 (week " + weekNo + ")");
      });
      (week || []).forEach((g) => {
        if (!g || !g.home || !g.away) return;
        if (g.home === g.away) errors.push("self-game " + g.home);
        if (playing.has(g.home) || playing.has(g.away)) errors.push("double-book week " + weekNo + " " + g.home + "/" + g.away);
        if (byes.indexOf(g.home) >= 0 || byes.indexOf(g.away) >= 0) errors.push("plays on bye week " + weekNo);
        playing.add(g.home); playing.add(g.away);
        gamesByTeam[g.home]++; gamesByTeam[g.away]++;
        homes[g.home]++;
      });
      ids.forEach((id) => {
        const onBye = byes.indexOf(id) >= 0;
        const plays = playing.has(id);
        if (onBye && plays) errors.push(id + " bye+play week " + weekNo);
        if (!onBye && !plays && opts.strictIdle !== false) errors.push(id + " idle without bye week " + weekNo);
      });
    });
    ids.forEach((id) => {
      if (gamesByTeam[id] !== GAMES_PER_TEAM) errors.push(id + " has " + gamesByTeam[id] + " games (want " + GAMES_PER_TEAM + ")");
      if (byeOf[id] == null) errors.push(id + " missing bye");
      if (!(homes[id] === 8 || homes[id] === 9)) errors.push(id + " has " + homes[id] + " home (want 8 or 9)");
    });
    return { ok: errors.length === 0, errors: errors.slice(0, 40), gamesByTeam, homes, byeOf };
  }

  function teamPower(teamId) {
    const roster = activeRosterForSim(teamId);
    if (!roster.length) return 28; // empty / undrafted clubs are helpless
    if (roster.length < 11) return 35 + roster.length;
    const sorted = roster.slice().sort((a, b) => playerEffectiveOvr(b) - playerEffectiveOvr(a));
    const top = sorted.slice(0, 22);
    let avg = top.reduce((s, p) => s + playerEffectiveOvr(p), 0) / top.length;
    const star = playerEffectiveOvr(top[0]);
    const dc = dynCoach(teamId);
    let bonus = 0;
    if (dc && window.AFACoaches && typeof AFACoaches.teamPowerBonus === "function") {
      bonus = AFACoaches.teamPowerBonus(dc, roster) || 0;
      if (typeof AFACoaches.schemeBonus === "function") {
        avg = top.reduce((s, p) => s + playerEffectiveOvr(p) * (AFACoaches.schemeBonus(dc, p) || 1), 0) / top.length;
      }
    } else {
      const coach = coachById(state.coachAssign[teamId]);
      bonus = coach ? (coach.ovr - 80) * 0.28 : 0;
    }
    const moraleNudge = (clubMorale(teamId) - 60) * 0.04;
    // Star is already inside the top-22 average. A small extra weight keeps a franchise player visible without double-counting him.
    return avg * 0.86 + star * 0.08 + bonus + moraleNudge;
  }

  function ensurePlayerSeasonStats(pid) {
    if (!state.playerStats) state.playerStats = {};
    if (!state.playerStats[pid]) {
      state.playerStats[pid] = {
        season: state.seasonYear || state.draftYear || 2026,
        passYds: 0, passTd: 0, passInt: 0, passAtt: 0, passCmp: 0,
        rushYds: 0, rushTd: 0, rushAtt: 0,
        rec: 0, recYds: 0, recTd: 0, targets: 0,
        tackles: 0, sacks: 0, int: 0, forcedFum: 0,
        games: 0, gamesStarted: 0
      };
    }
    return state.playerStats[pid];
  }

  function accrueSimStats(teamId, scored, allowed, isHome) {
    const lu = buildLineup(teamId, ui.formation || "11");
    const qb = (lu.offense.find((s) => s.slot === "QB") || {}).player;
    const rb = (lu.offense.find((s) => s.slot === "HB" || s.slot === "RB") || {}).player;
    const wrs = lu.offense.filter((s) => s.role === "WR" && s.player).map((s) => s.player);
    const tes = lu.offense.filter((s) => s.role === "TE" && s.player).map((s) => s.player);
    const passShare = 0.62 + (Math.random() - 0.5) * 0.08;
    const teamPass = Math.round((280 + (scored - 21) * 6 + (Math.random() - 0.5) * 60) * passShare / passShare);
    const teamRush = Math.round(110 + (scored - 21) * 2.5 + (Math.random() - 0.5) * 40);
    const passYds = Math.max(120, Math.min(520, Math.round(250 + (scored - allowed) * 4 + (Math.random() - 0.5) * 80)));
    const rushYds = Math.max(40, Math.min(260, teamRush));
    const passTd = Math.max(0, Math.min(5, Math.round(scored / 10) + (Math.random() > 0.7 ? 1 : 0) - (Math.random() > 0.85 ? 1 : 0)));
    const rushTd = Math.max(0, scored >= 24 ? 1 : 0) + (Math.random() > 0.75 && scored >= 28 ? 1 : 0);
    const ints = Math.random() < 0.35 ? 1 : (Math.random() < 0.08 ? 2 : 0);
    if (qb) {
      const st = ensurePlayerSeasonStats(qb.id);
      const att = 28 + Math.round(Math.random() * 12);
      const cmp = Math.round(att * (0.58 + Math.random() * 0.14));
      st.passAtt += att; st.passCmp += cmp; st.passYds += passYds; st.passTd += passTd; st.passInt += ints;
      st.games += 1; st.gamesStarted += 1;
    }
    if (rb) {
      const st = ensurePlayerSeasonStats(rb.id);
      const att = 12 + Math.round(Math.random() * 10);
      st.rushAtt += att; st.rushYds += Math.round(rushYds * 0.75); st.rushTd += rushTd;
      st.rec += Math.round(Math.random() * 4); st.recYds += Math.round(Math.random() * 35);
      st.games += 1; st.gamesStarted += 1;
    }
    const receivers = wrs.concat(tes);
    let yLeft = Math.round(passYds * 0.85);
    let tdLeft = passTd;
    receivers.forEach((pl, i) => {
      const st = ensurePlayerSeasonStats(pl.id);
      const share = i === 0 ? 0.38 : i === 1 ? 0.28 : i === 2 ? 0.2 : 0.14;
      const y = Math.round(yLeft * share * (0.85 + Math.random() * 0.3));
      const tds = tdLeft > 0 && Math.random() < 0.45 ? 1 : 0;
      if (tds) tdLeft -= 1;
      const rec = Math.max(1, Math.round(y / (11 + Math.random() * 5)));
      st.rec += rec; st.recYds += y; st.recTd += tds; st.targets += rec + Math.round(Math.random() * 2);
      st.games += 1; if (i < 3) st.gamesStarted += 1;
    });
    lu.defense.filter((s) => s.player).forEach((s) => {
      const st = ensurePlayerSeasonStats(s.player.id);
      st.tackles += Math.round(2 + Math.random() * 6);
      if (s.role === "DE" || s.role === "DT" || s.role === "LB") st.sacks += Math.random() < 0.18 ? 1 : 0;
      if (s.role === "CB" || s.role === "S") st.int += Math.random() < 0.08 ? 1 : 0;
      st.games += 1;
    });
  }

  function rollInjuriesForTeam(teamId, gameSeed) {
    const Inj = window.AFASystems && window.AFASystems.injuries;
    if (!Inj) return [];
    const roster = activeRosterForSim(teamId);
    const teamIR = ensureTeamIR(teamId);
    const events = Inj.rollTeamGame(roster, { seed: gameSeed + ":" + teamId, week: state.week });
    const kept = scaleInjuries(events || [], gameSeed + ":" + teamId);
    kept.forEach((ev) => {
      const p = playerById(ev.playerId || (ev.player && ev.player.id));
      if (!p) return;
      Inj.applyInjury(p, ev, teamIR);
    });
    return kept;
  }

  function scaleInjuries(events, seed) {
    const rate = leagueMath().injuryRate;
    if (!window.AFALeagueSettings || rate === 1) return events || [];
    const rng = rngFrom(hashStr("inj-rate:" + seed));
    return (events || []).filter(() => AFALeagueSettings.keepInjury(rate, rng()) || rate >= 1);
  }

  function legacySimGame(g) {
    const hp = teamPower(g.home);
    const ap = teamPower(g.away);
    let edge = 0, gd = null;
    try {
      ensureStadiums();
      if (window.AFAStadiums && state.stadiums && state.stadiums[g.home]) {
        const r = records(), hr = r[g.home] || { w: 0, l: 0, t: 0 };
        const gp = hr.w + hr.l + hr.t;
        const rival = teamById(g.home).division === teamById(g.away).division;
        gd = AFAStadiums.gameDay(state.stadiums[g.home], {
          winPct: gp ? (hr.w + hr.t / 2) / gp : 0.5, week: state.week, rival,
          stakes: Math.min(1, state.week / SEASON_WEEKS), margin: (hp - ap) * 0.4
        });
        edge = gd.homePoints || 0;
      }
    } catch (e) {}
    let h = Math.round(21 + (hp - ap) * 0.4 + edge / 2 + (Math.random() - 0.42) * 16);
    let a = Math.round(21 + (ap - hp) * 0.4 - edge / 2 + (Math.random() - 0.42) * 16);
    h = Math.max(3, Math.min(55, Math.round(h * 0.92 + 2)));
    a = Math.max(3, Math.min(55, Math.round(a * 0.92 + 2)));
    if (h === a) {
      const settle = window.AFAGameDay && AFAGameDay.settleTiedScore;
      const settled = settle ? settle(h, a, Math.random, hp - ap) : { home: h + 3, away: a, stayedTied: false };
      h = settled.home;
      a = settled.away;
      g.overtime = true;
    }
    g.hs = h; g.as = a; g.played = true;
    if (gd) {
      try {
        const pen = AFAStadiums.rollVisitorPenalties ? AFAStadiums.rollVisitorPenalties(gd.noise, 62) : {};
        g.stadium = { att: gd.attendance.attendance, cap: gd.attendance.capacity, db: gd.noise.db,
          visFalseStarts: pen.falseStarts, visDelays: pen.delays, rev: gd.revenue };
      } catch (e) {}
    }
    try {
      accrueSimStats(g.home, h, a, true);
      accrueSimStats(g.away, a, h, false);
      const seed = (state.seasonYear || 2026) + "-W" + state.week + "-" + g.home + "-" + g.away;
      g.injuries = [].concat(rollInjuriesForTeam(g.home, seed), rollInjuriesForTeam(g.away, seed));
      const Inj = window.AFASystems && window.AFASystems.injuries;
      if (Inj) { /* recovery advances when the league week turns, not in the injuring game */ }
    } catch (e) { console.warn("legacy sim accrue", e); }
    try {
      if (window.AFAStadiums && state.stadiums && state.stadiums[g.home]) {
        const r = records()[g.home] || { w: 0, l: 0, t: 0 };
        const gp = r.w + r.l + r.t;
        const res = AFAStadiums.recordHomeGame(state.stadiums[g.home], {
          won: h > a ? true : h < a ? false : null, margin: h - a,
          rival: teamById(g.home).division === teamById(g.away).division,
          playoff: !!(g.playoff), week: state.week, winPct: gp ? (r.w + r.t / 2) / gp : 0.5
        });
        g.stadium = Object.assign(g.stadium || {}, { att: res.attendance, fill: res.fill, loyalty: res.loyalty });
      }
    } catch (e) {}
  }

  // Winless teams get a small pride/resilience boost late in the year so a
  // bad season does not snowball into an unrealistic 0-17. This applies to
  // every team, not just the user, and never guarantees a win.
  function teamResilience(teamId, rec) {
    const r = (rec && rec[teamId]) || { w: 0, l: 0, t: 0 };
    const games = r.w + r.l + r.t;
    if (games < 5) return 0;
    if (r.w === 0) return Math.min(0.075, (games - 4) * 0.012);
    if (r.w === 1 && games >= 9) return Math.min(0.035, (games - 8) * 0.006);
    return 0;
  }

  function simGame(g, opts) {
    opts = opts || {};
    ensureStadiums();
    ensureDynasty();
    if (!window.AFAGameDay || typeof AFAGameDay.simulateGame !== "function") {
      return legacySimGame(g);
    }
    const homeSide = buildGameDaySide(g.home);
    const awaySide = buildGameDaySide(g.away);
    if (!homeSide.roster.length && !awaySide.roster.length) {
      g.hs = 0; g.as = 0; g.played = true; g.emptyRosters = true; return;
    }
    const rec = records();
    const hr = rec[g.home] || { w: 0, l: 0, t: 0 };
    const gp = hr.w + hr.l + hr.t;
    const isUserGame = !!(state.userTeamId && (g.home === state.userTeamId || g.away === state.userTeamId));
    const wantTimeline = opts.timeline != null ? opts.timeline : (isUserGame && ui.replayView !== "off");
    const isPlayoff = !!(g.playoff || opts.playoff);
    let result;
    try {
      result = AFAGameDay.simulateGame(homeSide, awaySide, {
        seed: hashStr([g.home, g.away, state.week, state.seasonYear || 0, g.round || "", opts.seedTag || ""].join(":")),
        week: state.week,
        stadiumState: state.stadiums && state.stadiums[g.home],
        rival: teamById(g.home).division === teamById(g.away).division,
        stakes: isPlayoff ? 0.85 : Math.min(1, state.week / SEASON_WEEKS),
        homeWinPct: gp ? (hr.w + hr.t / 2) / gp : 0.5,
        homeResilience: teamResilience(g.home, rec),
        awayResilience: teamResilience(g.away, rec),
        injuries: opts.injuries != null ? opts.injuries : true,
        timeline: wantTimeline && leagueMath().simSpeed < 2,
        playoff: isPlayoff,
        coachSide: state.userTeamId === g.home ? "home" : state.userTeamId === g.away ? "away" : null,
        fourthDefault: g.coachCalls && g.coachCalls.fourthDefault,
        patDefault: g.coachCalls && g.coachCalls.patDefault,
        timeoutBudget: g.coachCalls && g.coachCalls.timeouts ? Object.keys(g.coachCalls.timeouts).length : 0
      });
    } catch (e) {
      console.warn("AFAGameDay failed, legacy fallback", e);
      return legacySimGame(g);
    }
    applyGameResult(g, result, { injuries: opts.injuries, playoff: isPlayoff, timeline: wantTimeline, keepPbp: !!opts.keepPbp });
  }

  function applyGameResult(g, result, opts) {
    opts = opts || {};
    const isUserGame = !!(state.userTeamId && (g.home === state.userTeamId || g.away === state.userTeamId));
    const wantTimeline = opts.timeline != null ? opts.timeline : (isUserGame && ui.replayView !== "off");
    const isPlayoff = !!(g.playoff || opts.playoff);
    g.hs = result.score.home;
    g.as = result.score.away;
    g.played = true;
    g.live = false;
    g.pbp = result.plays;
    g.box = result.boxScore;
    g.attribution = result.attribution;
    g.timeline = result.timeline || (window.AFAGameDay && AFAGameDay.buildTimeline ? AFAGameDay.buildTimeline(result) : null);
    g.injuries = result.injuries;
    g.stadium = result.stadium;
    g.totals = result.totals;
    g.overtime = !!(result.totals && result.totals.overtime) || (result.plays || []).some((p) => p.period > 4 || p.quarter > 4);
    try { g.playLog = buildPlayLog(result, g); } catch (e) { g.playLog = null; }
    // Full play lists run ~2 MB a game. Keep one in memory (your latest game) so a
    // phone does not hold hundreds of MB after a few simulated weeks.
    if (isUserGame || wantTimeline || opts.keepPbp) {
      if (state.lastWatchedGame && state.lastWatchedGame !== g) { state.lastWatchedGame.pbp = null; }
      state.lastWatchedGame = g;
    } else {
      g.pbp = null;
    }

    g.statRows = window.AFAFranchise ? AFAFranchise.statRows([].concat(
      (result.playerStatLines && result.playerStatLines.home) || [],
      (result.playerStatLines && result.playerStatLines.away) || []
    ).map((row) => ({
      id: row.id || row.playerId,
      name: row.name,
      pos: row.pos,
      passYd: row.passYds || row.passYd || row.passing_yards || row.py,
      rushYd: row.rushYds || row.rushYd || row.rushing_yards || row.ry,
      recYd: row.recYds || row.recYd || row.receiving_yards || row.recy,
      passTd: row.passTd || row.passing_tds || row.ptd,
      rushTd: row.rushTd || row.rushing_tds,
      recTd: row.recTd || row.receiving_tds
    }))) : [];
    if (!isPlayoff) {
      foldStatLines(result.playerStatLines && result.playerStatLines.home);
      foldStatLines(result.playerStatLines && result.playerStatLines.away);
    }

    // Apply injuries via AFASystems (engine may already attach; re-apply safely)
    try {
      const Inj = window.AFASystems && window.AFASystems.injuries;
      if (Inj && opts.injuries !== false) {
        const scaled = scaleInjuries(result.injuries || [], (g.home || "") + ":" + (g.away || "") + ":" + state.week);
        g.injuries = scaled;
        scaled.forEach((ev) => {
          const tid = ev.team === "away" || ev.side === "away" ? g.away : g.home;
          const p = playerById(ev.playerId);
          if (p) Inj.applyInjury(p, ev, ensureTeamIR(tid));
        });
      }
    } catch (e) { console.warn("injury apply", e); }

    // Fan economy after home game
    try {
      if (window.AFAStadiums && state.stadiums && state.stadiums[g.home]) {
        const r2 = records()[g.home] || { w: 0, l: 0, t: 0 };
        const gp2 = r2.w + r2.l + r2.t;
        const res = AFAStadiums.recordHomeGame(state.stadiums[g.home], {
          won: g.hs > g.as ? true : g.hs < g.as ? false : null,
          margin: g.hs - g.as,
          rival: teamById(g.home).division === teamById(g.away).division,
          playoff: !!(g.playoff), week: state.week,
          winPct: gp2 ? (r2.w + r2.t / 2) / gp2 : 0.5
        });
        g.stadium = Object.assign(g.stadium || {}, { att: res.attendance, fill: res.fill, loyalty: res.loyalty });
      }
    } catch (e) {}

    try {
      if (window.AFABridge && window.AFABridge.hooks) window.AFABridge.hooks.run("onGameSim", { game: g, result });
    } catch (e) {}
    applyGameProgression(g);
    try {
      bumpMorale(g.home, g.hs > g.as ? 3 : g.hs < g.as ? -3 : 0);
      bumpMorale(g.away, g.as > g.hs ? 3 : g.as < g.hs ? -3 : 0);
      (g.injuries || []).forEach((ev) => {
        const tid = ev.team === "away" || ev.side === "away" ? g.away : g.home;
        bumpMorale(tid, -1);
      });
    } catch (e) { console.warn("morale", e); }
    noteFranchiseGame(g);
  }

  function applyGameProgression(g) {
    if (!window.AFAFranchise || !g) return;
    [g.home, g.away].forEach((tid) => {
      const won = (tid === g.home ? g.hs > g.as : g.as > g.hs);
      rosterOf(tid).forEach((p, index) => {
        // Healthy again: the temporary injury dip comes off in full.
        if (p.ovrPreInjury != null && !p.onIR && !(p.currentInjury && p.currentInjury.gamesRemaining > 0)) {
          p.ovr = p.ovrPreInjury;
          delete p.ovrPreInjury;
        }
        // About one week in four a player's rating is reviewed (seeded, reproducible).
        const every = window.AFALeagueSettings ? AFALeagueSettings.reviewEvery(leagueMath()) : 4;
        if (hashStr(p.id + ":" + state.seasonYear + ":" + state.week) % every !== 0) return;
        AFAFranchise.applyWeekly(p, {
          snaps: index < 22 ? 48 : 6,
          grade: Math.max(40, Math.min(99, (Number(p.ovr) || 70) + (won ? 6 : -4))),
          week: state.week
        });
        // Madden-style in-season progression: small moves only. Keep the overall
        // within 3 points of the season's Madden anchor.
        if (p.ovrBase != null && typeof p.ovr === "number") p.ovr = Math.max(p.ovrBase - 3, Math.min(p.ovrBase + 3, p.ovr));
      });
      const focus = state.trainingFocus && state.trainingFocus[tid];
      if (focus) {
        if (!state.trainingSeason) state.trainingSeason = {};
        const seasonKey = String(state.seasonYear || 2027);
        if (!state.trainingSeason[seasonKey]) state.trainingSeason[seasonKey] = {};
        const trainee = rosterOf(tid).find((p) => p.pos === focus && !p.onIR && !state.trainingSeason[seasonKey][p.id]);
        if (trainee && typeof trainee.ovr === "number") {
          state.trainingSeason[seasonKey][trainee.id] = true;
          const before = trainee.ovr;
          trainee.ovr = Math.min(99, trainee.ovr + 1);
          if (trainee.ovrBase != null) trainee.ovr = Math.max(trainee.ovrBase - 3, Math.min(trainee.ovrBase + 3, trainee.ovr));
          if (!trainee.progression) trainee.progression = [];
          trainee.progression.push({ week: state.week, before: before, after: trainee.ovr, delta: trainee.ovr - before, reason: "Simulated training focus", simulated: true });
        }
      }
    });
  }

  function progressionArrow(p) {
    const last = p && p.progression && p.progression[p.progression.length - 1];
    if (!last || !last.delta) return "";
    const mark = last.delta > 0 ? "↑" : "↓";
    return " <span class=\"prog-arrow\" title=\"" + last.reason + "\">" + mark + last.delta + "</span>";
  }

  function records() {
    const rec = {};
    TEAMS.forEach((t) => { rec[t.id] = { w: 0, l: 0, t: 0, pf: 0, pa: 0 }; });
    (state.schedule || []).forEach((week) => {
      (week || []).forEach((g) => {
        if (!g.played) return;
        rec[g.home].pf += g.hs; rec[g.home].pa += g.as;
        rec[g.away].pf += g.as; rec[g.away].pa += g.hs;
        if (g.hs > g.as) { rec[g.home].w++; rec[g.away].l++; }
        else if (g.as > g.hs) { rec[g.away].w++; rec[g.home].l++; }
        else { rec[g.home].t++; rec[g.away].t++; }
      });
    });
    return rec;
  }

  function endSeasonRecalibrate() {
    const G = window.AFAGrading;
    if (!G) return;
    try {
      const leagueLines = [];
      Object.keys(state.playerStats || {}).forEach((pid) => {
        const p = playerById(pid);
        const st = state.playerStats[pid];
        if (!p || !st) return;
        const line = G.deriveLine ? G.deriveLine(p, st) : Object.assign({ pos: p.pos, playerId: pid }, st);
        leagueLines.push(line);
      });
      if (leagueLines.length) {
        const norms = G.recalibrate(state.seasonYear || state.draftYear, leagueLines, {});
        state.gradingNorms = G.exportNorms ? G.exportNorms() : norms;
      }
      const pack = state.playerStats || {};
      allPlayersList().forEach((p) => {
        if (!pack[p.id]) return;
        const g = G.gradePlayer({ pos: p.pos, age: p.age, ovr: p.ovrBase != null ? p.ovrBase : p.ovr }, [pack[p.id]], { applyAge: true });
        p.grade = g;
        if (state.useStatGrades && g && g.confidence > 0.5) {
          // Grades are informational-first; tiny ovr nudge only so YoY PPG stays near 22
          const base = p.ovrBase != null ? p.ovrBase : p.ovr;
          p.ovr = Math.round(0.92 * base + 0.08 * g.overall);
          if (p.ovrBase == null) p.ovrBase = base;
          // Keep grade.overall near roster ovr so any legacy grade readers stay safe
          g.overall = Math.round(g.overall * 0.25 + p.ovr * 0.75);
          p.grade = g;
        }
      });
    } catch (e) { console.warn("endSeasonRecalibrate", e); }
    try {
      if (!state.playoffs || state.playoffs.year !== state.seasonYear) runPlayoffs();
      dynastyEndSeason();
      stadiumOffseason();
      clearLeagueInjuries();
      beginOffseasonRollover();
      // Soft chemistry mean-reversion so Y2+ scoring stays near target (continuity decays, units drift to 55)
      if (state.chemistry) {
        Object.keys(state.chemistry).forEach((tid) => {
          const c = state.chemistry[tid]; if (!c) return;
          ["ol","qbWr","secondary","frontSeven","specialTeams"].forEach((k) => {
            if (typeof c[k] === "number") c[k] = Math.round(c[k] * 0.7 + 55 * 0.3);
          });
          if (typeof c.continuity === "number") c.continuity = Math.round(c.continuity * 0.85 + 50 * 0.15);
        });
      }
      // Re-anchor ratings toward founding ovrBase so attrition doesn't crater PPG
      const seasonsIn = Math.max(1, (state.seasonYear || 2027) - 2026);
      const pull = [0.65, 0.45, 0.25, 0.10, 0][Math.min(4, seasonsIn - 1)];
      const band = 5 + Math.min(6, seasonsIn);
      allPlayersList().forEach((p) => {
        if (p.ovrBase != null && typeof p.ovr === "number") {
          p.ovr = Math.round(p.ovr * (1 - pull) + p.ovrBase * pull);
        }
        if (window.AFAFranchise) {
          const swing = AFAFranchise.offseasonChange(p);
          const before = p.ovr;
          p.ovr = Math.max(40, Math.min(99, p.ovr + swing.delta));
          if (!p.progression) p.progression = [];
          p.progression.push({ week: "offseason", before: before, after: p.ovr, delta: swing.delta, reason: swing.reason, simulated: true });
        }
        // Keep within a few points of the Madden baseline (research 8E): past ±3, pull
        // back half the gap; never more than ±5.
        if (p.maddenAnchor != null && typeof p.ovr === "number") {
          let gap = p.ovr - p.maddenAnchor;
          if (Math.abs(gap) > 3) gap = Math.round(gap / 2);
          gap = Math.max(-band, Math.min(band, gap));
          p.ovr = Math.max(40, Math.min(99, p.maddenAnchor + gap));
        }
        // The post-offseason overall is next season's anchor (Madden-style yearly update).
        if (typeof p.ovr === "number") p.ovrBase = p.ovr;
      });
      if (window.AFACultures) {
        if (!state.cultureDrift) state.cultureDrift = {};
        const recs = records();
        TEAMS.forEach((t) => {
          state.cultureDrift[t.id] = AFACultures.evolve(state.cultureDrift[t.id], recs[t.id], false);
        });
      }
      ensureCoachPool(true); // refresh FA coach board for next carousel
      if (window.AFABridge && window.AFABridge.hooks) window.AFABridge.hooks.run("onSeasonEnd", { state, year: state.seasonYear });
    } catch (e) { console.warn("season end modules", e); }
  }

  function shopCpuWeek() {
    if (!window.AFAFranchise || !state.userTeamId || !state.seasonStarted) return;
    const rec = records();
    const mine = rosterOf(state.userTeamId);
    if (!mine.length || !Array.isArray(state.tradeInbox)) state.tradeInbox = state.tradeInbox || [];
    TEAMS.forEach((t) => {
      if (t.id === state.userTeamId) return;
      const needs = ["QB", "WR", "CB", "OT"].filter((pos) => rosterOf(t.id).filter((p) => p.pos === pos).length < 2);
      const bias = window.AFACultures ? AFACultures.cpuBias(AFACultures.culture(t.id)) : { urgency: 0, spend: 0 };
      const offer = AFAFranchise.cpuOffer({
        id: t.id,
        week: state.week,
        wins: (rec[t.id] && rec[t.id].w) || 0,
        needs: needs,
        capRoom: (state.salaryCap || AFA_CAP) - teamCapHit(t.id),
        offseason: !!state.seasonDone
      });
      if (!offer || offer.urgency + bias.urgency < 2) return;
      if (bias.spend < 0 && offer.urgency < 3) return;
      const id = "shop-" + t.id + "-w" + state.week;
      if (state.tradeInbox.some((row) => row.id === id)) return;
      const needPos = needs[0];
      const want = mine.filter((p) => !needPos || p.pos === needPos).sort((a, b) => b.ovr - a.ovr)[0] || mine.slice().sort((a, b) => b.ovr - a.ovr)[0];
      if (!want) return;
      const sweetener = (state.ownedPicks || []).find((pk) => pk.ownerTeamId === t.id && pk.year !== 2029 && pk.round >= 2);
      state.tradeInbox.push({
        id: id,
        from: t.id,
        kind: sweetener ? "offer" : "interest",
        send: [],
        sendPicks: sweetener ? [sweetener.id] : [],
        want: [want.id],
        status: "pending",
        expiresWeek: (state.week || 1) + 2,
        reason: offer.reason,
        week: state.week,
        simulated: true
      });
    });
    runCpuCpuTrades();
    notePowerRanks();
  }

  function runCpuCpuTrades() {
    if (!window.AFAPhase5) return;
    const cpu = TEAMS.filter((t) => t.id !== state.userTeamId);
    if (cpu.length < 2) return;
    const i = hashStr("cpuA:" + state.week + ":" + (state.seasonYear || 2027)) % cpu.length;
    let j = hashStr("cpuB:" + state.week + ":" + (state.seasonYear || 2027)) % cpu.length;
    if (j === i) j = (j + 1) % cpu.length;
    const a = cpu[i], b = cpu[j];
    const needsOf = (tid) => ["QB", "WR", "CB", "OT"].filter((pos) => rosterOf(tid).filter((p) => p.pos === pos).length < 2);
    const deal = AFAPhase5.cpuCpuDeal({
      a: { id: a.id, name: displayName(a), roster: rosterOf(a.id), needs: needsOf(a.id) },
      b: { id: b.id, name: displayName(b), roster: rosterOf(b.id), needs: needsOf(b.id) }
    });
    if (!deal) return;
    if ((state.cpuLog || []).some((row) => row.week === state.week && row.from === deal.from && row.to === deal.to)) return;
    movePlayer(deal.from, deal.to, deal.send[0]);
    movePlayer(deal.to, deal.from, deal.receive[0]);
    if (!state.cpuLog) state.cpuLog = [];
    state.cpuLog.push({ week: state.week, from: deal.from, to: deal.to, text: deal.text, simulated: true });
    logTransaction("cpu-trade", deal.text);
  }

  function notePowerRanks() {
    if (!window.AFAPhase5) return;
    const ranks = AFAPhase5.powerRankings(TEAMS, teamPower, state.powerPrev || {});
    const next = {};
    ranks.forEach((row) => { next[row.id] = row.rank; });
    state.powerPrev = next;
    const top = ranks[0];
    if (top) {
      if (!state.recordBook) state.recordBook = [];
      state.recordBook.push({ text: "Week " + state.week + " simulated power leader: " + displayName(teamById(top.id)), simulated: true });
      state.recordBook = state.recordBook.slice(-24);
    }
  }

  function undoLastRosterMove() {
    const move = state.lastRosterMove;
    if (!move || !move.payload) { toast("Nothing to undo."); return; }
    const { teamId, pid, fa, roster } = move.payload;
    if (roster) state.rosters[teamId] = roster.slice();
    if (fa) state.fa = fa.slice();
    state.waivers = (state.waivers || []).filter((row) => row.pid !== pid);
    state.lastRosterMove = null;
    save();
    toast("Undid the last roster move.");
    renderHub();
  }

  function applyShareCode(raw) {
    if (!window.AFALeagueSettings) return;
    const parsed = AFALeagueSettings.parseShare(raw);
    if (!parsed) { toast("That share code could not be read."); return; }
    if (hasProgress() && !window.confirm("Open this share code? This replaces the current league.")) return;
    state = freshState();
    state.leagueSettings = AFALeagueSettings.applyPreset(state.leagueSettings, parsed.preset);
    state.leagueSettings.seed = parsed.seed;
    state.leagueSettings.challenge = parsed.challenge;
    state.pendingShare = parsed;
    save();
    toast("Share code loaded. Same seed, preset, and club.");
    if (parsed.teamId && teamById(parsed.teamId)) chooseSingle(parsed.teamId);
    else renderMode();
  }

  function skipToWeek1() {
    if (!window.confirm("Skip founding and auto-draft a simulated Week 1 from the real player pool?")) return;
    if (!state.userTeamId) { toast("Pick a club first."); return; }
    autoCoaches(true);
    lockCoaches();
    simDraftRemaining();
  }

  function simThrough(target) {
    const plan = window.AFAFranchise
      ? AFAFranchise.simTarget({ week: state.week, seasonDone: state.seasonDone, seasonWeeks: SEASON_WEEKS }, target)
      : { weeks: 0, label: "Sim is unavailable." };
    if (!plan.weeks) { toast(plan.label); return; }
    let guard = 0;
    while (!state.seasonDone && state.week <= plan.stopWeek && guard < 20) {
      const week = state.schedule[state.week - 1];
      if (!week) break;
      if (liveWatch) finishLiveWithStaff();
      week.forEach((g) => { if (!g.played) simGame(g); });
      if (state.week >= SEASON_WEEKS) {
        state.seasonDone = true;
        endSeasonRecalibrate();
        break;
      }
      state.week += 1;
      advanceInjuryWeek();
      guard += 1;
    }
    save();
    toast(plan.label + " Simulated results only.");
    shopCpuWeek();
    ui.hubTab = state.seasonDone ? "standings" : "slate";
    renderHub();
  }

  function advanceInjuryWeek() {
    const Inj = window.AFASystems && window.AFASystems.injuries;
    if (!Inj) return;
    TEAMS.forEach((t) => Inj.advanceWeek(rosterOf(t.id), ensureTeamIR(t.id), { week: state.week }));
  }

  function simWeek() {
    if (state.seasonDone) { toast("Regular season is over."); return; }
    const week = state.schedule[state.week - 1];
    if (!week) return;
    if (liveWatch) finishLiveWithStaff();
    week.forEach((g) => { if (!g.played) simGame(g); });
    if (state.week >= SEASON_WEEKS) {
      state.seasonDone = true;
      endSeasonRecalibrate();
      toast("Regular season complete. Grades recalibrated from season stats.");
    } else {
      state.week += 1;
      advanceInjuryWeek();
      toast("Week " + (state.week - 1) + " is final.");
    }
    try { noteWeekStorylines(); } catch (e) { console.warn("storylines", e); }
    save();
    shopCpuWeek();
    ui.slateWeek = state.week;
    ui.hubTab = "slate";
    renderHub();
  }

  /** Yielding rest-of-season sim so the UI stays responsive. */
  function simRestOfSeason(opts) {
    opts = opts || {};
    if (state.seasonDone) { toast("Regular season is over."); return Promise.resolve(); }
    const chunk = opts.chunk || 2;
    return new Promise((resolve) => {
      function step() {
        let n = 0;
        while (!state.seasonDone && n < chunk) {
          const week = state.schedule[state.week - 1];
          if (!week) { state.seasonDone = true; break; }
          if (liveWatch) finishLiveWithStaff();
          week.forEach((g) => { if (!g.played) simGame(g); });
          if (state.week >= SEASON_WEEKS) {
            state.seasonDone = true;
            endSeasonRecalibrate();
          } else { state.week += 1; advanceInjuryWeek(); }
          n++;
        }
        save();
        if (opts.onProgress) opts.onProgress(state.week, state.seasonDone);
        if (state.seasonDone) {
          toast("Season sim complete.");
          if (opts.render !== false) { ui.hubTab = "standings"; renderHub(); }
          resolve();
        } else {
          setTimeout(step, 0);
        }
      }
      step();
    });
  }

  /* ---------- HUB ---------- */
  function viewTeamId() {
    return ui.viewTeamId || state.userTeamId || TEAMS[0].id;
  }

  function renderHub() {
    if (window._gdReplay) { try { window._gdReplay.destroy(); } catch (e) {} window._gdReplay = null; }
    // Old saves may already be on hub while the founding draft era is still open
    if (draftInProgress()) {
      toast("Draft still open.");
      goDraftRoom();
      return;
    }
    state.phase = "hub";
    save();
    showScreen("hub");
    clearInterval(clockTimer);
    syncHubDraftTab();

    const vt = teamById(viewTeamId());
    syncTeamTheme();
    bindTeamPeek();
    $("hub-team-select").innerHTML = TEAMS.map((t) =>
      `<option value="${t.id}" ${t.id === vt.id ? "selected" : ""}>${displayName(t)}</option>`
    ).join("");
    $("hub-team-logo").innerHTML = logoImg(vt);
    const hc = coachById(state.coachAssign[vt.id]);
    $("hub-team-logo").setAttribute("data-peek-team", vt.id);
    $("hub-team-meta").innerHTML = `<strong data-peek-team="${vt.id}">${displayName(vt)}</strong><div class="city">${clubRecordLabel(vt.id)} · ${vt.conference} · ${vt.division}${hc ? " · HC " + hc.name : ""}${state.dynasty && state.dynasty.coaches && state.dynasty.coaches[vt.id] ? " · " + state.dynasty.coaches[vt.id].offScheme + " / " + state.dynasty.coaches[vt.id].defScheme : ""}${state.sleeperImport && vt.id === state.userTeamId ? ` · <span class="import-badge">${state.sleeperImport.league} import</span>` : ""}</div>`;

    $("hub-week-chip").textContent = state.collegeDraft ? (state.collegeDraft.year + " College Scouting") : ((state.seasonDone ? "Season final" : "Week " + state.week) + " · " + clubRecordLabel(vt.id));
    document.querySelectorAll("#hub-nav [data-tab]").forEach((b) => {
      b.classList.toggle("on", b.getAttribute("data-tab") === ui.hubTab);
    });
    if (window.AFAHubMenu) { try { AFAHubMenu.sync(ui.hubTab); } catch (e) {} }
    if (!GAMEDAY_TABS.includes(ui.hubTab)) stopLivePlayback();

    const body = $("hub-body");
    if (body) body.scrollTop = 0;
    window.scrollTo(0, 0);
    if (ui.hubTab === "home") body.innerHTML = renderLeagueHomeHTML(vt);
    else if (ui.hubTab === "culture") body.innerHTML = renderCultureHTML(vt);
    else if (ui.hubTab === "standings") body.innerHTML = renderStandingsHTML();
    else if (ui.hubTab === "slate") body.innerHTML = renderSlateHTML();
    else if (ui.hubTab === "roster") body.innerHTML = renderRosterHTML(vt);
    else if (ui.hubTab === "players") {
      body.innerHTML = '<div id="players-tab" style="height:75vh"><p class="help">Loading player careers…</p></div>';
      const playersMount = document.getElementById("players-tab");
      const canUpdatePlayersView = () => ui.hubTab === "players" && body === $("hub-body") && playersMount && playersMount.isConnected && body.contains(playersMount);
      const mountPlayers = () => {
        if (!canUpdatePlayersView()) return;
        if (window.AFAPlayersTab) {
          try { AFAPlayersTab.mount("players-tab", state); } catch (e) { console.warn("players tab", e); }
        } else playersMount.innerHTML = '<p class="help">Players aren\'t available right now.</p>';
      };
      if (window.AFALazy && AFALazy.careers) AFALazy.careers().then((ok) => {
        if (!canUpdatePlayersView()) return;
        if (ok) mountPlayers();
        else playersMount.innerHTML = '<p class="help">Player careers stayed unloaded.</p>';
      }).catch(() => mountPlayers());
      else mountPlayers();
    }
    else if (ui.hubTab === "lineup") body.innerHTML = renderHubLineupHTML(vt);
    else if (ui.hubTab === "trades") body.innerHTML = renderTradesHTML();
    else if (ui.hubTab === "signings") body.innerHTML = renderSigningsHTML(vt);
    else if (ui.hubTab === "stadium") body.innerHTML = renderStadiumHTML(vt);
    else if (ui.hubTab === "dynasty") body.innerHTML = renderDynastyHTML(vt);
    else if (ui.hubTab === "gameday" || ui.hubTab === "sim" || ui.hubTab === "gameplan") body.innerHTML = renderGameDayHTML(vt, ui.hubTab);
    else if (ui.hubTab === "college") body.innerHTML = state.udfa ? renderUdfaHTML() : renderCollegeDraftHTML();
    else if (ui.hubTab === "club") body.innerHTML = renderClubPageHTML(vt);
    else if (ui.hubTab === "injuries") body.innerHTML = renderInjuryReportHTML(vt);
    else if (ui.hubTab === "leaders") body.innerHTML = renderLeadersHTML();
    else if (ui.hubTab === "history") body.innerHTML = renderHistoryHTML();
    else if (ui.hubTab === "playoffs") body.innerHTML = renderPlayoffPageHTML();
    else if (ui.hubTab === "develop") body.innerHTML = renderDevelopmentHTML(vt);
    else if (ui.hubTab === "morale") body.innerHTML = renderMoraleHTML(vt);
    else if (ui.hubTab === "contracts") body.innerHTML = renderContractsHTML(vt);
    else if (ui.hubTab === "draftboard") body.innerHTML = renderDraftBoardHTML(vt);
    else if (ui.hubTab === "offseason") body.innerHTML = renderOffseasonHTML();
    else if (ui.hubTab === "gameplan") body.innerHTML = gameplanHTML(vt);
    else if (ui.hubTab === "roles") body.innerHTML = rolesHTML(vt);
    else if (ui.hubTab === "branding") body.innerHTML = renderBrandingHTML(vt);
    else if (ui.hubTab === "guide") body.innerHTML = guideHTML();
    else body.innerHTML = renderLeagueHomeHTML(vt);

    bindHubEvents();
    if (ui.hubTab === "branding") bindBrandingEvents(vt);
    bindScoutHover(body);
    try { updateClubBar(); } catch (e) {}
  }


  function nextGameFor(teamId) {
    if (!state.schedule || !state.schedule.length) return null;
    const start = Math.max(0, (state.week || 1) - 1);
    for (let w = start; w < state.schedule.length; w++) {
      const hit = (state.schedule[w] || []).find((g) => !g.played && (g.home === teamId || g.away === teamId));
      if (hit) return { week: w + 1, game: hit };
    }
    return null;
  }


  const POS_BAR_COLORS = {
    QB:"#7c5cff", RB:"#ff7a59", WR:"#5cb0ff", TE:"#3dd68c", OT:"#e0b145", OG:"#d4a017", C:"#c4a574",
    DE:"#ff4b3a", DT:"#ef6b6b", LB:"#ff9f43", CB:"#5ce1e6", S:"#7dffb0", K:"#b388ff", P:"#9eb0c8"
  };

  function teamPosStrength(teamId) {
    const roster = rosterOf(teamId);
    const by = {};
    roster.forEach((p) => {
      if (!by[p.pos]) by[p.pos] = [];
      by[p.pos].push(p.ovr);
    });
    return POSITIONS.map((pos) => {
      const arr = (by[pos] || []).slice().sort((a, b) => b - a);
      const top = arr.slice(0, Math.min(3, arr.length));
      const avg = top.length ? Math.round(top.reduce((s, n) => s + n, 0) / top.length) : 0;
      return { pos, avg, count: arr.length, best: arr[0] || 0 };
    });
  }

  function svgPosBars(teamId, opts) {
    const data = teamPosStrength(teamId);
    const w = (opts && opts.width) || 420;
    const rowH = 18;
    const h = data.length * rowH + 8;
    const labelW = 28;
    const maxBar = w - labelW - 36;
    const rows = data.map((d, i) => {
      const y = 4 + i * rowH;
      const bw = Math.round((d.avg / 99) * maxBar);
      const color = POS_BAR_COLORS[d.pos] || "#5cb0ff";
      return `<g>
        <text x="0" y="${y + 12}" fill="#9eb0c8" font-size="10" font-family="IBM Plex Mono,monospace">${d.pos}</text>
        <rect x="${labelW}" y="${y + 3}" width="${maxBar}" height="11" rx="3" fill="rgba(255,255,255,0.06)"/>
        <rect x="${labelW}" y="${y + 3}" width="${bw}" height="11" rx="3" fill="${color}"/>
        <text x="${labelW + maxBar + 4}" y="${y + 12}" fill="#e8eef6" font-size="10" font-family="IBM Plex Mono,monospace">${d.avg || "—"}</text>
      </g>`;
    }).join("");
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Positional strength">${rows}</svg>`;
  }

  function draftPosBreakdown(teamId) {
    const counts = posCounts(teamId);
    const entries = POSITIONS.map((pos) => ({ pos, n: counts[pos] || 0 })).filter((e) => e.n > 0);
    const total = entries.reduce((s, e) => s + e.n, 0) || 1;
    const w = 360, h = 120, pad = 8;
    let x = pad;
    const segs = entries.map((e) => {
      const bw = Math.max(2, Math.round((e.n / total) * (w - pad * 2)));
      const color = POS_BAR_COLORS[e.pos] || "#5cb0ff";
      const showLabel = bw >= 18;
      const showCount = bw >= 12;
      const g = `<rect x="${x}" y="28" width="${bw}" height="28" fill="${color}"/>
        ${showLabel ? `<text x="${x + bw / 2}" y="22" text-anchor="middle" fill="#c5d0e0" font-size="9">${e.pos}</text>` : ""}
        ${showCount ? `<text x="${x + bw / 2}" y="48" text-anchor="middle" fill="#0b1018" font-size="10" font-weight="700">${e.n}</text>` : ""}`;
      x += bw;
      return g;
    }).join("");
    const roster = rosterOf(teamId);
    const avg = roster.length ? Math.round(roster.reduce((s, p) => s + p.ovr, 0) / roster.length) : 0;
    const grade = avg >= 88 ? "A" : avg >= 84 ? "B+" : avg >= 80 ? "B" : avg >= 76 ? "C+" : avg >= 72 ? "C" : "D";
    return `<div class="draft-team-summary">
      <div class="dts-meta"><strong>Your draft haul</strong> · Avg ${avg} OVR · Grade <span class="grade-pill grade-${grade[0]}">${grade}</span> · ${roster.length} players</div>
      <svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Picks by position">${segs}
        <text x="${pad}" y="${h - 12}" fill="#8b9bb0" font-size="10">Picks by position</text>
      </svg>
      <div class="help" style="margin-top:6px;font-size:11px">${entries.map((e) => e.pos + " " + e.n).join(" · ")}</div>
    </div>`;
  }

  function seasonTrendSVG(teamId) {
    const rec = records()[teamId] || { w: 0, l: 0, t: 0, pf: 0, pa: 0 };
    const games = [];
    function pushGame(g, weekNum) {
      if (!g || !g.played) return;
      if (g.home !== teamId && g.away !== teamId) return;
      const mine = g.home === teamId ? (g.hs ?? g.homeScore) : (g.as ?? g.awayScore);
      const theirs = g.home === teamId ? (g.as ?? g.awayScore) : (g.hs ?? g.homeScore);
      if (mine == null || theirs == null || Number.isNaN(Number(mine)) || Number.isNaN(Number(theirs))) return;
      games.push({ week: weekNum, pf: Number(mine), pa: Number(theirs), win: mine > theirs, tie: mine === theirs });
    }
    (state.schedule || []).forEach((week, wi) => {
      (week || []).forEach((g) => pushGame(g, wi + 1));
    });
    if (!games.length && Array.isArray(state.lastSeasonGames)) {
      state.lastSeasonGames.forEach((g) => pushGame(g, g.week || 0));
    }
    if (!games.length) {
      return `<p class="help">No games played yet — sim a week to unlock the W-L / scoring trend.</p>`;
    }
    const w = 420, h = 110, padL = 28, padR = 8, padT = 12, padB = 22;
    const maxPts = Math.max(30, ...games.map((g) => Math.max(g.pf, g.pa)));
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const step = games.length > 1 ? plotW / (games.length - 1) : plotW;
    function yScale(v) {
      const n = Number(v);
      if (!Number.isFinite(n) || !maxPts) return padT + plotH;
      return padT + plotH - (n / maxPts) * plotH;
    }
    const pfLine = games.map((g, i) => `${i === 0 ? "M" : "L"}${padL + i * step},${yScale(g.pf)}`).join(" ");
    const paLine = games.map((g, i) => `${i === 0 ? "M" : "L"}${padL + i * step},${yScale(g.pa)}`).join(" ");
    const dots = games.map((g, i) => {
      const x = padL + i * step;
      const color = g.tie ? "#e0b145" : g.win ? "#3dd68c" : "#ef6b6b";
      return `<circle cx="${x}" cy="${yScale(g.pf)}" r="3.5" fill="${color}"/>`;
    }).join("");
    return `<div class="trend-meta">${rec.w}-${rec.l}${rec.t ? "-" + rec.t : ""} · PF ${rec.pf} · PA ${rec.pa} · Diff ${rec.pf - rec.pa >= 0 ? "+" : ""}${rec.pf - rec.pa}</div>
      <svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Season scoring trend">
        <path d="${paLine}" fill="none" stroke="#ef6b6b" stroke-width="2" stroke-dasharray="4 3" opacity="0.85"/>
        <path d="${pfLine}" fill="none" stroke="#5cb0ff" stroke-width="2.5"/>
        ${dots}
        <text x="${padL}" y="${h - 6}" fill="#8b9bb0" font-size="9">PF solid · PA dashed · dots = result</text>
      </svg>`;
  }

  function cultureHomeLine(team) {
    const club = window.AFACultures && AFACultures.culture(team.id);
    if (!club) return "";
    const target = AFACultures.approvalTarget(club);
    return "This club's owner is " + club.owner.toLowerCase() + " and wants the meter near " + target + ". " + club.tagline;
  }

  function cultureTradeNote(team) {
    const club = window.AFACultures && AFACultures.culture(team && team.id);
    if (!club) return "";
    return " Culture: " + club.archetype + ", " + club.philosophy.toLowerCase() + ". " + club.tagline;
  }

  function cultureFitLine(player) {
    if (!window.AFACultures || !player) return "";
    const club = AFACultures.culture(viewTeamId());
    const trait = AFACultures.simulatedTrait(player.id);
    const fit = AFACultures.cultureFit(trait, club);
    return `<p class="help">Simulated trait: ${trait}. ${fit.note || ""}</p>`;
  }

  function teamIdForPlayer(pid) {
    const ids = Object.keys(state.rosters || {});
    for (let i = 0; i < ids.length; i++) if ((state.rosters[ids[i]] || []).indexOf(pid) >= 0) return ids[i];
    return null;
  }

  function seasonStatRows() {
    return Object.keys(state.playerStats || {}).map((pid) => {
      const p = playerById(pid);
      const st = state.playerStats[pid] || {};
      const tid = teamIdForPlayer(pid);
      return {
        id: pid,
        name: p ? p.name : pid,
        pos: p ? p.pos : "",
        age: p ? p.age : null,
        team: tid,
        passYds: st.passYds || 0,
        passTd: st.passTd || 0,
        rushYds: st.rushYds || 0,
        rushTd: st.rushTd || 0,
        recYds: st.recYds || 0,
        recTd: st.recTd || 0,
        sacks: st.sacks || 0,
        ints: st.int || 0
      };
    });
  }

  function topStat(rows, key, n) {
    return rows.slice().sort((a, b) => (b[key] || 0) - (a[key] || 0)).filter((r) => (r[key] || 0) > 0).slice(0, n || 5);
  }

  function leaderTable(title, rows, key, label) {
    const body = rows.length ? rows.map((r, i) => {
      const club = r.team && teamById(r.team);
      return `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.pos)}</td><td data-peek-team="${r.team || ""}">${club ? esc(club.abbr) : "—"}</td><td>${r[key]}</td></tr>`;
    }).join("") : `<tr><td colspan="5">No simulated ${label} yet.</td></tr>`;
    return `<section class="panel"><div class="panel-h"><strong>${title}</strong><span class="help">Simulated</span></div><div class="panel-b"><table class="player-table"><thead><tr><th>#</th><th>Player</th><th>Pos</th><th>Team</th><th>${label}</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
  }

  function awardPicks(rows) {
    const scored = rows.map((r) => Object.assign({}, r, {
      score: (r.passYds || 0) + (r.rushYds || 0) * 1.2 + (r.recYds || 0) + (r.passTd || 0) * 20 + (r.rushTd || 0) * 18 + (r.recTd || 0) * 18 + (r.sacks || 0) * 25 + (r.ints || 0) * 20
    })).sort((a, b) => b.score - a.score);
    const mvp = scored[0] || null;
    const roy = scored.find((r) => r.age != null && r.age <= 23) || null;
    const groups = [
      ["QB", (r) => r.pos === "QB"],
      ["RB", (r) => r.pos === "RB"],
      ["WR", (r) => r.pos === "WR"],
      ["TE", (r) => r.pos === "TE"],
      ["Defense", (r) => ["DE", "DT", "LB", "CB", "S"].indexOf(r.pos) >= 0]
    ];
    const all = groups.map(([label, pred]) => ({ label, player: scored.find(pred) || null }));
    return { mvp, roy, all };
  }

  function allTimeRecord(teamId) {
    let w = 0, l = 0, t = 0;
    (state.seasonHistory || []).forEach((row) => {
      if (row && row.year === state.seasonYear) return;
      const rec = row && row.records && row.records[teamId];
      if (!rec) return;
      w += rec.w || 0; l += rec.l || 0; t += rec.t || 0;
    });
    const cur = records()[teamId] || { w: 0, l: 0, t: 0 };
    return { w: w + cur.w, l: l + cur.l, t: t + cur.t };
  }

  function renderClubPageHTML(team) {
    const rec = records()[team.id] || { w: 0, l: 0, t: 0, pf: 0, pa: 0 };
    const all = allTimeRecord(team.id);
    const stad = state.stadiums && state.stadiums[team.id];
    const data = window.AFAStadiumData && (AFAStadiumData.teams || []).find((row) => row.id === team.id);
    const cap = (stad && (stad.capacity || stad.cap)) || (data && data.baseCapacity) || "—";
    const keys = keyPlayersFor(team.id);
    return `<article class="club-page" style="--club:${team.primary};--club2:${team.secondary}">
      <header class="club-hero" style="background:linear-gradient(135deg, ${team.primary}, ${team.secondary})">
        ${logoImg(team, "lg")}
        <div><p class="eyebrow">${esc(team.city)}</p><h2>${esc(displayName(team))}</h2>
        <p>${esc(team.conference)} · ${esc(team.division)} · ${clubRecordLabel(team.id)}</p></div>
      </header>
      <div class="culture-grid">
        <div><span>This season</span><b>${rec.w}-${rec.l}${rec.t ? "-" + rec.t : ""}</b></div>
        <div><span>All-time AFA</span><b>${all.w}-${all.l}${all.t ? "-" + all.t : ""}</b></div>
        <div><span>Points</span><b>${rec.pf} scored · ${rec.pa} allowed</b></div>
        <div><span>Stadium</span><b>${esc(team.city)} · ${cap} seats</b></div>
      </div>
      <p class="help">City colors, stadium size, and records are for this simulated AFA club. Seat counts come from the league stadium file.</p>
      <h3>Key players</h3>
      <ol>${keys.map((p) => `<li>${esc(p.name)} · ${esc(p.pos)} · ${p.ovr}</li>`).join("")}</ol>
    </article>`;
  }

  function renderInjuryReportHTML(team) {
    const rows = [];
    TEAMS.forEach((club) => {
      rosterOf(club.id).forEach((p) => {
        const inj = p.currentInjury;
        if (!inj && !p.onIR) return;
        rows.push({ club, p, inj });
      });
    });
    const mine = rows.filter((r) => r.club.id === team.id);
    const ir = rows.filter((r) => r.p.onIR);
    const line = (r) => {
      const left = r.inj && r.inj.gamesRemaining != null ? r.inj.gamesRemaining : "—";
      const raw = (r.inj && (r.inj.name || r.inj.type || r.inj.label)) || "Injury";
      const what = String(raw).replace(/_/g, " ");
      return `<tr><td data-peek-team="${r.club.id}">${esc(r.club.abbr)}</td><td>${esc(r.p.name)}</td><td>${esc(r.p.pos)}</td><td>${esc(String(what))}</td><td>${left} wk</td><td>${r.p.onIR ? "IR" : "Out"}</td></tr>`;
    };
    return `<div class="injury-page">
      <p class="help">Simulated AFA injury report. Return timelines are weeks remaining in this save, not real NFL injury news.</p>
      <section class="panel"><div class="panel-h"><strong>${esc(displayName(team))} report</strong><span class="help">Simulated</span></div>
        <div class="panel-b"><table class="player-table"><thead><tr><th>Team</th><th>Player</th><th>Pos</th><th>Injury</th><th>Return</th><th>Status</th></tr></thead>
        <tbody>${mine.map(line).join("") || `<tr><td colspan="6">No current injuries on this club.</td></tr>`}</tbody></table></div></section>
      <section class="panel"><div class="panel-h"><strong>League injured reserve</strong><span class="help">Simulated</span></div>
        <div class="panel-b"><table class="player-table"><thead><tr><th>Team</th><th>Player</th><th>Pos</th><th>Injury</th><th>Return</th><th>Status</th></tr></thead>
        <tbody>${ir.map(line).join("") || `<tr><td colspan="6">No players are on injured reserve.</td></tr>`}</tbody></table></div></section>
    </div>`;
  }

  function renderLeadersHTML() {
    const rows = seasonStatRows();
    const awards = awardPicks(rows);
    const awardLine = (label, p) => `<li><b>${label}</b> · ${p ? esc(p.name) + " · " + esc(p.pos) : "Not awarded yet"}</li>`;
    return `<div class="leaders-page">
      <p class="help">Leaders and awards use simulated AFA season stats from this save. They are not NFL totals.</p>
      <section class="panel"><div class="panel-h"><strong>Awards</strong><span class="help">Simulated</span></div><div class="panel-b"><ul>
        ${awardLine("MVP", awards.mvp)}
        ${awardLine("Rookie of the Year", awards.roy)}
        ${awards.all.map((row) => awardLine("All-AFA " + row.label, row.player)).join("")}
      </ul><p class="help">Rookie of the Year uses players age 23 or younger in this save, because the roster file does not store a real rookie year.</p></div></section>
      ${leaderTable("Passing yards", topStat(rows, "passYds"), "passYds", "Pass yds")}
      ${leaderTable("Rushing yards", topStat(rows, "rushYds"), "rushYds", "Rush yds")}
      ${leaderTable("Receiving yards", topStat(rows, "recYds"), "recYds", "Rec yds")}
      ${leaderTable("Passing touchdowns", topStat(rows, "passTd"), "passTd", "Pass TD")}
      <section class="panel"><div class="panel-h"><strong>Record book</strong><span class="help">Simulated</span></div><div class="panel-b">
        <p>Best current mark: ${awards.mvp ? esc(awards.mvp.name) + " leads the simulated production board." : "Play a week to open the record book."}</p>
        ${(state.seasonHistory || []).map((row) => `<p>${row.year}: ${(row.leaders && row.leaders[0]) ? esc(row.leaders[0].name) : "—"} led the archived simulated yardage list.</p>`).join("")}
      </div></section>
    </div>`;
  }

  function renderHistoryHTML() {
    const rows = (state.seasonHistory || []).slice().reverse();
    if (!rows.length) return `<p class="help">No archived seasons yet. Finish a season to store the champion, standings, and leaders. Simulated AFA history.</p>`;
    return rows.map((row) => {
      const champ = row.champion && teamById(row.champion);
      const recs = row.records || {};
      const ordered = TEAMS.slice().sort((a, b) => ((recs[b.id] && recs[b.id].w) || 0) - ((recs[a.id] && recs[a.id].w) || 0)).slice(0, 8);
      return `<section class="panel"><div class="panel-h"><strong>${row.year} season</strong><span class="help">Simulated</span></div><div class="panel-b">
        <p>Champion: ${champ ? esc(displayName(champ)) : "—"}</p>
        <p>Standings leaders: ${ordered.map((t) => esc(t.abbr) + " " + ((recs[t.id] && recs[t.id].w) || 0) + "-" + ((recs[t.id] && recs[t.id].l) || 0)).join(" · ")}</p>
        <p>Stat leaders: ${(row.leaders || []).slice(0, 5).map((p) => esc(p.name)).join(", ") || "—"}</p>
      </div></section>`;
    }).join("");
  }

  function renderPlayoffPageHTML() {
    const po = state.playoffs;
    if (!po || po.year !== state.seasonYear) {
      return `<p class="help">The playoff bracket opens after the simulated regular season. No bracket is stored for ${state.seasonYear} yet.</p>`;
    }
    const gLine = (g) => {
      if (!g) return "";
      const h = teamById(g.home), a = teamById(g.away);
      return `<div class="bracket-game"><span>${a ? esc(a.abbr) : "?"} ${g.as != null ? g.as : ""}</span><span>${h ? esc(h.abbr) : "?"} ${g.hs != null ? g.hs : ""}</span><b>${g.winner && teamById(g.winner) ? esc(teamById(g.winner).abbr) : "—"}</b></div>`;
    };
    const champ = po.championship && po.championship.winner && teamById(po.championship.winner);
    const trophy = champ ? `<section class="trophy-moment"><p class="eyebrow">Simulated AFA champion</p><h2>${esc(displayName(champ))}</h2><p>The ${state.seasonYear} title is decided. This trophy moment is simulated franchise history.</p></section>` : "";
    return `${trophy}<div class="bracket-grid">${["Eastern", "Western"].map((conf) => {
      const c = po.conferences[conf] || {};
      return `<section class="panel"><div class="panel-h"><strong>${conf}</strong></div><div class="panel-b">
        <p class="help">Wild card</p>${(c.wildcard || []).map(gLine).join("")}
        <p class="help">Divisional</p>${(c.divisional || []).map(gLine).join("")}
        <p class="help">Conference</p>${gLine(c.conference)}
      </div></section>`;
    }).join("")}<section class="panel"><div class="panel-h"><strong>AFA Championship</strong></div><div class="panel-b">${gLine(po.championship)}</div></section></div>`;
  }

  function noteWeekStorylines() {
    const playedWeek = state.seasonDone ? SEASON_WEEKS : Math.max(1, (Number(state.week) || 1) - 1);
    const week = (state.schedule && state.schedule[playedWeek - 1]) || [];
    state.leagueNews = state.leagueNews || [];
    week.forEach((g) => {
      if (!g || !g.played) return;
      const home = teamById(g.home), away = teamById(g.away);
      if (!home || !away) return;
      const margin = Math.abs((g.hs || 0) - (g.as || 0));
      if (margin >= 17) {
        const winner = g.hs > g.as ? home : away;
        state.leagueNews.unshift({ tag: "Simulated AFA", text: displayName(winner) + " won by " + margin + " in a simulated AFA game." });
      }
      (g.injuries || []).slice(0, 1).forEach((inj) => {
        const p = playerById(inj.playerId || inj.id);
        if (p) state.leagueNews.unshift({ tag: "Simulated AFA", text: p.name + " left a simulated AFA game hurt" + (inj.gamesOut ? " and is expected to miss " + inj.gamesOut + " weeks" : "") + "." });
      });
    });
    state.leagueNews = state.leagueNews.slice(0, 40);
  }

  function ageCurveHTML() {
    if (!window.AFAFranchise || !AFAFranchise.ageCurve) return "";
    const rows = ["QB", "RB", "WR", "TE", "OT", "DE", "CB", "LB"].map((pos) => {
      const young = AFAFranchise.ageCurve(23, pos);
      const prime = AFAFranchise.ageCurve(28, pos);
      const old = AFAFranchise.ageCurve(33, pos);
      return `<tr><td>${pos}</td><td>${young > 0 ? "+" : ""}${young}</td><td>${prime > 0 ? "+" : ""}${prime}</td><td>${old > 0 ? "+" : ""}${old}</td></tr>`;
    }).join("");
    return `<section class="panel"><div class="panel-h"><strong>Age curves</strong><span class="help">Simulated</span></div>
      <div class="panel-b"><p class="help">Offseason growth and decline by position. These are game curves, not new Madden ratings.</p>
      <table class="player-table"><thead><tr><th>Pos</th><th>Age 23</th><th>Age 28</th><th>Age 33</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }

  function developmentWatch(p) {
    const last = p.progression && p.progression[p.progression.length - 1];
    const delta = last ? last.delta : 0;
    const age = Number(p.age) || 26;
    if (delta >= 1) return { delta: delta, tag: "Breakout watch" };
    if (delta <= -1) return { delta: delta, tag: "Bust watch" };
    return { delta: delta, tag: "Steady" };
  }

  function renderDevelopmentHTML(team) {
    const focus = (state.trainingFocus && state.trainingFocus[team.id]) || "";
    const rows = rosterOf(team.id).slice().sort((a, b) => (b.ovr || 0) - (a.ovr || 0)).slice(0, 16);
    const watch = rows.map((p) => {
      const look = developmentWatch(p);
      const last = p.progression && p.progression[p.progression.length - 1];
      return `<tr><td>${esc(p.name)}</td><td>${esc(p.pos)}</td><td>${p.age || "—"}</td><td>${p.ovr}</td><td>${look.delta > 0 ? "+" : ""}${look.delta || 0}</td><td>${esc(look.tag)}</td><td class="help">${last ? esc(last.reason || "Simulated") : "No weekly move yet"}</td></tr>`;
    }).join("");
    const positions = ["QB", "RB", "WR", "TE", "OT", "DE", "CB", "LB"];
    return `<div class="desk-page">
      <p class="help">Weekly progression is simulated from this save. Training focus can raise one player once per season. The pull back toward the founding rating fades over five seasons. No new real-world ratings were invented.</p>
      ${ageCurveHTML()}
      <div class="train-grid">${positions.map((pos) => `<button type="button" class="btn btn-sm ${focus === pos ? "btn-primary" : ""}" data-train="${pos}">${pos}</button>`).join("")}</div>
      <p class="help">Current focus: ${focus || "none"}.</p>
      <div class="table-scroll"><table class="player-table"><thead><tr><th>Player</th><th>Pos</th><th>Age</th><th>OVR</th><th>Last move</th><th>Watch</th><th>Note</th></tr></thead><tbody>${watch}</tbody></table></div>
    </div>`;
  }

  function renderMoraleHTML(team) {
    const score = clubMorale(team.id);
    const tone = score >= 70 ? "The room is loose." : score <= 45 ? "The room is tight." : "The room is steady.";
    const chem = teamChemistry(team.id);
    const power = Math.round(teamPower(team.id) * 10) / 10;
    const effect = score >= 70 ? "High morale lifts simulated chemistry and club power." : score <= 45 ? "Low morale drags simulated chemistry and club power." : "Steady morale leaves simulated performance near the roster baseline.";
    return `<div class="desk-page">
      <p class="help">Locker-room morale is simulated. Wins lift it, losses and injuries lower it, and it changes the next simulated game.</p>
      <section class="panel"><div class="panel-h"><strong>${esc(displayName(team))}</strong><span class="help">Simulated</span></div>
      <div class="panel-b">
        <p><b>${score}</b> / 95</p>
        <p>${tone}</p>
        <p>${effect}</p>
        <p>Simulated continuity ${chem && chem.continuity != null ? chem.continuity : "—"} · club power ${power}</p>
      </div></section>
    </div>`;
  }

  function renderContractsHTML(team) {
    const cap = state.salaryCap || AFA_CAP;
    const hit = teamCapHit(team.id);
    const dead = teamDead(team.id);
    const windowState = window.AFATradeDesk ? AFATradeDesk.tradeWindow(state) : { label: "Trade window", detail: "" };
    const rows = rosterOf(team.id).slice().sort((a, b) => ((b.contract && b.contract.capHit) || 0) - ((a.contract && a.contract.capHit) || 0)).slice(0, 16);
    state.tradeInbox = (state.tradeInbox || []).filter((row) => !row || row.status !== "pending" || row.expiresWeek == null || (state.week || 1) <= row.expiresWeek);
    const offers = (state.tradeInbox || []).filter((row) => row && row.status === "pending");
    const offerRows = offers.slice(0, 6).map((row) => {
      const from = teamById(row.from);
      const want = (row.want || []).map((id) => { const p = playerById(id); return p ? p.name : id; }).join(", ");
      const send = (row.send || []).map((id) => { const p = playerById(id); return p ? p.name : id; }).join(", ");
      return `<li><b>${esc(from ? displayName(from) : row.from)}</b> · ${esc(row.kind || "offer")} · ${esc(row.reason || "simulated need")}${want ? " · wants " + esc(want) : ""}${send ? " · offers " + esc(send) : ""}</li>`;
    }).join("");
    return `<div class="desk-page">
      <p class="help">Cap hits, dead money, and trade offers are simulated AFA contracts, not real NFL deals. The cap grows 5% each season. That growth is simulated.</p>
      <section class="panel"><div class="panel-h"><strong>Salary cap</strong><span class="help">Simulated</span></div>
      <div class="panel-b"><p>${formatMoney(hit)} used of ${formatMoney(cap)}. Room ${formatMoney(Math.max(0, cap - hit))}.</p>
      <p>Dead money ${formatMoney(dead)}. Dead money clears over two seasons.</p>
      <p>${esc(windowState.label)} ${esc(windowState.detail || "")}</p>
      <p>AI trade offers waiting: ${offers.length}. Open Trade to answer them.</p>
      <ul class="desk-offers">${offerRows || "<li>No AI offers waiting.</li>"}</ul>
      <p><button type="button" class="btn" data-home-tab="trades">Open Trade</button></p></div></section>
      <div class="table-scroll"><table class="player-table"><thead><tr><th>Player</th><th>Pos</th><th>Years</th><th>APY</th><th>Cap hit</th><th>Dead if cut</th></tr></thead><tbody>
        ${rows.map((p) => {
          const years = (p.contract && p.contract.yearsRemaining) || 0;
          const deadIfCut = window.AFAFranchise ? AFAFranchise.deadMoney(p.contract) : 0;
          return `<tr><td>${esc(p.name)}${years <= 1 ? " · Expiring" : ""}</td><td>${esc(p.pos)}</td><td>${years || "—"}</td><td>${formatMoney((p.contract && p.contract.apy) || 0)}</td><td>${formatMoney((p.contract && p.contract.capHit) || 0)}</td><td>${formatMoney(deadIfCut)}</td></tr>`;
        }).join("")}
      </tbody></table></div>
    </div>`;
  }

  function teamNeeds(teamId) {
    return ["QB", "RB", "WR", "TE", "OT", "OG", "C", "DE", "DT", "LB", "CB", "S"].map((pos) => {
      const group = rosterOf(teamId).filter((p) => p.pos === pos).slice().sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
      return { pos: pos, count: group.length, starter: group[0] ? (group[0].ovr || 0) : 0 };
    }).filter((row) => row.count < 2 || row.starter < 78).sort((a, b) => a.starter - b.starter).slice(0, 5);
  }

  function renderDraftBoardHTML(team) {
    const year = typeof collegeYear === "function" ? collegeYear() : (state.draftYear || 2027);
    const policy = window.AFADraft ? AFADraft.classPolicy(year, collegePool()) : "real";
    const pool = (typeof prospectsForYear === "function" ? prospectsForYear(year) : []).slice().sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
    const label = policy === "generated" ? "Simulated prospects. These are not real people." : (pool.length ? "Real " + year + " prospects from the league draft file." : "No draft class is loaded for " + year + ".");
    const needs = teamNeeds(team.id);
    const needSet = {};
    needs.forEach((row) => { needSet[row.pos] = true; });
    const boardKey = String(year) + ":" + team.id;
    const watched = (state.prospectBoards && state.prospectBoards[boardKey]) || [];
    const prospectRows = pool.slice(0, 32).map((p) => `<div class="btn-row"><span>${esc(p.name)} · ${esc(p.pos)}${p.college ? " · " + esc(p.college) : ""} · ${p.ovr || "—"}${needSet[p.pos] ? " · team need" : ""}</span><button type="button" class="btn btn-sm ${watched.includes(p.id) ? "btn-primary" : ""}" data-scout-watch="${p.id}" data-board-key="${boardKey}">${watched.includes(p.id) ? "Remove from board" : "Add to board"}</button></div>`).join("");
    const mock = pool.slice(0, 12).map((p) => `<li>${esc(p.name)} · ${esc(p.pos)}${p.college ? " · " + esc(p.college) : ""} · ${p.ovr || "—"}${needSet[p.pos] ? " · need" : ""}</li>`).join("");
    const needLine = needs.length ? needs.map((row) => row.pos + " (" + row.count + " on roster, starter " + (row.starter || "—") + ")").join("; ") : "No thin or low-rated position groups.";
    return `<div class="desk-page">
      <p class="help">${esc(label)} Mock order is a simulated board, not a real draft projection.</p>
      <p>Team needs: ${esc(needLine)}</p>
      <section class="panel"><div class="panel-h"><strong>Mock draft</strong><span class="help">${policy === "generated" ? "Simulated" : "From the draft file"}</span></div>
      <div class="panel-b"><ol>${mock || "<li>No prospects on the board.</li>"}</ol>
      <h3>Your prospect watchlist <span class="help">${watched.length} saved · progress stays with this franchise</span></h3>
      <p class="help">Prioritize prospects by positional need, compare your shortlist with the simulated mock, then spend scout points in College Scouting to narrow ratings.</p>
      ${(pool.length ? prospectRows : "<p>No prospects in this class.</p>")}
      <p class="help">Draft-day trades use the existing pick owners. Open Trade in the offseason to move a pick.</p>
      <div class="btn-row">
        <button type="button" class="btn" data-home-tab="college">College Scouting</button>
        <button type="button" class="btn" data-home-tab="trades">Draft-day trades</button>
      </div></div></section>
    </div>`;
  }

  function offseasonStageBody(stageId, team) {
    const rec = records()[team.id] || { w: 0, l: 0, t: 0 };
    if (stageId === "review") {
      return `<p>${esc(displayName(team))} finished ${rec.w}–${rec.l}${rec.t ? "–" + rec.t : ""} in simulated AFA games.</p>
        <button type="button" class="btn" data-home-tab="history">Season history</button>`;
    }
    if (stageId === "staff") {
      return `<p>Review the head coach and staff before the next carousel.</p>
        <button type="button" class="btn" data-home-tab="dynasty">Open Dynasty</button>`;
    }
    if (stageId === "resign") {
      const expiring = rosterOf(team.id).filter((p) => p.contract && (p.contract.yearsRemaining | 0) <= 0);
      return `<p>Expired simulated deals. Re-sign before these players reach free agency.</p>
        <ul>${expiring.map((p) => `<li>${esc(p.name)} · ${esc(p.pos)} · ${formatMoney((p.contract && p.contract.capHit) || 0)} <button type="button" class="btn btn-sm" data-resign="${p.id}">Re-sign</button></li>`).join("") || "<li>No expired deals on this roster.</li>"}</ul>
        <button type="button" class="btn" data-home-tab="contracts">Contracts</button>`;
    }
    if (stageId === "fa") {
      if (state.offseason) state.offseason.faOpen = true;
      return `<p>Free agency uses real players already in the pool. Simulated AFA bids only. Clubs refill only after this window.</p>
        <button type="button" class="btn" data-home-tab="signings">Free Agency</button>`;
    }
    if (stageId === "scout") {
      const year = typeof collegeYear === "function" ? collegeYear() : (state.draftYear || 2027);
      const key = String(year) + ":" + team.id;
      const watched = (state.prospectBoards && state.prospectBoards[key]) || [];
      const needs = teamNeeds(team.id);
      const focused = watched.filter((id) => { const p = playerById(id); return p && needs.some((n) => n.pos === p.pos); }).length;
      const classPool = typeof prospectsForYear === "function" ? prospectsForYear(year) : [];
      const classIds = new Set(classPool.map((p) => p.id));
      const scouted = Object.keys(state.scoutSpend || {}).filter((id) => classIds.has(id) && (state.scoutSpend[id] || 0) > 0).length;
      return `<p>Scout the loaded class. Real prospects stay labeled from the draft file. Generated classes are labeled simulated. Prospect board is saved with this franchise.</p>
        <section class="panel"><div class="panel-h"><strong>Scouting objectives</strong><span class="help">${year} class</span></div><div class="panel-b">
          <ul><li>${watched.length >= 5 ? "✓" : "○"} Build a five-player prospect watchlist — ${watched.length}/5</li>
          <li>${focused >= 3 ? "✓" : "○"} Put three team-need prospects on your board — ${focused}/3</li>
          <li>${scouted >= 3 ? "✓" : "○"} Spend scouting points on three prospects — ${scouted}/3</li>
          <li>${classPool.length ? "✓" : "○"} Review a loaded draft class — ${classPool.length ? classPool.length + " available prospects" : "class unavailable"}</li></ul>
          <p class="help">Use the Draft board to shortlist by position need, then enter College Scouting to narrow prospect rating ranges. Your board and scouting spend are preserved.</p>
        </div></section>
        <button type="button" class="btn" data-home-tab="draftboard">Draft board</button>
        <button type="button" class="btn" data-home-tab="college">College Scouting</button>`;
    }
    if (stageId === "draft") {
      return `<p>The AFA draft uses owned picks, including traded picks.</p>${collegeCtaHTML() || ""}
        <button type="button" class="btn" data-home-tab="trades">Draft-day trades</button>`;
    }
    if (stageId === "camp") {
      return `<p>Set a training focus before camp grades land.</p>
        <button type="button" class="btn" data-home-tab="develop">Development</button>`;
    }
    return `<p>Preseason is the last stop before Week 1. Simulated results only.</p>
      <button type="button" class="btn" data-home-tab="slate">Schedule</button>`;
  }

  function renderOffseasonHTML() {
    const stages = window.AFA_OFFSEASON_STAGES || [];
    if (!state.offseason) state.offseason = { stage: 0 };
    const idx = Math.max(0, Math.min(Math.max(0, stages.length - 1), state.offseason.stage | 0));
    const current = stages[idx];
    const team = teamById(viewTeamId()) || TEAMS[0];
    return `<div class="desk-page">
      <p class="help">Simulated offseason. Advance each stage in order.</p>
      <ol class="stage-list">${stages.map((stage, i) => `<li${i === idx ? " class=\"on\"" : ""}>${esc(stage.label)}${i < idx ? " · done" : i === idx ? " · current" : ""}</li>`).join("")}</ol>
      <p>Current stage: <b>${current ? esc(current.label) : "—"}</b>${state.seasonDone ? "" : ". The regular season is still open."}</p>
      <section class="panel"><div class="panel-h"><strong>${current ? esc(current.label) : "Offseason"}</strong><span class="help">Simulated</span></div>
      <div class="panel-b">${current ? offseasonStageBody(current.id, team) : "<p>No stages are configured.</p>"}</div></section>
      <button type="button" class="btn btn-primary" id="btn-offseason-next" ${!state.seasonDone || idx >= stages.length - 1 ? "disabled" : ""}>Advance stage</button>
    </div>`;
  }

  function renderCultureHTML(team) {
    const C = window.AFACultures;
    if (!C) return `<p class="help">Team culture isn't available right now.</p>`;
    const club = C.culture(team.id);
    const league = C.LEAGUE;
    const drift = state.cultureDrift && state.cultureDrift[team.id];
    if (!club) return `<p class="help">This club doesn't have a culture profile.</p>`;
    const rivals = club.rivals.map((id) => displayName(teamById(id))).join(", ");
    return `<article class="culture-page" style="--club:${team.primary};--club2:${team.secondary}">
      <header class="culture-hero">
        ${logoImg(team, "lg")}
        <div>
          <p class="eyebrow">${league.name}</p>
          <h2>${displayName(team)}</h2>
          <p class="culture-tag">${club.tagline}</p>
        </div>
      </header>
      ${ownerApprovalHTML(team)}
      <p class="help">${league.founding} Trophy: ${league.trophy}. Rivalry week: ${league.rivalryWeek}.</p>
      <div class="culture-grid">
        <div><span>Archetype</span><b>${club.archetype}</b></div>
        <div><span>Owner</span><b>${club.owner}</b></div>
        <div><span>Patience</span><b>${club.patience}</b></div>
        <div><span>Front office</span><b>${club.philosophy}</b></div>
        <div><span>Offense</span><b>${club.offense}</b></div>
        <div><span>Defense</span><b>${club.defense}</b></div>
        <div><span>Locker room</span><b>${club.vibe}</b></div>
        <div><span>Market</span><b>${club.market} · ${club.appeal}</b></div>
      </div>
      <p>${club.fans}</p>
      <p><strong>Ritual.</strong> ${club.ritual}</p>
      <p><strong>Natural rivals.</strong> ${rivals}</p>
      <p class="help">${drift ? drift.note : "The city culture is holding. A long winning run or a hard year can nudge patience. This is simulated AFA flavor."}</p>
      <button type="button" class="btn" id="btn-culture-home">Back to League Home</button>
    </article>`;
  }

  function ownerApprovalHTML(team) {
    if (window.AFAFranchise) AFAFranchise.defaults(state);
    const score = state.approval && state.approval.score != null ? state.approval.score : 60;
    const warning = score < 35 ? " Owner patience is thin." : "";
    const firing = score < 20 ? " A firing is on the table if this keeps up." : "";
    const tone = score < 20 ? "hot" : score < 35 ? "thin" : "steady";
    const width = Math.max(0, Math.min(100, Number(score) || 0));
    return `<section class="panel owner-approval" id="owner-approval">
      <div class="panel-h"><strong>Owner approval</strong><span>${score}</span></div>
      <div class="panel-b">
        <div class="approval-meter approval-${tone}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${score}" aria-label="Owner approval"><span style="width:${width}%"></span></div>
        <p class="help">This meter reacts to simulated wins, losses, and moves.${warning}${firing} ${cultureHomeLine(team)}</p>
        <p><button type="button" class="btn btn-primary" id="btn-open-culture">Team culture</button></p>
        ${franchiseToolsHTML()}
      </div>
    </section>`;
  }

  function franchiseToolsHTML() {
    if (!window.AFAFranchise) return "";
    return `<div class="btn-row">
        <button type="button" class="btn" id="btn-recap">Save recap card</button>
        <button type="button" class="btn" id="btn-export-league">Export league file</button>
        <button type="button" class="btn" id="btn-hot-seat">Pass the hot seat</button>
      </div>
      <canvas id="recap-card" width="640" height="360" hidden></canvas>`;
  }

  function noteFranchiseGame(g) {
    if (!window.AFAFranchise || !state.userTeamId || !g) return;
    AFAFranchise.defaults(state);
    if (g.home !== state.userTeamId && g.away !== state.userTeamId) return;
    const won = g.home === state.userTeamId ? g.hs > g.as : g.as > g.hs;
    state.approval = AFAFranchise.approvalStep(state.approval, won ? "win" : "loss");
    const home = teamById(g.home);
    const away = teamById(g.away);
    state.leagueNews.unshift(AFAFranchise.headline({
      kind: "game",
      week: state.week,
      text: home.nick + " " + g.hs + ", " + away.nick + " " + g.as + "."
    }));
    state.leagueNews = state.leagueNews.slice(0, 40);
    if (state.approval.firing) toast("Owner warning: " + (state.approval.warning || "The seat is hot."));
  }

  function recText(id) {
    const r = records()[id] || { w: 0, l: 0, t: 0 };
    return r.w + "–" + r.l + (r.t ? "–" + r.t : "");
  }

  function currentWeekNumber() {
    const n = Number(state.week);
    return n > 0 ? n : 1;
  }

  function matchupSidesHTML(club, opp, mark) {
    return `<div class="home-matchup-sides">
      <div class="home-side">${logoImg(club, "lg")}<strong>${esc(club.nick)}</strong><span class="rec">${mark && mark.mine != null ? mark.mine : recText(club.id)}</span><span class="help">${esc(club.city)}</span></div>
      <div class="home-vs">${mark && mark.mid ? mark.mid : "VS"}</div>
      <div class="home-side">${logoImg(opp, "lg")}<strong>${esc(opp.nick)}</strong><span class="rec">${mark && mark.theirs != null ? mark.theirs : recText(opp.id)}</span><span class="help">${esc(opp.city)}</span></div>
    </div>`;
  }

  function homeMatchupHTML(team) {
    const weekNum = currentWeekNumber();
    const weeks = state.schedule || [];
    const weekGames = weeks[weekNum - 1] || [];
    const mine = weekGames.find((g) => g && (g.home === team.id || g.away === team.id));
    const played = !!(mine && mine.played);
    const title = state.seasonDone ? "Season final" : (played ? ("Week " + weekNum + " final") : ("Week " + weekNum + " Upcoming"));
    let accent = team.secondary;
    let body = `<p class="help">No upcoming game on the slate.</p>`;
    if (mine) {
      const homeClub = mine.home === team.id;
      const opp = teamById(homeClub ? mine.away : mine.home);
      accent = opp.primary;
      if (played) {
        const ours = homeClub ? mine.hs : mine.as;
        const theirs = homeClub ? mine.as : mine.hs;
        body = matchupSidesHTML(team, opp, { mine: ours, theirs: theirs, mid: ours + "–" + theirs }) +
          `<p class="home-where">${esc(displayName(teamById(mine.away)))} ${mine.as}, ${esc(displayName(teamById(mine.home)))} ${mine.hs}. Simulated AFA score.</p>`;
      } else {
        const place = homeClub ? "vs" : "@";
        body = matchupSidesHTML(team, opp, { mid: homeClub ? "VS" : "@" }) +
          `<p class="home-where">${esc(displayName(team))} ${place} ${esc(displayName(opp))}. Simulated AFA matchup.</p>` +
          `<button class="btn btn-live" data-home-tab="gameday" type="button">Game Day</button>`;
      }
    } else if (state.seasonDone) {
      body = `<p class="help">The regular season is over. Simulated AFA results are on the schedule.</p>`;
    } else if (weekGames.length) {
      const nxt = nextGameFor(team.id);
      let extra = "";
      if (nxt && nxt.game) {
        const g = nxt.game;
        const homeClub = g.home === team.id;
        const opp = teamById(homeClub ? g.away : g.home);
        extra = " Next game is Week " + nxt.week + " " + (homeClub ? "vs" : "@") + " " + esc(displayName(opp)) + ".";
      }
      body = `<p class="help">Bye week.${extra} Simulated AFA slate.</p>`;
    }
    return `<section class="home-matchup" id="home-matchup" data-week="${weekNum}" style="--home-a:${team.primary};--home-b:${accent}">
      <div class="home-matchup-top"><h2>${title}</h2><span class="home-kicker">Simulated AFA</span></div>
      ${body}
    </section>`;
  }

  function afaNewsHTML(team) {
    if (window.AFAFranchise) AFAFranchise.defaults(state);
    const rec = records()[team.id] || { w: 0, l: 0, t: 0 };
    const rows = [];
    if (rec.w + rec.l + rec.t) {
      rows.push(`<li><span class="eyebrow">Simulated AFA</span> ${esc(displayName(team) + " are " + rec.w + "–" + rec.l + (rec.t ? "–" + rec.t : "") + " after simulated AFA games.")}</li>`);
    }
    (state.leagueNews || []).slice(0, 8).forEach((item) => {
      rows.push(`<li><span class="eyebrow">${esc(item.tag || "Simulated AFA")}</span> ${esc(item.text || "")}</li>`);
    });
    const list = rows.join("") || "<li>No simulated headlines yet. Play a week to fill the feed.</li>";
    return `<section class="panel home-news" id="afa-news">
      <div class="panel-h"><strong>AFA news</strong><span class="help">Simulated</span></div>
      <div class="panel-b">
        <ul class="afa-news-feed">${list}</ul>
        <p class="help">Headlines are simulated AFA fiction. They are not NFL news.</p>
        ${collegeCtaHTML()}
      </div>
    </section>`;
  }

  function weekSlateHTML() {
    const weekNum = currentWeekNumber();
    const weeks = state.schedule || [];
    let scoreWeek = null;
    let scoreLabel = "Week " + weekNum + " slate";
    if (state.seasonDone) {
      for (let i = weeks.length - 1; i >= 0; i--) {
        if ((weeks[i] || []).some((g) => g.played)) { scoreWeek = weeks[i]; scoreLabel = "Week " + (i + 1) + " scores"; break; }
      }
    } else {
      scoreWeek = weeks[weekNum - 1] || [];
      if ((scoreWeek || []).some((g) => g.played)) scoreLabel = "Week " + weekNum + " scores";
    }
    if (!scoreWeek || !scoreWeek.length) return "";
    let yourScore = "Your club has not played yet.";
    const scoreLines = scoreWeek.map((g) => {
      const h = teamById(g.home);
      const a = teamById(g.away);
      if (!h || !a) return "";
      const mine = state.userTeamId && (g.home === state.userTeamId || g.away === state.userTeamId);
      if (mine && g.played) yourScore = displayName(a) + " " + g.as + ", " + displayName(h) + " " + g.hs + ". Simulated AFA score.";
      const line = g.played ? (a.abbr + " " + g.as + "–" + g.hs + " " + h.abbr) : (a.abbr + " at " + h.abbr);
      return `<div class="score-line${mine ? " you" : ""}">${line}</div>`;
    }).join("");
    return `<section class="panel home-slate">
      <div class="panel-h"><strong>${scoreLabel}</strong><span class="help">Simulated AFA</span></div>
      <div class="panel-b score-board">${scoreLines}<p class="help">${yourScore}</p></div>
    </section>`;
  }

  function layoutMapPins() {
    const cities = window.AFA_TEAM_CITIES || {};
    const project = window.AFAMapProject;
    if (!project) return [];
    const view = window.AFA_MAP_VIEW || { width: 900, height: 530 };
    const pins = TEAMS.map((club) => {
      const place = cities[club.id];
      if (!place) return null;
      const pt = project(place.lat, place.lon);
      return { club: club, place: place, x: pt.x, y: pt.y, alaska: !!pt.alaska };
    }).filter(Boolean);
    // Dots stay on the exact projected city. Only the abbreviation tags fan
    // out, with leader lines back to the dot, so a crowded region stays usable.
    const labelW = 36;
    const labelH = 17;
    const dotW = 8;
    const dotH = 8;
    const pad = 8;
    const offsets = [
      [0, -18], [28, -15], [28, 15], [0, 18], [-28, -15], [-28, 15],
      [0, -33], [44, -25], [44, 25], [0, 33], [-44, -25], [-44, 25],
      [0, -49], [60, -38], [60, 38], [0, 49], [-60, -38], [-60, 38],
      [0, -67], [78, -52], [78, 52], [0, 67], [-78, -52], [-78, 52],
      [0, -88], [98, -68], [98, 68], [0, 88], [-98, -68], [-98, 68]
    ];
    const overlap = (ax, ay, bx, by, w, h) => {
      const ox = Math.min(ax + w / 2, bx + w / 2) - Math.max(ax - w / 2, bx - w / 2);
      const oy = Math.min(ay + h / 2, by + h / 2) - Math.max(ay - h / 2, by - h / 2);
      return Math.max(0, ox) * Math.max(0, oy);
    };
    pins.forEach((pin) => {
      pin.near = Math.min(...pins.filter((other) => other !== pin).map((other) => Math.hypot(other.x - pin.x, other.y - pin.y)));
    });
    const order = pins.slice().sort((a, b) => (a.near - b.near) || (a.x - b.x));
    const placed = [];
    order.forEach((pin) => {
      let best = null;
      offsets.forEach((off, idx) => {
        const lx = pin.x + off[0];
        const ly = pin.y + off[1];
        let score = (Math.hypot(off[0], off[1]) / 18) * 2 + idx * 0.02;
        placed.forEach((other) => { score += overlap(lx, ly, other.x, other.y, labelW, labelH) * 80; });
        pins.forEach((other) => {
          if (other === pin) return;
          score += overlap(lx, ly, other.x, other.y, dotW, dotH) * 120;
        });
        if (lx < labelW / 2 + pad || lx > view.width - labelW / 2 - pad || ly < labelH / 2 + pad || ly > view.height - labelH / 2 - pad) score += 10000;
        if (!best || score < best.score) best = { x: lx, y: ly, score: score };
      });
      pin.lx = best.x;
      pin.ly = best.y;
      placed.push({ x: pin.lx, y: pin.ly });
    });
    return pins;
  }

  function homeMapHTML(team) {
    const cities = window.AFA_TEAM_CITIES || {};
    const project = window.AFAMapProject;
    if (!project) return "";
    const rec = records();
    const pins = layoutMapPins();
    const dots = pins.map((pin) => {
      const mine = pin.club.id === (team && team.id);
      const title = displayName(pin.club) + " · " + pin.place.city + ", " + pin.place.state;
      return `<button type="button" class="map-pin${mine ? " mine" : ""}" data-map-team="${pin.club.id}" style="left:${pin.x / 9}%;top:${pin.y / 5.3}%;--pin:${pin.club.primary}" title="${esc(title)}" aria-label="${esc(title)}"><span class="map-dot"></span></button>`;
    }).join("");
    const tags = pins.map((pin) => {
      const mine = pin.club.id === (team && team.id);
      const ink = window.AFATheme && AFATheme.inkFor ? AFATheme.inkFor(pin.club.primary) : "#ffffff";
      return `<button type="button" class="map-tag${mine ? " mine" : ""}" data-map-team="${pin.club.id}" tabindex="-1" aria-hidden="true" style="left:${pin.lx / 9}%;top:${pin.ly / 5.3}%;--pin:${pin.club.primary};--ink:${ink}">${esc(pin.club.abbr)}</button>`;
    }).join("");
    const leaders = pins.map((pin) => `<line x1="${pin.x.toFixed(1)}" y1="${pin.y.toFixed(1)}" x2="${pin.lx.toFixed(1)}" y2="${pin.ly.toFixed(1)}"/>`).join("");
    const selected = cities[team.id] || {};
    const row = rec[team.id] || { w: 0, l: 0, t: 0 };
    return `<section class="panel home-map" id="home-map">
      <div class="panel-h"><strong>AFA map</strong><span class="help">Real cities</span></div>
      <div class="panel-b">
        <div class="usa-map" id="usa-map" role="group" aria-label="Map of the United States with AFA clubs at their real cities">
          <img class="usa-map-img" src="assets/usa-map.svg?v=080" alt="" aria-hidden="true">
          <svg class="usa-map-lines" viewBox="0 0 900 530" preserveAspectRatio="none" aria-hidden="true">${leaders}</svg>
          ${dots}
          ${tags}
        </div>
        <p>${esc(displayName(team))} · ${esc(selected.city || team.city)}, ${esc(selected.state || "")} · ${row.w}–${row.l}${row.t ? "–" + row.t : ""}</p>
        <p class="help">Dots mark each club's exact city on the Albers USA map. Labels fan out to stay readable; open a dot or a city row for that club's roster and team page. Records are simulated AFA results.</p>
        <ul class="map-city-list">${TEAMS.map((club) => {
          const place = cities[club.id] || {};
          const recRow = rec[club.id] || { w: 0, l: 0, t: 0 };
          return `<li><button type="button" class="map-city" data-map-team="${club.id}">${esc(club.abbr)} · ${esc(place.city || club.city)}, ${esc(place.state || "")} · ${recRow.w}–${recRow.l}</button></li>`;
        }).join("")}</ul>
        <div class="btn-row">
          <button type="button" class="btn" data-home-tab="roster">Roster</button>
          <button type="button" class="btn" data-home-tab="club">Team page</button>
        </div>
      </div>
    </section>`;
  }

  function remainingGames() {
    const out = [];
    (state.schedule || []).forEach((week) => {
      (week || []).forEach((g) => { if (g && !g.played) out.push({ home: g.home, away: g.away }); });
    });
    return out;
  }

  function leagueSettingsHTML(team) {
    if (!window.AFALeagueSettings) return "";
    if (!state.leagueSettings) state.leagueSettings = AFALeagueSettings.defaults();
    const s = AFALeagueSettings.normalize(state.leagueSettings);
    state.leagueSettings = s;
    const rec = records()[team.id] || { w: 0, l: 0 };
    const identity = AFALeagueSettings.cpuIdentity(rec.w, rec.l);
    const code = AFALeagueSettings.shareCode(s, team.id);
    const presets = Object.keys(AFALeagueSettings.PRESETS).map((id) => `<button type="button" class="btn btn-sm ${s.preset === id ? "btn-primary" : ""}" data-preset="${id}">${AFALeagueSettings.PRESETS[id].label}</button>`).join("");
    const challenges = Object.keys(AFALeagueSettings.CHALLENGES).map((id) => `<button type="button" class="btn btn-sm ${s.challenge === id ? "btn-primary" : ""}" data-challenge="${id}">${AFALeagueSettings.CHALLENGES[id].label}</button>`).join("");
    const effects = AFALeagueSettings.EFFECTS;
    return `<section class="panel"><div class="panel-h"><strong>League settings</strong><span class="help">Simulated</span></div>
      <div class="panel-b">
        <p class="help">Presets change simulated difficulty, injuries, trade greed, cap growth, development speed, and sim speed. ${esc(effects.difficulty.note)}</p>
        <div class="btn-row">${presets}</div>
        <label class="set-row">Difficulty <input type="range" min="0.8" max="1.2" step="0.05" id="set-difficulty" value="${s.difficulty}"></label>
        <label class="set-row">Injury rate <input type="range" min="0.7" max="1.3" step="0.05" id="set-injury" value="${s.injuryRate}"></label>
        <label class="set-row">Trade greed <input type="range" min="0.7" max="1.4" step="0.05" id="set-greed" value="${s.tradeGreed}"></label>
        <label class="set-row">Cap growth <input type="range" min="1.01" max="1.08" step="0.01" id="set-cap" value="${s.capGrowth}"></label>
        <label class="set-row">Development speed <input type="range" min="0.75" max="1.35" step="0.05" id="set-dev" value="${s.developmentSpeed}"></label>
        <label class="set-row">Sim speed <input type="range" min="1" max="2" step="1" id="set-sim" value="${s.simSpeed}"></label>
        <p>Preset ${esc(s.preset)}. Difficulty ${s.difficulty}. Injury ${s.injuryRate}. Greed ${s.tradeGreed}. Cap growth ${s.capGrowth}. Development ${s.developmentSpeed}. Sim speed ${s.simSpeed}.</p>
        <p>Share code <code>${esc(code)}</code>. Paste a code or open a share URL to recreate seed, preset, club, and challenge. No server is involved.</p>
        <div class="btn-row"><input id="share-paste" class="search" type="text" placeholder="Paste share code or URL" aria-label="Paste share code"><button type="button" class="btn" id="btn-apply-share">Apply code</button></div>
        <p class="help">Challenges use simulated results only.</p>
        <div class="btn-row">${challenges}</div>
        <p>${esc(displayName(team))} identity: ${esc(identity.label)}. Simulated from this save's record.</p>
        ${challengeCardHTML(team)}
      </div></section>`;
  }

  function challengeCardHTML(team) {
    if (!window.AFALeagueSettings || !state.leagueSettings || !state.leagueSettings.challenge) return "";
    const rec = records()[team.id] || { w: 0, l: 0 };
    const roster = rosterOf(team.id);
    const avgAge = roster.length ? Math.round(roster.reduce((s, p) => s + (p.age || 27), 0) / roster.length) : 27;
    const result = AFALeagueSettings.challengeResult(state.leagueSettings.challenge, {
      wins: rec.w, losses: rec.l, underCap: teamCapHit(team.id) <= (state.salaryCap || AFA_CAP), avgAge: avgAge
    });
    if (!result) return "";
    return `<div class="challenge-card"><strong>${esc(result.label)}</strong><p>${esc(result.goal)}</p><p>${esc(result.text)}</p><button type="button" class="btn btn-sm" id="btn-copy-challenge">Copy result card</button></div>`;
  }

  function livingLeagueHTML(team) {
    if (!window.AFAPhase5) return "";
    const rec = records();
    let remaining = remainingGames();
    if (!remaining.length && !state.seasonDone) {
      remaining = [];
      for (let i = 0; i < TEAMS.length; i += 2) remaining.push({ home: TEAMS[i].id, away: TEAMS[i + 1].id });
    }
    const odds = AFAPhase5.playoffOdds({
      n: 200,
      seed: hashStr("odds:" + (state.seasonYear || 2027) + ":" + (state.week || 1) + ":" + ((state.leagueSettings && state.leagueSettings.seed) || 2027)),
      teams: TEAMS,
      records: rec,
      remaining: remaining,
      powerOf: teamPower
    });
    const prev = state.powerPrev || {};
    const ranks = AFAPhase5.powerRankings(TEAMS, teamPower, prev);
    const mineOdds = odds.rows.find((r) => r.id === team.id);
    const mineRank = ranks.find((r) => r.id === team.id);
    const awards = AFAPhase5.awardRaces(state.playerStats || {}, playerById);
    const culture = window.AFACultures ? AFACultures.culture(team.id) : null;
    const goal = AFAPhase5.ownerGoal(team.id, culture);
    const risk = AFAPhase5.firingRisk(state.approval && state.approval.score, goal);
    const book = (state.recordBook || []).slice(-4).map((row) => `<li>${esc(row.text)}</li>`).join("") || "<li>No simulated records yet.</li>";
    return `<section class="panel"><div class="panel-h"><strong>Living league</strong><span class="help">Simulated · n=${odds.n}</span></div>
      <div class="panel-b">
        <p>${esc(odds.label)} ${esc(displayName(team))}: ${mineOdds ? Math.round(mineOdds.odds * 100) : 0}%.</p>
        <p>Power rank ${mineRank ? mineRank.rank : "—"} (${mineRank && mineRank.move ? (mineRank.move > 0 ? "+" : "") + mineRank.move : "even"}). Simulated from roster strength.</p>
        <p>Owner goal: ${esc(goal.label)}. ${esc(risk.label)}.</p>
        <p>Award races use simulated season stats after 4 games. Pass yards leader: ${awards.mvp[0] ? esc(awards.mvp[0].name) : "not enough games"}.</p>
        <ul>${book}</ul>
        <div class="btn-row">
          <button type="button" class="btn" data-home-tab="gameplan">Weekly gameplan</button>
          <button type="button" class="btn" data-home-tab="roles">Roles and squad</button>
          <button type="button" class="btn" data-home-tab="guide">Guide and glossary</button>
        </div>
      </div></section>`;
  }

  function gameplanHTML(team) {
    if (!window.AFAPhase5) return `<p class="help">Gameplan module missing.</p>`;
    const next = nextGameFor(team.id);
    const oppId = next ? (next.home === team.id ? next.away : next.home) : null;
    const opp = oppId ? teamById(oppId) : null;
    const report = opp ? AFAPhase5.scoutingReport(displayName(opp), rosterOf(opp.id), records()[opp.id]) : { text: "No upcoming game.", lean: "even" };
    const plan = state.weeklyPlan || { focus: "balanced", rest: false };
    const effect = AFAPhase5.gameplanEffect(plan, report.lean);
    const weekKey = String(state.seasonYear || 2027) + ":" + String(state.week || 1) + ":" + team.id;
    if (!state.weeklyPrep) state.weeklyPrep = {};
    const prep = state.weeklyPrep[weekKey] || {};
    const focusSet = !!(plan.week === state.week && plan.focus && AFAPhase5.FOCUS[plan.focus]);
    const objectiveCount = (prep.reportReviewed ? 1 : 0) + (focusSet ? 1 : 0);
    const focuses = Object.keys(AFAPhase5.FOCUS).map((id) => `<button type="button" class="btn btn-sm ${plan.focus === id ? "btn-primary" : ""}" data-focus="${id}">${AFAPhase5.FOCUS[id].label}</button>`).join("");
    return `<div class="desk-page"><div class="madden-head"><h2>Weekly gameplan</h2><span class="help">Simulated</span></div>
      <p class="help">${esc(report.text)}</p>
      <section class="panel"><div class="panel-h"><strong>Week ${state.week || 1} objectives</strong><span class="help">${objectiveCount}/2 preparation goals</span></div><div class="panel-b">
        <p>${prep.reportReviewed ? "✓" : "○"} Review the opponent scouting report</p>
        <button type="button" class="btn btn-sm ${prep.reportReviewed ? "btn-primary" : ""}" id="btn-weekly-review">${prep.reportReviewed ? "Report reviewed" : "Mark report reviewed"}</button>
        <p>${focusSet ? "✓" : "○"} Set a matchup-specific gameplan focus (any focus is valid)</p>
        <p class="help">Goals are saved per team and week. After preparation, play or simulate the matchup to see how the plan performs.</p>
      </div></section>
      <div class="btn-row">${focuses}</div>
      <p>${esc((AFAPhase5.FOCUS[plan.focus] || AFAPhase5.FOCUS.balanced).note)}</p>
      <button type="button" class="btn ${plan.rest ? "btn-primary" : ""}" id="btn-rest-starters">${plan.rest ? "Starters resting" : "Rest starters"}</button>
      <p>This week's capped effect: ${effect.power} power, injury multiplier ${effect.injury.toFixed(2)}. Cap ±${AFAPhase5.GAMEPLAN_CAP}.</p>
    </div>`;
  }

  function rolesHTML(team) {
    if (!window.AFAPhase5) return `<p class="help">Roles module missing.</p>`;
    if (!state.roles) state.roles = {};
    if (!state.roles[team.id]) state.roles[team.id] = AFAPhase5.defaultRoles(rosterOf(team.id));
    const roles = state.roles[team.id];
    const roster = rosterOf(team.id);
    const pick = (role, label, allow) => {
      const pool = roster.filter((p) => allow.indexOf(p.pos) >= 0);
      const opts = pool.map((p) => `<option value="${p.id}" ${roles[role] === p.id ? "selected" : ""}>${esc(p.name)} · ${p.pos}</option>`).join("") || `<option value="">None on roster</option>`;
      return `<label class="set-row">${label}<select data-role="${role}">${opts}</select></label>`;
    };
    const squad = (state.practiceSquad && state.practiceSquad[team.id]) || [];
    const fa = (state.fa || []).map(playerById).filter(Boolean).slice(0, 12);
    const waivers = (state.waivers || []).slice(-6).map((row) => {
      const p = playerById(row.pid);
      return `<li>${p ? esc(p.name) : row.pid} · from ${esc((teamById(row.from) || {}).abbr || row.from)}</li>`;
    }).join("") || "<li>No waiver claims waiting.</li>";
    const order = AFAPhase5.waiverOrder(TEAMS, records()).slice(0, 5).map((t) => (t.abbr || t.id)).join(", ");
    return `<div class="desk-page"><div class="madden-head"><h2>Roles and squad</h2><span class="help">Simulated</span></div>
      <p class="help">Game-day rule: 48 active from the 53-man roster. Practice squad uses real free agents only, max 8.</p>
      ${pick("returner", "Returner", ["WR", "RB", "CB"])}${pick("slot", "Slot WR", ["WR"])}${pick("nickel", "Nickel CB", ["CB"])}${pick("thirdRb", "3rd-down RB", ["RB"])}
      <p>Practice squad: ${squad.map((id) => esc((playerById(id) || {}).name || id)).join(", ") || "empty"}</p>
      <div class="btn-row">${fa.map((p) => `<button type="button" class="btn btn-sm" data-ps-add="${p.id}">PS ${esc(p.name)}</button>`).join("")}</div>
      <p>Waiver order (worst record first): ${esc(order)}</p>
      <ul>${waivers}</ul>
      <button type="button" class="btn" id="btn-undo-roster">Undo last roster move</button>
      <div class="btn-row"><input id="compare-a" class="search" placeholder="Compare player A id or name"><input id="compare-b" class="search" placeholder="Player B"><button type="button" class="btn" id="btn-compare">Compare</button></div>
      <div id="compare-out"></div>
    </div>`;
  }

  function guideHTML() {
    const terms = (window.AFAPhase5 && AFAPhase5.GLOSSARY) || [];
    return `<div class="desk-page"><div class="madden-head"><h2>Guide</h2></div>
      <ol class="stage-list">
        <li>Pick a club, or paste a share code on League Home.</li>
        <li>Hire your head coach. Assist asks before it fills a desk.</li>
        <li>Draft your picks. Automatic asks before it finishes the board.</li>
        <li>Set a weekly gameplan, then play the week.</li>
      </ol>
      <p class="help">Skip founding only after a confirm. It still uses the real player pool.</p>
      <button type="button" class="btn" id="btn-skip-founding">Skip to a simulated Week 1</button>
      <dl class="glossary">${terms.map((row) => `<dt>${esc(row.term)}</dt><dd>${esc(row.text)}</dd>`).join("")}</dl>
    </div>`;
  }

  function cpuDeskHTML(team) {
    if (!window.AFAPhase5) return "";
    const lists = AFAPhase5.cpuLists(rosterOf(team.id));
    const log = (state.cpuLog || []).slice(-6).map((row) => `<li>${esc(row.text)}</li>`).join("") || "<li>No CPU-CPU deals yet.</li>";
    return `<section class="panel"><div class="panel-h"><strong>CPU desk</strong><span class="help">Simulated</span></div>
      <div class="panel-b">
        <p>Untouchables: ${lists.untouchables.map((id) => esc((playerById(id) || {}).name || id)).join(", ") || "none"}</p>
        <p>Trade block: ${lists.tradeBlock.map((id) => esc((playerById(id) || {}).name || id)).join(", ") || "none"}</p>
        <ul>${log}</ul>
      </div></section>`;
  }

  function renderLeagueHomeHTML(team) {
    return `<div class="league-home">
      <div class="home-stage">
        ${homeMatchupHTML(team)}
        ${afaNewsHTML(team)}
      </div>
      ${leagueSettingsHTML(team)}
      ${livingLeagueHTML(team)}
      ${cpuDeskHTML(team)}
      ${homeMapHTML(team)}
      <div class="home-actions">
        <button class="btn btn-primary" type="button" data-home-tab="lineup">Depth Chart</button>
        <button class="btn btn-primary" type="button" data-home-tab="roster">Roster</button>
        <button class="btn" type="button" data-home-tab="trades">Trades</button>
        <button class="btn" type="button" data-home-tab="signings">Free Agency</button>
        <button class="btn" type="button" data-home-tab="slate">Schedule</button>
        <button class="btn" type="button" data-home-tab="standings">Standings</button>
        <button class="btn btn-live" type="button" data-home-tab="gameday">Game Day</button>
      </div>
      ${weekSlateHTML()}
    </div>`;
  }


  function renderStadiumHTML(team) {
    ensureStadiums();
    if (!window.AFAStadiums || !window.AFAStadiumUI) {
      return `<p class="help">Stadium isn't available right now.</p>`;
    }
    const st = state.stadiums[team.id];
    const r = records()[team.id] || { w: 0, l: 0, t: 0 };
    const gp = r.w + r.l + r.t;
    return `<div class="hub-stadium"><div id="stadiumMount"></div>
      <script>
      /* mount deferred via bindHubEvents */
      </script></div>`;
  }

  function mountStadiumUI(team) {
    if (!window.AFAStadiumUI || !state.stadiums) return;
    const el = document.getElementById("stadiumMount");
    if (!el) return;
    const r = records()[team.id] || { w: 0, l: 0, t: 0 };
    const gp = r.w + r.l + r.t;
    AFAStadiumUI.mount(el, state.stadiums[team.id], {
      primary: team.primary, secondary: team.secondary,
      winPct: gp ? (r.w + r.t * 0.5) / gp : 0.5,
      league: state.stadiums,
      onChange: () => { save(); }
    });
  }

  function renderDynastyHTML(team) {
    ensureDynasty();
    ensureCoachPool();
    if (!window.AFADynasty || !AFADynasty.ui) {
      return `<p class="help">Dynasty isn't available right now.</p>`;
    }
    const fr = state.dynasty.teams[team.id];
    if (state.coachAssign[team.id]) syncCoachToDynasty(team.id, state.coachAssign[team.id]);
    const coach = dynCoach(team.id);
    const employed = Object.values(state.dynasty.coaches || {});
    const avail = (window.AFACoaches && AFACoaches.availableCoaches)
      ? AFACoaches.availableCoaches(employed, state.coachPool || []).slice(0, 8)
      : (state.coachPool || []).slice(0, 8);
    const isUserTeam = team.id === state.userTeamId;
    const hasCoach = isUserTeam && !!coach;
    const fireAction = hasCoach
      ? `<div style="margin-top:8px"><button class="btn btn-sm" data-fire-coach="1" type="button">Fire head coach</button> <span class="help">Opens the interview board.</span></div>`
      : "";
    const interview = `<div class="panel" style="margin-top:12px"><div class="panel-h"><strong>Coaching carousel · interview board</strong><span class="help">${(state.coachPool || []).length} FA HCs</span></div>
      <div class="panel-b" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px">
        ${avail.map((c) => `<div class="dyn-card" style="padding:10px">
          <strong>${c.name}</strong>${c.generated || c.simulated ? " · Simulated coach" : ""} <span class="help">OVR ${c.ovr} · age ${c.age || "?"}</span>
          <div class="help">${c.offScheme || ""} / ${c.defScheme || ""}</div>
          <div class="help">Pass ${c.tendencies && c.tendencies.passRate != null ? Math.round(c.tendencies.passRate * 100) + "%" : "—"} · 4th ${c.tendencies && c.tendencies.goRate4th != null ? Math.round(c.tendencies.goRate4th * 100) + "%" : "—"}</div>
          <button class="btn btn-sm btn-primary" data-interview-hire="${c.id}" ${team.id !== state.userTeamId || hasCoach ? "disabled" : ""}>Interview & hire</button>
        </div>`).join("") || "<p class='help'>Pool empty — refreshes next offseason.</p>"}
      </div>${hasCoach ? `<p class="help" style="margin:8px 12px 12px">You already have a head coach. To interview and hire someone else, fire your current coach first.</p>${fireAction}` : ""}</div>`;
    return `<div class="hub-dynasty">${AFADynasty.ui.dashboardHTML(fr, coach)}${interview}</div>`;
  }

  function storeCoachCall(kind, value) {
    const next = nextGameFor(state.userTeamId || viewTeamId());
    if (!next || !next.game || next.game.played) { toast("That game is already final."); return; }
    const g = next.game;
    if (!g.coachCalls) g.coachCalls = { timeouts: {} };
    if (kind === "fourth") g.coachCalls.fourthDefault = value;
    else if (kind === "pat") g.coachCalls.patDefault = value;
    else {
      const side = state.userTeamId === g.home ? "home" : "away";
      const n = Object.keys(g.coachCalls.timeouts || {}).length;
      g.coachCalls.timeouts[n] = side;
    }
    save();
    toast("Coaching call stored for the next simulated snap of that type.");
    renderHub();
  }

  let liveWatch = null;

  function coachSideForGame(g) {
    const id = state.userTeamId || viewTeamId();
    if (!g || !id) return null;
    if (g.home === id) return "home";
    if (g.away === id) return "away";
    return null;
  }

  function syncLiveGameView(g, live) {
    const home = teamById(g.home), away = teamById(g.away);
    const sit = live.situation || {};
    const shown = liveWatch && liveWatch.shown ? liveWatch.shown : 0;
    const chunk = (live.plays || []).slice(shown);
    g.live = !live.done;
    g.hs = sit.homeScore != null ? sit.homeScore : 0;
    g.as = sit.awayScore != null ? sit.awayScore : 0;
    g.pbp = (live.plays || []).slice();
    const plays = chunk.length ? chunk : g.pbp;
    g.timeline = window.AFAGameDay && AFAGameDay.buildTimeline ? AFAGameDay.buildTimeline({
      plays: plays,
      home: { primary: home && home.primary, secondary: home && home.secondary },
      away: { primary: away && away.primary, secondary: away && away.secondary }
    }) : null;
    if (liveWatch) liveWatch.shown = (live.plays || []).length;
    state.lastWatchedGame = g;
  }

  function finishLiveWatch() {
    if (!liveWatch || !liveWatch.live || !liveWatch.live.result) return null;
    const g = liveWatch.game;
    const result = liveWatch.live.result;
    if (!result.timeline && window.AFAGameDay && AFAGameDay.buildTimeline) result.timeline = AFAGameDay.buildTimeline(result);
    liveWatch = null;
    applyGameResult(g, result, { injuries: true, timeline: true });
    save();
    return g;
  }

  function finishLiveWithStaff() {
    if (!liveWatch) return null;
    let guard = 0;
    while (liveWatch && !liveWatch.live.done && guard++ < 600) {
      if (liveWatch.live.pending) liveWatch.live.decide(null);
      else liveWatch.live.advance();
    }
    return finishLiveWatch();
  }

  function startLiveWatch(g) {
    if (!window.AFAGameDay || typeof AFAGameDay.createLiveGame !== "function") {
      simGame(g, { timeline: true });
      return g;
    }
    if (liveWatch && liveWatch.game === g) {
      syncLiveGameView(g, liveWatch.live);
      return g;
    }
    if (liveWatch) finishLiveWithStaff();
    const homeSide = buildGameDaySide(g.home);
    const awaySide = buildGameDaySide(g.away);
    const rec = records();
    const hr = rec[g.home] || { w: 0, l: 0, t: 0 };
    const gp = hr.w + hr.l + hr.t;
    const live = AFAGameDay.createLiveGame(homeSide, awaySide, {
      seed: hashStr([g.home, g.away, state.week, state.seasonYear || 0, g.round || "", ""].join(":")),
      week: state.week,
      stadiumState: state.stadiums && state.stadiums[g.home],
      rival: teamById(g.home).division === teamById(g.away).division,
      stakes: g.playoff ? 0.85 : Math.min(1, state.week / SEASON_WEEKS),
      homeWinPct: gp ? (hr.w + hr.t / 2) / gp : 0.5,
      homeResilience: teamResilience(g.home, rec),
      awayResilience: teamResilience(g.away, rec),
      injuries: true,
      coachSide: coachSideForGame(g),
      manualPlayCalling: true,
      fourthDefault: g.coachCalls && g.coachCalls.fourthDefault,
      patDefault: g.coachCalls && g.coachCalls.patDefault
    });
    liveWatch = { game: g, live: live, shown: 0 };
    if (!live.done && !live.pending && live.advance) live.advance();
    if (live.done) return finishLiveWatch();
    syncLiveGameView(g, live);
    return g;
  }

  function decideLive(choice) {
    if (!liveWatch || !liveWatch.live.pending) { toast("No coaching decision is waiting."); return; }
    const game = liveWatch.game;
    liveWatch.live.decide(choice);
    if (liveWatch.live.done) finishLiveWatch();
    else syncLiveGameView(liveWatch.game, liveWatch.live);
    ui.liveCursor = livePlaysFor(game).length;
    renderHub();
  }

  function watchLiveGame(forceView) {
    const next = nextGameFor(state.userTeamId || viewTeamId());
    if (!next || !next.game) { toast("No upcoming game on the slate."); return null; }
    const g = next.game;
    if (forceView) {
      ui.replayView = forceView;
      if (window.AFAGameDay && AFAGameDay.setSettings) AFAGameDay.setSettings({ replayView: forceView });
    }
    const view = ui.replayView || "aerial";
    function timelineReady(tl) {
      return !!(tl && ((Array.isArray(tl) && tl.length) || (tl.events && tl.events.length)));
    }
    if (!g.played && coachSideForGame(g) && view !== "off") startLiveWatch(g);
    else if (!g.played) simGame(g, { timeline: view !== "off", keepPbp: true });
    else if ((!g.pbp || !g.pbp.length) || (!timelineReady(g.timeline) && view !== "off")) {
      const shadow = { home: g.home, away: g.away, played: false, playoff: !!g.playoff };
      simGame(shadow, { timeline: true, injuries: false, keepPbp: true });
      g.timeline = g.timeline || shadow.timeline;
      g.pbp = g.pbp || shadow.pbp;
      g.box = g.box || shadow.box;
      if (shadow.hs != null && g.hs == null) { g.hs = shadow.hs; g.as = shadow.as; }
    }
    state.lastWatchedGame = g;
    save();
    return g;
  }

  // Short simulated play-by-play summary kept with each game (and in the save):
  // scoring plays, turnovers, big plays, injuries. Simulated AFA events only.
  function buildPlayLog(result, g) {
    const plays = (result && result.plays) || [];
    const name = (side) => { const t = teamById(side === "home" ? g.home : g.away); return t ? t.abbr || t.nick : side; };
    const clock = (sec) => { sec = Math.max(0, sec | 0); return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); };
    const lines = [];
    plays.forEach((p) => {
      if (!p) return;
      const score = p.touchdown || (p.fg && p.made !== false && p.fgGood !== false && p.points !== 0) || p.safety;
      const key = score || p.interception || p.fumble || (Math.abs(p.yards || 0) >= 30 && !p.punt && !p.kickoff);
      if (!key) return;
      const tag = p.touchdown ? "TD" : p.fg ? "FG" : p.safety ? "SAF" : p.interception ? "INT" : p.fumble ? "FUM" : "BIG";
      const text = String(p.label || p.text || p.desc || "").replace(/\s+/g, " ").trim();
      if (!text) return;
      lines.push({ q: p.quarter || p.period || null, clock: p.clockBefore != null ? clock(p.clockBefore) : "", team: name(p.side), tag: tag,
        text: text.slice(0, 140), score: p.homeScore != null ? name("away") + " " + p.awayScore + " · " + name("home") + " " + p.homeScore : "" });
    });
    const inj = ((result && result.injuries) || []).slice(0, 4).map((x) => ({ q: x.quarter || null, clock: "", team: "", tag: "INJ",
      text: String((x.name || (x.player && x.player.name) || (playerById(x.playerId || x.id) || {}).name || "A player") + " injured" + (x.injury || x.type ? " (" + (x.injury || x.type) + ")" : "") + (x.gamesOut || x.games ? ", out " + (x.gamesOut || x.games) + " wk" : "")), score: "" }));
    return lines.slice(0, 14).concat(inj);
  }
  function playLogHtml(g) {
    const log = g && g.playLog;
    if (!log || !log.length) return "";
    return `<div class="play-log"><h4>Play-by-play <span class="sim-tag">Simulated</span></h4><ol>${log.map((l) =>
      `<li class="pl-${l.tag.toLowerCase()}"><span class="pl-tag">${l.tag}</span><span class="pl-when">${l.q ? "Q" + l.q : ""} ${l.clock}</span><span class="pl-text">${l.team ? "<b>" + l.team + "</b> " : ""}${l.text}${l.score ? ` <em>${l.score}</em>` : ""}</span></li>`).join("")}</ol></div>`;
  }

  function boxScoreTable(g) {
    const rows = g.statRows || [];
    if (!rows.length) return `<p class="help">${g && g.live ? "Box score fills in when this simulated game is final." : "Simulated final: no player lines were stored for this game."}</p>`;
    const cols = [["name", "Player"], ["pos", "Pos"], ["passYd", "Pass"], ["rushYd", "Rush"], ["recYd", "Rec"], ["td", "TD"]];
    const sorted = window.AFASort ? AFASort.sort(rows, "box-score", "td", "desc") : rows;
    const head = window.AFASort ? AFASort.head("box-score", cols) : "";
    const menu = window.AFASort ? AFASort.select("box-score", cols) : "";
    return menu + `<div class="pool-scroll"><table class="player-table"><thead>${head}</thead><tbody>` +
      sorted.map((row) => `<tr><td class="name-col">${row.name}</td><td>${row.pos}</td><td>${row.passYd}</td><td>${row.rushYd}</td><td>${row.recYd}</td><td>${row.td}</td></tr>`).join("") +
      `</tbody></table></div><p class="help">These lines are simulated for this AFA game. They are not NFL stats.</p>`;
  }

  function liveCallAllowed(kind, sit) {
    sit = sit || {};
    const late = (sit.quarter === 2 || sit.quarter === 4 || sit.quarter === 5) && (sit.clock | 0) <= 120;
    if (kind === "spike") return late && (sit.clock | 0) > 0;
    if (kind === "kneel") {
      const mine = coachSideForGame(liveWatch && liveWatch.game);
      const lead = mine === "home" ? (sit.homeScore || 0) > (sit.awayScore || 0) : (sit.awayScore || 0) > (sit.homeScore || 0);
      return late && lead;
    }
    return true;
  }

  function livePlayFeedHTML(g) {
    const plays = (g && g.pbp) || [];
    if (!plays.length) return `<p class="help">The opening kickoff will land here.</p>`;
    const rows = plays.slice(-12).map((p) => {
      const club = teamById(p.side === "away" ? g.away : g.home);
      const text = String(p.label || p.kind || "Play").replace(/\s+/g, " ");
      return `<li><b>${club ? club.abbr : ""}</b> Q${p.quarter || 1} · ${esc(text)} · ${p.awayScore != null ? p.awayScore : ""}–${p.homeScore != null ? p.homeScore : ""}</li>`;
    }).join("");
    return `<div class="play-log"><h4>Play feed <span class="sim-tag">Simulated</span></h4><ol>${rows}</ol></div>`;
  }

  function scorebugHTML(g) {
    const home = teamById(g.home), away = teamById(g.away);
    const last = (g.pbp && g.pbp.length) ? g.pbp[g.pbp.length - 1] : null;
    const sit = liveWatch && liveWatch.game === g ? (liveWatch.live.situation || {}) : {};
    const quarter = sit.quarter || (last && last.quarter) || 1;
    const clock = sit.clock != null ? sit.clock : (last && last.clockAfter != null ? last.clockAfter : 900);
    const down = sit.down || (last && last.down) || 1;
    const dist = sit.distance || (last && last.distance) || 10;
    const ball = sit.yardline != null ? sit.yardline : (last && last.postYardline != null ? last.postYardline : 25);
    const possSide = sit.possession || (last && last.side) || "home";
    const poss = possSide === "away" ? away : home;
    const toH = last && last.timeoutsHome != null ? last.timeoutsHome : 3;
    const toA = last && last.timeoutsAway != null ? last.timeoutsAway : 3;
    const clockTxt = window.AFAGameDay && AFAGameDay.clockFmt ? AFAGameDay.clockFmt(clock || 0) : String(clock);
    return `<div class="gd-scorebug" id="gd-live-bug">
      <div class="gd-side">${logoImg(away, "sm")}<span>${esc(away.abbr)}</span><b>${g.as || 0}</b><small>TO ${toA}</small></div>
      <div class="gd-mid"><div>Q${quarter} · ${clockTxt}</div><div>${down}&amp;${dist} · ball ${ball} · <span class="poss">${esc(poss.abbr)} ball</span></div></div>
      <div class="gd-side"><small>TO ${toH}</small><b>${g.hs || 0}</b><span>${esc(home.abbr)}</span>${logoImg(home, "sm")}</div>
    </div>`;
  }
  function driveSummaryHTML(g) {
    const plays = g.pbp || [];
    if (!plays.length) return `<p class="help">Drive summaries appear after a watched or quick-simmed game.</p>`;
    const drives = {};
    plays.forEach((p) => {
      if (!p || p.kind === "kickoff") return;
      const id = p.driveId || 0;
      if (!drives[id]) drives[id] = { side: p.side, plays: 0, yards: 0, result: "Drive" };
      drives[id].plays += 1;
      drives[id].yards += Number(p.yards) || 0;
      if (p.touchdown) drives[id].result = "Touchdown";
      else if (p.fg) drives[id].result = "Field goal";
      else if (p.interception || p.fumble) drives[id].result = "Turnover";
      else if (p.punt) drives[id].result = "Punt";
    });
    const rows = Object.keys(drives).slice(0, 16).map((id) => {
      const d = drives[id];
      const club = teamById(d.side === "home" ? g.home : g.away);
      return `<li><b>${club ? club.abbr : d.side}</b> · ${d.plays} plays · ${d.yards} yds · ${d.result}</li>`;
    }).join("");
    return `<div class="drive-sum"><h4>Drive summaries <span class="sim-tag">Simulated</span></h4><ol>${rows}</ol></div>`;
  }
  function coachPanelHTML(team) {
    if (liveWatch && liveWatch.live && !liveWatch.live.done) {
      const pending = liveWatch.live.pending;
      const sit = liveWatch.live.situation || {};
      const label = pending && pending.label ? pending.label : ("Q" + (sit.quarter || 1));
      let buttons = "";
      if (pending && pending.kind === "fourth") {
        buttons = `<button class="btn btn-sm btn-primary" data-live-fourth="go" type="button">Go for it</button>
          <button class="btn btn-sm" data-live-fourth="punt" type="button">Punt</button>
          <button class="btn btn-sm" data-live-fourth="fg" type="button">Field goal</button>`;
      } else if (pending && pending.kind === "pat") {
        buttons = `<button class="btn btn-sm btn-primary" data-live-pat="kick" type="button">Kick PAT</button>
          <button class="btn btn-sm" data-live-pat="two" type="button">Try 2</button>`;
      } else if (pending && pending.kind === "playcall") {
        buttons = `<span class="help">Choose a play in the on-field playbook.</span>`;
      } else {
        buttons = `<button class="btn btn-sm" data-live-continue type="button">Continue</button>`;
      }
      const liveGame = liveWatch.game;
      const opp = liveGame ? (liveGame.home === (state.userTeamId || team.id) ? teamById(liveGame.away) : teamById(liveGame.home)) : null;
      return `<section class="panel coach-calls live-coach"><div class="panel-h"><strong>${opp ? esc(displayName(opp)) : "On the sideline"} · ${liveGame ? ((liveGame.as || 0) + "–" + (liveGame.hs || 0)) : ""}</strong><span class="help">Q${sit.quarter || 1} · Simulated</span></div>
        <div class="panel-b">
          <p class="help">${esc(label)} · ${pending ? (pending.kind === "pat" ? "Touchdown. Choose the try." : pending.kind === "playcall" ? "Choose the next offensive or defensive play." : "Fourth down. Choose the call.") : "Game in progress."}</p>
          <div class="btn-row">${buttons}
            <button class="btn btn-sm" data-live-timeout type="button">Timeout</button>
            ${liveCallAllowed("spike", sit) ? `<button class="btn btn-sm" data-live-spike type="button">Spike</button>` : ""}
            ${liveCallAllowed("kneel", sit) ? `<button class="btn btn-sm" data-live-kneel type="button">Kneel</button>` : ""}
          </div>
          ${livePlayFeedHTML(liveWatch.game)}
        </div></section>`;
    }
    const next = nextGameFor(state.userTeamId || team.id);
    const g = next && next.game;
    if (!g || g.played) return `<p class="help">Coaching calls unlock on your next unplayed game.</p>`;
    return `<section class="panel coach-calls"><div class="panel-h"><strong>Coach the next game</strong><span class="help">Simulated</span></div>
      <div class="panel-b btn-row">
        <button class="btn btn-sm" data-coach-fourth="go" type="button">4th: Go</button>
        <button class="btn btn-sm" data-coach-fourth="punt" type="button">4th: Punt</button>
        <button class="btn btn-sm" data-coach-fourth="fg" type="button">4th: Field goal</button>
        <button class="btn btn-sm" data-coach-pat="kick" type="button">PAT kick</button>
        <button class="btn btn-sm" data-coach-pat="two" type="button">Try 2</button>
        <button class="btn btn-sm" data-coach-timeout type="button">Call timeout</button>
      </div>
      <p class="help" id="coach-call-status">${coachStatusText(g)}</p></section>`;
  }
  function coachStatusText(g) {
    const c = g && g.coachCalls;
    if (!c) return "No coaching calls stored. The staff will use its normal plan.";
    const tos = c.timeouts ? Object.keys(c.timeouts).length : 0;
    return "Stored calls: 4th " + (c.fourthDefault || "staff") + ", try " + (c.patDefault || "kick") + ", timeouts " + tos + ". Simulated.";
  }

  let livePlayTimer = null;
  function stopLivePlayback() {
    if (livePlayTimer) { clearInterval(livePlayTimer); livePlayTimer = null; }
  }
  function livePlaysFor(g) {
    if (liveWatch && liveWatch.game === g) return liveWatch.live.plays || [];
    return (g && g.pbp) || [];
  }
  function liveCursorFor(g, plays) {
    if (ui.liveCursor == null) return plays.length;
    return Math.max(0, Math.min(plays.length, ui.liveCursor));
  }
  function liveGameHTML(g) {
    if (!g || !window.AFALiveGame) return "";
    const plays = livePlaysFor(g);
    const cursor = liveCursorFor(g, plays);
    const shown = AFALiveGame.visiblePlays(plays, cursor);
    const liveSit = liveWatch && liveWatch.game === g && cursor >= plays.length ? liveWatch.live.situation : null;
    const livePending = liveWatch && liveWatch.game === g && liveWatch.live.pending && liveWatch.live.pending.kind === "playcall"
      ? liveWatch.live.pending : null;
    const week = (state.schedule || [])[Math.max(0, (state.week || 1) - 1)] || [];
    return AFALiveGame.render({
      game: g,
      home: teamById(g.home),
      away: teamById(g.away),
      plays: shown,
      liveSit: liveSit,
      pendingCall: livePending,
      coachSide: coachSideForGame(g),
      records: records(),
      weekGames: week,
      teamById: teamById,
      tab: ui.liveTab || "live",
      paused: ui.livePaused !== false,
      pregameWP: 0.5,
      final: !!(g.played && cursor >= plays.length && !(liveWatch && liveWatch.game === g && !liveWatch.live.done)),
      boxHtml: boxScoreTable(g)
    });
  }
  function ensureGamePbp(g) {
    if (!g) return g;
    if (g.pbp && g.pbp.length) return g;
    if (g.played) {
      const shadow = { home: g.home, away: g.away, played: false, playoff: !!g.playoff };
      simGame(shadow, { timeline: false, injuries: false, keepPbp: true });
      g.pbp = shadow.pbp;
      g.box = g.box || shadow.box;
      g.statRows = g.statRows && g.statRows.length ? g.statRows : shadow.statRows;
    }
    return g;
  }
  function openLiveGame(g, opts) {
    opts = opts || {};
    if (!g) return;
    ensureGamePbp(g);
    state.lastWatchedGame = g;
    const plays = livePlaysFor(g);
    ui.liveCursor = opts.fromStart ? Math.min(1, plays.length) : plays.length;
    ui.livePaused = true;
    ui.liveTab = "live";
    stopLivePlayback();
  }
  function advanceLiveCursor(mode) {
    const g = state.lastWatchedGame;
    if (!g) return;
    const watching = liveWatch && liveWatch.game === g && !liveWatch.live.done;
    if (watching) {
      if (liveWatch.live.pending) liveWatch.live.decide(null);
      else liveWatch.live.advance();
      if (mode === "drive") {
        const startId = (liveWatch.live.plays.slice(-1)[0] || {}).driveId;
        let guard = 0;
        while (liveWatch && !liveWatch.live.done && !liveWatch.live.pending && guard++ < 24) {
          const last = liveWatch.live.plays.slice(-1)[0];
          if (last && last.driveId !== startId && guard > 1) break;
          liveWatch.live.advance();
        }
      }
      if (mode === "end") finishLiveWithStaff();
      else if (liveWatch && liveWatch.live.done) finishLiveWatch();
      else if (liveWatch) syncLiveGameView(liveWatch.game, liveWatch.live);
      ui.liveCursor = livePlaysFor(state.lastWatchedGame).length;
      return;
    }
    ensureGamePbp(g);
    const plays = g.pbp || [];
    let cursor = liveCursorFor(g, plays);
    if (mode === "end") cursor = plays.length;
    else if (mode === "drive") {
      const start = plays[Math.max(0, cursor - 1)];
      const startId = start ? start.driveId : null;
      while (cursor < plays.length) {
        cursor += 1;
        const p = plays[cursor - 1];
        if (p && startId != null && p.driveId !== startId) break;
      }
    } else cursor = Math.min(plays.length, cursor + 1);
    ui.liveCursor = cursor;
  }
  function toggleLivePlayback() {
    ui.livePaused = ui.livePaused === false;
    stopLivePlayback();
    if (ui.livePaused) return;
    livePlayTimer = setInterval(() => {
      const g = state.lastWatchedGame;
      if (!g) { stopLivePlayback(); return; }
      const plays = livePlaysFor(g);
      const doneLive = !(liveWatch && liveWatch.game === g && !liveWatch.live.done);
      if (doneLive && liveCursorFor(g, plays) >= plays.length) {
        ui.livePaused = true;
        stopLivePlayback();
        renderHub();
        return;
      }
      advanceLiveCursor("step");
      renderHub();
    }, 850);
  }

  /* ===== One Game Day screen: 3 phases, 3 modes, one GameState (v0.1.64) ===== */
  var GAMEDAY_TABS = ["gameday", "sim", "gameplan"];

  function gdModeOf() {
    state.gdMode = state.gdMode || {};
    const id = state.userTeamId || viewTeamId();
    if (!state.gdMode[id]) state.gdMode[id] = "full";
    return state.gdMode[id];
  }

  /* One GameState per game; the scoreboard, drive chart, win probability,
   * play cards and pixel field all read from this object. */
  function gdGameStateFor(g) {
    if (!window.AFAGameDayUI) return null;
    const key = g.home + "|" + g.away + "|" + (state.week || 1);
    const gs = AFAGameDayUI.createGameState(g, {
      key: key,
      home: teamById(g.home),
      away: teamById(g.away),
      mode: gdModeOf(),
      userTeamId: state.userTeamId || viewTeamId(),
      plays: (g && g.pbp) || []
    });
    AFAGameDayUI.syncFromPlays(gs, (g && g.pbp) || []);
    if (g.played) { gs.final = true; gs.phase = "postgame"; }
    return gs;
  }

  function gdStartGame() {
    const next = nextGameFor(state.userTeamId || viewTeamId());
    if (!next || !next.game) { toast("No upcoming game on the slate."); return; }
    const g = next.game;
    if (g.played) { openLiveGame(g, { fromStart: true }); save(); renderHub(); return; }
    const gs = gdGameStateFor(g);
    if (gs && gs.mode === "quick") {
      if (liveWatch && liveWatch.game === g) finishLiveWithStaff();
      else if (!g.played) simGame(g, { timeline: false, keepPbp: true });
      openLiveGame(g, { fromStart: true });
      ui.replayView = "off";
      gs.final = true; gs.phase = "postgame";
      save(); renderHub();
      return;
    }
    watchLiveGame(ui.replayView === "off" ? "aerial" : undefined);
    openLiveGame(g, { fromStart: true });
    if (gs) gs.phase = "live";
    save(); renderHub();
  }

  function gdSimToEnd() {
    const next = nextGameFor(state.userTeamId || viewTeamId());
    const g = (liveWatch && liveWatch.game) || (next && next.game) || state.lastWatchedGame;
    if (!g) return;
    if (liveWatch && liveWatch.game === g) finishLiveWithStaff();
    else if (!g.played) simGame(g, { timeline: false, keepPbp: true });
    ui.livePaused = true;
    stopLivePlayback();
    const gs = gdGameStateFor(g);
    if (gs) { gs.final = true; gs.phase = "postgame"; }
    save(); renderHub();
  }

  function gdContinue() {
    const week = state.schedule[state.week - 1] || [];
    if (!state.seasonDone && week.some((x) => x && !x.played)) { simWeek(); return; }
    renderHub();
  }

  function gdAdvance(mode) {
    ui.livePaused = true;
    stopLivePlayback();
    advanceLiveCursor(mode);
    renderHub();
  }

  /* The one main button: Start Game -> Play / Next Drive -> Sim to End -> Continue. */
  function gdMainAction() {
    const next = nextGameFor(state.userTeamId || viewTeamId());
    const g = (liveWatch && liveWatch.game) || (next && next.game) || state.lastWatchedGame;
    if (!g) { toast("No game on the slate."); return; }
    const watching = liveWatch && liveWatch.game === g && !liveWatch.live.done;
    if (!watching && !g.played) { gdStartGame(); return; }
    if (!watching && g.played) { gdContinue(); return; }
    const gs = gdGameStateFor(g);
    const sit = (liveWatch && liveWatch.live && liveWatch.live.situation) || {};
    const late = (sit.quarter === 4 || sit.quarter === 5) && (sit.clock | 0) <= 120;
    if (gs && gs.mode === "quick") { gdSimToEnd(); return; }
    if (late) { gdSimToEnd(); return; }
    gdAdvance(gs && gs.mode === "moments" ? "drive" : "step");
  }

  function gdMainLabel(g) {
    const watching = liveWatch && liveWatch.game === g && !liveWatch.live.done;
    if (!watching && g.played) return "Continue to next week";
    if (!watching) return "Start Game";
    const sit = (liveWatch && liveWatch.live && liveWatch.live.situation) || {};
    const late = (sit.quarter === 4 || sit.quarter === 5) && (sit.clock | 0) <= 120;
    if (late) return "Sim to End";
    const gs = gdGameStateFor(g);
    return gs && gs.mode === "full" ? "Play" : "Next Drive";
  }

  function bindGameDayKeyboard() {
    if (window.__gdKeys) return;
    window.__gdKeys = true;
    document.addEventListener("keydown", (e) => {
      if (!GAMEDAY_TABS.includes(ui.hubTab)) return;
      const t = e.target && e.target.tagName;
      if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT" || (e.target && e.target.isContentEditable)) return;
      if (e.key === " ") { e.preventDefault(); gdMainAction(); }
      else if (e.key === "n" || e.key === "N") { if (liveWatch && liveWatch.live && !liveWatch.live.done) gdAdvance("drive"); }
      else if (e.key === "s" || e.key === "S") { gdSimToEnd(); }
      else if (e.key === "t" || e.key === "T") { if (liveWatch) { liveWatch.live.callTimeout(); toast("Timeout called. Simulated."); } }
    });
  }

  function bindGameDayEvents() {
    document.querySelectorAll("[data-gd-mode]").forEach((b) => {
      b.onclick = () => {
        state.gdMode = state.gdMode || {};
        state.gdMode[state.userTeamId || viewTeamId()] = b.getAttribute("data-gd-mode");
        save();
        renderHub();
      };
    });
    const gdm = $("gd-main-btn");
    if (gdm) gdm.onclick = gdMainAction;
    const gse = $("gd-sim-end");
    if (gse) gse.onclick = gdSimToEnd;
    bindGameDayKeyboard();
  }

  function gdMatchupHTML(g, phase) {
    const home = teamById(g.home), away = teamById(g.away);
    const rec = records();
    const hr = rec[g.home] || { w: 0, l: 0, t: 0 }, ar = rec[g.away] || { w: 0, l: 0, t: 0 };
    const st = state.stadiums && state.stadiums[g.home] && state.stadiums[g.home].name ? state.stadiums[g.home].name : "Home field";
    const mid = phase === "pregame"
      ? `<div class="gd-vs">at ${esc(st)}</div>`
      : `<div class="gd-vs gd-score">${g.as | 0} – ${g.hs | 0}</div><span class="phase-chip">${phase === "live" ? "Live" : "Final"}</span>`;
    return `<div class="gd-team gd-away">${logoImg(away, "sm")}<div><strong>${esc(displayName(away))}</strong><span>${ar.w}-${ar.l}${ar.t ? "-" + ar.t : ""}</span></div></div>
      <div class="gd-mid2">${mid}</div>
      <div class="gd-team gd-home"><div><strong>${esc(displayName(home))}</strong><span>${hr.w}-${hr.l}${hr.t ? "-" + hr.t : ""}</span></div>${logoImg(home, "sm")}</div>`;
  }

  function gdPregameInjuriesHTML(g) {
    const hurt = [];
    [g.home, g.away].forEach((id) => {
      const roster = typeof rosterOf === "function" ? rosterOf(id) : [];
      (roster || []).forEach((pl) => {
        if (pl && (pl.currentInjury || pl.onIR)) hurt.push({ team: id, p: pl, inj: pl.currentInjury });
      });
    });
    if (!hurt.length) return `<section class="panel"><div class="panel-h"><strong>Injury report</strong></div><div class="panel-b empty-state"><strong>No injuries. Everyone's healthy.</strong></div></section>`;
    return `<section class="panel"><div class="panel-h"><strong>Injury report</strong><span class="help">Flagged before kickoff</span></div><div class="panel-b"><ul class="gd-inj-list">
      ${hurt.slice(0, 10).map((x) => { const t = teamById(x.team); return `<li>${logoImg(t, "sm")} <strong>${esc(x.p.name || "Player")}</strong> <span>${esc(x.p.pos || "")} · ${esc(String((x.inj && (x.inj.name || x.inj.type || x.inj.label)) || "Injury").replace(/_/g, " "))}${x.p.onIR ? ", IR" : (x.inj && x.inj.gamesRemaining != null ? ", out " + x.inj.gamesRemaining + " wk" : "")}</span></li>`; }).join("")}
    </ul><div class="btn-row"><button class="btn btn-sm" data-home-tab="lineup" type="button">Open depth chart</button></div></div></section>`;
  }

  function gdPixelFieldHTML(g) {
    const hasTl = !!(g && g.timeline && ((g.timeline.events || g.timeline).length));
    const views = ["aerial", "sideline", "suite", "off"];
    return `<section class="panel gd-pixel"><div class="panel-h"><strong>Pixel field</strong>
      <span class="lineup-toggle" id="replay-view-toggle">${views.map((v) => `<button class="btn btn-sm ${ui.replayView === v ? "on" : ""}" data-replay="${v}">${v}</button>`).join("")}</span></div>
      <div class="panel-b">${hasTl && ui.replayView !== "off" ? `<div class="gd-field-wrap"><canvas id="gameday-replay" width="960" height="420"></canvas></div>` : `<p class="help">The pixel replay fills in as plays run. Simulated.</p>`}</div></section>`;
  }

  function gdPhilosophyHTML(team) {
    const phil = teamPhilosophy(team.id) || { offense: {}, defense: {} };
    return `<div class="panel gd-phil" style="margin-top:12px"><div class="panel-h"><strong>Team philosophy · ${displayName(team)}</strong></div>
      <div class="panel-b" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">
        <label>Run/Pass <input type="range" min="0.35" max="0.75" step="0.01" id="phil-runpass" value="${phil.offense.runPass ?? 0.57}"></label>
        <label>Aggro <input type="range" min="0" max="1" step="0.01" id="phil-agg" value="${phil.offense.aggressiveness ?? 0.5}"></label>
        <label>Risk <input type="range" min="0" max="1" step="0.01" id="phil-risk" value="${phil.offense.risk ?? 0.4}"></label>
        <label>Blitz <input type="range" min="0" max="0.6" step="0.01" id="phil-blitz" value="${phil.defense.blitzRate ?? 0.28}"></label>
        <button class="btn btn-sm btn-primary" id="btn-save-phil">Save philosophy</button>
      </div></div>`;
  }

  function gdRecapText(g) {
    const home = teamById(g.home), away = teamById(g.away);
    const hs = g.hs | 0, as = g.as | 0;
    const win = hs >= as ? home : away, lose = win === home ? away : home;
    const last = (g.pbp || []).slice(-1)[0] || {};
    return displayName(win) + " took it " + Math.max(hs, as) + "–" + Math.min(hs, as) + " over " + displayName(lose) +
      ". " + (last && last.label ? String(last.label).replace(/\s+/g, " ") + " closed it out. " : "") +
      "Simulated AFA result — not a real game.";
  }

  function gdPostgameHTML(g, team) {
    const home = teamById(g.home), away = teamById(g.away);
    const rows = (g.statRows || []).slice();
    const potg = rows
      .map((r) => ({ r, pts: (Number(r.passYd) || 0) * 0.04 + ((Number(r.rushYd) || 0) + (Number(r.recYd) || 0)) * 0.1 + (Number(r.td) || 0) * 6 }))
      .sort((a, b) => b.pts - a.pts)[0];
    const injLines = (g.playLog || []).filter((x) => x && x.tag === "INJ").slice(0, 5);
    return `<section class="panel gd-final"><div class="panel-h"><strong>Final · ${esc(displayName(away))} ${g.as | 0} – ${g.hs | 0} ${esc(displayName(home))}</strong><span class="sim-tag">Simulated</span></div>
      <div class="panel-b">
        ${scorebugHTML(g)}
        ${potg ? `<div class="gd-potg"><strong>Player of the game</strong><span>${esc(potg.r.name || "Player")} · ${esc(potg.r.pos || "")} · ${potg.r.passYd | 0} pass yd, ${potg.r.rushYd | 0} rush yd, ${potg.r.recYd | 0} rec yd, ${potg.r.td | 0} TD</span></div>` : ""}
        ${driveSummaryHTML(g)}
        ${boxScoreTable(g)}
        ${injLines.length ? `<div class="gd-injuries"><h4>Injuries</h4><ul>${injLines.map((x) => `<li>${esc(x.text || "")}</li>`).join("")}</ul></div>` : `<div class="empty-state"><strong>No injuries in this game.</strong></div>`}
        <p class="gd-recap"><strong>Recap</strong> <span class="sim-tag">Simulated</span><br>${esc(gdRecapText(g))}</p>
      </div></section>`;
  }

  function renderGameDayHTML(team, legacyTab) {
    if (!window.AFAGameDay || !window.AFAGameDayUI) return `<p class="help">Game day isn't available right now.</p>`;
    const next = nextGameFor(state.userTeamId || (team && team.id));
    const g = (state.lastWatchedGame && !state.lastWatchedGame.played ? state.lastWatchedGame : null) || (next && next.game) || state.lastWatchedGame;
    if (!g) return `<div class="madden-head"><h2>Game Day</h2></div><p class="help">No game on the slate.</p>`;
    ensureGamePbp(g);
    const gs = gdGameStateFor(g);
    const watching = liveWatch && liveWatch.game === g && !liveWatch.live.done;
    const phase = watching ? "live" : (g.played ? "postgame" : "pregame");
    if (gs) gs.phase = phase;
    const modeBtn = (m) => `<button class="btn btn-sm ${gs && gs.mode === m ? "btn-primary" : ""}" data-gd-mode="${m}" type="button">${AFAGameDayUI.MODE_LABELS[m]}</button>`;
    let html = `<div class="madden-head"><h2>Game Day</h2><span class="help">Week ${state.week} · Simulated AFA broadcast${legacyTab && legacyTab !== "gameday" ? " · opened from an old link" : ""}</span></div>`;
    html += `<div class="gd-matchup" id="gd-matchup">${gdMatchupHTML(g, phase)}</div>`;
    if (phase === "pregame") {
      html += `<section class="panel gd-mode-panel"><div class="panel-h"><strong>How do you want to play it?</strong><span class="help">Remembered for this club</span></div>
        <div class="panel-b btn-row">${["quick", "moments", "full"].map(modeBtn).join("")}</div></section>`;
      html += gdPregameInjuriesHTML(g);
      html += `<section class="panel gd-plan"><div class="panel-h"><strong>Game plan</strong><span class="help">Applies to this week's sim</span></div><div class="panel-b">${gameplanHTML(team)}</div></section>`;
      html += gdPhilosophyHTML(team);
    } else if (phase === "live") {
      html += `<div class="gd-sticky-bug" id="gd-sticky">${scorebugHTML(g)}</div>`;
      html += `<div class="gd-live-grid"><div class="gd-field-col">${gdPixelFieldHTML(g)}${coachPanelHTML(team)}</div><div class="gd-cards-col">${liveGameHTML(g)}</div></div>`;
    } else {
      html += gdPostgameHTML(g, team);
    }
    html += `<div class="gd-controlbar" id="gd-controls"><button class="btn btn-primary gd-main" id="gd-main-btn" type="button">${gdMainLabel(g)}</button>${phase === "live" ? `<button class="btn" id="gd-sim-end" type="button">Sim to End</button>` : ""}</div>`;
    html += `<div id="gamedayMount" hidden></div>`;
    return html;
  }

  function renderHubLineupHTML(team) {
    // Reuse Madden depth + O/D lineup builders from the draft room
    const depth = renderDepthHTML(team).replace(/<button[^>]*data-back-board[^>]*>[\s\S]*?<\/button>/, "");
    const lineup = renderLineupHTML(team).replace(/<button[^>]*data-back-board[^>]*>[\s\S]*?<\/button>/, "");
    return `<div class="hub-lineup">
      <p class="help" style="margin-top:0">Set your club the way you would in Madden Franchise — depth chart left, offensive / defensive lineup below. Numbers are real NFL jerseys.</p>
      ${depth}
      <div style="height:16px"></div>
      ${lineup}
    </div>`;
  }

  function renderStandingsHTML() {
    const rec = records();
    const sortFn = (a, b) => window.AFAFranchise
      ? AFAFranchise.compareClubs(a, b, { records: rec, schedule: state.schedule })
      : ((rec[b.id].w + rec[b.id].t * 0.5) - (rec[a.id].w + rec[a.id].t * 0.5)) || ((rec[b.id].pf - rec[b.id].pa) - (rec[a.id].pf - rec[a.id].pa));
    const you = state.userTeamId;
    const confHTML = ["Eastern", "Western"].map((conf) => {
      const divs = DIVISIONS[conf].map((div) => {
        const rows = TEAMS.filter((t) => t.conference === conf && t.division === div).sort(sortFn);
        return `<table class="div-table">
          <caption>${div}</caption>
          <thead><tr><th>Team</th><th>W</th><th>L</th><th>T</th><th>PF</th><th>PA</th></tr></thead>
          <tbody>
            ${rows.map((t, i) => {
              const r = rec[t.id];
              return `<tr class="${t.id === you ? "you" : ""}">
                <td style="display:flex;align-items:center;gap:8px" data-peek-team="${t.id}">${i + 1}. ${logoImg(t, "sm")} ${t.city} ${t.nick}</td>
                <td class="rec">${r.w}</td><td class="rec">${r.l}</td><td class="rec">${r.t}</td>
                <td class="rec">${r.pf}</td><td class="rec">${r.pa}</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>`;
      }).join("");
      return `<div class="conf-block"><h2>${conf} Conference</h2>${divs}</div>`;
    }).join("");
    let bracket = "";
    if (state.playoffs && state.playoffs.year === state.seasonYear) {
      const po = state.playoffs;
      const gLine = (g) => {
        if (!g) return "";
        const h = teamById(g.home); const a = teamById(g.away);
        const w = g.winner ? teamById(g.winner) : null;
        return `<div class="match" style="margin:6px 0"><div class="wk">${g.round}${g.seedH ? " · #" + g.seedH + " vs #" + g.seedA : ""}</div>
          <div class="side ${g.winner===g.away?"winner":""}"><div class="nm">${logoImg(a,"sm")} ${a.abbr}</div><div class="sc">${g.as}</div></div>
          <div class="side ${g.winner===g.home?"winner":""}"><div class="nm">${logoImg(h,"sm")} ${h.abbr}</div><div class="sc">${g.hs}</div></div>
          ${w ? `<div class="help">Winner: ${w.city} ${w.nick}</div>` : ""}</div>`;
      };
      bracket = `<div class="panel-b" style="margin-top:16px"><h2>Playoffs · ${po.year}</h2>` +
        ["Eastern","Western"].map((conf) => {
          const c = po.conferences[conf];
          const seeds = (c.seeds||[]).map((s) => "#" + s.seed + " " + teamById(s.id).abbr + (s.divWinner?" (div)":"")).join(" · ");
          return `<div class="conf-block"><h3>${conf}</h3><p class="help">${seeds}</p>
            <div class="help">Wild Card</div>${(c.wildcard||[]).map(gLine).join("")}
            <div class="help">Divisional</div>${(c.divisional||[]).map(gLine).join("")}
            <div class="help">Conference</div>${gLine(c.conference)}</div>`;
        }).join("") +
        `<div class="conf-block"><h3>AFA Championship</h3>${gLine(po.championship)}</div></div>`;
    }
    const history = (state.seasonHistory || []).slice().reverse().map((row) => {
      const champ = row.champion && teamById(row.champion);
      return `<li><span class="eyebrow">Simulated AFA</span> ${row.year} champion: ${champ ? esc(displayName(champ)) : "—"}. Records and leaders are archived from that simulated season.</li>`;
    }).join("");
    const histHTML = history ? `<div class="panel" style="margin-top:16px"><div class="panel-h"><strong>Season history</strong><span class="help">Simulated</span></div><div class="panel-b"><ul class="afa-news-feed">${history}</ul></div></div>` : "";
    return `<div class="standings-wrap"><p class="help">Simulated AFA season. Tiebreakers are wins, head-to-head, point differential, then points scored.</p>${confHTML}${bracket}${histHTML}</div>`;
  }

  function slateWeekNumber() {
    const max = Math.max(1, (state.schedule && state.schedule.length) || SEASON_WEEKS);
    let n = Number(ui.slateWeek) || Number(state.week) || 1;
    if (n < 1) n = 1;
    if (n > max) n = max;
    return n;
  }

  function renderSlateHTML() {
    const view = slateWeekNumber();
    const current = state.seasonDone ? SEASON_WEEKS : (Number(state.week) || 1);
    const week = (state.schedule && state.schedule[view - 1]) || [];
    const byes = week.byes || [];
    const place = view === current ? "Current week" : (view < current ? "Earlier week" : "Later week");
    const simHere = view === current && !state.seasonDone && week.length;
    return `<div class="panel-h slate-nav">
      <button type="button" class="btn btn-sm" data-slate-week="${view - 1}" ${view <= 1 ? "disabled" : ""}>Previous week</button>
      <strong>Week ${view} slate</strong>
      <button type="button" class="btn btn-sm" data-slate-week="${view + 1}" ${view >= SEASON_WEEKS ? "disabled" : ""}>Next week</button>
      <span class="help">${place}${state.seasonDone && view === SEASON_WEEKS ? " · Season final" : ""} · ${week.length} games${byes.length ? " · Byes: " + byes.map((id) => teamById(id).abbr).join(", ") : ""}</span>
      ${simHere ? '<button type="button" class="btn btn-sm btn-live" id="btn-slate-sim">Simulate this week</button>' : ""}
    </div>
    ${!state.seasonDone && state.schedule && state.schedule.length ? `<div class="quick-sim">
      <label for="quick-sim-week">Quick sim</label>
      <select id="quick-sim-week">${Array.from({ length: SEASON_WEEKS - current + 1 }, (_, i) => current + i).map((w) => `<option value="${w}">${w === SEASON_WEEKS ? "Through week " + w + " (season end)" : "Through week " + w}</option>`).join("")}</select>
      <button type="button" class="btn btn-sm btn-primary" id="btn-quick-sim">Go</button>
      <span class="help">Simulated AFA games. Stops early if the season ends.</span>
    </div>` : ""}
      <div class="slate" style="margin-top:12px">
        ${week.map((g) => {
          const h = teamById(g.home); const a = teamById(g.away);
          const hw = g.played && g.hs > g.as;
          const aw = g.played && g.as > g.hs;
          const mine = state.userTeamId && (g.home === state.userTeamId || g.away === state.userTeamId);
          return `<div class="match">
            <div class="wk">${g.played ? "Final" : "Upcoming"} · ${a.abbr} @ ${h.abbr}${mine ? ' · <button class="btn btn-sm" data-watch-game="' + g.home + '|' + g.away + '">Watch</button>' : ""}</div>
            <div class="side ${aw ? "winner" : ""}" data-peek-team="${a.id}"><div class="nm">${logoImg(a, "sm")} ${a.city} ${a.nick}</div><div class="sc">${g.played ? g.as : ""}</div></div>
            <div class="side ${hw ? "winner" : ""}" data-peek-team="${h.id}"><div class="nm">${logoImg(h, "sm")} ${h.city} ${h.nick}</div><div class="sc">${g.played ? g.hs : ""}</div></div>
          </div>`;
        }).join("")}
      </div>
      ${(() => { const mine = week.find((g) => g.played && state.userTeamId && (g.home === state.userTeamId || g.away === state.userTeamId)); return mine && mine.playLog && mine.playLog.length ? `<div class="panel" style="margin-top:12px"><div class="panel-b">${playLogHtml(mine)}</div></div>` : ""; })()}`;
  }

  // Quick sim: simulate whole weeks through week n (inclusive) without opening each game.
  function simToWeek(n) {
    n = Math.max(1, Math.min(SEASON_WEEKS, Number(n) || state.week));
    let guard = 0;
    const start = state.week;
    while (!state.seasonDone && state.week <= n && guard < 25) {
      const week = state.schedule[state.week - 1];
      if (!week) break;
      week.forEach((g) => { if (!g.played) simGame(g); });
      if (state.week >= SEASON_WEEKS) { state.seasonDone = true; endSeasonRecalibrate(); break; }
      state.week += 1;
      advanceInjuryWeek();
      guard += 1;
      try { shopCpuWeek(); } catch (e) {}
    }
    save();
    toast(state.seasonDone ? "Regular season complete. Simulated results." : "Simulated weeks " + start + "–" + (state.week - 1) + ". Simulated results.");
    ui.slateWeek = state.seasonDone ? SEASON_WEEKS : state.week;
    ui.hubTab = state.seasonDone ? "standings" : "slate";
    renderHub();
  }

  function renderRosterHTML(team) {
    const roster = rosterOf(team.id).map((p) => Object.assign({}, p, { cap: p.contract ? p.contract.capHit : null }));
    const columns = [["ovr", "OVR"], ["name", "Player"], ["pos", "Pos"], ["age", "Age"], ["cap", "Cap"]];
    const table = playerTable("roster", roster, columns, (p) => `<tr data-scout="${p.id}" data-player-id="${p.id}">
      <td class="${ovrClass(p.ovr)}">${p.ovr}</td>
      <td class="name-col" data-profile="${p.id}"><span class="jersey">#${jerseyNum(p)}</span> ${p.name}${progressionArrow(p)}${gradeDeltaBadge(p)}${p.onIR ? ' <span class="ir-tag">IR</span>' : ""}</td>
      <td><span class="pos-pill pos-${p.pos}">${p.pos}</span></td>
      <td>${p.age}</td>
      <td>${p.contract ? formatMoney(p.contract.capHit) : "—"} <button class="btn btn-sm" data-cut="${p.id}">Cut</button></td>
    </tr>`);
    const avg = roster.length ? Math.round(roster.reduce((s, p) => s + p.ovr, 0) / roster.length) : "—";
    const hit = teamCapHit(team.id);
    const cap = state.salaryCap || AFA_CAP;
    const over = hit > cap;
    const hc = coachById(state.coachAssign[team.id]);
    return `<p class="help">Head coach: ${hc ? hc.name + " (" + hc.ovr + " OVR, " + hc.style + ")" : "Vacant"} · Roster ${roster.length} · Avg ${avg} OVR · Cap ${formatMoney(hit)} / ${formatMoney(cap)}${over ? " <span class=\"cap-over\">OVER CAP</span>" : ""}</p>
      ${table}`;
  }

  // Madden Franchise-style trade value (tiers, age, depth, cornerstones)
  function scarcityWeight(pos) {
    const w = { QB: 1.35, OT: 1.18, DE: 1.15, CB: 1.12, WR: 1.08, DT: 1.06, TE: 1.05, LB: 1.04, S: 1.03, OG: 1.02, C: 1.02, RB: 0.92, K: 0.55, P: 0.5 };
    return w[pos] || 1;
  }

  function playerTradeValue(p) {
    if (!p) return 0;
    const M = window.AFASystems && window.AFASystems.market;
    if (M && typeof M.playerMarketValue === "function") {
      try {
        const v = M.playerMarketValue(p, { afaCap: state.salaryCap || AFA_CAP });
        if (typeof v === "number" && isFinite(v)) return Math.max(0, Math.round(v));
        if (v && typeof v.value === "number") return Math.max(0, Math.round(v.value));
        if (v && typeof v.total === "number") return Math.max(0, Math.round(v.total));
      } catch (e) { console.warn("market value", e); }
    }
    const o = Number(p.ovr) || 60;
    let tier;
    if (o >= 97) tier = 180 + (o - 97) * 35;
    else if (o >= 94) tier = 130 + (o - 94) * 16;
    else if (o >= 90) tier = 95 + (o - 90) * 8;
    else if (o >= 85) tier = 62 + (o - 85) * 6;
    else if (o >= 80) tier = 40 + (o - 80) * 4;
    else if (o >= 75) tier = 26 + (o - 75) * 2.5;
    else if (o >= 70) tier = 16 + (o - 70) * 1.8;
    else tier = Math.max(4, o * 0.18);
    const age = Number(p.age) || 27;
    let ageMul = 1;
    if (age <= 23) ageMul = 1.18;
    else if (age <= 26) ageMul = 1.1;
    else if (age <= 29) ageMul = 1.0;
    else if (age <= 32) ageMul = 0.88;
    else if (age <= 34) ageMul = 0.72;
    else ageMul = 0.55;
    return Math.round(tier * scarcityWeight(p.pos) * ageMul);
  }

  function depthAtPos(teamId, pos) {
    return rosterOf(teamId).filter((p) => p.pos === pos).slice().sort((a, b) => b.ovr - a.ovr);
  }

  function isCornerstone(teamId, p) {
    if (!p) return false;
    if (p.ovr >= 95) return true;
    if (p.pos === "QB" && p.ovr >= 88) {
      const qbs = depthAtPos(teamId, "QB");
      return qbs[0] && qbs[0].id === p.id;
    }
    const depth = depthAtPos(teamId, p.pos);
    return !!(depth[0] && depth[0].id === p.id && p.ovr >= 90);
  }

  function positionalNeedBonus(teamId, incoming, outgoingIds) {
    // Value of adding `incoming` after removing outgoing from this club
    const keep = rosterOf(teamId).filter((p) => !outgoingIds.includes(p.id));
    const atPos = keep.filter((p) => p.pos === incoming.pos).sort((a, b) => b.ovr - a.ovr);
    const starter = atPos[0];
    let bonus = 0;
    if (!starter) bonus += Math.round(playerTradeValue(incoming) * 0.35);
    else if (incoming.ovr >= starter.ovr + 3) bonus += Math.round(playerTradeValue(incoming) * 0.22);
    else if (incoming.ovr >= starter.ovr - 1 && atPos.length < 2) bonus += Math.round(playerTradeValue(incoming) * 0.08);
    else if (incoming.ovr + 4 < starter.ovr && atPos.length >= 2) bonus -= Math.round(playerTradeValue(incoming) * 0.12);
    // Cap roster bloat at a position
    if (atPos.length >= 4 && incoming.ovr < (starter ? starter.ovr - 2 : 99)) bonus -= 18;
    return bonus;
  }

  function giveAwayPenalty(teamId, leaving) {
    // CPU hates dumping a starter / cornerstone without a big haul
    let pen = 0;
    if (isCornerstone(teamId, leaving)) pen += Math.round(playerTradeValue(leaving) * 0.45);
    const depth = depthAtPos(teamId, leaving.pos);
    if (depth[0] && depth[0].id === leaving.id) {
      const next = depth[1];
      const drop = next ? leaving.ovr - next.ovr : leaving.ovr - 60;
      if (drop >= 8) pen += Math.round(playerTradeValue(leaving) * 0.2);
      else if (drop >= 4) pen += Math.round(playerTradeValue(leaving) * 0.1);
      if (!next) pen += 25;
    }
    return pen;
  }

  function packageFairness(givePlayers, getPlayers) {
    // Madden-ish: lopsided star-for-nobody packages get crushed
    const giveMax = Math.max(0, ...givePlayers.map((p) => p.ovr));
    const getMax = Math.max(0, ...getPlayers.map((p) => p.ovr));
    if (giveMax >= 90 && getMax < giveMax - 8 && getPlayers.length < 2) return -Math.round((giveMax - getMax) * 4);
    if (getMax >= 90 && giveMax < getMax - 8 && givePlayers.length < 2) return Math.round((getMax - giveMax) * 4);
    return 0;
  }

  function evaluateTradeForClub(clubId, receiveIds, sendIds, receivePickIds, sendPickIds) {
    const receive = receiveIds.map(playerById).filter(Boolean);
    const send = sendIds.map(playerById).filter(Boolean);
    const receivePicks = (receivePickIds || []).map(pickById).filter(Boolean);
    const sendPicks = (sendPickIds || []).map(pickById).filter(Boolean);
    let gain = 0;
    let loss = 0;
    const notes = [];
    // Cap: CPU refuses deals that push them over the salary cap
    let proj = teamCapHit(clubId);
    (sendIds || []).forEach((id) => { const p = playerById(id); if (p && p.contract) proj -= Number(p.contract.capHit) || 0; });
    (receiveIds || []).forEach((id) => { const p = playerById(id); if (p && p.contract) proj += Number(p.contract.capHit) || 0; });
    if (proj > (state.salaryCap || AFA_CAP)) {
      return { status: "reject", label: "OVER CAP", detail: "Club would be over the salary cap at " + formatMoney(proj) + ".", gain: 0, loss: 9999, meter: 5 };
    }

    receive.forEach((p) => {
      const base = playerTradeValue(p);
      const need = positionalNeedBonus(clubId, p, sendIds);
      gain += base + need;
      if (need >= 20) notes.push("fills a need at " + p.pos);
    });
    send.forEach((p) => {
      const base = playerTradeValue(p);
      const pen = giveAwayPenalty(clubId, p);
      loss += base + pen;
      if (isCornerstone(clubId, p)) notes.push("protects cornerstone " + p.name);
    });
    receivePicks.forEach((pk) => { gain += pickTradeValue(pk); });
    sendPicks.forEach((pk) => {
      const v = pickTradeValue(pk);
      // CPU guards its own upcoming 1st a bit more (Madden AI)
      loss += v + (pk.round === 1 && pk.year === (state.draftYear || 2027) ? Math.round(v * 0.08) : 0);
    });
    if (receivePicks.some((pk) => pk.round === 1)) notes.push("adds a 1st-round pick");
    const fair = packageFairness(send, receive);
    // A pick haul counts as the "return" for a star — soften the star-for-nobody penalty when picks come back
    // Star-for-nobody fairness only applies to player-only deals; picks are the return otherwise
    gain += fair;
    const hasReceive = receive.length + receivePicks.length > 0;
    const hasSend = send.length + sendPicks.length > 0;

    const net = gain - loss;
    // CPU wants a slight surplus (Madden AI greed ~8–15%)
    const greed = window.AFALeagueSettings ? AFALeagueSettings.greedFor(loss, leagueMath()) : Math.max(8, Math.round(loss * 0.1));
    let status = "reject";
    let label = "Rejected";
    let detail = "";
    if (!hasReceive && !hasSend) {
      status = "empty";
      label = "Build an offer";
      detail = "Add players or picks on both sides like Madden Franchise.";
    } else if (!hasReceive || !hasSend) {
      status = "reject";
      label = "Rejected";
      detail = "One-sided deals never clear the clubhouse.";
    } else if (net >= greed + 12) {
      status = "accept";
      label = "Accepted";
      detail = "Fair value plus a bit of surplus — this is how Madden CPU clubs green-light a deal.";
    } else if (net >= greed - 6) {
      status = "close";
      label = "Close";
      detail = "Almost there. Add a little more value (or drop a ask) and they’ll take it.";
    } else if (net >= -Math.max(20, loss * 0.15)) {
      status = "reject";
      label = "Rejected — lowball";
      detail = "Not enough coming back for what they’re sending.";
    } else {
      status = "reject";
      label = "Rejected — insulting";
      detail = "Way off. Rebuild the package.";
    }

    const meter = Math.max(0, Math.min(100, Math.round(50 + (net / Math.max(40, loss || 40)) * 50)));
    return {
      clubId,
      gain: Math.round(gain),
      loss: Math.round(loss),
      net: Math.round(net),
      greed,
      status,
      label,
      detail,
      meter,
      notes
    };
  }

  function analyzeTrade(leftId, rightId, offerIds, askIds, offerPickIds, askPickIds) {
    // offer = left -> right, ask = right -> left (players + picks)
    // CPU acceptance = every non-user club must accept
    const op = offerPickIds || [];
    const ap = askPickIds || [];
    const leftEval = evaluateTradeForClub(leftId, askIds, offerIds, ap, op);
    const rightEval = evaluateTradeForClub(rightId, offerIds, askIds, op, ap);
    const userId = state.mode === "single" ? state.userTeamId : null;
    const cpuEvals = [];
    if (!userId || leftId !== userId) cpuEvals.push(leftEval);
    if (!userId || rightId !== userId) cpuEvals.push(rightEval);
    // all-32 commissioner: both must find it fair enough
    if (!userId) {
      cpuEvals.length = 0;
      cpuEvals.push(leftEval, rightEval);
    }
    const blockers = cpuEvals.filter((e) => e.status !== "accept");
    const accepted = cpuEvals.length > 0 && blockers.length === 0;
    const primary = (cpuEvals.find((e) => e.status === "reject")
      || cpuEvals.find((e) => e.status === "close")
      || cpuEvals[0]
      || rightEval);
    return { leftEval, rightEval, accepted, primary, cpuEvals };
  }

  function counterOffer() {
    const left = ui.tradeLeft;
    const right = ui.tradeRight;
    const user = state.mode === "single" ? state.userTeamId : left;
    const cpu = user === left ? right : left;
    const cpuEval = evaluateTradeForClub(cpu, user === left ? ui.offer : ui.ask, user === left ? ui.ask : ui.offer, user === left ? ui.offerPicks : ui.askPicks, user === left ? ui.askPicks : ui.offerPicks);
    if (cpuEval.status === "accept") return { status: "accept", text: "They already accept this package." };
    const userPlayers = rosterOf(user).filter((p) => (user === left ? ui.offer : ui.ask).indexOf(p.id) < 0).sort((a, b) => playerTradeValue(a) - playerTradeValue(b));
    const userPicks = (state.ownedPicks || []).filter((pk) => pk.ownerTeamId === user && pk.year !== 2029 && (user === left ? ui.offerPicks : ui.askPicks).indexOf(pk.id) < 0).sort((a, b) => pickTradeValue(a) - pickTradeValue(b));
    const candidates = userPicks.map((pk) => ({ kind: "pick", id: pk.id, label: pickLabel(pk) })).concat(userPlayers.map((p) => ({ kind: "player", id: p.id, label: p.name })));
    for (let i = 0; i < candidates.length; i++) {
      const add = candidates[i];
      const offer = (ui.offer || []).slice();
      const ask = (ui.ask || []).slice();
      const offerPicks = (ui.offerPicks || []).slice();
      const askPicks = (ui.askPicks || []).slice();
      if (user === left) {
        if (add.kind === "player") offer.push(add.id); else offerPicks.push(add.id);
      } else if (add.kind === "player") ask.push(add.id); else askPicks.push(add.id);
      const next = evaluateTradeForClub(cpu, user === left ? offer : ask, user === left ? ask : offer, user === left ? offerPicks : askPicks, user === left ? askPicks : offerPicks);
      if (next.status === "accept") return { status: "counter", add: add, text: displayName(teamById(cpu)) + " would accept if you add " + add.label + "." };
    }
    return { status: "untouchable", text: displayName(teamById(cpu)) + " will not take this package. The players they are sending stay untouchable for this offer." };
  }

  function playerValue(p, receiverId) {
    // kept for any legacy call sites
    return playerTradeValue(p) + Math.max(0, positionalNeedBonus(receiverId, p, []));
  }

  function tradeDesk() {
    return window.AFATradeDesk || null;
  }

  function currentTradeWindow() {
    const desk = tradeDesk();
    if (desk) return desk.tradeWindow(state);
    return { open: true, label: "Trades are open", detail: "" };
  }

  function ensureTradeInbox() {
    if (!Array.isArray(state.tradeInbox)) state.tradeInbox = [];
    if (state.tradeInbox.length || !state.userTeamId) return;
    const mine = rosterOf(state.userTeamId);
    if (mine.length < 2) return;
    const partners = TEAMS.filter((t) => t.id !== state.userTeamId && rosterOf(t.id).length);
    if (!partners.length) return;
    const want = mine.slice().sort((a, b) => a.ovr - b.ovr)[Math.min(2, mine.length - 1)];
    const partner = partners[0];
    const give = rosterOf(partner.id).slice().sort((a, b) => Math.abs(a.ovr - want.ovr) - Math.abs(b.ovr - want.ovr))[0];
    if (give && want) {
      state.tradeInbox.push({
        id: "inbox-offer-1",
        from: partner.id,
        kind: "offer",
        send: [give.id],
        want: [want.id],
        status: "pending",
        reason: "positional need"
      });
    }
    const star = mine.slice().sort((a, b) => b.ovr - a.ovr)[0];
    const asker = partners[1] || partners[0];
    if (star && asker) {
      state.tradeInbox.push({
        id: "inbox-inquiry-1",
        from: asker.id,
        kind: "inquiry",
        send: [],
        want: [star.id],
        status: "pending",
        reason: "inquiring about " + star.name
      });
    }
  }

  function inboxReply(id, decision) {
    const windowState = currentTradeWindow();
    if (!windowState.open) { toast(windowState.label); return; }
    const item = (state.tradeInbox || []).find((row) => row.id === id);
    if (!item || item.status !== "pending") return;
    if (decision === "decline" || decision === "counter") {
      item.status = decision === "counter" ? "countered" : "declined";
      toast(decision === "counter" ? "Counter sent. They walked away: not enough value." : "You declined.");
      save();
      renderHub();
      return;
    }
    if (item.kind !== "offer" || !item.send.length || !item.want.length) {
      item.status = "declined";
      toast("An inquiry needs a package. Open Propose Trade to build one.");
      save();
      renderHub();
      return;
    }
    item.send.forEach((pid) => movePlayer(item.from, state.userTeamId, pid));
    item.want.forEach((pid) => movePlayer(state.userTeamId, item.from, pid));
    item.status = "accepted";
    save();
    toast("Trade accepted.");
    renderHub();
  }

  function renderTradesHTML() {
    const left = teamById(ui.tradeLeft || viewTeamId());
    const right = teamById(ui.tradeRight || TEAMS.find((t) => t.id !== left.id).id);
    ui.tradeLeft = left.id;
    ui.tradeRight = right.id;
    const opts = (sel) => TEAMS.map((t) => `<option value="${t.id}" ${t.id === sel ? "selected" : ""}>${displayName(t)}</option>`).join("");
    ui.offerPicks = (ui.offerPicks || []).filter((id) => { const pk = pickById(id); return pk && pk.ownerTeamId === left.id; });
    ui.askPicks = (ui.askPicks || []).filter((id) => { const pk = pickById(id); return pk && pk.ownerTeamId === right.id; });
    const side = (team, bucket, key) => {
      const selected = bucket.map(playerById).filter(Boolean);
      const pbucket = key === "offer" ? ui.offerPicks : ui.askPicks;
      const selPicks = pbucket.map(pickById).filter(Boolean);
      const owned = picksOwnedBy(team.id);
      return `<div class="panel trade-side">
        <div class="panel-h"><strong>${displayName(team)}</strong><span class="help">Tap to add · value shown</span></div>
        <div class="panel-b">
          <div id="${key}-sel">
            ${selected.map((p) => `<div class="sel-pill"><span class="jersey">#${jerseyNum(p)}</span> ${p.name} · ${p.pos} ${p.ovr} · Trade value ${playerTradeValue(p)}<button class="btn btn-sm" data-un${key}="${p.id}">×</button></div>`).join("")}
            ${selPicks.map((pk) => `<div class="sel-pill pick-pill">${pickLabel(pk)} · Trade value ${pickTradeValue(pk)}<button class="btn btn-sm" data-un${key}pick="${pk.id}">×</button></div>`).join("")}
            ${selected.length || selPicks.length ? "" : "<p class='help'>No players or picks on this side yet.</p>"}
          </div>
          ${playerTable("trade-" + key, rosterOf(team.id).map((p) => Object.assign({}, p, { tv: playerTradeValue(p) })), [["ovr", "OVR"], ["name", "Player"], ["pos", "Pos"], ["tv", "TV"]], (p) => {
            const on = bucket.includes(p.id) ? " on-offer" : "";
            return `<tr class="${on}" data-${key}="${p.id}" data-scout="${p.id}" data-player-id="${p.id}"><td class="${ovrClass(p.ovr)}">${p.ovr}</td><td class="name-col" data-profile="${p.id}"><span class="jersey">#${jerseyNum(p)}</span> ${p.name}${isCornerstone(team.id, p) ? ' <span class="corner-tag">★</span>' : ""}</td><td><span class="pos-pill pos-${p.pos}">${p.pos}</span></td><td class="tv">${p.tv}</td></tr>`;
          })}
          <div class="pick-section">
            <div class="eyebrow" style="margin:12px 0 6px">Future picks (${owned.length})</div>
            ${playerTable("trade-" + key + "-picks", owned.map((pk) => Object.assign({}, pk, { name: pickLabel(pk, true), tv: pickTradeValue(pk) })), [["year", "Year"], ["name", "Pick"], ["tv", "TV"]], (pk) => `<tr class="pick-row${pbucket.includes(pk.id) ? " on-offer" : ""}" data-${key}pick="${pk.id}"><td>${pk.year}</td><td>${pickLabel(pk, true)}</td><td class="tv">${pk.tv}</td></tr>`)}
          </div>
        </div>
      </div>`;
    };
    const analysis = analyzeTrade(left.id, right.id, ui.offer, ui.ask, ui.offerPicks, ui.askPicks);
    const primary = analysis.primary;
    const statusClass = analysis.accepted ? "yes" : (primary.status === "close" ? "close" : (primary.status === "empty" ? "idle" : "no"));
    const meter = primary.meter || 0;
    const windowState = currentTradeWindow();
    ensureTradeInbox();
    const replyOf = tradeDesk() ? tradeDesk().cpuReply(analysis) : { decision: analysis.accepted ? "Accept" : "Decline", reason: primary.detail || "not enough value" };
    const ready = windowState.open && (ui.offer.length + ui.offerPicks.length) > 0 && (ui.ask.length + ui.askPicks.length) > 0;
    const inbox = (state.tradeInbox || []).map((item) => {
      const from = teamById(item.from);
      const want = (item.want || []).map(playerById).filter(Boolean).map((p) => p.name).join(", ") || "a player";
      const send = (item.send || []).map(playerById).filter(Boolean).map((p) => p.name + " " + p.ovr).join(", ");
      const pending = item.status === "pending";
      return `<article class="inbox-card">
        <p><strong>${displayName(from)}</strong> · ${item.kind === "inquiry" ? "Inquiry" : "Offer"} · ${item.reason}</p>
        <p class="help">${item.kind === "inquiry" ? "Asking about " + want + "." : "They send " + send + " for " + want + "."}</p>
        <p class="help">Status: ${item.status}</p>
        ${pending && windowState.open ? `<div class="btn-row"><button type="button" class="btn btn-primary" data-inbox="accept" data-inbox-id="${item.id}">Accept</button><button type="button" class="btn" data-inbox="decline" data-inbox-id="${item.id}">Decline</button><button type="button" class="btn" data-inbox="counter" data-inbox-id="${item.id}">Counter</button></div>` : ""}
      </article>`;
    }).join("");
    return `<div class="trade-deadline ${windowState.open ? "open" : "locked"}">
        <strong>${windowState.label}</strong>
        <p class="help">${windowState.detail} Cap room ${formatMoney(Math.max(0, (state.salaryCap || AFA_CAP) - teamCapHit(left.id)))}. CPU clubs refuse deals that would put them over the cap. ${cultureTradeNote(left)}</p>
      </div>
      <div class="trade-toolbar">
        <label>Your side <select id="trade-left">${opts(left.id)}</select></label>
        <label>Trade partner <select id="trade-right">${opts(right.id)}</select></label>
      </div>
      <div class="trade-propose-bar">
        <button class="btn btn-primary" id="btn-propose-trade" ${ready ? "" : "disabled"}>${windowState.open ? "Propose Trade" : "Trades locked"}</button>
        <button class="btn" id="btn-clear-trade">Clear</button>
      </div>
      <div class="trade-inbox"><h3>Inbox</h3>${inbox || "<p class='help'>No clubs have called yet.</p>"}</div>
      <div class="trade-grid">${side(left, ui.offer, "offer")}${side(right, ui.ask, "ask")}</div>
      <div class="verdict ${statusClass}">
        <div class="trade-analyzer">
          <div class="ta-top">
            <strong>CPU reply</strong>
            <span class="ta-status">${replyOf.decision}</span>
          </div>
          <p class="ta-detail">${replyOf.reason}. ${primary.detail || ""}</p>
          <p class="help">They gain ${primary.gain}. They give up ${primary.loss}. Net ${primary.net}. They want at least ${primary.greed} extra before saying yes. Trade value is a simulated score, not a real contract number.</p>
          ${!analysis.accepted && ready ? `<button type="button" class="btn" id="btn-counter-trade">Ask for a counteroffer</button><p class="help" id="counter-trade-note"></p>` : ""}
        </div>
      </div>`;
  }

  function renderSigningsHTML(team) {
    if (ui.faPos == null) ui.faPos = "ALL";
    if (ui.faQuery == null) ui.faQuery = "";
    let fa = (state.fa || []).map(playerById).filter(Boolean);
    if (ui.faPos !== "ALL") fa = fa.filter((p) => p.pos === ui.faPos);
    if (ui.faQuery) fa = fa.filter((p) => String(p.name || "").toLowerCase().includes(ui.faQuery));
    fa = window.AFASort ? AFASort.sort(fa, "free-agents", "ovr", "desc") : fa;
    const top = fa[0];
    const bid = top && window.AFAFranchise ? AFAFranchise.faChoice(top, TEAMS.filter((t) => t.id !== team.id).slice(0, 6).map((t) => ({
      teamId: t.id,
      money: (top.ovr || 70) * 80000,
      capRoom: (state.salaryCap || AFA_CAP) - teamCapHit(t.id),
      contender: ((records()[t.id] && records()[t.id].w) || 0) >= 6,
      role: "starter"
    }))) : null;
    const bidNote = bid ? " Simulated bidding: " + displayName(teamById(bid.teamId)) + " leads for " + top.name + " on money, contention, and role." : "";
    const canSign = state.mode !== "single" || team.id === state.userTeamId;
    const faTable = playerTable("free-agents", fa, [["ovr", "OVR"], ["name", "Player"], ["pos", "Pos"], ["age", "Age"]], (p) => `<tr data-scout="${p.id}" data-player-id="${p.id}">
              <td class="${ovrClass(p.ovr)}">${p.ovr}</td>
              <td class="name-col" data-profile="${p.id}"><span class="jersey">#${jerseyNum(p)}</span> ${p.name}</td>
              <td><span class="pos-pill pos-${p.pos}">${p.pos}</span></td>
              <td>${p.age}</td></tr><tr class="fa-sign-row"><td colspan="4"><button class="btn btn-sm btn-primary" data-sign="${p.id}" ${canSign ? "" : "disabled"}>Sign ${esc(p.name)}</button></td>
            </tr>`);
    const mine = playerTable("signing-roster", rosterOf(team.id), [["ovr", "OVR"], ["name", "Player"], ["pos", "Pos"], ["age", "Age"]], (p) => `<tr data-scout="${p.id}" data-player-id="${p.id}"><td class="${ovrClass(p.ovr)}">${p.ovr}</td><td class="name-col" data-profile="${p.id}">${p.name}</td><td><span class="pos-pill pos-${p.pos}">${p.pos}</span></td><td>${p.age}</td></tr>`);
    return `<div class="sign-grid">
      <div class="panel">
        <div class="panel-h"><strong>Free agents</strong><span>${fa.length} available</span></div>
        <div class="panel-b">
          <div class="chips">${["ALL"].concat(POSITIONS).map((pos) => `<button type="button" class="chip ${ui.faPos === pos ? "on" : ""}" data-fa-pos="${pos}">${pos}</button>`).join("")}</div>
          <input id="fa-search" type="search" placeholder="Search free agents" value="${esc(ui.faQuery || "")}">
          <p class="help">${canSign ? "Sign a player to " + displayName(team) + ". Cap room " + formatMoney(Math.max(0, (state.salaryCap || AFA_CAP) - teamCapHit(team.id))) + (teamDead(team.id) ? " including " + formatMoney(teamDead(team.id)) + " dead money." : ".") + bidNote + cultureTradeNote(team) : "Single-franchise mode: switch to your club to sign."}</p>
          ${faTable}
        </div>
      </div>
      <div class="panel">
        <div class="panel-h"><strong>${displayName(team)} roster</strong></div>
        <div class="panel-b">${mine}</div>
      </div>
    </div>`;
  }

  function renderSimHTML() {
    return `<div class="panel" style="max-width:640px">
      <div class="panel-h"><strong>Simulation desk</strong></div>
      <div class="panel-b">
        <p class="help">Simulated AFA games. Results use the roster ratings already in this save. They are not NFL scores.</p>
        <p>Current: ${state.seasonDone ? "Regular season complete" : "Week " + state.week + " of " + SEASON_WEEKS}</p>
        <div class="btn-row" style="justify-content:flex-start;margin-top:16px">
          <button class="btn btn-primary" id="btn-sim-week" ${state.seasonDone ? "disabled" : ""}>Simulate this week</button>
          <button class="btn" id="btn-sim-deadline" ${state.seasonDone ? "disabled" : ""}>Simulate to the deadline</button>
          <button class="btn" id="btn-sim-playoffs" ${state.seasonDone ? "disabled" : ""}>Simulate to the playoffs</button>
        </div>
        ${collegeCtaHTML()}
      </div>
    </div>`;
  }

  function drawRecapCard() {
    const team = teamById(viewTeamId());
    const canvas = $("recap-card");
    if (!canvas || !team) return;
    canvas.hidden = false;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = team.primary;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = team.secondary;
    ctx.fillRect(0, 280, canvas.width, 80);
    ctx.fillStyle = window.AFATheme ? AFATheme.inkFor(team.primary) : "#fff";
    ctx.font = "700 42px Oswald, sans-serif";
    ctx.fillText(team.city + " " + team.nick, 32, 120);
    ctx.font = "24px sans-serif";
    const rec = records()[team.id] || { w: 0, l: 0, t: 0 };
    ctx.fillText("Simulated AFA season  " + rec.w + "-" + rec.l + (rec.t ? "-" + rec.t : ""), 32, 180);
    const first = (state.picks || []).filter((pk) => pk && pk.teamId === team.id).sort((a, b) => recordOverall(a) - recordOverall(b))[0];
    if (first) {
      ctx.font = "18px sans-serif";
      ctx.fillText(spotLabel(recordOverall(first)), 32, 220);
    }
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = team.id + "-afa-recap.png";
    link.click();
    toast("Recap card saved. It is a simulated AFA graphic.");
  }

  function exportLeagueFile() {
    if (!window.AFAFranchise) return;
    const blob = new Blob([AFAFranchise.exportLeague(state)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "afa-league-v029.json";
    link.click();
    toast("League file downloaded. A friend can import it on this site. There is no live server.");
  }

  function passHotSeat() {
    const ids = TEAMS.map((t) => t.id);
    const current = state.hotSeat || state.userTeamId || ids[0];
    const next = ids[(ids.indexOf(current) + 1) % ids.length];
    state.hotSeat = next;
    state.userTeamId = next;
    ui.viewTeamId = next;
    syncTeamTheme();
    toast("Hot seat passed to " + displayName(teamById(next)) + ". Hand the device over.");
    renderHub();
  }

  function bindHubEvents() {
    document.querySelectorAll("[data-train]").forEach((b) => {
      b.onclick = () => {
        const team = teamById(viewTeamId());
        if (!team) return;
        if (!state.trainingFocus) state.trainingFocus = {};
        state.trainingFocus[team.id] = b.getAttribute("data-train");
        save();
        renderHub();
      };
    });
    const nextStage = $("btn-offseason-next");
    if (nextStage) nextStage.onclick = () => advanceOffseasonStage();
    document.querySelectorAll("[data-resign]").forEach((b) => {
      b.onclick = () => resignPlayer(b.getAttribute("data-resign"));
    });
    document.querySelectorAll("[data-page-screen]").forEach((b) => {
      b.onclick = () => {
        const screen = b.getAttribute("data-page-screen");
        if (!ui.tablePage) ui.tablePage = {};
        ui.tablePage[screen] = (ui.tablePage[screen] | 0) + (Number(b.getAttribute("data-page-dir")) || 0);
        renderHub();
      };
    });
    $("hub-team-select").onchange = () => {
      ui.viewTeamId = $("hub-team-select").value;
      if (ui.hubTab === "trades") ui.tradeLeft = ui.viewTeamId;
      syncTeamTheme();
      renderHub();
    };
    const hubPlayers = $("btn-hub-players");
    const hubScout = $("btn-hub-scouting");
    if (hubPlayers) hubPlayers.onclick = openDirectory;
    if (hubScout) hubScout.onclick = openScouting;
    document.querySelectorAll("[data-slate-week]").forEach((b) => {
      b.onclick = () => {
        const n = Number(b.getAttribute("data-slate-week"));
        if (!n || n < 1 || n > SEASON_WEEKS) return;
        ui.slateWeek = n;
        renderHub();
      };
    });
    const qs = $("btn-quick-sim");
    if (qs) qs.onclick = () => {
      const sel = $("quick-sim-week");
      qs.disabled = true; qs.textContent = "Simming…";
      setTimeout(() => simToWeek(sel ? sel.value : state.week), 30);
    };
    const slateSim = $("btn-slate-sim");
    if (slateSim) slateSim.onclick = () => simWeek();
    function openMapTeam(id) {
      if (!teamById(id)) return;
      ui.viewTeamId = id;
      ui.hubTab = "club";
      syncTeamTheme();
      renderHub();
    }
    document.querySelectorAll("[data-map-team]").forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        openMapTeam(b.getAttribute("data-map-team"));
      };
    });
    const usaMap = $("usa-map");
    if (usaMap) {
      usaMap.onclick = (ev) => {
        const pins = Array.from(usaMap.querySelectorAll(".map-pin"));
        if (!pins.length) return;
        let best = null;
        let bestDist = Infinity;
        pins.forEach((pin) => {
          const box = pin.getBoundingClientRect();
          const dx = ev.clientX - (box.left + box.width / 2);
          const dy = ev.clientY - (box.top + box.height / 2);
          const dist = Math.hypot(dx, dy);
          if (dist < bestDist) {
            bestDist = dist;
            best = pin;
          }
        });
        if (best && bestDist <= 28) openMapTeam(best.getAttribute("data-map-team"));
      };
    }
    document.querySelectorAll("[data-home-tab]").forEach((b) => {
      b.onclick = () => {
        ui.hubTab = b.getAttribute("data-home-tab");
        renderHub();
      };
    });
    document.querySelectorAll("[data-scout-watch]").forEach((b) => {
      b.onclick = () => {
        const key = b.getAttribute("data-board-key");
        const id = b.getAttribute("data-scout-watch");
        if (!state.prospectBoards) state.prospectBoards = {};
        if (!state.prospectBoards[key]) state.prospectBoards[key] = [];
        const board = state.prospectBoards[key];
        const i = board.indexOf(id);
        if (i >= 0) board.splice(i, 1);
        else board.push(id);
        save();
        renderHub();
      };
    });
    const weeklyReview = $("btn-weekly-review");
    if (weeklyReview) weeklyReview.onclick = () => {
      const tid = viewTeamId();
      const key = String(state.seasonYear || 2027) + ":" + String(state.week || 1) + ":" + tid;
      if (!state.weeklyPrep) state.weeklyPrep = {};
      if (!state.weeklyPrep[key]) state.weeklyPrep[key] = {};
      state.weeklyPrep[key].reportReviewed = !state.weeklyPrep[key].reportReviewed;
      save();
      renderHub();
    };
    const lineupToggle = $("lineup-side-toggle");
    if (lineupToggle) {
      lineupToggle.querySelectorAll("[data-side]").forEach((b) => {
        b.onclick = () => { ui.lineupSide = b.getAttribute("data-side"); renderHub(); };
      });
    }
    const formToggle = $("lineup-form-toggle");
    if (formToggle) {
      formToggle.querySelectorAll("[data-form]").forEach((b) => {
        b.onclick = () => { ui.formation = b.getAttribute("data-form"); renderHub(); };
      });
      formToggle.querySelectorAll("[data-defform]").forEach((b) => {
        b.onclick = () => { ui.defFormation = b.getAttribute("data-defform"); renderHub(); };
      });
      formToggle.querySelectorAll("[data-stform]").forEach((b) => {
        b.onclick = () => { ui.stFormation = b.getAttribute("data-stform"); renderHub(); };
      });
    }
    if (ui.hubTab === "stadium") mountStadiumUI(teamById(viewTeamId()));
    const rvt = $("replay-view-toggle");
    if (rvt) {
      rvt.querySelectorAll("[data-replay]").forEach((b) => {
        b.onclick = () => {
          ui.replayView = b.getAttribute("data-replay");
          if (window.AFAGameDay && AFAGameDay.setSettings) AFAGameDay.setSettings({ replayView: ui.replayView });
          if (ui.replayView !== "off") {
            const g = state.lastWatchedGame;
            if (g && !(g.timeline && (g.timeline.events || g.timeline).length)) watchLiveGame(ui.replayView);
          }
          renderHub();
        };
      });
    }
    const wn = $("btn-watch-next");
    if (wn) wn.onclick = () => { const g = watchLiveGame(); openLiveGame(g, { fromStart: !(liveWatch && g && liveWatch.game === g) }); ui.hubTab = "gameday"; renderHub(); };
    const wpbp = $("btn-watch-pbp");
    if (wpbp) wpbp.onclick = () => { const g = watchLiveGame("aerial"); openLiveGame(g, { fromStart: !(liveWatch && liveWatch.game === g) }); ui.hubTab = "gameday"; renderHub(); };
    const qsim = $("btn-quick-sim");
    if (qsim) qsim.onclick = () => {
      const next = nextGameFor(state.userTeamId || viewTeamId());
      if (!next || !next.game) { toast("No upcoming game on the slate."); return; }
      if (liveWatch && liveWatch.game === next.game) finishLiveWithStaff();
      else if (!next.game.played) simGame(next.game, { timeline: false, keepPbp: true });
      openLiveGame(next.game, { fromStart: true });
      ui.replayView = "off";
      save();
      ui.hubTab = "gameday";
      renderHub();
    };
    document.querySelectorAll("[data-lg]").forEach((b) => {
      b.onclick = () => {
        const act = b.getAttribute("data-lg");
        if (act === "play") toggleLivePlayback();
        else if (act === "step") { ui.livePaused = true; stopLivePlayback(); advanceLiveCursor("step"); }
        else if (act === "drive") { ui.livePaused = true; stopLivePlayback(); advanceLiveCursor("drive"); }
        else if (act === "end") { ui.livePaused = true; stopLivePlayback(); advanceLiveCursor("end"); }
        save();
        renderHub();
      };
    });
    document.querySelectorAll("[data-lg-tab]").forEach((b) => {
      b.onclick = () => { ui.liveTab = b.getAttribute("data-lg-tab") || "live"; renderHub(); };
    });
    document.querySelectorAll("[data-live-fourth]").forEach((b) => {
      b.onclick = () => decideLive(b.getAttribute("data-live-fourth"));
    });
    document.querySelectorAll("[data-live-pat]").forEach((b) => {
      b.onclick = () => decideLive(b.getAttribute("data-live-pat"));
    });
    document.querySelectorAll("[data-live-call]").forEach((b) => {
      b.onclick = () => {
        const offense = b.getAttribute("data-live-side") === "offense";
        const choice = {};
        choice[offense ? "off" : "def"] = b.getAttribute("data-live-call-name");
        if (offense) choice.playbookId = b.getAttribute("data-live-playbook");
        decideLive(choice);
      };
    });
    const liveGo = document.querySelector("[data-live-continue]");
    if (liveGo) liveGo.onclick = () => {
      if (!liveWatch) return;
      liveWatch.live.advance();
      if (liveWatch.live.done) finishLiveWatch();
      else syncLiveGameView(liveWatch.game, liveWatch.live);
      renderHub();
    };
    const liveTo = document.querySelector("[data-live-timeout]");
    if (liveTo) liveTo.onclick = () => {
      if (!liveWatch) return;
      liveWatch.live.callTimeout();
      toast("Timeout called. The clock stops on the next snap.");
    };
    const liveSpike = document.querySelector("[data-live-spike]");
    if (liveSpike) liveSpike.onclick = () => {
      if (!liveWatch) return;
      liveWatch.live.callSpike();
      toast("Spike set for your next snap.");
    };
    const liveKneel = document.querySelector("[data-live-kneel]");
    if (liveKneel) liveKneel.onclick = () => {
      if (!liveWatch) return;
      liveWatch.live.callKneel();
      toast("Kneel set for your next snap.");
    };
    document.querySelectorAll("[data-coach-fourth]").forEach((b) => {
      b.onclick = () => storeCoachCall("fourth", b.getAttribute("data-coach-fourth"));
    });
    document.querySelectorAll("[data-coach-pat]").forEach((b) => {
      b.onclick = () => storeCoachCall("pat", b.getAttribute("data-coach-pat"));
    });
    const cto = document.querySelector("[data-coach-timeout]");
    if (cto) cto.onclick = () => storeCoachCall("timeout", state.userTeamId);
    const wa = $("btn-watch-all-views");
    if (wa) wa.onclick = () => {
      const g = watchLiveGame("aerial");
      if (g && g.timeline) toast("Timeline ready for aerial / sideline / suite.");
      ui.hubTab = "gameday"; renderHub();
    };
    document.querySelectorAll("[data-watch-game]").forEach((b) => {
      b.onclick = () => {
        const [home, away] = b.getAttribute("data-watch-game").split("|");
        const week = state.schedule[Math.min(state.week, SEASON_WEEKS) - 1] || [];
        const g = week.find((x) => x.home === home && x.away === away);
        if (!g) return;
        if (!g.played) simGame(g, { timeline: ui.replayView !== "off", keepPbp: true });
        else if (!g.timeline) {
          const shadow = { home, away, played: false };
          simGame(shadow, { timeline: true, injuries: false, keepPbp: true });
          g.timeline = shadow.timeline;
          g.pbp = g.pbp || shadow.pbp;
        }
        openLiveGame(g, { fromStart: true });
        ui.hubTab = "gameday";
        renderHub();
      };
    });
    document.querySelectorAll("[data-interview-hire]").forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute("data-interview-hire");
        const cand = (state.coachPool || []).find((c) => c.id === id);
        if (!cand || !state.userTeamId) return;
        if (state.coachAssign[state.userTeamId] || dynCoach(state.userTeamId)) {
          toast("You already have a head coach. Fire him first to interview replacements.");
          return;
        }
        const prev = dynCoach(state.userTeamId);
        syncCoachToDynasty(state.userTeamId, cand);
        state.coachPool = (state.coachPool || []).filter((c) => c.id !== id);
        if (prev && window.AFAStadiums && state.stadiums[state.userTeamId]) {
          try { AFAStadiums.fanEvent(state.stadiums[state.userTeamId], "coachFired"); } catch (e) {}
        }
        toast("Hired " + cand.name + " after interview.");
        save(); renderHub();
      };
    });
    document.querySelectorAll("[data-fire-coach]").forEach((b) => {
      b.onclick = () => {
        if (!state.userTeamId) return;
        const cur = dynCoach(state.userTeamId);
        if (!cur) return;
        if (typeof window.confirm === "function" && !window.confirm("Fire " + cur.name + "? This opens the coaching carousel.")) return;
        delete state.coachAssign[state.userTeamId];
        if (state.dynasty && state.dynasty.coaches) delete state.dynasty.coaches[state.userTeamId];
        state.coachPool = (state.coachPool || []).concat([cur]);
        if (window.AFAStadiums && state.stadiums && state.stadiums[state.userTeamId]) {
          try { AFAStadiums.fanEvent(state.stadiums[state.userTeamId], "coachFired"); } catch (e) {}
        }
        toast("Your head coach is gone. Hire a replacement from the carousel.");
        save(); renderHub();
      };
    });
    const sp = $("btn-save-phil");
    if (sp) sp.onclick = () => {
      const tid = viewTeamId();
      const phil = teamPhilosophy(tid);
      phil.offense.runPass = Number($("phil-runpass").value);
      phil.offense.aggressiveness = Number($("phil-agg").value);
      phil.offense.risk = Number($("phil-risk").value);
      phil.defense.blitzRate = Number($("phil-blitz").value);
      save(); toast("Philosophy saved.");
    };
    // Mount gameday UI + replay if present
    if (GAMEDAY_TABS.includes(ui.hubTab) && window.AFAGameDay) {
      bindGameDayEvents();
      const mount = $("gamedayMount");
      if (mount) mount.innerHTML = "";
      const canvas = $("gameday-replay");
      const g = state.lastWatchedGame;
      // One replay loop at a time. Each re-render used to start another
      // requestAnimationFrame loop on the same canvas without stopping the old one,
      // so pressing a view or play button stacked loops drawing different times:
      // the erratic, jumpy motion.
      if (window._gdReplay) { try { window._gdReplay.destroy(); } catch (e) {} window._gdReplay = null; }
      if (canvas && g && g.timeline && ui.replayView !== "off" && AFAGameDay.replay) {
        try {
          const player = AFAGameDay.replay.createReplay(canvas, g.timeline, { view: ui.replayView });
          player.on("time", (e) => {
            const hud = AFAGameDay.replay.hudState(g.timeline, e.t);
            const bug = $("gd-live-bug");
            if (!hud || !bug) return;
            const home = teamById(g.home), away = teamById(g.away);
            const poss = hud.possession === "away" ? away : home;
            bug.innerHTML = `<div class="gd-side">${logoImg(away, "sm")}<span>${esc(away.abbr)}</span><b>${hud.awayScore}</b><small>TO ${hud.timeoutsAway}</small></div>
              <div class="gd-mid"><div>Q${hud.quarter} · ${AFAGameDay.clockFmt(hud.clock || 0)}</div>
              <div>${hud.down}&amp;${hud.distance} · ball ${hud.ballSpot} · <span class="poss">${esc(poss.abbr)} ball</span></div></div>
              <div class="gd-side"><small>TO ${hud.timeoutsHome}</small><b>${hud.homeScore}</b><span>${esc(home.abbr)}</span>${logoImg(home, "sm")}</div>`;
          });
          player.start();
          if (liveWatch && liveWatch.live && liveWatch.live.pending) {
            player.on("end", () => { try { player.pause(); } catch (e) {} });
          }
          window._gdReplay = player;
        } catch (e) { console.warn("replay", e); }
      }
    }
    document.querySelectorAll("[data-cut]").forEach((b) => {
      b.onclick = () => cutPlayer(viewTeamId(), b.getAttribute("data-cut"));
    });
    document.querySelectorAll("[data-sign]").forEach((b) => {
      b.onclick = () => signPlayer(viewTeamId(), b.getAttribute("data-sign"));
    });
    document.querySelectorAll("[data-fa-pos]").forEach((b) => {
      b.onclick = () => { ui.faPos = b.getAttribute("data-fa-pos"); if (ui.tablePage) ui.tablePage["free-agents"] = 0; renderHub(); };
    });
    document.querySelectorAll("[data-preset]").forEach((b) => {
      b.onclick = () => {
        if (!window.AFALeagueSettings) return;
        state.leagueSettings = AFALeagueSettings.applyPreset(state.leagueSettings, b.getAttribute("data-preset"));
        save();
        renderHub();
      };
    });
    document.querySelectorAll("[data-challenge]").forEach((b) => {
      b.onclick = () => {
        if (!state.leagueSettings) state.leagueSettings = AFALeagueSettings.defaults();
        state.leagueSettings.challenge = b.getAttribute("data-challenge");
        save();
        renderHub();
      };
    });
    const bindSet = (id, key) => {
      const el = $(id);
      if (!el) return;
      el.onchange = () => {
        if (!state.leagueSettings) state.leagueSettings = AFALeagueSettings.defaults();
        state.leagueSettings[key] = Number(el.value);
        state.leagueSettings.preset = "custom";
        state.leagueSettings = AFALeagueSettings.normalize(state.leagueSettings);
        save();
        renderHub();
      };
    };
    bindSet("set-difficulty", "difficulty");
    bindSet("set-injury", "injuryRate");
    bindSet("set-greed", "tradeGreed");
    bindSet("set-cap", "capGrowth");
    bindSet("set-dev", "developmentSpeed");
    bindSet("set-sim", "simSpeed");
    const applyShare = $("btn-apply-share");
    if (applyShare) applyShare.onclick = () => applyShareCode(($("share-paste") && $("share-paste").value) || "");
    const copyCh = $("btn-copy-challenge");
    if (copyCh) copyCh.onclick = () => {
      const card = challengeCardHTML(teamById(viewTeamId()));
      const text = card.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text);
      toast("Challenge result copied.");
    };
    document.querySelectorAll("[data-focus]").forEach((b) => {
      b.onclick = () => {
        if (!state.weeklyPlan) state.weeklyPlan = { focus: "balanced", rest: false };
        state.weeklyPlan.focus = b.getAttribute("data-focus");
        state.weeklyPlan.week = state.week;
        save();
        renderHub();
      };
    });
    const restBtn = $("btn-rest-starters");
    if (restBtn) restBtn.onclick = () => {
      if (!state.weeklyPlan) state.weeklyPlan = { focus: "balanced", rest: false };
      state.weeklyPlan.rest = !state.weeklyPlan.rest;
      save();
      renderHub();
    };
    document.querySelectorAll("[data-role]").forEach((sel) => {
      sel.onchange = () => {
        const tid = viewTeamId();
        if (!state.roles) state.roles = {};
        if (!state.roles[tid]) state.roles[tid] = {};
        state.roles[tid][sel.getAttribute("data-role")] = sel.value;
        save();
      };
    });
    document.querySelectorAll("[data-ps-add]").forEach((b) => {
      b.onclick = () => {
        const tid = viewTeamId();
        const p = playerById(b.getAttribute("data-ps-add"));
        if (!state.practiceSquad) state.practiceSquad = {};
        const res = AFAPhase5.practiceSquadAdd(state.practiceSquad[tid] || [], p, state.rosters[tid] || []);
        if (!res.ok) { toast(res.reason); return; }
        state.practiceSquad[tid] = res.squad;
        state.fa = (state.fa || []).filter((id) => id !== p.id);
        save();
        renderHub();
      };
    });
    const undoBtn = $("btn-undo-roster");
    if (undoBtn) undoBtn.onclick = undoLastRosterMove;
    const cmpBtn = $("btn-compare");
    if (cmpBtn) cmpBtn.onclick = () => {
      const find = (q) => {
        q = String(q || "").trim().toLowerCase();
        return allPlayersList().find((p) => p && (String(p.id).toLowerCase() === q || String(p.name || "").toLowerCase() === q));
      };
      const a = find($("compare-a") && $("compare-a").value);
      const b = find($("compare-b") && $("compare-b").value);
      const row = window.AFAPhase5 ? AFAPhase5.comparePlayers(a, b) : null;
      const out = $("compare-out");
      if (!out) return;
      out.innerHTML = row ? `<p>${esc(row.a.name)} ${row.a.ovr} vs ${esc(row.b.name)} ${row.b.ovr}. OVR gap ${row.ovrDelta}. Age gap ${row.ageDelta}.</p>` : `<p class="help">Name both players exactly.</p>`;
    };
    const skipFound = $("btn-skip-founding");
    if (skipFound) skipFound.onclick = skipToWeek1;
    const faSearch = $("fa-search");
    if (faSearch) faSearch.oninput = () => { ui.faQuery = faSearch.value.trim().toLowerCase(); if (ui.tablePage) ui.tablePage["free-agents"] = 0; renderHub(); };
    const tl = $("trade-left"); const tr = $("trade-right");
    if (tl) tl.onchange = () => { ui.tradeLeft = tl.value; ui.offer = []; ui.offerPicks = []; renderHub(); };
    if (tr) tr.onchange = () => { ui.tradeRight = tr.value; ui.ask = []; ui.askPicks = []; renderHub(); };
    document.querySelectorAll("[data-offerpick]").forEach((row) => {
      row.onclick = () => toggleId(ui.offerPicks, row.getAttribute("data-offerpick")) && renderHub();
    });
    document.querySelectorAll("[data-askpick]").forEach((row) => {
      row.onclick = () => toggleId(ui.askPicks, row.getAttribute("data-askpick")) && renderHub();
    });
    document.querySelectorAll("[data-unofferpick]").forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); ui.offerPicks = ui.offerPicks.filter((id) => id !== b.getAttribute("data-unofferpick")); renderHub(); };
    });
    document.querySelectorAll("[data-unaskpick]").forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); ui.askPicks = ui.askPicks.filter((id) => id !== b.getAttribute("data-unaskpick")); renderHub(); };
    });
    bindCollegeEvents();
    document.querySelectorAll("[data-offer]").forEach((row) => {
      row.onclick = () => toggleId(ui.offer, row.getAttribute("data-offer")) && renderHub();
    });
    document.querySelectorAll("[data-ask]").forEach((row) => {
      row.onclick = () => toggleId(ui.ask, row.getAttribute("data-ask")) && renderHub();
    });
    document.querySelectorAll("[data-unoffer]").forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); ui.offer = ui.offer.filter((id) => id !== b.getAttribute("data-unoffer")); renderHub(); };
    });
    document.querySelectorAll("[data-unask]").forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); ui.ask = ui.ask.filter((id) => id !== b.getAttribute("data-unask")); renderHub(); };
    });
    const counterBtn = $("btn-counter-trade");
    if (counterBtn) counterBtn.onclick = () => {
      const result = counterOffer();
      const note = $("counter-trade-note");
      if (note) note.textContent = result.text;
      toast(result.text);
    };
    const ex = $("btn-propose-trade");
    if (ex) ex.onclick = executeTrade;
    document.querySelectorAll("[data-inbox]").forEach((btn) => {
      btn.onclick = () => inboxReply(btn.getAttribute("data-inbox-id"), btn.getAttribute("data-inbox"));
    });
    if (window.AFASort) AFASort.bind($("hub-body"), () => renderHub());
    document.querySelectorAll("[data-sub]").forEach((btn) => {
      btn.onclick = () => {
        if (!state.sideline) state.sideline = { bench: {} };
        state.sideline.bench = state.sideline.bench || {};
        const id = btn.getAttribute("data-sub");
        state.sideline.bench[id] = !state.sideline.bench[id];
        save();
        renderHub();
      };
    });
    const timeoutBtn = $("sideline") && document.querySelector("[data-timeout]");
    if (timeoutBtn) timeoutBtn.onclick = () => {
      if (!state.sideline) return;
      if ((state.sideline.timeouts || 0) <= 0) { toast("No timeouts left. Simulated."); return; }
      state.sideline.timeouts -= 1;
      state.textGame.log = (state.textGame.log || []).concat("Timeout. Simulated stoppage.");
      save();
      renderHub();
    };
    const challengeBtn = document.querySelector("[data-challenge]");
    if (challengeBtn) challengeBtn.onclick = () => {
      if (!state.sideline) return;
      if ((state.sideline.challenges || 0) <= 0) { toast("No challenges left. Simulated."); return; }
      state.sideline.challenges -= 1;
      const won = ((state.textGame.snaps || 1) % 2) === 0;
      state.textGame.log = (state.textGame.log || []).concat(won ? "Challenge won. Simulated." : "Challenge lost. Simulated.");
      save();
      renderHub();
    };
    document.querySelectorAll("[data-half]").forEach((btn) => {
      btn.onclick = () => {
        if (!state.sideline) return;
        state.sideline.halfDone = true;
        const lean = btn.getAttribute("data-half");
        state.textGame.log = (state.textGame.log || []).concat(lean === "run" ? "Halftime: more runs. Simulated." : "Halftime: more passes. Simulated.");
        save();
        renderHub();
      };
    });
    const recap = $("btn-recap");
    if (recap) recap.onclick = drawRecapCard;
    const exp = $("btn-export-league");
    if (exp) exp.onclick = exportLeagueFile;
    const seat = $("btn-hot-seat");
    if (seat) seat.onclick = passHotSeat;
    const cultureBtn = $("btn-open-culture");
    if (cultureBtn) cultureBtn.onclick = () => { ui.hubTab = "culture"; renderHub(); };
    const cultureHome = $("btn-culture-home");
    if (cultureHome) cultureHome.onclick = () => { ui.hubTab = "home"; renderHub(); };
    const cl = $("btn-clear-trade");
    if (cl) cl.onclick = () => { ui.offer = []; ui.ask = []; ui.offerPicks = []; ui.askPicks = []; renderHub(); };
    const sw = $("btn-sim-week");
    if (sw) sw.onclick = simWeek;
    const deadline = $("btn-sim-deadline");
    if (deadline) deadline.onclick = () => simThrough("deadline");
    const playoffs = $("btn-sim-playoffs");
    if (playoffs) playoffs.onclick = () => simThrough("playoffs");
    const sr = $("btn-sim-rest");
    if (sr) sr.onclick = () => {
      sr.disabled = true;
      sr.textContent = "Simming…";
      simRestOfSeason({ chunk: 2, onProgress: (w, done) => {
        sr.textContent = done ? "Simulate the rest of the season" : ("Week " + w + "…");
      }}).then(() => { sr.disabled = false; sr.textContent = "Simulate the rest of the season"; });
    };
  }

  /* ---------- FUTURE DRAFT PICKS (Madden-style) ---------- */
  const PICK_YEARS_AHEAD = 3;
    const COLLEGE_ROUNDS = 7;
  function collegeRoundsForYear(year) {
    const policy = window.AFADraft ? AFADraft.classPolicy(year, collegePool()) : "real";
    if (policy !== "real") return COLLEGE_ROUNDS;
    const n = prospectsForYear(year).length;
    return Math.max(1, Math.min(COLLEGE_ROUNDS, Math.floor(n / 32)));
  }
  function futurePickOverall(pk) {
    if (!pk) return 1;
    if (pk.overall != null && pk.pickInRound != null) return Number(pk.overall);
    const order = standingsOrder();
    const idx = order.indexOf(pk.originalTeamId);
    const slot = idx >= 0 ? idx + 1 : 1;
    return (Number(pk.round) - 1) * 32 + slot;
  }
  function pickLabel(pk, short) {
    const orig = teamById(pk.originalTeamId);
    const via = orig ? " via " + orig.city : "";
    const frozen = pk && pk.year === 2029 ? " · No 2029 class loaded" : "";
    return (pk ? pk.year + " " : "") + "R" + (pk && pk.round ? pk.round : "?") + via + frozen;
  }
  function makePickObj(year, round, teamId) {
    return { id: "pick_" + year + "_r" + round + "_" + teamId, year, round, originalTeamId: teamId, ownerTeamId: teamId };
  }
  function buildPicksForYear(year) {
    const out = [];
    const rounds = collegeRoundsForYear(year);
    for (let r = 1; r <= rounds; r++) TEAMS.forEach((t) => out.push(makePickObj(year, r, t.id)));
    return out;
  }
  function ensurePicks() {
    if (!state) return;
    if (typeof state.seasonYear !== "number") state.seasonYear = 2027;
    if (typeof state.draftYear !== "number") state.draftYear = state.seasonYear;
    if (!Array.isArray(state.collegeDrafted)) state.collegeDrafted = [];
    registerCollegeProspects();
    if (!Array.isArray(state.ownedPicks) || !state.ownedPicks.length) {
      state.ownedPicks = [];
      for (let y = state.draftYear; y < state.draftYear + PICK_YEARS_AHEAD; y++) state.ownedPicks = state.ownedPicks.concat(buildPicksForYear(y));
    }
  }
  function pickById(id) { return (state.ownedPicks || []).find((pk) => pk.id === id) || null; }
  function picksOwnedBy(teamId) {
    return (state.ownedPicks || []).filter((pk) => pk.ownerTeamId === teamId)
      .sort((a, b) => a.year - b.year || a.round - b.round || String(a.originalTeamId).localeCompare(String(b.originalTeamId)));
  }
  const PICK_CHART = { 1: [120, 100, 85], 2: [55, 45, 38], 3: [28, 22, 18], 4: [14, 11, 9], 5: [8, 6, 5], 6: [5, 4, 3], 7: [3, 2, 2] };
  function standingsOrder() {
    // worst -> best (NFL draft order)
    const rec = records();
    const pct = (r) => { const g = r.w + r.l + r.t; return g ? (r.w + r.t * 0.5) / g : 0.5; };
    return TEAMS.slice().sort((a, b) => {
      const ra = rec[a.id], rb = rec[b.id];
      return pct(ra) - pct(rb) || ra.pf - rb.pf || a.abbr.localeCompare(b.abbr);
    }).map((t) => t.id);
  }
  function pickTradeValue(pk) {
    if (!pk) return 0;
    const M = window.AFASystems && window.AFASystems.market;
    if (M && typeof M.pickMarketValue === "function") {
      try {
        const order = standingsOrder();
        const idx = order.indexOf(pk.originalTeamId);
        const v = M.pickMarketValue(pk, { currentYear: state.draftYear || 2027, standingsIndex: idx >= 0 ? idx : 15 });
        if (typeof v === "number" && isFinite(v)) return Math.max(1, Math.round(v));
        if (v && typeof v.value === "number") return Math.max(1, Math.round(v.value));
      } catch (e) {}
    }
    const out = Math.max(0, Math.min(2, pk.year - (state.draftYear || 2027)));
    let v = (PICK_CHART[pk.round] || [2, 2, 2])[out];
    const played = (state.schedule || []).some((w) => (w || []).some((g) => g.played));
    if (played && out <= 1) {
      const idx = standingsOrder().indexOf(pk.originalTeamId);
      if (idx >= 0) v *= 1 + ((31 - idx) / 31) * (out === 0 ? 0.2 : 0.1) - (out === 0 ? 0.08 : 0.04);
    }
    return Math.max(1, Math.round(v));
  }

  /* ---------- COLLEGE DRAFT ---------- */
  let collegeRegistered = false;
  function collegePool() { return (window.AFA_COLLEGE_PROSPECTS || []); }
  // Madden-style rookie overalls: rank inside each class on the compiled big board
  // (old board overall, then file order) mapped onto Madden's rookie curve.
  function rookieCurveClass(list, rankOf) {
    if (!window.AFARatings || !AFARatings.rookieOvr) return;
    (list || []).forEach((p, i) => {
      if (!p || p.ratingBasis === "madden-rookie-estimate") return;
      // College players have no EA page yet, and a name lookup could borrow a
      // veteran's number, so rookies always use the labeled curve.
      if (p.boardOvr == null) p.boardOvr = p.ovr;
      p.boardRank = rankOf(p, i);
      p.ovr = AFARatings.rookieOvr(p.boardRank);
      p.ratingBasis = "madden-rookie-estimate";
      p.ovrBase = p.ovr;
    });
  }
  function rookieCurveCollege() {
    const byClass = {};
    collegePool().forEach((p, i) => { const y = p.draftClass || p.year || 0; (byClass[y] = byClass[y] || []).push({ p, i }); });
    Object.keys(byClass).forEach((y) => {
      const rows = byClass[y].slice().sort((a, b) => ((b.p.boardOvr != null ? b.p.boardOvr : b.p.ovr) - (a.p.boardOvr != null ? a.p.boardOvr : a.p.ovr)) || (a.i - b.i));
      const rank = new Map(rows.map((r, k) => [r.p, k + 1]));
      rookieCurveClass(rows.map((r) => r.p), (p) => rank.get(p));
    });
  }
  function registerCollegeProspects() {
    if (collegeRegistered) return;
    collegeRegistered = true;
    try { rookieCurveCollege(); } catch (e) { console.warn("rookie curve", e); }
    if (window.AFA && typeof window.AFA.registerPlayers === "function") window.AFA.registerPlayers(collegePool());
  }
  function collegeYear() { return state.draftYear || state.seasonYear || 2027; }
  function rehydrateGeneratedClasses() {
    const gc = state && state.generatedClasses;
    if (!gc || !window.AFA || typeof AFA.registerPlayers !== "function") return;
    Object.keys(gc).forEach((y) => {
      if (!Array.isArray(gc[y])) return;
      try { rookieCurveClass(gc[y], (p, i) => i + 1); } catch (e) { console.warn("rookie curve gen", e); }
      AFA.registerPlayers(gc[y]);
    });
  }
  function ensureGeneratedClass(year) {
    if (!state.generatedClasses) state.generatedClasses = {};
    if (!Array.isArray(state.generatedClasses[year]) || !state.generatedClasses[year].length) {
      const avoid = [];
      (PLAYERS || []).forEach((p) => avoid.push(p));
      collegePool().forEach((p) => avoid.push(p));
      Object.keys(state.generatedClasses).forEach((y) => (state.generatedClasses[y] || []).forEach((p) => avoid.push(p)));
      state.generatedClasses[year] = window.AFADraft ? AFADraft.generateProspectClass(year, avoid) : [];
      try { rookieCurveClass(state.generatedClasses[year], (p, i) => i + 1); } catch (e) { console.warn("rookie curve gen", e); }
    }
    if (window.AFA && typeof AFA.registerPlayers === "function") AFA.registerPlayers(state.generatedClasses[year]);
    return state.generatedClasses[year];
  }
  function identityBlocked() {
    const list = [];
    const pushId = (id) => { const p = playerById(id); if (p) list.push(p); };
    TEAMS.forEach((t) => (state.rosters[t.id] || []).forEach(pushId));
    (state.fa || []).forEach(pushId);
    (state.picks || []).forEach((pk) => { if (pk) pushId(pk.playerId); });
    (state.collegeDrafted || []).forEach(pushId);
    (PLAYERS || []).forEach((p) => { if (p && p.retired) list.push(p); });
    if (state.collegeDraft && state.collegeDraft.picks) state.collegeDraft.picks.forEach((pk) => pushId(pk.playerId));
    return list;
  }
  function prospectsClashingWithPros() {
    if (proClashIds) return proClashIds;
    proClashIds = new Set();
    if (!window.AFADraft) return proClashIds;
    const byNpc = new Map();
    const bySleeper = new Map();
    (PLAYERS || []).forEach((p) => {
      if (!p) return;
      if (p.sleeperId) bySleeper.set(String(p.sleeperId), p);
      const key = AFADraft.foldName(p.name) + "|" + p.pos + "|" + AFADraft.schoolKey(p.college);
      if (!byNpc.has(key)) byNpc.set(key, []);
      byNpc.get(key).push(p);
    });
    collegePool().forEach((p) => {
      if (!p || AFADraft.isDuplicateListing(p.id)) return;
      if (p.sleeperId && bySleeper.has(String(p.sleeperId))) { proClashIds.add(p.id); return; }
      const key = AFADraft.foldName(p.name) + "|" + p.pos + "|" + AFADraft.schoolKey(p.college);
      const hits = byNpc.get(key) || [];
      if (hits.some((h) => AFADraft.peopleClash(p, h))) proClashIds.add(p.id);
    });
    return proClashIds;
  }
  function prospectsForYear(year) {
    if (!window.AFADraft) {
      const used = new Set(state.collegeDrafted || []);
      return collegePool().filter((p) => (p.year || p.draftClass) === year && !used.has(p.id));
    }
    const policy = AFADraft.classPolicy(year, collegePool());
    let source = [];
    if (policy === "real") {
      source = collegePool().filter((p) => Number(p.year || p.draftClass) === Number(year) && !p.generated && !p.fictional && p.real !== false && !AFADraft.isDuplicateListing(p.id));
    } else if (policy === "generated") {
      source = (state.generatedClasses && state.generatedClasses[year]) || [];
    } else return [];
    const blocked = identityBlocked();
    const pros = prospectsClashingWithPros();
    return source.filter((p) => p && !pros.has(p.id) && !AFADraft.clashesWithAny(p, blocked));
  }
  function collegeCtaHTML() {
    if (!state.seasonDone && !state.collegeDraft) return "";
    const year = state.collegeDraft ? state.collegeDraft.year : collegeYear();
    const policy = window.AFADraft ? AFADraft.classPolicy(year, collegePool()) : "real";
    const available = prospectsForYear(year);
    const has = !!state.collegeDraft || policy === "generated" || available.length > 0;
    const realYears = window.AFADraft ? AFADraft.realClassYears(collegePool()) : [];
    const lastReal = realYears.length ? realYears[realYears.length - 1] : null;
    let help = "7 rounds · reverse standings. Traded picks follow their owners.";
    if (!state.collegeDraft && policy === "real") help = "7 rounds · reverse standings · real " + year + " prospects (" + available.length + " still available). Traded picks follow their owners.";
    else if (!state.collegeDraft && policy === "generated") help = "Fictional class. These prospects are not real players, and they have no biography or college stats.";
    else if (!state.collegeDraft) help = "No " + year + " draft class yet." + (lastReal ? " Classes are ready through " + lastReal + "." : "");
    return `<div class="panel college-cta" style="margin:12px 0">
      <div class="panel-b" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
        <div style="flex:1;min-width:220px"><div class="eyebrow">Offseason</div>
          <strong>${year} AFA College Scouting</strong>
          <div class="help">${help}</div></div>
        ${has ? `<button class="btn btn-primary" id="btn-enter-college">${state.collegeDraft ? "Resume" : "Enter"} AFA College Scouting</button>` : `<button class="btn btn-primary" id="btn-skip-college">Skip to next season</button>`}
      </div></div>`;
  }
  function startCollegeDraft() {
    ensurePicks();
    const year = collegeYear();
    const policy = window.AFADraft ? AFADraft.classPolicy(year, collegePool()) : "real";
    if (policy === "unavailable") {
      const years = AFADraft.realClassYears(collegePool());
      const last = years.length ? years[years.length - 1] : "none";
      toast("No " + year + " draft class yet." + (last !== "none" ? " Classes are ready through " + last + "." : ""));
      ui.hubTab = "home";
      renderHub();
      return;
    }
    if (policy === "generated") ensureGeneratedClass(year);
    const pool = prospectsForYear(year);
    if (!pool.length) {
      toast(policy === "real" ? ("Real " + year + " prospects are already in the league — none left to draft.") : "No prospects available.");
      ui.hubTab = "home";
      renderHub();
      return;
    }
    if (!state.collegeDraft) {
      const slotOrder = standingsOrder();
      const order = [];
      const rounds = collegeRoundsForYear(year);
      for (let r = 1; r <= rounds; r++) {
        slotOrder.forEach((orig) => {
          const overall = order.length + 1;
          const spot = window.AFADraft ? AFADraft.pickSpot(overall, 32) : { overall: overall, round: r, pick: ((overall - 1) % 32) + 1 };
          const pk = pickById("pick_" + year + "_r" + spot.round + "_" + orig);
          order.push({ overall: spot.overall, round: spot.round, pick: spot.pick, pickInRound: spot.pick, originalTeamId: orig, ownerTeamId: pk ? pk.ownerTeamId : orig, pickId: pk ? pk.id : null });
        });
      }
      state.collegeDraft = { year, order, idx: 0, board: pool.map((p) => p.id), picks: [], pos: "ALL" };
      save();
    }
    ui.hubTab = "college";
    renderHub();
  }
  function collegeUserControls(teamId) {
    if (state.mode === "single" && state.userTeamId) return teamId === state.userTeamId;
    return true; // all-32 commissioner: you pick for whoever is on the clock
  }
  function collegeScore(p, teamId) {
    if (!window.AFADraft) return p ? p.ovr : 0;
    const cd = state.collegeDraft;
    const round = cd && cd.order && cd.order[cd.idx] ? cd.order[cd.idx].round : 1;
    return AFADraft.scoreProspect(p, rosterOf(teamId), round, schemeContext(teamId));
  }
  function collegeMakePick(playerId) {
    const cd = state.collegeDraft;
    if (!cd || !window.AFADraft || cd.idx >= cd.order.length) return false;
    const slot = cd.order[cd.idx];
    const already = (cd.picks || []).some((pk) => pk && pk.playerId === playerId);
    const res = AFADraft.commitCollegePick({
      year: cd.year, order: cd.order, idx: cd.idx, board: cd.board, picks: cd.picks, rosters: state.rosters
    }, {
      playerId: playerId,
      expectedTeamId: slot.ownerTeamId,
      lookup: playerById,
      ownedPlayers: identityBlocked()
    });
    if (res.reason === "owned" && res.draft) cd.board = res.draft.board;
    if (!res.ok) return false;
    if (res.reason !== "idempotent") {
      cd.board = res.draft.board;
      cd.picks = res.draft.picks;
      cd.idx = res.draft.idx;
      state.rosters = res.draft.rosters;
      if (state.collegeDrafted.indexOf(playerId) < 0) state.collegeDrafted.push(playerId);
      const pl = playerById(playerId);
      if (pl) {
        attachRookieContract(pl, slot.overall, cd.year);
        if (pl.ovrBase == null) pl.ovrBase = pl.ovr;
        try {
          if (window.AFABridge && window.AFABridge.hooks) window.AFABridge.hooks.run("onCollegePick", { player: pl, slot: slot, year: cd.year });
        } catch (e) {}
      }
      if (window.AFAFranchise) {
        state.leagueNews = state.leagueNews || [];
        state.leagueNews.unshift(AFAFranchise.headline({
          kind: "draft",
          week: state.week,
          text: displayName(teamById(slot.ownerTeamId)) + " select " + (pl ? pl.name : "a prospect") + ". " + spotLabel(slot.overall) + ". Simulated AFA college scouting."
        }));
        state.leagueNews = state.leagueNews.slice(0, 40);
      }
    } else if (!already) return true;
    return true;
  }
  function collegeAiPick() {
    const cd = state.collegeDraft;
    if (!cd || cd.idx >= cd.order.length) return false;
    const slot = cd.order[cd.idx];
    const board = cd.board.map(playerById).filter(Boolean);
    const best = window.AFADraft ? AFADraft.recommendProspect({
      board: board, roster: rosterOf(slot.ownerTeamId), teamId: slot.ownerTeamId, round: slot.round, scheme: schemeContext(slot.ownerTeamId), strategy: draftStrategy(slot.ownerTeamId)
    }) : null;
    return best ? collegeMakePick(best.id) : false;
  }
  function collegeSim(untilUser) {
    const cd = state.collegeDraft;
    if (!cd) return;
    let guard = 0;
    while (cd.idx < cd.order.length && guard++ < 400) {
      if (!cd.board.length) { cd.exhausted = cd.idx < cd.order.length; break; }
      if (untilUser && state.mode === "single" && cd.order[cd.idx].ownerTeamId === state.userTeamId) break;
      if (untilUser && state.mode !== "single" && guard > 1) break;
      if (!collegeAiPick()) break;
    }
    if (cd.idx >= cd.order.length || !cd.board.length) { beginUdfaOrFinish(); return; }
    save();
    renderHub();
  }
  function collegeUserPick(pid) {
    const cd = state.collegeDraft;
    if (!cd) return;
    const slot = cd.order[cd.idx];
    if (!collegeUserControls(slot.ownerTeamId)) { toast("CPU is on the clock. Simulate to your pick."); return; }
    if (!collegeMakePick(pid)) { toast("Can't draft that prospect."); return; }
    toast(displayName(teamById(slot.ownerTeamId)) + " select " + playerById(pid).name);
    if (cd.idx >= cd.order.length || !cd.board.length) { beginUdfaOrFinish(); return; }
    if (state.mode === "single") { collegeSim(true); return; }
    save();
    renderHub();
  }
  function archiveSeasonHistory() {
    if (!state.seasonHistory) state.seasonHistory = [];
    const year = state.seasonYear;
    if (state.seasonHistory.some((row) => row && row.year === year)) return;
    const rec = records();
    const leaders = [];
    Object.keys(state.playerStats || {}).forEach((pid) => {
      const p = playerById(pid);
      const st = state.playerStats[pid];
      if (!p || !st) return;
      leaders.push({
        id: pid, name: p.name, pos: p.pos,
        passYds: st.passYds || st.passing_yards || 0,
        passTd: st.passTd || st.passing_tds || 0,
        rushYds: st.rushYds || st.rushing_yards || 0,
        recYds: st.recYds || st.receiving_yards || 0
      });
    });
    leaders.sort((a, b) => (b.passYds + b.rushYds + b.recYds) - (a.passYds + a.rushYds + a.recYds));
    const champ = state.playoffs && state.playoffs.championship ? state.playoffs.championship.winner : null;
    state.seasonHistory.push({
      year: year,
      simulated: true,
      champion: champ,
      records: rec,
      leaders: leaders.slice(0, 12),
      playoffs: state.playoffs ? { year: state.playoffs.year, champion: champ } : null
    });
  }

  function beginUdfaOrFinish() {
    const cd = state.collegeDraft;
    const year = cd ? cd.year : collegeYear();
    const policy = window.AFADraft ? AFADraft.classPolicy(year, collegePool()) : "real";
    if (cd && policy === "real" && (cd.board || []).length) {
      state.udfa = { year: year, board: cd.board.slice(), userOpen: true };
      state.collegeDraft = null;
      if (!state.scoutPoints) state.scoutPoints = 8;
      save();
      ui.hubTab = "college";
      renderHub();
      toast("Undrafted real prospects are open. Sign before CPU clubs do.");
      return;
    }
    finishCollegeDraft(false);
  }

  function renderUdfaHTML() {
    const windowState = state.udfa;
    const rows = (windowState.board || []).map(playerById).filter(Boolean);
    const team = teamById(state.userTeamId) || TEAMS[0];
    return `<div class="desk-page">
      <p class="help">Undrafted signing window. These are real prospects who were not drafted. Simulated CPU clubs sign only after you finish.</p>
      <p>${rows.length} undrafted. Cap room ${formatMoney(Math.max(0, (state.salaryCap || AFA_CAP) - teamCapHit(team.id)))}.</p>
      ${rows.map((p) => `<div class="btn-row"><span>${esc(p.name)} · ${esc(p.pos)} · projected ${p.ovr}</span><button type="button" class="btn btn-sm btn-primary" data-udfa="${p.id}">Sign</button></div>`).join("") || "<p>No undrafted prospects left.</p>"}
      <button type="button" class="btn btn-primary" id="btn-udfa-done">Finish undrafted signing</button>
    </div>`;
  }

  function signUdfa(pid) {
    if (!state.udfa || !state.userTeamId) return;
    const p = playerById(pid);
    if (!p || state.udfa.board.indexOf(pid) < 0) return;
    if ((state.rosters[state.userTeamId] || []).length >= 53) { toast("Roster is full."); return; }
    const hit = 900000;
    if (teamCapHit(state.userTeamId) + hit > (state.salaryCap || AFA_CAP)) { toast("Signing blocked by the simulated cap."); return; }
    state.rosters[state.userTeamId].push(pid);
    state.udfa.board = state.udfa.board.filter((id) => id !== pid);
    p.contract = { apy: hit, capHit: hit, yearsRemaining: 3, kind: "udfa" };
    logTransaction("udfa", displayName(teamById(state.userTeamId)) + " signed undrafted " + p.name + ".");
    save();
    renderHub();
  }

  function finishUdfaWindow() {
    if (!state.udfa) return;
    const year = state.udfa.year;
    TEAMS.forEach((tm) => {
      if (tm.id === state.userTeamId) return;
      let guard = 0;
      while ((state.rosters[tm.id] || []).length < 53 && state.udfa.board.length && guard++ < 8) {
        const pid = state.udfa.board[0];
        const p = playerById(pid);
        state.udfa.board.shift();
        if (!p) continue;
        if (teamCapHit(tm.id) + 900000 > (state.salaryCap || AFA_CAP)) { state.udfa.board.push(pid); break; }
        state.rosters[tm.id].push(pid);
        p.contract = { apy: 900000, capHit: 900000, yearsRemaining: 3, kind: "udfa" };
        logTransaction("udfa", displayName(tm) + " signed undrafted " + p.name + ".");
      }
    });
    (state.udfa.board || []).forEach((id) => { if (state.fa.indexOf(id) < 0) state.fa.push(id); });
    state.udfa = null;
    state.collegeDraft = { year: year, board: [], picks: [], order: [], idx: 0 };
    finishCollegeDraft(false);
  }

  function finishCollegeDraft(skipped) {
    ensurePicks();
    try { archiveSeasonHistory(); } catch (e) { console.warn("season archive", e); }
    const year = state.collegeDraft ? state.collegeDraft.year : collegeYear();
    const policy = window.AFADraft ? AFADraft.classPolicy(year, collegePool()) : "real";
    const made = state.collegeDraft && state.collegeDraft.picks ? state.collegeDraft.picks.length : 0;
    const slots = state.collegeDraft && state.collegeDraft.order ? state.collegeDraft.order.length : 0;
    const unfilled = Math.max(0, slots - made);
    // Undrafted college players hit free agency. Real classes are not backfilled.
    if (state.collegeDraft) {
      (state.collegeDraft.board || []).forEach((id) => {
        if (state.fa.indexOf(id) < 0) state.fa.push(id);
        if (state.collegeDrafted.indexOf(id) < 0) state.collegeDrafted.push(id);
      });
    }
    state.ownedPicks = (state.ownedPicks || []).filter((pk) => pk.year !== year);
    const maxYear = state.ownedPicks.reduce((m, pk) => Math.max(m, pk.year), year);
    for (let y = maxYear + 1; y <= year + PICK_YEARS_AHEAD; y++) state.ownedPicks = state.ownedPicks.concat(buildPicksForYear(y));
    state.lastCollegeDraft = state.collegeDraft ? { year: year, picks: state.collegeDraft.picks, unfilled: unfilled, policy: policy } : null;
    state.collegeDraft = null;
    // Back to 53. Cut surplus bodies before the last starter at a position.
    TEAMS.forEach((tm) => {
      const players = (state.rosters[tm.id] || []).map(playerById).filter(Boolean);
      if (players.length <= 53 || !window.AFADraft) return;
      const trimmed = AFADraft.trimRoster(players, 53);
      const keep = {};
      trimmed.keep.forEach((p) => { keep[p.id] = true; });
      state.rosters[tm.id] = (state.rosters[tm.id] || []).filter((id) => keep[id]);
      trimmed.cut.forEach((p) => {
        if (state.fa.indexOf(p.id) < 0) state.fa.push(p.id);
        const dead = window.AFAFranchise ? AFAFranchise.deadMoney(p.contract) : 0;
        if (dead && window.AFASeasonIntegrity) AFASeasonIntegrity.addDeadMoney(state, tm.id, p.id, dead);
        logTransaction("cut", displayName(tm) + " released " + p.name + " at the simulated cutdown.");
      });
    });
    // Unfilled college slots stay empty. Clubs under 53 may sign real free agents
    // already in the pool. This does not create prospects.
    try { refillRostersFromFA(); } catch (e) { console.warn("fa refill", e); }
    state.seasonYear = (state.seasonYear || year) + 1;
    state.draftYear = state.seasonYear;
    state.offseason = { stage: 0, faOpen: false, cutsConfirmed: false, resignDone: false };
    state.seasonDone = false;
    state.week = 1;
    state.seasonStarted = true;
    state.playerStats = {};
    ui.slateWeek = 1;
    // Keep last season scoring for trend charts on league home
    state.lastSeasonGames = [];
    (state.schedule || []).forEach((week, wi) => {
      (week || []).forEach((g) => {
        if (g.played) state.lastSeasonGames.push({ week: wi + 1, home: g.home, away: g.away, hs: g.hs, as: g.as, played: true });
      });
    });
    state.schedule = generateSchedule();
    ui.offerPicks = [];
    ui.askPicks = [];
    ui.hubTab = "home";
    save();
    let msg = skipped ? (year + " College Scouting skipped") : (year + " College Scouting complete");
    if (!skipped && unfilled > 0 && policy === "real") msg += ". Real class exhausted — " + unfilled + " picks unfilled. No fictional players were added";
    if (!skipped && policy === "generated") msg += " (fictional class, labeled)";
    toast(msg + " · " + state.seasonYear + " season underway");
    renderHub();
  }
  function renderCollegeDraftHTML() {
    const cd = state.collegeDraft;
    if (!cd) return collegeCtaHTML() || `<p class="help">No college scouting in progress.</p>`;
    const slot = cd.order[cd.idx];
    if (!slot) return `<p class="help">Draft complete.</p>`;
    const team = teamById(slot.ownerTeamId);
    const orig = teamById(slot.originalTeamId);
    const mine = collegeUserControls(slot.ownerTeamId);
    const pos = cd.pos || "ALL";
    let pool = cd.board.map(playerById).filter(Boolean);
    if (pos !== "ALL") pool = pool.filter((p) => p.pos === pos);
    const myNext = state.mode === "single" ? cd.order.slice(cd.idx).filter((s) => s.ownerTeamId === state.userTeamId).slice(0, 7) : [];
    const feed = cd.picks.slice().reverse().slice(0, 16).map((pk) => {
      const t = teamById(pk.teamId), pl = playerById(pk.playerId);
      return `<div class="pick-item" data-scout="${pk.playerId}"><div class="n">${recordOverall(pk)}</div>${logoImg(t, "sm")}<div><strong>${pl ? pl.name : "?"}${pl && pl.fictional ? " (Fictional)" : ""}</strong><div class="city">${spotLabel(recordOverall(pk))} · ${t.city}${pk.originalTeamId !== pk.teamId ? " (via " + teamById(pk.originalTeamId).city + ")" : ""} · ${pl ? pl.pos + " · " + (pl.fictional ? "Fictional" : (pl.college || "—")) : ""}</div></div></div>`;
    }).join("") || `<p class="help">Picks will land here.</p>`;
    return `<div class="college-draft">
      <div class="panel"><div class="panel-b" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
        ${logoImg(team, "lg")}
        <div style="flex:1;min-width:220px">
          <div class="eyebrow">${cd.year} AFA College Scouting · ${mine ? "Your pick" : "CPU on the clock"}</div>
          <h2 style="margin:2px 0">${displayName(team)}</h2>
          <div class="help">${spotLabel(slot.overall)}${slot.originalTeamId !== slot.ownerTeamId ? " · via " + orig.city : ""}</div>
          ${myNext.length ? `<div class="help">Your picks: ${myNext.map((s) => "#" + s.overall).join(", ")}</div>` : ""}
        </div>
        <div class="btn-row" style="margin:0;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary btn-sm" id="btn-college-next">${state.mode === "single" ? "Simulate to your pick" : "Pick this slot automatically"}</button>
          <button class="btn btn-sim-draft btn-sm" id="btn-college-sim">Simulate draft</button>
          ${mine ? `<button class="btn btn-sm" id="btn-college-trade">Ask CPU for a trade down</button>` : ""}
        </div>
      </div></div>
      <div class="trade-grid">
        <div class="panel"><div class="panel-h"><strong>Prospect board</strong><span class="help">${cd.board.length} available · click to draft</span></div>
          <div class="panel-b">
            <div class="chips">${["ALL"].concat(POSITIONS).map((p) => `<button class="chip ${pos === p ? "on" : ""}" data-cpos="${p}">${p}</button>`).join("")}</div>
            <p class="help">Scouting fog is simulated. Scout points left: ${state.scoutPoints == null ? 8 : state.scoutPoints}. Each point narrows one prospect's range. True projected overall is revealed after the pick.</p>
            <p class="help rookie-proj-note">Proj OVR is a <b>projected rookie rating</b> on a Madden-style curve from each prospect's big-board rank (top-5 pick ≈ 75–78, end of round 1 ≈ 70, day 3 ≈ 55–64). It is not an EA Madden number; EA has not rated these players yet.</p>
            ${playerTable("college-board", pool.map((p) => Object.assign({}, p, { projRd: p.boardRank ? (p.boardRank <= 224 ? Math.ceil(p.boardRank / 32) : 8) : 9 })), [["ovr", "Proj OVR"], ["projRd", "Proj Rd"], ["name", "Prospect"], ["pos", "Pos"], ["college", "College"], ["age", "Age"]], (p) => { const spent = (state.scoutSpend && state.scoutSpend[p.id]) || 0; const fog = Math.max(1, 4 - spent); return `<tr data-cpick="${p.id}" data-scout="${p.id}" data-player-id="${p.id}" class="${mine ? "" : "dim"}"><td class="${ovrClass(p.ovr)}">${Math.max(40, (p.ovr || 60) - fog)}–${Math.min(99, (p.ovr || 60) + fog)} <button type="button" class="btn btn-sm" data-scout-point="${p.id}">Scout</button></td><td>${p.projRd <= 7 ? "R" + p.projRd : "UDFA"}</td><td class="name-col">${p.name}${p.fictional ? " <span class='help'>(Fictional)</span>" : ""}</td><td><span class="pos-pill pos-${p.pos}">${p.pos}</span></td><td>${p.fictional ? "Fictional" : (p.college || "—")}</td><td>${p.age == null ? "—" : p.age}</td></tr>`; })}
          </div></div>
        <div class="panel"><div class="panel-h"><strong>Pick feed</strong></div><div class="panel-b">${feed}</div></div>
      </div>
    </div>`;
  }
  function bindCollegeEvents() {
    const en = $("btn-enter-college"); if (en) en.onclick = startCollegeDraft;
    const sk = $("btn-skip-college"); if (sk) sk.onclick = () => finishCollegeDraft(true);
    const nx = $("btn-college-next"); if (nx) nx.onclick = () => collegeSim(true);
    const sm = $("btn-college-sim"); if (sm) sm.onclick = () => collegeSim(false);
    const ct = $("btn-college-trade");
    if (ct) ct.onclick = () => {
      const cd = state.collegeDraft;
      if (!cd || !window.AFAPhase5) return;
      const slot = cd.order[cd.idx];
      const later = cd.order.slice(cd.idx + 1).find((s) => s.ownerTeamId !== state.userTeamId);
      if (!slot || !later) { toast("No later CPU pick to trade for."); return; }
      const offer = AFAPhase5.draftTradeOffer({ userOverall: slot.overall, cpuOverall: later.overall, cpuTeamId: later.ownerTeamId });
      if (!offer || !window.confirm(offer.text)) return;
      const tmp = slot.ownerTeamId;
      slot.ownerTeamId = later.ownerTeamId;
      later.ownerTeamId = tmp;
      if (slot.pickId) { const pk = pickById(slot.pickId); if (pk) pk.ownerTeamId = slot.ownerTeamId; }
      if (later.pickId) { const pk = pickById(later.pickId); if (pk) pk.ownerTeamId = later.ownerTeamId; }
      logTransaction("draft-trade", offer.text);
      save();
      renderHub();
    };
    document.querySelectorAll("[data-cpos]").forEach((b) => { b.onclick = () => { state.collegeDraft.pos = b.getAttribute("data-cpos"); renderHub(); }; });
    document.querySelectorAll("[data-cpick]").forEach((r) => { r.onclick = () => collegeUserPick(r.getAttribute("data-cpick")); });
    document.querySelectorAll("[data-scout-point]").forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        if (state.scoutPoints == null) state.scoutPoints = 8;
        if (state.scoutPoints < 1) { toast("No scout points left."); return; }
        const id = b.getAttribute("data-scout-point");
        if (!state.scoutSpend) state.scoutSpend = {};
        state.scoutSpend[id] = (state.scoutSpend[id] || 0) + 1;
        state.scoutPoints -= 1;
        save();
        renderHub();
      };
    });
    document.querySelectorAll("[data-udfa]").forEach((b) => { b.onclick = () => signUdfa(b.getAttribute("data-udfa")); });
    const udfaDone = $("btn-udfa-done"); if (udfaDone) udfaDone.onclick = () => finishUdfaWindow();
  }

  function toggleId(arr, id) {
    const i = arr.indexOf(id);
    if (i >= 0) arr.splice(i, 1);
    else arr.push(id);
    return true;
  }

  function executeTrade() {
    const windowState = currentTradeWindow();
    if (!windowState.open) { toast(windowState.label + " " + windowState.detail); return; }
    const left = ui.tradeLeft;
    const right = ui.tradeRight;
    if (left === right) { toast("Pick two different clubs."); return; }
    if (state.mode === "single" && left !== state.userTeamId && right !== state.userTeamId) {
      toast("In single-franchise mode you must be involved.");
      return;
    }
    ui.offerPicks = ui.offerPicks || [];
    ui.askPicks = ui.askPicks || [];
    if (!(ui.offer.length + ui.offerPicks.length) || !(ui.ask.length + ui.askPicks.length)) {
      toast("Both sides need at least one player or pick.");
      return;
    }
    // Ownership / double-trade guards
    const leftRoster = new Set(state.rosters[left] || []);
    const rightRoster = new Set(state.rosters[right] || []);
    if (ui.offer.some((id) => !leftRoster.has(id)) || ui.ask.some((id) => !rightRoster.has(id))) {
      toast("A player in this offer is no longer on that roster.");
      return;
    }
    const dup = ui.offer.filter((id) => ui.ask.includes(id));
    if (dup.length) { toast("Same player listed on both sides."); return; }
    const tradedPicks = (ui.offerPicks || []).concat(ui.askPicks || []).map(pickById).filter(Boolean);
    if (tradedPicks.some((pk) => pk.year === 2029)) {
      toast("No 2029 class loaded — that pick cannot be traded.");
      return;
    }
    const leftAfter = (state.rosters[left] || []).length - ui.offer.length + ui.ask.length;
    const rightAfter = (state.rosters[right] || []).length - ui.ask.length + ui.offer.length;
    if (leftAfter > 53 || rightAfter > 53) {
      toast("Trade rejected — a club would go over 53 players.");
      return;
    }
    // Cap overflow projection
    function projectedCap(teamId, addIds, remIds) {
      let hit = teamCapHit(teamId);
      (remIds || []).forEach((id) => {
        const p = playerById(id);
        if (p && p.contract) hit -= Number(p.contract.capHit) || 0;
        if (p && window.AFASeasonIntegrity) hit += AFASeasonIntegrity.tradeDeadAcceleration(p, window.AFAFranchise && AFAFranchise.deadMoney);
      });
      (addIds || []).forEach((id) => { const p = playerById(id); if (p && p.contract) hit += Number(p.contract.capHit) || 0; });
      return hit;
    }
    const leftCap = projectedCap(left, ui.ask, ui.offer);
    const rightCap = projectedCap(right, ui.offer, ui.ask);
    const cap = state.salaryCap || AFA_CAP;
    if (leftCap > cap || rightCap > cap) {
      toast("Trade rejected — would put a club over the salary cap (" +
        (leftCap > cap ? displayName(teamById(left)) + " " + formatMoney(leftCap) : "") +
        (rightCap > cap ? (leftCap > cap ? " · " : "") + displayName(teamById(right)) + " " + formatMoney(rightCap) : "") +
        " / " + formatMoney(cap) + ").");
      return;
    }
    const analysis = analyzeTrade(left, right, ui.offer, ui.ask, ui.offerPicks, ui.askPicks);
    const reply = tradeDesk() ? tradeDesk().cpuReply(analysis) : null;
    if (!analysis.accepted) {
      const decision = reply ? reply.decision : "Decline";
      const reason = reply ? reply.reason : (analysis.primary.detail || "not enough value");
      toast(decision + " — " + reason);
      renderHub();
      return;
    }
    ui.offer.forEach((id) => movePlayer(left, right, id));
    ui.ask.forEach((id) => movePlayer(right, left, id));
    const movedPicks = [];
    ui.offerPicks.forEach((id) => { const pk = pickById(id); if (pk && pk.ownerTeamId === left) { pk.ownerTeamId = right; movedPicks.push(pk); } });
    ui.askPicks.forEach((id) => { const pk = pickById(id); if (pk && pk.ownerTeamId === right) { pk.ownerTeamId = left; movedPicks.push(pk); } });
    const nPlayers = ui.offer.length + ui.ask.length;
    ui.offer = [];
    ui.ask = [];
    ui.offerPicks = [];
    ui.askPicks = [];
    save();
    toast("Trade processed · " + nPlayers + " player" + (nPlayers === 1 ? "" : "s") + (movedPicks.length ? " + " + movedPicks.length + " pick" + (movedPicks.length === 1 ? "" : "s") + " (" + movedPicks.map((pk) => pickLabel(pk)).join(", ") + ")" : "") + ".");
    renderHub();
  }

  function ensureRoster(teamId) {
    if (!state.rosters) state.rosters = {};
    if (!Array.isArray(state.rosters[teamId])) state.rosters[teamId] = [];
    return state.rosters[teamId];
  }

  function scrubDepth(pid) {
    const orders = state.depthOrders || {};
    Object.keys(orders).forEach((tid) => {
      Object.keys(orders[tid] || {}).forEach((pos) => {
        orders[tid][pos] = (orders[tid][pos] || []).filter((id) => id !== pid);
      });
    });
  }

  function removeFromAllRosters(pid) {
    Object.keys(state.rosters || {}).forEach((tid) => {
      state.rosters[tid] = (state.rosters[tid] || []).filter((id) => id !== pid);
    });
    scrubDepth(pid);
  }

  function movePlayer(from, to, pid) {
    removeFromAllRosters(pid);
    const dest = ensureRoster(to);
    if (dest.indexOf(pid) < 0) dest.push(pid);
  }

  function cutPlayer(teamId, pid) {
    if (state.mode === "single" && teamId !== state.userTeamId) {
      toast("You can only cut players on your club.");
      return;
    }
    const cut = playerById(pid);
    state.lastRosterMove = window.AFAPhase5 ? AFAPhase5.snapshotMove("cut", { teamId: teamId, pid: pid, fa: (state.fa || []).slice(), roster: (state.rosters[teamId] || []).slice() }) : { kind: "cut", payload: { teamId: teamId, pid: pid } };
    removeFromAllRosters(pid);
    if (!state.waivers) state.waivers = [];
    state.waivers.push({ pid: pid, from: teamId, week: state.week, simulated: true });
    if (!state.fa.includes(pid)) state.fa.push(pid);
    if (!state.faLost) state.faLost = {};
    state.faLost[teamId] = (state.faLost[teamId] || 0) + 1;
    try {
      if (cut && window.AFAStadiums && state.stadiums && state.stadiums[teamId] && cut.ovr >= 88) {
        AFAStadiums.fanEvent(state.stadiums[teamId], "starCut", { ovr: cut.ovr });
      }
    } catch (e) {}
    const dead = window.AFAFranchise ? AFAFranchise.deadMoney(cut && cut.contract) : 0;
    if (dead && window.AFASeasonIntegrity) AFASeasonIntegrity.addDeadMoney(state, teamId, pid, dead);
    else if (dead) {
      if (!state.deadCap) state.deadCap = {};
      if (!state.deadCap[teamId]) state.deadCap[teamId] = {};
      state.deadCap[teamId][pid] = dead;
    }
    logTransaction("cut", ((cut && cut.name) || "Player") + " was released.");
    save();
    toast(((cut && cut.name) || "Player") + " released." + (dead ? " Dead money " + formatMoney(dead) + " stays on the cap." : ""));
    renderHub();
  }

  function queueTrade(pid) {
    const from = Object.keys(state.rosters || {}).find((tid) => (state.rosters[tid] || []).indexOf(pid) >= 0);
    if (!from) { toast("That player is not on a roster to trade."); return; }
    ui.hubTab = "trades";
    ui.offer = [];
    ui.ask = [];
    ui.offerPicks = [];
    ui.askPicks = [];
    if (!state.userTeamId || from === state.userTeamId || state.mode !== "single") {
      ui.tradeLeft = state.userTeamId || from;
      ui.offer = [pid];
      ui.tradeRight = TEAMS.map((t) => t.id).find((id) => id !== ui.tradeLeft) || ui.tradeLeft;
    } else {
      ui.tradeLeft = state.userTeamId;
      ui.tradeRight = from;
      ui.ask = [pid];
    }
    showScreen("hub");
    renderHub();
  }

  function signPlayer(teamId, pid) {
    if (state.mode === "single" && teamId !== state.userTeamId) {
      toast("Switch to your franchise to sign.");
      return;
    }
    if (!state.fa.includes(pid)) return;
    if ((state.rosters[teamId] || []).length >= 53) {
      toast("Roster is full (53). Cut a player before signing.");
      return;
    }
    const pl = playerById(pid);
    if (pl && !pl.contract) {
      const vet = window.AFABridge && window.AFABridge.veteranContractFor;
      pl.contract = vet ? vet(pl) : { apy: 1500000, capHit: 1500000, yearsRemaining: 2, kind: "veteran-fa" };
    }
    const hit = teamCapHit(teamId) + ((pl && pl.contract && pl.contract.capHit) || 0);
    if (hit > (state.salaryCap || AFA_CAP)) {
      toast("Signing blocked — over the salary cap (" + formatMoney(hit) + " / " + formatMoney(state.salaryCap || AFA_CAP) + ").");
      return;
    }
    if (ensureRoster(teamId).indexOf(pid) >= 0) {
      state.fa = (state.fa || []).filter((id) => id !== pid);
      toast("That player is already on a roster.");
      save();
      renderHub();
      return;
    }
    state.lastRosterMove = window.AFAPhase5 ? AFAPhase5.snapshotMove("sign", { teamId: teamId, pid: pid, fa: (state.fa || []).slice(), roster: (state.rosters[teamId] || []).slice() }) : { kind: "sign", payload: { teamId: teamId, pid: pid } };
    removeFromAllRosters(pid);
    state.fa = (state.fa || []).filter((id) => id !== pid);
    state.waivers = (state.waivers || []).filter((row) => row.pid !== pid);
    ensureRoster(teamId).push(pid);
    if (!state.faSigned) state.faSigned = {};
    state.faSigned[teamId] = (state.faSigned[teamId] || 0) + 1;
    try {
      if (window.AFAStadiums && state.stadiums && state.stadiums[teamId] && pl && pl.ovr >= 88) {
        AFAStadiums.fanEvent(state.stadiums[teamId], "starSigned", { ovr: pl.ovr });
      }
    } catch (e) {}
    save();
    toast(playerById(pid).name + " signed with " + displayName(teamById(teamId)));
    renderHub();
  }

  /* ---------- RESET ---------- */
  function resetLeague() {
    if (!window.confirm("Erase save slot " + activeSlot + " and return to the menu?")) return;
    try { localStorage.removeItem(slotKey(activeSlot)); } catch (e) {}
    state = freshState();
    save();
    ui.selectedTeam = null;
    ui.selectedCoach = null;
    ui.viewTeamId = null;
    ui.offer = [];
    ui.ask = [];
    ui.offerPicks = [];
    ui.askPicks = [];
    renderMenu();
  }

  /* ---------- INIT ---------- */
  function bindSaveFabHover() {
    const fab = $("btn-save-anywhere");
    if (!fab) return;
    const dimOn = () => document.body.classList.add("save-cta-hover");
    const dimOff = () => document.body.classList.remove("save-cta-hover");
    const watch = (el) => {
      if (!el || el.dataset.saveDimBound) return;
      el.dataset.saveDimBound = "1";
      el.addEventListener("mouseenter", dimOn);
      el.addEventListener("mouseleave", dimOff);
      el.addEventListener("focusin", dimOn);
      el.addEventListener("focusout", dimOff);
    };
    // Primary CTAs that live near screen edges — Keep Save ghosted while you aim at these
    [
      "btn-sim-coaches",
      "btn-lock-coaches",
      "btn-enter-draft",
      "btn-sim-draft",
      "btn-sim-manual",
      "btn-sim-week",
      "btn-sim-rest",
      "btn-sim-now",
      "btn-play-story",
      "btn-continue",
      "btn-mode-all32",
      "btn-mode-single"
    ].forEach((id) => watch($(id)));
    document.querySelectorAll(".coach-footer, .btn-sim, .mode-tile button, .draft-intro-card .btn").forEach(watch);
    // Re-bind after re-renders that inject new CTAs
    const mo = new MutationObserver(() => {
      [
        "btn-sim-draft",
      "btn-sim-manual",
        "btn-sim-week",
        "btn-sim-rest",
        "btn-enter-draft"
      ].forEach((id) => watch($(id)));
      document.querySelectorAll(".btn-sim, .coach-footer .btn, #hub-pane .btn-primary, .draft-intro-card .btn").forEach(watch);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  function bindChrome() {
    $("btn-play-story").onclick = confirmNewStory;
    if ($("btn-open-players")) $("btn-open-players").onclick = openDirectory;
    if ($("btn-open-scouting")) $("btn-open-scouting").onclick = openScouting;
    if ($("btn-directory-back")) $("btn-directory-back").onclick = renderMenu;
    if ($("btn-scouting-back")) $("btn-scouting-back").onclick = renderMenu;
    $("btn-continue").onclick = () => resumePhase();
    $("btn-reset-menu").onclick = resetLeague;
    const bindSave = (id) => { const el = $(id); if (el) el.onclick = manualSave; };
    bindSave("btn-save-anywhere");
    bindSave("btn-save-menu");
    bindSave("btn-save-coaches");
    bindSave("btn-save-draft");
    bindSave("btn-save-hub");
    if ($("btn-draft-room")) $("btn-draft-room").onclick = goDraftRoom;
    if ($("btn-hub-draft-room")) $("btn-hub-draft-room").onclick = goDraftRoom;
    bindSaveFabHover();
    $("btn-mode-all32").onclick = chooseAll32;
    $("btn-mode-single").onclick = openFranchisePicker;
    $("btn-mode-back").onclick = renderMenu;
    if ($("btn-menu-share")) $("btn-menu-share").onclick = () => applyShareCode(($("menu-share-paste") && $("menu-share-paste").value) || "");
    $("btn-story-continue").onclick = continueFromStory;
    $("btn-assist-coach").onclick = assistCoach;
    $("btn-clear-coach").onclick = unassignSelected;
    $("btn-lock-coaches").onclick = lockCoaches;
    // Delegated scout card for hub / dynamic lists (hover + tap)
    bindDepthDrag();
    if (!document.body._depthBound) {
      document.body._depthBound = true;
      document.body.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-depth-up], [data-depth-down]");
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const pid = btn.getAttribute("data-depth-up") || btn.getAttribute("data-depth-down");
        moveDepth(depthTeamId(), btn.getAttribute("data-depth-pos"), pid, btn.hasAttribute("data-depth-up") ? -1 : 1);
      });
    }
    if (!document.body._scoutDelegate) {
      document.body._scoutDelegate = true;
      document.body.addEventListener("mouseover", (e) => {
        if (window.matchMedia && window.matchMedia("(hover: none)").matches) return;
        const el = e.target.closest("[data-pid], [data-scout]");
        if (!el || el._scoutBound) return;
        const pid = el.getAttribute("data-pid") || el.getAttribute("data-scout");
        const p = playerById(pid);
        if (!p) return;
        el.classList.add("scout-hot");
        showScoutCard(p, e);
        const move = (ev) => moveScoutCard(ev);
        const leave = () => {
          el.classList.remove("scout-hot");
          hideScoutCard();
          el.removeEventListener("mousemove", move);
          el.removeEventListener("mouseleave", leave);
        };
        el.addEventListener("mousemove", move);
        el.addEventListener("mouseleave", leave);
      });
      document.body.addEventListener("click", (e) => {
        const touchy = (window.matchMedia && window.matchMedia("(hover: none), (pointer: coarse)").matches) || ("ontouchstart" in window);
        if (!touchy) return;
        const el = e.target.closest("[data-pid], [data-scout]");
        if (!el) return;
        const pid = el.getAttribute("data-pid") || el.getAttribute("data-scout");
        const p = playerById(pid);
        if (!p) return;
        const card = $("scout-card");
        showScoutCard(p, e);
        if (card) card.classList.add("pinned");
      }, true);
    }

    if ($("btn-sim-coaches")) $("btn-sim-coaches").onclick = () => {
      if (state.mode === "single" && state.userTeamId && !state.coachAssign[state.userTeamId]) {
        ui.selectedTeam = state.userTeamId;
        toast("Hire your head coach first — then simulate the other 31.");
        renderCoaches();
        return;
      }
      if (!window.confirm("Fill every open coaching desk automatically?")) return;
      coachFooterAction();
    };
    if ($("btn-enter-draft")) $("btn-enter-draft").onclick = enterDraftRoom;
    $("search-players").oninput = (e) => { ui.query = e.target.value; renderDraft(); };
    document.querySelectorAll("#hub-nav [data-tab]").forEach((b) => {
      b.onclick = () => {
        ui.hubTab = b.getAttribute("data-tab");
        document.querySelectorAll("#hub-nav details").forEach((d) => { d.open = false; });
        renderHub();
      };
    });
    $("btn-hub-reset").onclick = resetLeague;
    $("btn-sim-now").onclick = () => { ui.hubTab = "sim"; renderHub(); };
  }

  function startSyscheck() {
    state = freshState();
    state.mode = "single";
    state.userTeamId = TEAMS[0].id;
    state.phase = "draft";
    state.syscheck = true;
    state.week = 1;
    state.seasonStarted = false;
    const pool = ((window.AFA && AFA.PLAYERS) || window.AFA_NFL_PLAYERS || []).filter((p) => p && p.id);
    const ids = pool.slice(0, 48).map((p) => p.id);
    state.board = ids.slice(0, 30);
    state.rosters[TEAMS[0].id] = ids.slice(30, 38);
    state.rosters[TEAMS[1].id] = ids.slice(38, 46);
    state.desks = Object.fromEntries(TEAMS.map((t) => [t.id, "manual"]));
    state.draftPick = 0;
    ui.viewTeamId = state.userTeamId;
    ui.selectedTeam = state.userTeamId;
    ui.tradeLeft = state.userTeamId;
    ui.tradeRight = TEAMS[1].id;
    try { seedGradesAndContracts(true); } catch (e) { console.warn("syscheck seed", e); }
    try { ensurePicks(); } catch (e) { console.warn("syscheck picks", e); }
    showScreen("draft");
    renderDraft();
  }

  async function init() {
    registerCollegeProspects();
    readActiveSlot();
    if (window.AFAFeedback) AFAFeedback.bind();
    if (!(await load())) {
      state = freshState();
      try { seedGradesAndContracts(true); } catch (e) { console.warn("seed fresh", e); }
    }
    try { ensureStadiums(); ensureDynasty(); } catch (e) { console.warn("module init", e); }
    bindChrome();
    try {
      if (window.AFAPlayersTab && AFAPlayersTab.enableGlobalHooks) {
        AFAPlayersTab.enableGlobalHooks({ useScoutAttr: false });
      } else if (window.AFALazy && AFALazy.careers) {
        document.addEventListener("click", function lazyProfile(ev) {
          const hit = ev.target && ev.target.closest && ev.target.closest("[data-profile]");
          if (!hit || window.AFAPlayersTab) return;
          ev.preventDefault();
          AFALazy.careers().then((ok) => {
            if (ok && window.AFAPlayersTab && AFAPlayersTab.enableGlobalHooks) {
              AFAPlayersTab.enableGlobalHooks({ useScoutAttr: false });
              if (AFAPlayersTab.openProfile) AFAPlayersTab.openProfile(hit.getAttribute("data-profile"), state);
            }
          }).catch((e) => console.warn("careers hooks", e));
        }, true);
      }
    } catch (e) { console.warn("careers hooks", e); }
    syncHubDraftTab();
    updateDraftRoomFab();
    const params = new URLSearchParams(location.search);
    if (params.get("syscheck") === "1") { startSyscheck(); return; }
    if (params.get("screen") === "players") { openDirectory(); return; }
    if (params.get("screen") === "scouting") { openScouting(); return; }
    if (params.get("share") && window.AFALeagueSettings) {
      const parsed = AFALeagueSettings.parseShare(params.get("share"));
      if (parsed) state.pendingShare = parsed;
    }
    maybeShowOnboarding();
    watchServiceWorkerUpdate();
    startBoot();
    if (state.pendingShare && !hasProgress()) {
      const parsed = state.pendingShare;
      setTimeout(() => applyShareCode(AFALeagueSettings.shareCode({ seed: parsed.seed, preset: parsed.preset, challenge: parsed.challenge }, parsed.teamId)), 400);
    }
  }

  function maybeShowOnboarding() {
    try {
      if (localStorage.getItem("afa-guide-seen-v058") === "1") return;
      if (document.getElementById("onboard-card")) return;
      const el = document.createElement("div");
      el.id = "onboard-card";
      el.className = "onboard-card";
      el.innerHTML = "<strong>First time</strong><p>Pick a club, hire a coach, then draft. Share codes recreate the same founding seed. Simulated systems are labeled.</p><button type='button' class='btn btn-sm' id='onboard-dismiss'>Got it</button>";
      document.body.appendChild(el);
      const btn = document.getElementById("onboard-dismiss");
      if (btn) btn.onclick = () => { localStorage.setItem("afa-guide-seen-v058", "1"); el.remove(); };
    } catch (e) {}
  }

  function watchServiceWorkerUpdate() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (!reg) return;
      const show = () => {
        if (document.getElementById("pwa-update")) return;
        const el = document.createElement("div");
        el.id = "pwa-update";
        el.className = "pwa-update";
        el.innerHTML = "<strong>Update ready</strong> <button type='button' class='btn btn-sm' id='pwa-update-apply'>Reload</button>";
        document.body.appendChild(el);
        const btn = document.getElementById("pwa-update-apply");
        if (btn) btn.onclick = () => window.location.reload();
      };
      if (reg.waiting) show();
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => { if (worker.state === "installed" && navigator.serviceWorker.controller) show(); });
      });
    }).catch(() => {});
  }

  window.AFAWorkspaceHooks = {
    setLiveEffects: function (on) {
      state.liveDataEffects = !!on;
      save();
    },
    confirmRealStatus: function (on) {
      if (!window.AFARealStatus) return { applied: false, reason: "module missing" };
      if (!on) {
        state.realWorldStatus = AFARealStatus.blank();
        save();
        return { applied: false, enabled: false };
      }
      const result = AFARealStatus.confirmExisting(state, (window.AFA && AFA.PLAYERS) || [], window.AFA_NFL_AVAIL || null, [], true);
      if (result.applied) save();
      return result;
    },
    openRealNews: function () {
      openScouting();
      if (window.AFAScouting && AFAScouting.showTab) AFAScouting.showTab("news");
    }
  };

  window.FB = {
    resetLeague, confirmNewStory, resumePhase,
    buildLineup, validateAllLineups: function () {
      const FORMATIONS = (window.AFABridge && window.AFABridge.FORMATIONS) || {};
      const DEF = (window.AFABridge && window.AFABridge.DEFENSE_FORMATIONS) || {};
      const ST = (window.AFABridge && window.AFABridge.SPECIAL_FORMATIONS) || {};
      const out = [];
      const savedForm = ui.formation, savedDef = ui.defFormation, savedSt = ui.stFormation;
      TEAMS.forEach((t) => {
        Object.keys(FORMATIONS).forEach((fid) => {
          ui.formation = fid;
          const lu = buildLineup(t.id, fid);
          (lu.geometryIssues || []).forEach((iss) => out.push({ team: t.id, unit: "offense", formation: fid, issue: iss }));
        });
        Object.keys(DEF).forEach((fid) => {
          ui.defFormation = fid;
          const lu = buildLineup(t.id, ui.formation || "11");
          (lu.defenseIssues || []).forEach((iss) => out.push({ team: t.id, unit: "defense", formation: fid, issue: iss }));
        });
        Object.keys(ST).forEach((fid) => {
          ui.stFormation = fid;
          const lu = buildLineup(t.id, ui.formation || "11");
          (lu.specialIssues || []).forEach((iss) => out.push({ team: t.id, unit: "special", formation: fid, issue: iss }));
        });
      });
      ui.formation = savedForm; ui.defFormation = savedDef; ui.stFormation = savedSt;
      return out;
    },
    seedGradesAndContracts, simRestOfSeason, endSeasonRecalibrate, simGame, legacySimGame,
    ensureStadiums, ensureDynasty, dynastyEndSeason, stadiumOffseason, runPlayoffs, playoffResult, ensureCoachPool, clearLeagueInjuries, hireReplacementCoach, refillRostersFromFA, rebuildFreeAgency, syncCoachToDynasty, watchLiveGame, picksOwnedBy, ensurePicks, generateSchedule, validateSchedule, SEASON_WEEKS, GAMES_PER_TEAM,
    teamCapHit, playerTradeValue, cutPlayer, signPlayer, queueTrade, getState: () => state, getUi: () => ui, showScoutCard, hideScoutCard, bindScoutHover,
    foldStatLines, teamPower, AFA_CAP, hashStr, TEAMS: () => TEAMS, rosterOf, playerById, setDepthOrder, playersAtPos, simToWeek
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
