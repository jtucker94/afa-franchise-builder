/* v0.1.64 nav router tests: NAV covers every page, old ids route, tab taps work,
 * back returns, and the app renders every NAV page id. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const hubSrc = read("js/hub-menu.js");
const app = read("js/app.js");

function fakeEl() {
  return {
    className: "", hidden: false, innerHTML: "", textContent: "", style: {}, children: [],
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {}, getAttribute() { return null; },
    appendChild(c) { this.children.push(c); return c; },
    insertBefore() {}, remove() {},
    addEventListener() {}, removeEventListener() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, bottom: 0 }; },
    focus() {}
  };
}
const sandbox = {
  console, setTimeout, clearTimeout,
  document: {
    readyState: "complete",
    addEventListener() {}, removeEventListener() {},
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement() { return fakeEl(); },
    body: fakeEl()
  },
  history: { pushState() {}, replaceState() {} },
  matchMedia() { return { matches: false }; },
  scrollTo() {},
  addEventListener() {}
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(hubSrc, sandbox, { filename: "hub-menu.js" });

const nav = sandbox.AFA.nav;
const menu = sandbox.AFAHubMenu;
const routed = [];
sandbox.window.AFANavigate = (p) => routed.push(p);
const clearMemory = () => { const lp = nav.state().lastPage; Object.keys(lp).forEach((k) => delete lp[k]); };

/* 1. NAV is the single source: 5 tabs, every page present exactly once. */
assert.equal(menu.NAV.length, 5, "NAV must have exactly 5 tabs");
const ids = [];
menu.NAV.forEach((g) => g.pages.forEach((p) => ids.push(p[0])));
assert.equal(new Set(ids).size, ids.length, "duplicate page id in NAV");
["home", "roster", "lineup", "injuries", "contracts", "trades", "slate", "gameday", "standings", "playoffs", "leaders",
 "signings", "draftboard", "college", "offseason", "players", "club", "culture", "develop", "morale", "roles",
 "stadium", "branding", "dynasty", "history"].forEach((id) =>
  assert.ok(ids.includes(id), "NAV is missing page " + id));
assert.ok(menu.MENUS && menu.SECTIONS, "legacy MENUS/SECTIONS views are gone");

/* 2. Every old id still routes (incl. sim/gameplan -> gameday). */
for (const id of ids.concat(["sim", "gameplan"])) {
  routed.length = 0;
  nav.reset();
  assert.ok(nav.go(id), "go(" + id + ") failed");
  const expect = id === "sim" || id === "gameplan" ? "gameday" : id;
  assert.equal(routed[0], expect, "old id " + id + " routes wrong");
}

/* 3. One simulated tap on each tab opens its first page; per-tab memory restores
 *    the last visited page when you switch back. */
const firsts = { home: "home", roster: "roster", season: "slate", frontoffice: "signings", team: "club" };
clearMemory();
for (const g of menu.NAV) {
  routed.length = 0;
  nav.reset();
  assert.ok(nav.tab(g.id), "tab(" + g.id + ") tap failed");
  assert.equal(routed[0], firsts[g.id], "tab " + g.id + " does not open its first page");
}
nav.tab("season");
nav.go("standings");
nav.tab("home");
nav.tab("season");
assert.equal(routed[routed.length - 1], "standings", "per-tab memory did not return to Standings");

/* 4. Back returns to the previous page. */
nav.reset();
clearMemory();
routed.length = 0;
nav.go("home");
nav.go("roster");
nav.go("lineup");
nav.back();
assert.equal(routed[routed.length - 1], "roster", "Back did not return to the previous page");
nav.back();
assert.equal(routed[routed.length - 1], "home", "second Back did not return to Home");

/* 5. The app renders every NAV page id and routes through AFA.nav.go. */
for (const id of ids.concat(["guide", "sim", "gameplan"])) {
  assert.ok(app.includes('ui.hubTab === "' + id + '"'), "app has no render case for page " + id);
}
assert.ok(app.includes("AFA.nav.go(_navPage)"), "data-home-tab buttons do not route through AFA.nav.go");
assert.ok(app.includes('AFA.nav.go(b.getAttribute("data-tab"))'), "top tab buttons do not route through AFA.nav.go");
assert.ok(app.includes("window.AFANavigate = function"), "app does not install the AFANavigate render hook");
assert.ok(app.includes("AFAHubMenu.sync(ui.hubTab)"), "app does not sync the nav chrome after render");

console.log("nav ok");
