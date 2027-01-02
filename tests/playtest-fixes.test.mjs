/* Guards for Jordan's playtest bugs. node tests/playtest-fixes.test.mjs */
import fs from "fs";

const root = new URL("..", import.meta.url).pathname;
const app = fs.readFileSync(root + "js/app.js", "utf8");
const css = fs.readFileSync(root + "css/style.css", "utf8");
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

check(app.includes("function scrollSnapshots") && app.includes("function restoreScrollSnapshots"), "hover scout does not preserve scroll");
check(app.includes("restoreScrollSnapshots(snaps)"), "scout card can reveal before scroll is restored");
check(css.includes("overflow-anchor: none"), "pool scroll can jump when the scout card appears");
const jersey = app.slice(app.indexOf("function jerseyNum"), app.indexOf("function attrTone"));
check(jersey.includes("Number.isFinite(n)"), "jersey 0 is not kept as a number");
check(!jersey.includes('=== 0) return "—"'), "jersey 0 still renders as a dash");
const pool = fs.readFileSync(root + "js/players-nfl.js", "utf8");
const lb = pool.slice(pool.indexOf('"id": "espn_5150249"'), pool.indexOf('"id": "espn_5150249"') + 400);
const wr = pool.slice(pool.indexOf('"id": "nfl_6794"'), pool.indexOf('"id": "nfl_6794"') + 400);
check(/"ovr": 67/.test(lb), "Browns LB Jefferson still has the receiver overall");
check(lb.includes('"pos": "LB"') && wr.includes('"pos": "WR"'), "Jefferson records lost their positions");
check(!/"ovr": 98/.test(lb), "LB Jefferson overall still matches the old shared 98");
check(app.includes("function removeFromAllRosters") && app.includes("ensureRoster(teamId).push(pid)"), "signings do not write the live roster");
check(app.includes("state.depthOrders") && app.includes("function moveDepth"), "depth chart edits are not saved");
check(app.includes("data-slate-week") && app.includes("function slateWeekNumber"), "schedule cannot browse weeks");
check(app.includes("id=\"club-bar\"") === false && app.includes("function updateClubBar") && app.includes("Rhode Island"), "club header is missing");
check(app.includes("ui.slateWeek = n") && !app.includes("state.week = n"), "browsing a week simulates or changes the league week");
const logo = fs.readFileSync(root + "assets/gridlock-afa-logo.svg", "utf8");
check(/<path fill="#ffffff" aria-label="GRIDLOCK" d="[^"]+"/.test(logo) && !logo.includes("textLength=\"700\""), "splash GRIDLOCK is not a solid white wordmark");
const hub = fs.readFileSync(root + "js/hub-menu.js", "utf8");
check(["home", "roster", "season", "frontoffice", "team"].every((id) => hub.includes('{ id: "' + id + '", label:')), "nav does not have the five tabs Home, Roster, Season, Front Office, Team");
check(app.includes("seasonHistory") && app.includes("state.playerStats = {}"), "season rollover does not archive history and reset stats");

