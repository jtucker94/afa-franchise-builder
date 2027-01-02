/* Save size, round-trip, and v029 IndexedDB migration. node tests/save-store.test.mjs */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

function makeLocalStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] || null; },
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) {
      const next = String(v);
      const used = Array.from(map.entries()).reduce((n, [key, val]) => n + (key === String(k) ? 0 : key.length + val.length), 0);
      if (used + String(k).length + next.length > 5 * 1024 * 1024) {
        const err = new Error("QuotaExceededError");
        err.name = "QuotaExceededError";
        throw err;
      }
      map.set(String(k), next);
    },
    removeItem(k) { map.delete(String(k)); }
  };
}

function makeIndexedDB() {
  const databases = new Map();
  function dbFor(name) {
    if (!databases.has(name)) databases.set(name, new Map());
    const data = databases.get(name);
    const stores = new Set(name === "afa-franchise-save-backup-v1" ? ["slots"] : ["saves"]);
    return {
      data,
      objectStoreNames: { contains: (store) => stores.has(store) },
      createObjectStore(store) { stores.add(store); },
      transaction() {
        const tx = {
          objectStore() {
            return {
              get(key) {
                const req = { result: undefined, onsuccess: null, onerror: null };
                queueMicrotask(() => { req.result = data.has(key) ? data.get(key) : undefined; if (req.onsuccess) req.onsuccess(); });
                return req;
              },
              put(value, key) {
                const id = key != null ? key : value && value.key;
                data.set(id, value);
                const req = { onsuccess: null, onerror: null };
                queueMicrotask(() => { if (req.onsuccess) req.onsuccess(); });
                return req;
              },
              delete(key) {
                data.delete(key);
                const req = { onsuccess: null, onerror: null };
                queueMicrotask(() => { if (req.onsuccess) req.onsuccess(); });
                return req;
              }
            };
          },
          oncomplete: null,
          onerror: null,
          onabort: null
        };
        queueMicrotask(() => { if (tx.oncomplete) tx.oncomplete(); });
        return tx;
      }
    };
  }
  return {
    databases,
    data: dbFor("afa-gm-franchise-builder-idb").data,
    open(name) {
      const db = dbFor(name || "afa-gm-franchise-builder-idb");
      const req = { result: db, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => {
        if (req.onupgradeneeded) req.onupgradeneeded();
        if (req.onsuccess) req.onsuccess();
      });
      return req;
    }
  };
}

function loadStore(extras) {
  const sandbox = Object.assign({
    console,
    localStorage: makeLocalStorage(),
    indexedDB: makeIndexedDB(),
    queueMicrotask
  }, extras || {});
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(root + "js/save-store.js", "utf8"), sandbox);
  return sandbox;
}

const app = fs.readFileSync(root + "js/app.js", "utf8");
const brand = fs.readFileSync(root + "js/brand.js", "utf8");
const sw = fs.readFileSync(root + "sw.js", "utf8");
const index = fs.readFileSync(root + "index.html", "utf8");
check(app.includes('const STORAGE = "afa-gm-franchise-builder-v029"'), "slot 1 save key changed");
check(brand.includes('VERSION: "0.1.65"'), "brand version is not 0.1.65");
check(sw.includes('SW_VERSION = "v84"'), "service worker is not v84");
check(index.includes("js/save-store.js?v=084"), "save store is not loaded");
check(app.includes("AFASaveStore.compactPayload") && app.includes("AFASaveStore.hydrate"), "app does not use the save store");

const storeSandbox = loadStore();
const S = storeSandbox.AFASaveStore;
check(S.STORAGE === "afa-gm-franchise-builder-v029", "save store key drifted");

const fatGame = {
  home: "hart", away: "alb", played: true, hs: 24, as: 17,
  pbp: Array.from({ length: 180 }, (_, i) => ({ i, label: "Simulated snap " + i, yards: 4, participants: { qb: { id: "x", name: "Real Player" } } })),
  timeline: { events: Array.from({ length: 80 }, (_, i) => ({ t: i, x: 1, y: 2 })) },
  driveChart: [{ plays: 8 }],
  wpSeries: [0.5, 0.55, 0.61],
  box: {
    home: { score: 24, passYds: 240, rushYds: 110, totalYds: 350, cmp: 20, att: 30, players: [{ playerId: "espn_1", name: "A Player", pos: "QB", passing_yards: 240, attempts: 30, completions: 20, rushing_yards: 0 }] },
    away: { score: 17, passYds: 200, rushYds: 90, totalYds: 290, cmp: 18, att: 28, players: [{ playerId: "espn_2", name: "B Player", pos: "QB", passing_yards: 200, attempts: 28, completions: 18 }] }
  },
  statRows: [{ id: "espn_1", name: "A Player", pos: "QB", passYd: 240, rushYd: 12, recYd: 0, td: 2, simulated: true }],
  playLog: [{ q: 1, clock: "12:00", team: "HAR", tag: "TD", text: "Simulated score", score: "ALB 0 · HAR 7" }]
};
const compacted = S.compactGame(fatGame);
check(!compacted.pbp && !compacted.timeline && !compacted.driveChart && !compacted.wpSeries, "finished game still keeps live-game series");
check(compacted.hs === 24 && compacted.as === 17 && compacted.box.home.passYds === 240, "compact game dropped the final score or team totals");
check(compacted.box.home.players[0].passing_yards === 240, "compact box dropped player totals");
check(compacted.playLog[0].text === "Simulated score", "summary line was dropped");

