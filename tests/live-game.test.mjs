/* Live Game helpers and playback regressions. node tests/live-game.test.mjs */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root + "gameday/engine.js", "utf8"), sandbox);
vm.runInContext(fs.readFileSync(root + "gameday/playbook.js", "utf8"), sandbox);
vm.runInContext(fs.readFileSync(root + "js/live-game.js", "utf8"), sandbox);

const L = sandbox.AFALiveGame;
const E = sandbox.AFAGameDay;
const P = sandbox.AFAPlaybook;
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

check(L.downDistance(4, 17, "IND", "CIN", 17) === "4th & 17 · IND 17", "down and ball spot missed the NFL-style label");
check(L.ballSpot("PRO", "HAR", 83) === "HAR 17", "opponent-side ball spot was wrong");
check(L.resultBadge({ touchdown: true }) === "TD", "TD badge missing");
check(L.resultBadge({ fg: true }) === "FG", "FG badge missing");
check(L.resultBadge({ interception: true }) === "INT", "INT badge missing");
check(L.resultBadge({ fumble: true }) === "TO", "TO badge missing");

const qb = { id: "qb1", name: "Ellis Richardson", pos: "QB" };
const wr = { id: "wr1", name: "Maya Cole", pos: "WR" };
const rb = { id: "rb1", name: "Chris Vale", pos: "RB" };
const k = { id: "k1", name: "Evan Shore", pos: "K" };
const plays = [
  { kind: "kickoff", side: "home", driveId: 1, quarter: 1, preYardline: 65, postYardline: 25, recvSide: "away", recvYardline: 25, homeScore: 0, awayScore: 0, clockAfter: 895, label: "Kickoff touchback" },
  { kind: "run", side: "away", driveId: 2, quarter: 1, down: 1, distance: 10, preYardline: 26, postYardline: 31, yards: 5, participants: { ballCarrier: rb }, homeScore: 0, awayScore: 0, clockBefore: 890, clockAfter: 850 },
  { kind: "pass", side: "away", driveId: 2, quarter: 1, down: 2, distance: 5, preYardline: 31, postYardline: 48, yards: 17, complete: true, participants: { qb: qb, receiver: wr }, homeScore: 0, awayScore: 0, clockBefore: 848, clockAfter: 820, offCall: "slant_flat" },
  { kind: "fg", side: "away", driveId: 2, quarter: 1, down: 4, distance: 8, preYardline: 82, postYardline: 82, fg: true, fgDist: 35, participants: { kicker: k }, homeScore: 0, awayScore: 3, clockBefore: 700, clockAfter: 695, wpAfter: 0.41 }
];

const drive = L.currentDrive(plays);
check(drive.plays.length === 3, "current drive did not drop the kickoff");
const summary = L.driveSummary(drive, "HAR");
check(/HAR from own 26: 3 plays/.test(summary), "drive summary missed the start spot: " + summary);
check(/1 rush, 5 yds/.test(summary) && /1\/1 pass, 17 yds/.test(summary) && /FG/.test(summary), "drive summary missed rush/pass/result: " + summary);
check(L.playHeadline(plays[3]) === "E. Shore 35 yd FG", "FG headline did not use the roster name");
check(L.playHeadline(plays[2]).indexOf("M. Cole") >= 0, "catch headline did not use the receiver name");

const lines = L.accumulate(plays);
check(L.statLineText(plays[3], lines).indexOf("1/1 FG") >= 0, "kicker game line missing");
check(L.statLineText(plays[1], lines).indexOf("1 car, 5 yds") >= 0, "rusher game line missing");
check(L.statLineText(plays[2], lines).indexOf("1 rec, 17 yds") >= 0, "receiver game line missing");

const series = L.winProbSeries(plays, 0.55);
check(series.length === plays.length + 1, "win probability series did not fill in per play");
check(series[0].home === 0.55, "pregame win probability missing");
const late = L.winProbHome(24, 10, 4, 40, "home", 80, 0.5);
check(late > 0.7, "late lead did not raise simulated home win probability");

const offChoices = P.choices("offense");
const defChoices = P.choices("defense");
check(offChoices.length >= 6, "offensive playbook must expose multiple named plays");
check(defChoices.length >= 6, "defensive playbook must expose multiple coverage/pressure options");
check(P.callFor("pa_post") === "play_action" && P.callFor("toss_sweep") === "outside_zone", "named offensive concepts did not map to supported engine calls");
check(P.byCall("slant_flat") && P.byCall("slant_flat").id === "slant_flat", "engine call could not recover its visual playbook concept");

