/* Live Game view helpers. node tests/live-game.test.mjs */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root + "gameday/engine.js", "utf8"), sandbox);
vm.runInContext(fs.readFileSync(root + "js/live-game.js", "utf8"), sandbox);

const L = sandbox.AFALiveGame;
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
  { kind: "pass", side: "away", driveId: 2, quarter: 1, down: 2, distance: 5, preYardline: 31, postYardline: 48, yards: 17, complete: true, participants: { qb: qb, receiver: wr }, homeScore: 0, awayScore: 0, clockBefore: 848, clockAfter: 820 },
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

const html = L.render({
  home: { id: "prov", abbr: "PRO", primary: "#0a2a4a" },
  away: { id: "hart", abbr: "HAR", primary: "#046a38" },
  plays: plays,
  records: { prov: { w: 1, l: 0, t: 0 }, hart: { w: 0, l: 1, t: 0 } },
  weekGames: [{ home: "prov", away: "hart", played: false, live: true }],
  teamById: (id) => ({ prov: { abbr: "PRO" }, hart: { abbr: "HAR" } }[id]),
  tab: "live",
  paused: true,
  boxHtml: "<p>box</p>"
});
check(html.indexOf("Win probability") >= 0 && html.indexOf("Simulated") >= 0, "win probability graph is not labeled simulated");
check(html.indexOf("DRIVE") >= 0, "drive tag missing");
check(html.indexOf("Next play") >= 0 && html.indexOf("Next drive") >= 0 && html.indexOf("Sim to end") >= 0 && html.indexOf("Play") >= 0, "live controls missing");
check(html.indexOf("data-lg-tab=\"stats\"") >= 0, "stats tab missing");
check(html.indexOf("E. Shore 35 yd FG") >= 0, "play card headline missing");
check(html.indexOf("lg-rz") >= 0, "red-zone tag missing on a snap inside the 20");
check(!/odds|bet|spread|moneyline/i.test(html), "betting UI leaked into the live game view");

const app = fs.readFileSync(root + "js/app.js", "utf8");
const brand = fs.readFileSync(root + "js/brand.js", "utf8");
const sw = fs.readFileSync(root + "sw.js", "utf8");
check(app.includes('const STORAGE = "afa-gm-franchise-builder-v029"'), "save key changed");
check(brand.includes('VERSION: "0.1.60"'), "brand version was not bumped");
check(sw.includes('SW_VERSION = "v071"'), "service worker version was not bumped");
check(app.includes("liveGameHTML") && app.includes("keepPbp"), "game day does not keep simulated plays for the live view");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("live game ok");