storeSandbox.localStorage.setItem("afa-gm-franchise-builder-v028", "{\"version\":\"0.1.40\"}");
storeSandbox.localStorage.setItem("unrelated-key", "keep");
storeSandbox.localStorage.setItem("afa-guide-seen-v058", "1");
const removed = S.cleanupOrphans();
check(removed.includes("afa-gm-franchise-builder-v028"), "legacy franchise key was not cleaned");
check(storeSandbox.localStorage.getItem("unrelated-key") === "keep", "cleanup removed a key that does not belong to this app");
check(storeSandbox.localStorage.getItem("afa-guide-seen-v058") === "1", "cleanup removed a current app preference");

const league = loadStore();
vm.runInContext(fs.readFileSync(root + "js/players-nfl.js", "utf8"), league);
vm.runInContext(fs.readFileSync(root + "js/data.js", "utf8"), league);
vm.runInContext(fs.readFileSync(root + "gameday/engine.js", "utf8"), league);
const AFA = league.AFA;
const GD = league.AFAGameDay;
check(AFA && AFA.TEAMS.length === 32 && AFA.PLAYERS.length > 500, "real player pool did not load");

const rosters = {};
AFA.TEAMS.forEach((t, ti) => {
  rosters[t.id] = AFA.PLAYERS.slice(ti * 53, ti * 53 + 53);
});
function side(team) {
  return {
    id: team.id, name: team.city + " " + team.nick, abbr: team.abbr,
    primary: team.primary, secondary: team.secondary,
    roster: rosters[team.id]
  };
}

const schedule = [];
const records = {};
AFA.TEAMS.forEach((t) => { records[t.id] = { w: 0, l: 0, t: 0, pf: 0, pa: 0 }; });
const playerStats = {};
function fold(lines) {
  (lines || []).forEach((line) => {
    if (!line || !line.playerId) return;
    const st = playerStats[line.playerId] || (playerStats[line.playerId] = { season: 2027, games: 0, passYds: 0, rushYds: 0, recYds: 0, passing_yards: 0, rushing_yards: 0, receiving_yards: 0 });
    st.games += 1;
    st.passing_yards += line.passing_yards || 0;
    st.rushing_yards += line.rushing_yards || 0;
    st.receiving_yards += line.receiving_yards || 0;
    st.passYds += line.passing_yards || 0;
    st.rushYds += line.rushing_yards || 0;
    st.recYds += line.receiving_yards || 0;
  });
}

const t0 = Date.now();
for (let week = 1; week <= 18; week++) {
  const games = [];
  for (let i = 0; i < 16; i++) {
    const home = AFA.TEAMS[(week + i) % 32];
    const away = AFA.TEAMS[(week + i + 16) % 32];
    if (home.id === away.id) continue;
    const result = GD.simulateGame(side(home), side(away), { seed: week * 100 + i, week, injuries: false, timeline: true });
    const g = {
      home: home.id, away: away.id, played: true, hs: result.score.home, as: result.score.away,
      pbp: result.plays, timeline: result.timeline, box: result.boxScore,
      statRows: [].concat(result.playerStatLines.home, result.playerStatLines.away).map((row) => ({
        id: row.playerId, name: row.name, pos: row.pos,
        passYd: row.passing_yards || 0, rushYd: row.rushing_yards || 0, recYd: row.receiving_yards || 0,
        td: (row.passing_tds || 0) + (row.rushing_tds || 0) + (row.receiving_tds || 0), simulated: true
      })),
      playLog: (result.keyPlays || []).slice(0, 12).map((p) => ({ q: p.quarter, tag: p.touchdown ? "TD" : "BIG", text: String(p.label || "Simulated play").slice(0, 140) })),
      totals: result.totals, attribution: result.attribution
    };
    games.push(g);
    fold(result.playerStatLines.home);
    fold(result.playerStatLines.away);
    records[home.id].pf += g.hs; records[home.id].pa += g.as;
    records[away.id].pf += g.as; records[away.id].pa += g.hs;
    if (g.hs > g.as) { records[home.id].w++; records[away.id].l++; }
    else if (g.as > g.hs) { records[away.id].w++; records[home.id].l++; }
    else { records[home.id].t++; records[away.id].t++; }
  }
  schedule.push(games);
}
console.log("simulated season in", Date.now() - t0, "ms");

