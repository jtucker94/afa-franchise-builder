/* Phase 5 remainder. node tests/phase5-remainder.test.mjs */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root + "js/league-settings.js", "utf8"), sandbox);
vm.runInContext(fs.readFileSync(root + "js/phase5-depth.js", "utf8"), sandbox);
vm.runInContext(fs.readFileSync(root + "js/season-integrity.js", "utf8"), sandbox);

const S = sandbox.AFALeagueSettings;
const P = sandbox.AFAPhase5;
const I = sandbox.AFASeasonIntegrity;
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

const youth = S.applyPreset(S.defaults(), "youth");
check(youth.developmentSpeed === 1.25, "youth development speed missing");
check(S.reviewEvery(youth) < S.reviewEvery(S.defaults()), "development speed did not shorten the review interval");
check(S.userOvrScale(S.applyPreset(S.defaults(), "cap-hell")) < 1, "harder difficulty did not scale user overall");
check(S.greedFor(100, S.applyPreset(S.defaults(), "cap-hell")) > S.greedFor(100, S.defaults()), "trade greed did not rise");
check(I.growCap(279200000, 1.02) < I.growCap(279200000, 1.05), "cap growth setting did not change the cap");
check(S.keepInjury(0.7, 0.8) === false, "low injury rate kept a high roll");

const code = S.shareCode(Object.assign(youth, { challenge: "ten-wins" }), "prov");
const parsed = S.parseShare(code);
check(parsed && parsed.preset === "youth" && parsed.teamId === "prov" && parsed.challenge === "ten-wins", "share code with challenge did not round-trip");
const fromUrl = S.parseShare("https://example.test/?share=" + encodeURIComponent(code));
check(fromUrl && fromUrl.teamId === "prov", "share URL did not parse");
const winNow = S.parseShare("AFA-2027-win-now-prov");
check(winNow && winNow.preset === "win-now" && winNow.teamId === "prov", "hyphenated preset did not parse");
const result = S.challengeResult("ten-wins", { wins: 11, losses: 6 });
check(result && result.passed && /Simulated/.test(result.text), "challenge card missing simulated label");

const roster = [
  { id: "qb", name: "QB", pos: "QB", ovr: 90, age: 28 },
  { id: "wr1", name: "WR1", pos: "WR", ovr: 88, age: 25 },
  { id: "wr2", name: "WR2", pos: "WR", ovr: 80, age: 24 },
  { id: "wr3", name: "WR3", pos: "WR", ovr: 76, age: 23 },
  { id: "rb1", name: "RB1", pos: "RB", ovr: 84, age: 26 },
  { id: "cb1", name: "CB1", pos: "CB", ovr: 82, age: 27 },
  { id: "cb2", name: "CB2", pos: "CB", ovr: 78, age: 26 },
  { id: "cb3", name: "CB3", pos: "CB", ovr: 74, age: 24 }
];
const report = P.scoutingReport("Albany", roster, { w: 3, l: 1 });
check(report.simulated && /Simulated|simulated/.test(report.text), "scouting report is unlabeled");
const effect = P.gameplanEffect({ focus: "run", rest: true }, "run");
check(Math.abs(effect.power) <= P.GAMEPLAN_CAP, "gameplan effect exceeded the cap");
const ab = P.abGameplan(300, 11);
check(ab.n === 300 && ab.planWinPct !== ab.baseWinPct, "gameplan A/B did not move win rate");

const roles = P.defaultRoles(roster);
check(roles.returner && roles.slot && roles.nickel, "default roles missing");
const act = P.activesFor(roster.concat(Array.from({ length: 50 }, (_, i) => ({ id: "x" + i, ovr: 60, pos: "LB" }))), []);
check(act.active.length <= 48, "game-day actives exceeded 48");
check(P.waiverOrder([{ id: "a" }, { id: "b" }], { a: { w: 8 }, b: { w: 2 } })[0].id === "b", "waiver order is not worst-first");
check(P.practiceSquadAdd([], { id: "fa1" }, []).ok, "practice squad rejected a free agent");
check(P.compPicksFor(3, 1, "prov", 2028).length === 2, "comp picks did not award the net loss");

const odds = P.playoffOdds({
  n: 40,
  seed: 9,
  teams: [{ id: "a" }, { id: "b" }, { id: "c" }],
  records: { a: { w: 6 }, b: { w: 3 }, c: { w: 1 } },
  remaining: [{ home: "a", away: "b" }, { home: "b", away: "c" }],
  powerOf: (id) => (id === "a" ? 86 : id === "b" ? 78 : 70)
});
check(odds.n === 40 && odds.simulated && odds.rows[0].odds >= odds.rows[2].odds, "playoff odds missing n or order");

const lists = P.cpuLists(roster);
check(lists.untouchables.indexOf("qb") >= 0, "star QB was not untouchable");
const deal = P.cpuCpuDeal({
  a: { id: "alb", name: "Albany", needs: ["CB"], roster: [{ id: "a1", name: "A WR", pos: "WR", ovr: 80 }, { id: "a2", name: "A CB", pos: "CB", ovr: 77 }] },
  b: { id: "hart", name: "Hartford", needs: ["WR"], roster: [{ id: "b1", name: "B CB", pos: "CB", ovr: 81 }, { id: "b2", name: "B WR", pos: "WR", ovr: 76 }] }
});
check(deal && deal.simulated && deal.send.length && deal.receive.length, "CPU-CPU deal missing");
check(P.draftTradeOffer({ userOverall: 4, cpuOverall: 12, cpuTeamId: "alb" }).simulated, "draft trade offer missing");
check(P.comparePlayers(roster[0], roster[1]).ovrDelta === 2, "player compare failed");
check(P.GLOSSARY.some((row) => row.term === "Dead money"), "glossary missing dead money");

const app = fs.readFileSync(root + "js/app.js", "utf8");
check(app.includes('const STORAGE = "afa-gm-franchise-builder-v029"'), "save key changed");
check(app.includes("parseShare") && app.includes("applyShareCode"), "share codes are not read back");
check(app.includes("gameplanHTML") && app.includes("playoffOdds"), "gameplan or odds UI missing");
check(app.includes("runCpuCpuTrades") && app.includes("acceptDraftTrade"), "CPU trades or draft trades missing");
check(app.includes("Update ready") && app.includes("Undo last roster move"), "PWA prompt or undo missing");
check(fs.readFileSync(root + "js/brand.js", "utf8").includes('VERSION: "0.1.58"'), "version not 0.1.58");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("phase5 remainder ok");
