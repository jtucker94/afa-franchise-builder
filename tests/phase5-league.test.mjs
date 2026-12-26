/* Phase 5 league settings. node tests/phase5-league.test.mjs */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root + "js/league-settings.js", "utf8"), sandbox);
const S = sandbox.AFALeagueSettings;
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

const youth = S.applyPreset(S.defaults(), "youth");
check(youth.developmentSpeed > 1, "youth preset did not raise development speed");
const code = S.shareCode(youth, "prov");
const parsed = S.parseShare(code);
check(parsed && parsed.teamId === "prov" && parsed.preset === "youth", "share code did not round-trip");
check(S.cpuIdentity(10, 4).label === "Contender", "winning club was not a contender");
check(S.cpuIdentity(3, 10).label === "Rebuilder", "losing club was not a rebuilder");
const app = fs.readFileSync(root + "js/app.js", "utf8");
check(app.includes("leagueSettingsHTML") && app.includes("Share code"), "league settings are not on the league home");
check(app.includes("applyShareCode"), "share codes cannot be applied");
check(app.includes('const STORAGE = "afa-gm-franchise-builder-v029"'), "save key changed");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("phase5 league ok");