const payload = {
  version: "0.1.59",
  savedAt: Date.now(),
  state: {
    version: "0.1.59",
    phase: "hub",
    mode: "single",
    userTeamId: "hart",
    week: 18,
    seasonDone: true,
    seasonYear: 2027,
    rosters: Object.fromEntries(AFA.TEAMS.map((t) => [t.id, rosters[t.id].map((p) => p.id)])),
    schedule,
    playerStats,
    lastWatchedGame: schedule[17][0],
    transactions: Array.from({ length: 90 }, (_, i) => ({ kind: "note", text: "Simulated AFA note " + i })),
    leagueNews: Array.from({ length: 50 }, (_, i) => ({ tag: "Simulated AFA", text: "Headline " + i })),
    cpuLog: Array.from({ length: 50 }, (_, i) => ({ week: 1, text: "CPU deal " + i })),
    seasonHistory: []
  },
  ui: { hubTab: "standings" }
};

const rawFull = JSON.stringify(payload);
const compact = S.compactPayload(payload);
const rawCompact = JSON.stringify(compact);
console.log("full season bytes", rawFull.length, "compact", rawCompact.length);
check(rawCompact.length < 2.5 * 1024 * 1024, "compact full-season save is not well under 5 MB: " + rawCompact.length);
check(rawCompact.length < 3.5 * 1024 * 1024, "compact save is not comfortably under the Safari 5 MB cap");
check(rawCompact.length < rawFull.length / 2, "compact save did not shrink the live-game payload");
check(!/"pbp":/.test(rawCompact) && !/"timeline":/.test(rawCompact) && !/"wpSeries":/.test(rawCompact), "compact save still contains live-game series");

const round = JSON.parse(rawCompact);
check(round.state.userTeamId === "hart", "round trip lost the Hartford club");
check(round.state.rosters.hart.length === 53, "round trip lost the Hartford roster");
check(round.state.schedule.length === 18 && round.state.schedule[0][0].played, "round trip lost the schedule");
check(round.state.schedule[3][0].hs === schedule[3][0].hs && round.state.schedule[3][0].as === schedule[3][0].as, "round trip changed a week 4 score");
const recHart = records.hart;
check(recHart.w + recHart.l + recHart.t > 0, "season records were empty");
check(round.state.transactions.length === 80, "transactions were not capped");
check(round.state.leagueNews.length === 40, "news was not capped");

// Offseason: archive scores, clear live season stats, keep history and roster.
const lastSeasonGames = [];
round.state.schedule.forEach((week, wi) => week.forEach((g) => lastSeasonGames.push({ week: wi + 1, home: g.home, away: g.away, hs: g.hs, as: g.as, played: true })));
round.state.seasonHistory = [{ year: 2027, simulated: true, records, leaders: [], champion: "hart" }];
round.state.lastSeasonGames = lastSeasonGames;
round.state.playerStats = {};
round.state.schedule = [];
round.state.week = 1;
round.state.seasonDone = false;
round.state.seasonYear = 2028;
const offRaw = JSON.stringify(S.compactPayload(round));
check(offRaw.length < 2.5 * 1024 * 1024, "offseason save is not well under 5 MB: " + offRaw.length);
const off = JSON.parse(offRaw);
check(off.state.rosters.hart.length === 53 && off.state.seasonHistory[0].records.hart.w === recHart.w, "offseason round trip lost roster or record");
check(off.state.lastSeasonGames.length === lastSeasonGames.length, "offseason lost last season scores");