import vm from "vm";
const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root + "gameday/engine.js", "utf8"), sandbox);
const settle = sandbox.AFAGameDay.settleTiedScore;
let ties = 0;
const rnd = (() => { let s = 2026; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
for (let i = 0; i < 2720; i++) {
  const out = settle(20, 20, rnd, 0);
  if (out.stayedTied) ties++;
  else if (out.home === out.away) ties++;
}
check(ties >= 10 && ties <= 120, "tie rate " + ties + " over 2720 tied arrivals is outside about 0-2 per season");
check(settle(24, 17, rnd, 0).stayedTied === false, "a decided game was turned into a tie");
check(typeof sandbox.AFAGameDay.createLiveGame === "function", "live game coach API missing");
const liveHome = { id: "h", name: "Home", abbr: "HOM", primary: "#2244aa", secondary: "#fff", roster: sandbox.AFAGameDay.makeDemoRoster(3, 80) };
const liveAway = { id: "a", name: "Away", abbr: "AWY", primary: "#aa2222", secondary: "#fff", roster: sandbox.AFAGameDay.makeDemoRoster(4, 78) };
const live = sandbox.AFAGameDay.createLiveGame(liveHome, liveAway, { seed: 21, coachSide: "home", manualPlayCalling: true, injuries: false });
check(live.pending && live.pending.kind === "playcall", "live watch did not pause for the first snap's playbook call");
let liveGuard = 0;
while (!live.done && liveGuard++ < 600) {
  if (live.pending && live.pending.kind === "fourth") live.decide("punt");
  else if (live.pending && live.pending.kind === "pat") live.decide("kick");
  else if (live.pending && live.pending.kind === "playcall") {
    live.decide(live.pending.situation.possession === "home" ? { off: "quick_game" } : { def: "cover3" });
  }
  else live.advance();
}
check(live.done && live.result && live.result.plays.length > 20, "live coached game did not finish");
const appLive = app;
check(appLive.includes("data-live-fourth") && appLive.includes("data-live-call") && appLive.includes("createLiveGame"), "game day does not offer in-game coaching and playbook calls");
check(appLive.includes("btn-watch-pbp") && appLive.includes("Drive summaries"), "game viewer is missing play-by-play or drive summaries");
check(app.includes("clubRecordLabel") && app.includes("Week ") && app.includes("data-peek-team"), "header record or team peek is missing");
check(app.includes("keyPlayersFor") && app.includes("Open roster"), "team peek does not list key players");
check(app.includes("renderInjuryReportHTML") && app.includes("renderLeadersHTML") && app.includes("renderHistoryHTML") && app.includes("renderPlayoffPageHTML") && app.includes("renderClubPageHTML"), "league pages are missing");
check(app.includes("noteWeekStorylines") && app.includes("Simulated AFA"), "simulated storylines are not written from save events");
check(app.includes("renderDevelopmentHTML") && app.includes("renderContractsHTML") && app.includes("renderDraftBoardHTML") && app.includes("renderMoraleHTML") && app.includes("renderOffseasonHTML"), "franchise desk pages are missing");
check(app.includes("Breakout watch") && app.includes("data-train") && app.includes("Dead money"), "development or cap desk is incomplete");
check(app.includes("moraleNudge") && app.includes("clubMorale"), "morale does not affect simulated club power");
check(app.includes("offseasonStageBody") && app.includes("AFA_OFFSEASON_STAGES"), "offseason stages are not wired to the editable config");
const stages = fs.readFileSync(root + "js/offseason-stages.js", "utf8");
check(stages.includes("Season review") && stages.includes("Preseason") && stages.includes("Tuck"), "offseason stage config is missing");
check(app.includes("homeMapHTML") && app.includes("data-map-team") && app.includes("AFA_TEAM_CITIES"), "home map is missing");
check(app.includes("switchSaveSlot") && app.includes("backupCurrentSlot") && app.includes('STORAGE + "-slot-"'), "save slots or backup restore are missing");
check(app.includes("ageCurveHTML") && app.includes("No new real-world ratings were invented"), "progression model is not labeled");
const cities = fs.readFileSync(root + "js/team-cities.js", "utf8");
check(cities.includes("Providence") && cities.includes("Anchorage") && cities.includes("lat:"), "real city coordinates are missing");
const feedback = fs.readFileSync(root + "js/feedback.js", "utf8");
check(feedback.includes("prefers-reduced-motion") && feedback.includes("data-mute-toggle"), "mute or reduced-motion support is missing");
check(app.includes('state.phase === "hub" || state.seasonStarted'), "saving from the menu can hide Continue on a live league");
check(app.includes("usa-map") && app.includes("bestDist"), "map taps do not pick the nearest club pin");

if (failures.length) {
  console.error("FAILED " + failures.length);
  failures.forEach((msg) => console.error(" - " + msg));
  process.exit(1);
}
console.log("PASS playtest hover and jersey guards");
