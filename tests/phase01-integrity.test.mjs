/* Phase 0 + Phase 1 guards. node tests/phase01-integrity.test.mjs */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

const app = fs.readFileSync(root + "js/app.js", "utf8");
const sw = fs.readFileSync(root + "sw.js", "utf8");
const index = fs.readFileSync(root + "index.html", "utf8");
const brand = fs.readFileSync(root + "js/brand.js", "utf8");
const hubMenu = fs.readFileSync(root + "js/hub-menu.js", "utf8");
const hubMenuCss = fs.readFileSync(root + "css/hub-menu.css", "utf8");

check(app.includes('const STORAGE = "afa-gm-franchise-builder-v029"'), "slot 1 save key changed");
check(brand.includes('VERSION: "0.1.66"'), "brand version is not 0.1.66");
check(/const SW_VERSION = "v\d+"/.test(sw), "service worker version is missing or malformed");
const mobileCss = fs.readFileSync(root + "css/mobile.css", "utf8");
check(mobileCss.includes("overflow-y: auto") && mobileCss.includes("-webkit-overflow-scrolling: touch"), "mobile screens lack native vertical scrolling");
check(mobileCss.includes("max-height: 100%") && mobileCss.includes("flex: 1 1 0%"), "mobile screens are not constrained to the app viewport");
check(index.includes("?v=085") && !index.includes("?v=077"), "index cache query was not bumped");
check(index.includes("css/mobile.css?v=085") && sw.includes("./css/mobile.css?v=085"), "updated mobile stylesheet is not versioned and precached");
check(mobileCss.includes("calc(8px + var(--safe-bottom))") && mobileCss.includes("#screen-story .story-copy"), "landscape setup screens do not respect safe areas");
check(!index.includes("careers/careers-data.js"), "careers data still loads on first paint");
check(!index.includes("js/stats-2025.js"), "stats-2025 still loads on first paint");
check(!index.includes("js/workspace-ui.js"), "workspace still loads on first paint");
check(index.includes("js/lazy-load.js?v=085") && index.includes("js/season-integrity.js?v=085") && index.includes("js/save-store.js?v=085"), "new boot helpers missing");
check(sw.includes("no background revalidation"), "service worker still revalidates versioned assets");
check(app.includes("capturePlayerState") && app.includes("restorePlayerState"), "player state is not saved and restored");
check(fs.readFileSync(root + "js/save-store.js", "utf8").includes('afa-franchise-save-backup-v1') && app.includes("AFASaveStore.hydrate"), "startup does not migrate the browser database backup");
check(app.includes("async function load()") && app.includes("AFASaveStore.readRaw"), "startup does not load the unified save store");
check(app.includes("AFASaveStore.compactPayload"), "saves are not compacted before they are written");
check(app.includes("save({ manual: true, manualSpot: spot })"), "manual save does not report confirmed completion");
check(app.includes("beginOffseasonRollover") && app.includes("growCap"), "cap and contract rollover missing");
check(!/endSeasonRecalibrate[\s\S]{0,800}refillRostersFromFA\(\)/.test(app), "season end still refills before free agency");
check(app.includes("tradeDeadAcceleration"), "trade cap projection ignores dead money");
check(app.includes("/^0\\.1(\\.\\d+)?$/"), "old 0.1.x saves are not accepted");
check(app.includes("const canUpdatePlayersView = () => ui.hubTab === \"players\"") && app.includes("if (!canUpdatePlayersView()) return;"), "late Players-tab load can overwrite another hub tab");
check(hubMenu.includes("data-section=\"' + key + '\"") && hubMenu.includes("existing.getAttribute(\"data-section\") !== section"), "section navigation does not update when changing hub sections");
check(hubMenu.includes('document.querySelectorAll("#hub-nav .hm-top[data-tab]")') && !index.includes('hm-top" data-tab="home" data-menu'), "top tabs are not plain one-tap buttons");
check(hubMenu.includes('if (e.key !== "Escape") return;'), "Escape does not close the Settings menu");
check(hubMenuCss.includes("max-height: calc(100vh - 12px)") && hubMenuCss.includes("overflow-y: auto"), "long dropdown menus cannot scroll on short viewports");

const sandbox = { window: {}, console };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root + "js/season-integrity.js", "utf8"), sandbox);
const S = sandbox.AFASeasonIntegrity;

const players = {
  a: { id: "a", age: 27, contract: { yearsRemaining: 1, capHit: 1000 }, pot: 80 },
  b: { id: "b", age: 34, retired: true, contract: { yearsRemaining: 2, capHit: 500 } }
};
players.a.age = 28;
players.a.contract = { yearsRemaining: 4, capHit: 2000000, kind: "rookie-scale" };
const saved = S.capturePlayerState([players.a, players.b]);
players.a.age = 22;
players.a.contract = { yearsRemaining: 2, capHit: 1, kind: "veteran-founding" };
players.b.retired = false;
S.applyPlayerState((id) => players[id], saved);
check(players.a.age === 28, "age did not survive player-state restore");
check(players.a.contract.kind === "rookie-scale" && players.a.contract.yearsRemaining === 4, "rookie contract did not survive restore");
check(players.b.retired === true, "retirement did not survive restore");

const expired = S.decrementContracts([{ id: "c", contract: { yearsRemaining: 1 } }, { id: "d", contract: { yearsRemaining: 3 } }]);
check(expired.length === 1 && expired[0].id === "c", "one-year deal did not expire");

const state = { deadCap: { prov: { x: 1000 } } };
state.deadCap = S.migrateDeadCap(state.deadCap);
check(state.deadCap.prov.x.amount === 1000 && state.deadCap.prov.x.yearsLeft === 1, "legacy dead money did not migrate");
S.addDeadMoney(state, "hart", "y", 800);
check(state.deadCap.hart.y.yearsLeft === 2, "new dead money is not a two-year charge");
S.amortizeDeadCap(state);
S.amortizeDeadCap(state);
check(!state.deadCap.hart || !state.deadCap.hart.y, "dead money did not clear within two seasons");
check(S.growCap(279200000) === Math.round(279200000 * 1.05), "cap growth is not 5%");
check(S.growCap(S.growCap(279200000)) > S.growCap(279200000), "cap is not monotonic");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("phase01 integrity ok");