const home = { id: "prov", abbr: "PRO", primary: "#0a2a4a", roster: E.makeDemoRoster(901, 80) };
const away = { id: "hart", abbr: "HAR", primary: "#046a38", roster: E.makeDemoRoster(902, 79) };
const callPending = { kind: "playcall", label: "Q1 15:00 · 1&10 @ 25", situation: { possession: "home" } };
const html = L.render({
  game: { home: "prov", away: "hart" }, home, away, plays,
  records: { prov: { w: 1, l: 0, t: 0 }, hart: { w: 0, l: 1, t: 0 } },
  weekGames: [{ home: "prov", away: "hart", played: false, live: true }],
  teamById: (id) => ({ prov: home, hart: away }[id]), tab: "live", paused: true,
  pendingCall: callPending, coachSide: "home", boxHtml: "<p>box</p>"
});
check(html.indexOf("Win probability") >= 0 && html.indexOf("Simulated") >= 0, "win probability graph is not labeled simulated");
check(html.indexOf("DRIVE") >= 0, "drive tag missing");
check(html.indexOf("Next play") >= 0 && html.indexOf("Next drive") >= 0 && html.indexOf("Sim to end") >= 0 && html.indexOf("Play") >= 0, "live controls missing");
check(html.indexOf('data-lg-tab="stats"') >= 0, "stats tab missing");
check(html.indexOf("E. Shore 35 yd FG") >= 0, "play card headline missing");
check(html.indexOf("lg-rz") >= 0, "red-zone tag missing on a snap inside the 20");
check(html.indexOf("lg-snap-field") >= 0 && html.indexOf("Snap-by-snap field") >= 0, "animated snap field missing");
check((html.match(/lg-off-player/g) || []).length === 11 && (html.match(/lg-def-player/g) || []).length === 11, "field view must animate all 11 players on both teams");
const awaySnap = L.snapFieldSVG(plays[2], home, away);
check(awaySnap.indexOf('x1="483.1" y1="16" x2="483.1" y2="344"') >= 0, "away snap line of scrimmage did not map to its pre-play yardline");
check(awaySnap.indexOf('values="483.1;483.1;373.0"') >= 0, "away ball path did not end at the resolved post-play yardline");
check(awaySnap.indexOf("DEFENSE · PRO") >= 0 && awaySnap.indexOf("OFFENSE · HAR") >= 0, "away field-end labels did not follow offensive direction");
const homeSnap = L.snapFieldSVG(Object.assign({}, plays[2], { side: "home" }), home, away);
check(homeSnap.indexOf('x1="236.9" y1="16" x2="236.9" y2="344"') >= 0, "home snap line of scrimmage did not use its mirrored field direction");
check(homeSnap.indexOf("OFFENSE · PRO") >= 0 && homeSnap.indexOf("DEFENSE · HAR") >= 0, "home field-end labels did not follow offensive direction");
check(html.indexOf("PA Post") >= 0 && html.indexOf("Four Verticals") >= 0 && html.indexOf("data-live-call") >= 0, "multi-play offensive playbook not rendered");
const defenseHTML = L.playCallPanel({ kind: "playcall", label: "Q1 14:00 · 1&10 @ 25", situation: { possession: "away" } }, "home");
check(defenseHTML.indexOf("Cover 3 Sky") >= 0 && defenseHTML.indexOf('data-live-side="defense"') >= 0, "defensive playbook was not shown when opponent has possession");
check(!/odds|bet|spread|moneyline/i.test(html), "betting UI leaked into the live game view");

const quietNoise = { falseStartProb: 0, delayOfGameProb: 0, botchedAudibleProb: 0 };
const snapLive = E.createLiveGame(home, away, { seed: 183, coachSide: null, injuries: false, noise: quietNoise });
const countBeforeStep = snapLive.plays.length;
const stepped = snapLive.advance();
check(stepped && stepped.type === "play" && snapLive.plays.length === countBeforeStep + 1, "one advance must reveal exactly one completed snap");

const coached = E.createLiveGame(home, away, { seed: 2026, coachSide: "home", manualPlayCalling: true, injuries: false, noise: quietNoise });
let guard = 0;
while (!coached.done && (!coached.pending || coached.pending.kind !== "playcall") && guard++ < 12) {
  if (coached.pending && coached.pending.kind === "fourth") coached.decide("go");
  else if (coached.pending && coached.pending.kind === "pat") coached.decide("kick");
  else coached.advance();
}
check(coached.pending && coached.pending.kind === "playcall", "user-controlled live game did not pause for a playbook choice");
if (coached.pending && coached.pending.kind === "playcall") {
  const before = coached.plays.length;
  const isOffense = coached.pending.situation.possession === "home";
  const choice = isOffense ? { off: "slant_flat", playbookId: "slant_flat" } : { def: "cover2" };
  const resolved = coached.decide(choice);
  check(resolved && resolved.type === "play" && coached.plays.length === before + 1, "a playbook choice must resolve exactly one snap");
  const last = coached.plays[coached.plays.length - 1];
  if (isOffense) check(last.playbookId === "slant_flat", "selected playbook concept metadata was not retained");
  else check(last.defCall === "cover2", "selected defensive call did not reach the simulation engine");
}

const simOpts = { seed: 777, injuries: false, timeline: false, noise: quietNoise };
const simA = E.simulateGame(home, away, simOpts);
const simB = E.simulateGame(home, away, simOpts);
check(simA.plays.length > 40 && simA.plays.length === simB.plays.length, "quick simulation did not retain a complete play log");
check(simA.score.home === simB.score.home && simA.score.away === simB.score.away, "seeded complete games were not deterministic");
check(simA.plays.map((p) => p.label + ":" + p.yards).join("|") === simB.plays.map((p) => p.label + ":" + p.yards).join("|"), "same-engine quick-sim snap log changed for identical seeds");

const app = fs.readFileSync(root + "js/app.js", "utf8");
const brand = fs.readFileSync(root + "js/brand.js", "utf8");
const sw = fs.readFileSync(root + "sw.js", "utf8");
const index = fs.readFileSync(root + "index.html", "utf8");
check(app.includes('const STORAGE = "afa-gm-franchise-builder-v029"'), "save key changed");
check(brand.includes('VERSION: "0.1.60"'), "brand version was not bumped");
check(sw.includes('SW_VERSION = "v074"') && sw.includes("gameday/playbook.js?v=074"), "service worker cache/version did not include the playbook");
check(index.includes('gameday/playbook.js?v=074') && index.indexOf("gameday/playbook.js") < index.indexOf("gameday/replay.js"), "app did not load the playbook before the replay renderer");
check(app.includes("liveGameHTML") && app.includes("keepPbp") && app.includes("manualPlayCalling: true"), "game day does not preserve a full log and manual play-calling mode");
check(app.includes('simGame(next.game, { timeline: false, keepPbp: true })') && app.includes('data-live-call-name'), "quick sim or play-call button wiring is missing");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("live game ok");