// v029 localStorage save migrates to IndexedDB only after a verified read.
const mig = loadStore();
const v029 = {
  version: "0.1.59",
  savedAt: 1,
  state: {
    version: "0.1.59",
    phase: "hub",
    mode: "single",
    userTeamId: "hart",
    week: 4,
    seasonDone: false,
    rosters: { hart: AFA.PLAYERS.slice(0, 53).map((p) => p.id) },
    schedule: [[{ home: "hart", away: "alb", played: true, hs: 21, as: 14, pbp: fatGame.pbp, timeline: fatGame.timeline, box: fatGame.box, statRows: fatGame.statRows, playLog: fatGame.playLog }]],
    playerStats: { espn_1: { games: 3, passYds: 700, passing_yards: 700, junkNoise: 1 } }
  },
  ui: { hubTab: "home" }
};
mig.localStorage.setItem("afa-gm-franchise-builder-v029", JSON.stringify(v029));
await mig.AFASaveStore.hydrate();
const idbRaw = mig.indexedDB.data.get("afa-gm-franchise-builder-v029");
check(!!idbRaw, "migration did not write IndexedDB");
const migrated = mig.AFASaveStore.parseSave(idbRaw);
check(migrated && migrated.state.userTeamId === "hart", "migrated save lost Hartford");
check(migrated.state.rosters.hart.length === 53, "migrated save lost the roster");
check(migrated.state.schedule[0][0].hs === 21 && migrated.state.schedule[0][0].as === 14, "migrated save lost the week 4 score");
check(!migrated.state.schedule[0][0].pbp && !migrated.state.schedule[0][0].timeline, "migration kept live-game data");
const pointer = mig.localStorage.getItem("afa-gm-franchise-builder-v029");
check(mig.AFASaveStore.isPointer(pointer), "localStorage was not reduced to a pointer after IndexedDB verified the save");
check(JSON.parse(pointer).userTeamId === "hart" && JSON.parse(pointer).week === 4, "pointer lost slot summary fields");

// Main's backup database migrates into the unified store, and new franchise fields survive.
const backup = loadStore();
const backupSave = {
  version: "0.1.63",
  savedAt: 40,
  state: {
    version: "0.1.63",
    phase: "hub",
    mode: "single",
    userTeamId: "hart",
    week: 6,
    seasonDone: false,
    rosters: { hart: AFA.PLAYERS.slice(0, 53).map((p) => p.id) },
    schedule: [[{ home: "hart", away: "syr", played: true, hs: 27, as: 20 }]],
    weeklyPrep: { "2027:6:hart": { reportReviewed: true } },
    prospectBoards: { "2027:hart": [AFA.PLAYERS[0].id] },
    stadiums: { hart: { teamId: "hart", lighting: "night", roof: "open", ticketPrice: 92 } },
    ownerGoals: { hart: { wins: 9 } }
  },
  ui: { hubTab: "home" }
};
const backupRaw = JSON.stringify(backupSave);
backup.indexedDB.open("afa-franchise-save-backup-v1");
await new Promise((resolve) => queueMicrotask(resolve));
backup.indexedDB.databases.get("afa-franchise-save-backup-v1").set("afa-gm-franchise-builder-v029", {
  key: "afa-gm-franchise-builder-v029",
  raw: backupRaw,
  savedAt: 40
});
await backup.AFASaveStore.hydrate();
const backupMigrated = backup.AFASaveStore.parseSave(backup.indexedDB.data.get("afa-gm-franchise-builder-v029"));
check(backupMigrated && backupMigrated.state.week === 6 && backupMigrated.state.rosters.hart.length === 53, "backup database save did not migrate");
check(backupMigrated.state.schedule[0][0].hs === 27, "backup migration lost the score");
check(backupMigrated.state.weeklyPrep["2027:6:hart"].reportReviewed === true, "weekly objectives were dropped");
check(backupMigrated.state.prospectBoards["2027:hart"][0] === AFA.PLAYERS[0].id, "prospect board was dropped");
check(backupMigrated.state.stadiums.hart.lighting === "night" && backupMigrated.state.stadiums.hart.ticketPrice === 92, "stadium lighting or realism fields were dropped");
check(backupMigrated.state.ownerGoals.hart.wins === 9, "owner goals were dropped");
check(!backup.indexedDB.databases.get("afa-franchise-save-backup-v1").has("afa-gm-franchise-builder-v029"), "backup database copy was removed before a matching read-back");
check(backup.AFASaveStore.isPointer(backup.localStorage.getItem("afa-gm-franchise-builder-v029")), "backup migration did not leave a localStorage pointer");

const kept = S.compactPayload(backupSave);
check(kept.state.weeklyPrep["2027:6:hart"].reportReviewed && kept.state.stadiums.hart.lighting === "night", "compact save dropped objectives or lighting");

// If IndexedDB cannot confirm the write, the original localStorage copy stays.
const fail = loadStore();
fail.indexedDB = {
  open() {
    const req = { result: null, onsuccess: null, onerror: null, onupgradeneeded: null };
    queueMicrotask(() => { if (req.onerror) req.onerror(); });
    return req;
  }
};
vm.runInContext(fs.readFileSync(root + "js/save-store.js", "utf8"), fail);
const original = JSON.stringify(v029);
fail.localStorage.setItem("afa-gm-franchise-builder-v029", original);
await fail.AFASaveStore.hydrate();
check(fail.localStorage.getItem("afa-gm-franchise-builder-v029") === original, "failed IndexedDB migration removed the localStorage save");

if (failures.length) {
  console.error("FAILED " + failures.length);
  failures.forEach((f) => console.error(" - " + f));
  process.exit(1);
}
console.log("save-store tests passed");
