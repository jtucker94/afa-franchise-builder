/* Phase 4 guards. node tests/phase4-hygiene.test.mjs */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const app = fs.readFileSync(root + "js/app.js", "utf8");
const inj = fs.readFileSync(root + "js/systems-injuries.js", "utf8");
const coaches = fs.readFileSync(root + "dynasty/coaches.js", "utf8");
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

check(app.includes("const STORAGE = \"afa-gm-franchise-builder-v029\""), "save key changed");
check(app.includes("/^0\\.1(\\.\\d+)?$/"), "0.1.18 saves are still rejected");
check(app.includes("pull = [0.65, 0.45, 0.25, 0.10, 0]"), "anchor pull does not decay");
check(app.includes("trainingSeason"), "training focus is not capped per season");
check(app.includes("avg * 0.86 + star * 0.08"), "team power still double-counts the star at the old weight");
check(app.includes("Your head coach is gone"), "user coach can still be auto-hired");
check(app.includes("Simulated coach"), "generated coaches are unlabeled");
check(!/Heal before postseason[\s\S]{0,80}clearLeagueInjuries/.test(app), "injuries still clear before the playoffs");
check(app.includes("function advanceInjuryWeek"), "injury recovery still burns in the injuring game");
check(!inj.includes("teamIR.designationsUsed = used + 1;\n              teamIR.playerReturns"), "IR return still spends a second designation");
check(coaches.includes("coach.simulated = true"), "generated coach pool is not marked simulated");
check(app.includes("Save failed: browser storage is full"), "save failure warning missing");
check(!app.includes("save._warned"), "save failure still warns only once");

const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root + "js/systems-data-bundle.js", "utf8"), sandbox);
vm.runInContext(inj, sandbox);
const Inj = sandbox.AFASystems.injuries;
const teamIR = { designationsUsed: 0, designationsLimit: 8, playerReturns: {} };
const player = { id: "p1", ovr: 80, injuryHistory: [] };
Inj.applyInjury(player, { type: "sprain", severity: "major", gamesOut: 1, placeOnIR: true, irMinimumGames: 0 }, teamIR);
check(teamIR.designationsUsed === 1, "IR placement did not use a designation");
player.currentInjury.gamesRemaining = 1;
player.irGamesServed = 4;
Inj.advanceWeek([player], teamIR, { week: 2 });
check(teamIR.designationsUsed === 1, "IR return spent another designation");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("phase4 hygiene ok");
