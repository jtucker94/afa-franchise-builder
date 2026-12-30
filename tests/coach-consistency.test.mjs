/* Coach selection consistency guards. node tests/coach-consistency.test.mjs */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const app = fs.readFileSync(root + "js/app.js", "utf8");
const dynasty = fs.readFileSync(root + "dynasty/dynasty.js", "utf8");
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

// Selecting a coach row must only highlight him. Hiring is an explicit action,
// and a stale selected club can never receive the user's pick.
check(app.includes("Selecting a coach only highlights him"), "coach row no longer documents selection-only behavior");
check(!app.includes("if (ui.selectedTeam) tryAssign();"), "coach row click can still auto-assign to a stale club");
check(!app.includes("if (ui.selectedCoach) tryAssign();"), "club slot click can still auto-assign a coach");
check(app.includes("Hire your own club first — your desk is highlighted."), "single-mode desk lock toast missing");
check(app.includes("if (single && !userHired) {\n      ui.selectedTeam = state.userTeamId;\n    }"), "single-mode user desk is not forced before the hire");
check(app.includes("Your head coach is already set. Fire him from the Dynasty tab to open a search."), "duplicate user coach replacement guard missing");
check(app.includes("Your head coach is under contract. Fire him first to make a change."), "moving the user's coach to another club is not blocked");
check(app.includes("Your head coach is locked in. Use Fire head coach in the Dynasty tab to make a change."), "undo-last-hire can still release the user's coach");
check(app.includes("Hire your head coach first — then simulate the other 31."), "Simulate the other 31 can run before the user hires and take their preferred coach");
check(app.includes('sim.textContent = !userHired ? "Hire your coach first"'), "Simulate button is not labeled for the pre-hire state");
check(app.includes("protectCoach: t.id === state.userTeamId"), "offseason endSeason does not protect the user's coach");
check(dynasty.includes('if (ctx.protectCoach && (coachStatus === "fired" || coachStatus === "retired"))'), "dynasty endSeason ignores protectCoach");
check(dynasty.includes('coachStatus = "stays";'), "protected coach is not retained as stays");
check(app.includes('if (state.coachAssign[state.userTeamId] || dynCoach(state.userTeamId))'), "dynasty interview board can still replace an employed coach");
check(app.includes('data-fire-coach="1"'), "explicit Fire head coach action missing");
check(app.includes("Your head coach is gone. Hire a replacement from the carousel."), "fire-coach confirmation message missing");
check(app.includes("delete state.dynasty.coaches[state.userTeamId];"), "firing a coach does not clear the stale dynasty copy");
check(app.includes("if (state.mode === \"single\" && state.userTeamId && !state.coachAssign[state.userTeamId]) {\n      ui.selectedTeam = state.userTeamId;\n    } else if"), "Assist does not target the user's open desk first");

// Behavioral check: a 0-17 season with a maxed hot seat still cannot fire a
// protected user coach, while the same setup without protection does fire him.
const sandbox = { window: {}, console, Math, Date };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root + "dynasty/coaches.js", "utf8"), sandbox, { filename: "dynasty/coaches.js" });
vm.runInContext(fs.readFileSync(root + "dynasty/dynasty.js", "utf8"), sandbox, { filename: "dynasty/dynasty.js" });
const C = sandbox.AFACoaches;
const D = sandbox.AFADynasty;
check(C && D, "dynasty modules did not load");
if (C && D) {
  let protectedFired = 0;
  let protectedRetained = 0;
  let unprotectedFired = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const base = C.createCoach({ id: "mcvay", name: "Sean McVay", ovr: 93, style: "West Coast" }, { seed: 500 + seed });
    base.age = 50;
    base.hotSeat = 100;
    base.contractYears = 0;
    const fr = D.newFranchise({ teamId: "prov" });
    const ctx = { year: 2026, wins: 0, losses: 17, ties: 0, playoff: "none", roster: [], coach: base, seed: 900 + seed };
    const kept = D.endSeason(fr, Object.assign({}, ctx, { protectCoach: true }));
    if (kept.coachStatus === "fired") protectedFired++;
    if (kept.coach && kept.coach.id === "mcvay" && kept.coachStatus === "stays" && !kept.events.some((e) => e.type === "fired")) protectedRetained++;
    const hist = kept.franchise.history[kept.franchise.history.length - 1];
    if (hist && hist.coachStatus === "fired") protectedFired++;
    const control = D.endSeason(fr, ctx);
    if (control.coachStatus === "fired") unprotectedFired++;
  }
  check(protectedFired === 0, "protected user coach was fired in " + protectedFired + " simulated offseasons");
  check(protectedRetained === 24, "protected user coach was not retained in all 24 offseasons");
  check(unprotectedFired >= 20, "control group did not fire a 0-17 coach (only " + unprotectedFired + "/24)");
}

if (failures.length) {
  console.error("FAILED " + failures.length);
  failures.forEach((msg) => console.error(" - " + msg));
  process.exit(1);
}
console.log("PASS coach consistency");
