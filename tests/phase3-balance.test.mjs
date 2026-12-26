/* Phase 3 draft, trade, and college guards. node tests/phase3-balance.test.mjs */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
function load(file) { vm.runInContext(fs.readFileSync(root + file, "utf8"), sandbox, { filename: file }); }
load("js/draft-engine.js");
load("js/systems-data-bundle.js");
load("js/systems-market.js");
load("js/players-nfl.js");
load("js/data.js");

const D = sandbox.AFADraft;
const M = sandbox.AFASystems.market;
const PLAYERS = sandbox.AFA_NFL_PLAYERS;
const TEAMS = sandbox.AFA.TEAMS.map((t) => t.id);
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

const app = fs.readFileSync(root + "js/app.js", "utf8");
check(app.includes("currentYear: state.draftYear"), "pick value does not pass currentYear");
check(app.includes("standingsIndex:"), "pick value does not pass standings slot");
check(app.includes("No 2029 class loaded"), "2029 picks are not labeled");
check(app.includes("Trade value"), "trade value is still only labeled TV");
check(!app.includes("net < greed + 40"), "cornerstone still has the second acceptance penalty");
check(app.includes("function counterOffer"), "trade counteroffer is missing");
check(app.includes("function finishUdfaWindow") && app.includes("Undrafted signing window"), "UDFA signing window is missing");
check(app.includes("scoutSpend"), "scout points do not narrow the fog range");

const worst = M.pickMarketValue({ round: 1, year: 2027, originalTeamId: "a" }, { currentYear: 2027, standingsIndex: 0 });
const mid = M.pickMarketValue({ round: 1, year: 2027, originalTeamId: "b" }, { currentYear: 2027, standingsIndex: 15 });
const best = M.pickMarketValue({ round: 1, year: 2027, originalTeamId: "c" }, { currentYear: 2027, standingsIndex: 31 });
check(worst > mid && mid > best, "worst club first is not worth more than the best club first");

const earlyKp = D.recommend({
  board: PLAYERS,
  roster: [],
  teamId: "prov",
  pickIndex: 0,
  round: 1
});
check(earlyKp && earlyKp.pos !== "K" && earlyKp.pos !== "P", "a kicker or punter was recommended in round 1");

const klass = D.generateProspectClass(2030, PLAYERS);
check(klass.every((p) => p.name.split(" ")[0] !== p.name.split(" ")[1]), "generated class reused a first name as a last name");
const top = klass.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 32);
check(top.every((p) => p.pos !== "K" && p.pos !== "P"), "generated top 32 includes a kicker or punter");

const res = D.runSnakeDraft({ seed: 7, teamIds: TEAMS, players: PLAYERS, rounds: 53 });
const kpRounds = [];
res.draft.picks.forEach((pk) => {
  const p = PLAYERS.find((x) => x.id === pk.playerId);
  if (p && (p.pos === "K" || p.pos === "P")) kpRounds.push(pk.round);
});
kpRounds.sort((a, b) => a - b);
const median = kpRounds[Math.floor(kpRounds.length / 2)] || 0;
check(median >= 20, "K/P median round was " + median);
TEAMS.forEach((id) => {
  const roster = (res.draft.rosters[id] || []).map((pid) => PLAYERS.find((p) => p.id === pid)).filter(Boolean);
  check(roster.length === 53, id + " roster " + roster.length);
  check(roster.filter((p) => p.pos === "K").length === 1, id + " K count");
  check(roster.filter((p) => p.pos === "P").length === 1, id + " P count");
});

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("phase3 balance ok", { medianKp: median, kp: kpRounds.length });
