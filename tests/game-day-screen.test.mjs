import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const require = createRequire(import.meta.url);

const hub = read("js/hub-menu.js");
const app = read("js/app.js");
const ui = require(path.join(root, "gameday/gameday-ui.js"));

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };

/* ---- Menus: Game Day lives only under SCHEDULE; no duplicates ---- */
check(!/home: \[\["home", "Home"\], \["sim", "Play Week"\]/.test(hub), "HOME still lists Play Week");
check(/schedule: \[\["slate", "Schedule"\], \["gameday", "Game Day"\]\]/.test(hub), "SCHEDULE menu is missing the Game Day entry");
check(!/\["gameplan", "Gameplan"\]/.test(hub), "separate Gameplan menu item still present");
check(!/\["sim", "Play Week"\]/.test(hub), "a Play Week menu item is still present");

/* ---- Old tab ids keep working and highlight one tab ---- */
check(/hubTab === "gameday" \|\| ui\.hubTab === "sim" \|\| ui\.hubTab === "gameplan"/.test(app), "old tab ids (sim/gameplan) do not route to the Game Day screen");
check(!app.includes("body.innerHTML = renderSimHTML();"), "the sim tab still renders its own separate screen");
check(/TAB_ALIAS = \{ sim: "gameday", gameplan: "gameday" \}/.test(hub), "hub menu has no legacy-tab alias, so the double highlight fix is missing");
check(/GAMEDAY_TABS\.includes\(ui\.hubTab\)/.test(app), "game day guards do not include the legacy tab ids");

/* ---- Toy Text drive removed ---- */
check(!/function textDriveHTML/.test(app), "toy Text drive renderer still exists");
check(!app.includes("data-playcall"), "toy Text drive buttons are still wired");
check(!/function callTextPlay/.test(app), "toy Text drive play caller still exists");

/* ---- One GameState shared by all views ---- */
const g = { home: "ATL", away: "PHX", pbp: [] };
const gs1 = ui.createGameState(g, { key: "test-game", home: { abbr: "ATL" }, away: { abbr: "PHX" }, mode: "full" });
const gs2 = ui.createGameState(g, { key: "test-game" });
check(gs1 === gs2, "two views received two different GameState objects");
check(ui.phaseFor(gs1) === "pregame", "an unplayed game does not start in pregame");
ui.setPhase(gs1, "live");
check(ui.phaseFor(gs1) === "live", "phase change to live failed");
ui.applyPlay(gs1, { kind: "run", yards: 4, down: 1, quarter: 1, clockAfter: 880, homeScore: 0, awayScore: 0 });
check(gs1.plays.length === 1, "applyPlay did not feed the shared play list");
ui.setPhase(gs1, "postgame");
check(ui.phaseFor(gs1) === "postgame", "phase change to postgame failed");

/* ---- Main button label by phase ---- */
check(ui.mainLabel("pregame") === "Start Game", "pregame main button label is wrong");
check(/Next play|Next Drive|Sim to End/.test(ui.mainLabel("live")), "live main button label is wrong");
check(ui.mainLabel("live", { simToEnd: true }) === "Sim to End", "Sim to End label missing");
check(ui.mainLabel("postgame") === "Continue", "postgame main button label is wrong");
check(/gdMainLabel/.test(app) && /gdMainAction/.test(app), "app does not use the phase-aware main button");

/* ---- Modes remembered per club ---- */
check(/gdMode\[/.test(app), "game mode is not stored per club");
check(ui.MODES.join(",") === "quick,moments,full", "the three modes changed");

/* ---- Key Moments pause rules ---- */
check(ui.isKeyMoment({ down: 4 }) === true, "4th down is not treated as a key moment");
check(ui.isKeyMoment({ preYardline: 85, kind: "run" }) === true, "red zone is not treated as a key moment");
check(ui.isKeyMoment({ twoPoint: true }) === true, "two-point try is not treated as a key moment");
check(ui.isKeyMoment({ kind: "run", down: 1, preYardline: 30, quarter: 1, clockBefore: 600 }) === false, "an ordinary play is flagged as a key moment");
check(ui.shouldPause({ mode: "moments" }, { down: 4 }) === true, "Key Moments does not pause on 4th down");
check(ui.shouldPause({ mode: "full" }, { down: 4 }) === false, "Full Game wrongly pauses on 4th down");
check(ui.shouldPause({ mode: "quick" }, { down: 4 }) === false, "Quick Sim wrongly pauses on 4th down");

if (failures.length) {
  console.error("FAILED " + failures.length);
  failures.forEach((f) => console.error(" - " + f));
  process.exit(1);
}
console.log("game-day-screen ok");
